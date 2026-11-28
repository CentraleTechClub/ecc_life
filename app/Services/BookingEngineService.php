<?php

namespace App\Services;

use App\Enums\QuotaType;
use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Enums\UserRole;
use App\Models\BlockedSlot;
use App\Models\QuotaReset;
use App\Models\Reservation;
use App\Models\ReservationParticipant;
use App\Models\Resource;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpException;

class BookingEngineService
{
    public function __construct(
        private readonly QuotaCalculatorService $quotas,
        private readonly NotificationDispatchService $notifier,
        private readonly CampusSettingsService $settings = new CampusSettingsService,
    ) {}

    private function withLock(callable $callback): mixed
    {
        return Cache::store('database')
            ->lock('campus:booking-engine', 10)
            ->block(5, fn () => DB::transaction($callback, 3));
    }

    public function scopeActive(Builder $query, ?CarbonInterface $nowUtc = null): Builder
    {
        $now = $nowUtc ?? now('UTC');

        return $query
            ->whereNotIn('status', [
                ReservationStatus::CANCELLED->value,
                ReservationStatus::REJECTED->value,
                ReservationStatus::DRAFT->value,
            ])
            ->where(function (Builder $q) use ($now) {
                $q->where('status', '!=', ReservationStatus::PENDING_MEMBERS->value)
                    ->orWhereHas('participants', function (Builder $pq) use ($now) {
                        $pq->where('status', 'PENDING')
                            ->where('expires_at', '>', $now);
                    });
            });
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{message: string, reservation: array<string, mixed>}
     */
    public function createOrUpdate(User $actor, array $payload, ?int $editingId = null): array
    {
        return $this->withLock(fn () => $this->createOrUpdateLocked($actor, $payload, $editingId));
    }

    /**
     * @param  array<string, mixed>  $payload
     * @param  array<string, mixed>|null  $createdMeta
     * @return array{message: string, reservation: array<string, mixed>}
     */
    private function createOrUpdateLocked(
        User $actor,
        array $payload,
        ?int $editingId = null,
        ?string $batchId = null,
        bool $suppressNotifications = false,
        ?array &$createdMeta = null,
    ): array {
        $nowUtc = now('UTC');
        $isUpdate = $editingId !== null;
        $existing = null;

        if ($isUpdate) {
            $existing = Reservation::with('resource')->lockForUpdate()->find($editingId);
            if (! $existing || $existing->user_id !== $actor->id) {
                throw new HttpException(403, 'Accès refusé.');
            }
            if (in_array($existing->status, [
                ReservationStatus::CANCELLED,
                ReservationStatus::COMPLETED,
                ReservationStatus::NO_SHOW,
            ], true)) {
                throw new HttpException(422, 'Réservation non modifiable.');
            }
            if ($existing->resource?->type !== ResourceType::ROOM) {
                throw new HttpException(403, 'Modification non autorisée.');
            }
            $resourceId = isset($payload['resourceId']) ? (int) $payload['resourceId'] : $existing->resource_id;
        } else {
            $resourceId = (int) ($payload['resourceId'] ?? 0);
        }

        $facility = Resource::find($resourceId);
        if (! $facility || $facility->status !== 'AVAILABLE') {
            throw new HttpException(422, 'Ressource indisponible.');
        }

        $kind = $facility->type;
        if ($isUpdate && $kind !== ResourceType::ROOM) {
            throw new HttpException(403, 'Modification non autorisée.');
        }

        try {
            $startUtc = CampusTime::parseIsoToUtc((string) ($payload['startTime'] ?? ''));
            $endUtc = CampusTime::parseIsoToUtc((string) ($payload['endTime'] ?? ''));
        } catch (\InvalidArgumentException $e) {
            throw new HttpException(422, $e->getMessage());
        }

        $hours = ($endUtc->getTimestamp() - $startUtc->getTimestamp()) / 3600.0;
        if ($startUtc->lt($nowUtc) || $hours <= 0 || $hours > 24) {
            throw new HttpException(422, 'Horaires invalides.');
        }

        $hasPriority = CampusPermissions::hasPriority($actor, $kind);
        $isModuleManager = CampusPermissions::isManager($actor, $kind);

        $maxBoxHours = $this->settings->float('biblio_max_session_hours', (float) config('campus.biblio_max_session_hours', 3));
        if ($kind === ResourceType::BOX && ! $hasPriority && $hours > $maxBoxHours + 1e-6) {
            throw new HttpException(422, "Durée maximale dépassée ({$maxBoxHours}h maximum).");
        }
        $maxLaundryHours = $this->settings->float('laundry_max_session_hours', (float) config('campus.laundry_max_session_hours', 2));
        if ($kind === ResourceType::LAUNDRY && $hours > $maxLaundryHours + 1e-6) {
            throw new HttpException(422, "Durée maximale dépassée ({$maxLaundryHours}h maximum).");
        }

        if ($kind === ResourceType::MUSIC && ! $isModuleManager) {
            $campusDay = $startUtc->copy()->setTimezone(CampusTime::tz())->format('Y-m-d');
            $openClock = $this->settings->string('music_open_hour', '11:00');
            $closeClock = $this->settings->string('music_close_hour', '00:00');
            $windowStartUtc = CampusTime::campusDateTimeToUtc($campusDay, $openClock);
            $closeDate = ($closeClock === '00:00' || $closeClock <= $openClock)
                ? Carbon::createFromFormat('Y-m-d', $campusDay, CampusTime::tz())->addDay()->format('Y-m-d')
                : $campusDay;
            $windowEndUtc = CampusTime::campusDateTimeToUtc($closeDate, $closeClock);

            if ($startUtc->lt($windowStartUtc) || $endUtc->gt($windowEndUtc)) {
                throw new HttpException(422, "La Salle de Musique est disponible uniquement de {$openClock} à {$closeClock}.");
            }

            $minAdvanceHours = $this->settings->int('music_min_advance_hours', 2);
            if ($minAdvanceHours > 0 && $startUtc->lt($nowUtc->copy()->addMinutes($minAdvanceHours * 60))) {
                throw new HttpException(422, "La Salle de Musique doit être réservée au moins {$minAdvanceHours}h à l’avance.");
            }

            $dailyLimit = $this->settings->int('music_daily_limit_per_user', 2);
            if ($dailyLimit > 0) {
                [$dayStartUtc, $dayEndUtc] = CampusTime::dayBoundsUtc($campusDay, false);
                $dailyQuery = Reservation::query()
                    ->where('resource_id', $facility->id)
                    ->where('user_id', $actor->id)
                    ->where('start_time', '>=', $dayStartUtc)
                    ->where('start_time', '<', $dayEndUtc);
                $this->scopeActive($dailyQuery, $nowUtc);
                if ($dailyQuery->count() >= $dailyLimit) {
                    throw new HttpException(422, "Limite quotidienne atteinte ({$dailyLimit} réservation(s) maximum par jour pour la Salle de Musique).");
                }
            }
        }

        $blocked = BlockedSlot::query()
            ->where('resource_id', $facility->id)
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc)
            ->exists();

        if ($blocked) {
            throw new HttpException(422, 'Créneau bloqué par le campus.');
        }

        $rawParticipantIds = $payload['participantIds'] ?? [];
        if (! is_array($rawParticipantIds)) {
            throw new HttpException(422, 'Participants invalides.');
        }

        $participantIds = array_values(array_map('intval', $rawParticipantIds));
        if (
            count($participantIds) > max($facility->capacity - 1, 0)
            || count($participantIds) !== count(array_unique($participantIds))
            || in_array($actor->id, $participantIds, true)
        ) {
            throw new HttpException(422, 'Participants invalides.');
        }

        if ($participantIds !== []) {
            $validCount = User::query()
                ->whereIn('id', $participantIds)
                ->where('role', UserRole::STUDENT->value)
                ->whereNotNull('email_verified_at')
                ->count();

            if ($validCount !== count($participantIds)) {
                throw new HttpException(422, 'Participants invalides.');
            }
        }

        $minBiblioCo = $this->settings->int('biblio_min_co_participants', 2);
        if ($kind === ResourceType::BOX && ! $hasPriority && count($participantIds) < $minBiblioCo) {
            $minTotal = $minBiblioCo + 1;
            throw new HttpException(422, "Au moins {$minTotal} étudiants sont requis.");
        }

        $isOpenSession = (bool) ($payload['isOpenSession'] ?? false);
        $minSportCo = $this->settings->int('sport_private_min_co_participants', 3);
        if ($kind === ResourceType::SPORT && ! $isOpenSession && ! $hasPriority && count($participantIds) < $minSportCo) {
            throw new HttpException(422, "{$minSportCo} coéquipiers sont requis.");
        }

        $contactPhone = trim((string) ($payload['contactPhone'] ?? ''));
        if (in_array($kind, [ResourceType::ROOM, ResourceType::MUSIC], true)
            && ! preg_match('/^[+]?[0-9 () .-]{7,30}$/', $contactPhone)) {
            throw new HttpException(422, 'Numéro de téléphone du responsable requis.');
        }

        $participantCountInput = (int) ($payload['participantCount'] ?? 1);
        if ($kind === ResourceType::ROOM && ($participantCountInput < 1 || $participantCountInput > $facility->capacity)) {
            throw new HttpException(422, 'Capacité de la salle dépassée.');
        }

        $overlappingQuery = Reservation::query()
            ->where('resource_id', $facility->id)
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc);
        if ($existing) {
            $overlappingQuery->where('id', '!=', $existing->id);
        }
        $this->scopeActive($overlappingQuery, $nowUtc);
        $overlapping = $overlappingQuery->with('participants')->get();

        if ($overlapping->isNotEmpty() && ! $hasPriority) {
            throw new HttpException(422, 'Créneau déjà réservé.');
        }

        if ($hasPriority && $overlapping->isNotEmpty()) {
            $displacementMsg = match (true) {
                $kind === ResourceType::BOX => 'Créneau réquisitionné en priorité par l’administration BiblioBox',
                strtolower($actor->email) === 'mostafa.rahmouni@centrale-casablanca.ma' => 'Créneau réquisitionné en priorité par M. Mostafa Rahmouni (Responsable des Sports)',
                default => 'Créneau réquisitionné en priorité par le BDS ou l’administration de la plateforme',
            };

            foreach ($overlapping as $prior) {
                $prior->forceFill([
                    'status' => ReservationStatus::CANCELLED,
                    'rejection_reason' => $displacementMsg,
                    'updated_at' => $nowUtc,
                ])->save();

                $targets = array_unique([
                    $prior->user_id,
                    ...$prior->participants->pluck('user_id')->all(),
                ]);

                foreach ($targets as $pid) {
                    $this->notifier->notify(
                        $pid,
                        'DISPLACED',
                        $prior,
                        $displacementMsg.'. Votre quota est restitué.',
                    );
                }
            }
        }

        if ($actor->role === UserRole::STUDENT && in_array($kind, [ResourceType::BOX, ResourceType::LAUNDRY], true)) {
            $used = $this->quotas->usedHours($actor->id, $kind, $startUtc);
            $charge = $kind === ResourceType::BOX
                ? 1.0
                : $hours;
            $limit = $kind === ResourceType::BOX
                ? $this->settings->float('biblio_weekly_limit_sessions', (float) config('campus.biblio_weekly_limit_sessions', 5))
                : $this->settings->float('laundry_weekly_limit_hours', (float) config('campus.laundry_weekly_limit_hours', 8));

            if ($used + $charge > $limit + 1e-6) {
                throw new HttpException(422, 'Quota hebdomadaire dépassé.');
            }
        }

        $expectedStatus = match (true) {
            $kind === ResourceType::ROOM => CampusTime::roomApprovalStatus($startUtc),
            $kind === ResourceType::MUSIC => ReservationStatus::PENDING_CAMPUS,
            $kind === ResourceType::BOX && ! $hasPriority => ReservationStatus::PENDING_MEMBERS,
            $kind === ResourceType::SPORT && ! $isOpenSession && ! $hasPriority => ReservationStatus::PENDING_MEMBERS,
            default => ReservationStatus::CONFIRMED,
        };

        $effectiveCreateAt = $nowUtc->copy();
        if (in_array($kind, [ResourceType::BOX, ResourceType::LAUNDRY], true)) {
            [$weekStartUtc, $weekEndUtc, $isoWeek, $isoYear] = CampusTime::mondayBoundsUtc($startUtc);
            $qType = $kind === ResourceType::BOX ? QuotaType::BIBLIO_SESSIONS->value : QuotaType::LAUNDRY_HOURS->value;
            $latestReset = QuotaReset::query()
                ->where('user_id', $actor->id)
                ->where('quota_type', $qType)
                ->where('year', $isoYear)
                ->where('week_number', $isoWeek)
                ->max('reset_at');
            if ($latestReset) {
                $resetUtc = CampusTime::parseIsoToUtc(
                    is_string($latestReset) ? str_replace(' ', 'T', $latestReset).'Z' : $latestReset->toIso8601String()
                );
                if ($effectiveCreateAt->lte($resetUtc)) {
                    $effectiveCreateAt = $resetUtc->copy()->addSecond();
                }
            }
        }

        if ($isUpdate) {
            $history = $existing->review_history ?? [];
            if ($existing->reviewed_by_id !== null || $existing->rejection_reason !== null || $existing->admin_message !== null) {
                $history[] = [
                    'revision' => $existing->revision,
                    'status' => $existing->status->value,
                    'reviewedById' => $existing->reviewed_by_id,
                    'reviewedAt' => CampusTime::toIsoZ($existing->reviewed_at),
                    'adminMessage' => $existing->admin_message,
                    'rejectionReason' => $existing->rejection_reason,
                ];
            }

            $existing->forceFill([
                'resource_id' => $facility->id,
                'start_time' => $startUtc,
                'end_time' => $endUtc,
                'purpose' => mb_substr((string) ($payload['purpose'] ?? $existing->purpose ?? ''), 0, 2000),
                'organization' => isset($payload['organization']) ? mb_substr((string) $payload['organization'], 0, 200) : $existing->organization,
                'participant_count' => max(1, min($participantCountInput, $facility->capacity)),
                'equipment_requested' => isset($payload['equipmentRequested']) ? mb_substr((string) $payload['equipmentRequested'], 0, 2000) : $existing->equipment_requested,
                'contact_phone' => mb_substr($contactPhone, 0, 50),
                'status' => $expectedStatus,
                'reviewed_by_id' => null,
                'reviewed_at' => null,
                'admin_message' => null,
                'rejection_reason' => null,
                'revision' => $existing->revision + 1,
                'review_history' => $history,
                'updated_at' => $nowUtc,
            ])->save();

            $res = $existing->fresh();
        } else {
            $requiredConfirmations = null;
            if ($expectedStatus === ReservationStatus::PENDING_MEMBERS) {
                $requiredConfirmations = $kind === ResourceType::BOX ? 1 : $minSportCo;
            }

            $res = Reservation::create([
                'batch_id' => $batchId,
                'user_id' => $actor->id,
                'resource_id' => $facility->id,
                'start_time' => $startUtc,
                'end_time' => $endUtc,
                'purpose' => mb_substr((string) ($payload['purpose'] ?? 'Réservation campus'), 0, 2000),
                'organization' => isset($payload['organization'])
                    ? mb_substr((string) $payload['organization'], 0, 200)
                    : ($kind === ResourceType::SPORT && $isOpenSession ? 'OPEN_MATCH' : null),
                'participant_count' => $kind === ResourceType::ROOM
                    ? max(1, min($participantCountInput, $facility->capacity))
                    : count($participantIds) + 1,
                'equipment_requested' => isset($payload['equipmentRequested']) ? mb_substr((string) $payload['equipmentRequested'], 0, 2000) : null,
                'is_private' => $kind === ResourceType::MUSIC || ($kind === ResourceType::SPORT && ! $isOpenSession),
                'required_confirmations' => $requiredConfirmations,
                'activity_type' => isset($payload['activityType']) ? mb_substr((string) $payload['activityType'], 0, 200) : null,
                'contact_phone' => $contactPhone !== '' ? mb_substr($contactPhone, 0, 50) : null,
                'equipments' => is_array($payload['equipments'] ?? null) ? $payload['equipments'] : null,
                'status' => $expectedStatus,
                'created_at' => $effectiveCreateAt,
                'updated_at' => $nowUtc,
            ]);

            $tokens = [];
            foreach ($participantIds as $pid) {
                $token = Str::random(64);
                $tokens[$pid] = $token;
                $expiresAt = $nowUtc->copy()->addHours(48)->min($startUtc);

                ReservationParticipant::create([
                    'reservation_id' => $res->id,
                    'user_id' => $pid,
                    'status' => 'PENDING',
                    'confirmation_token_hash' => hash('sha256', $token),
                    'invited_at' => $nowUtc,
                    'expires_at' => $expiresAt,
                ]);

                if (! $suppressNotifications) {
                    $this->notifier->notify(
                        $pid,
                        'INVITATION',
                        $res,
                        'Vous êtes invité à confirmer votre participation (une seule confirmation du groupe suffit).',
                        ['token' => $token],
                    );
                }
            }

            if ($createdMeta !== null) {
                $createdMeta = [
                    'reservation' => $res,
                    'tokens' => $tokens,
                ];
            }
        }

        if (! $suppressNotifications) {
            if ($kind === ResourceType::MUSIC) {
                $approvers = User::query()
                    ->where('role', UserRole::MUSIC_APPROVER->value)
                    ->whereNotNull('email_verified_at')
                    ->pluck('id');

                foreach ($approvers as $approverId) {
                    $this->notifier->notify(
                        $approverId,
                        'MUSIC_PENDING',
                        $res,
                        'Nouvelle demande de salle de musique.',
                    );
                }
            } elseif ($expectedStatus === ReservationStatus::CONFIRMED && $kind !== ResourceType::LAUNDRY) {
                $this->notifier->notify($actor->id, 'CONFIRMED', $res, 'Réservation confirmée.');
            }
        }

        return [
            'message' => $expectedStatus === ReservationStatus::PENDING_MEMBERS
                ? 'Invitations envoyées pour confirmation.'
                : 'Réservation enregistrée.',
            'reservation' => ApiSerializer::reservation($res),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $slots
     * @param  array<int, int|string>  $participantIds
     * @return array{message: string, reservation: array<string, mixed>, reservations: array<int, array<string, mixed>>}
     */
    public function reserveBiblioBatch(User $actor, array $slots, ?string $purpose, array $participantIds): array
    {
        if (count($slots) < 1 || count($slots) > 8) {
            throw new HttpException(422, 'Veuillez sélectionner entre 1 et 8 créneaux.');
        }

        return $this->withLock(function () use ($actor, $slots, $purpose, $participantIds) {
            $isMultiSlot = count($slots) > 1;
            $batchId = $isMultiSlot ? (string) Str::uuid() : null;
            $results = [];
            $createdModels = [];
            $firstSlotTokens = [];

            foreach ($slots as $idx => $slot) {
                $resourceId = (int) ($slot['resourceId'] ?? $slot['boxId'] ?? 0);
                $box = Resource::find($resourceId);
                if (! $box || $box->type !== ResourceType::BOX) {
                    throw new HttpException(422, 'Box invalide.');
                }

                $meta = [];
                $results[] = $this->createOrUpdateLocked(
                    actor: $actor,
                    payload: [
                        'resourceId' => $box->id,
                        'startTime' => (string) ($slot['startTime'] ?? ''),
                        'endTime' => (string) ($slot['endTime'] ?? ''),
                        'purpose' => $purpose,
                        'participantIds' => $participantIds,
                    ],
                    batchId: $batchId,
                    suppressNotifications: $isMultiSlot,
                    createdMeta: $meta,
                );

                if (isset($meta['reservation']) && $meta['reservation'] instanceof Reservation) {
                    $meta['reservation']->setRelation('resource', $box);
                    $createdModels[] = $meta['reservation'];
                    if ($idx === 0) {
                        $firstSlotTokens = $meta['tokens'] ?? [];
                    }
                }
            }

            $count = count($results);
            $isPendingMembers = ($results[0]['reservation']['status'] ?? '') === ReservationStatus::PENDING_MEMBERS->value;

            if ($isMultiSlot && $createdModels !== []) {
                $firstReservation = $createdModels[0];
                $batchSlots = $this->formatBatchSlots($createdModels);

                if ($isPendingMembers) {
                    foreach ($firstSlotTokens as $pid => $token) {
                        $this->notifier->notify(
                            (int) $pid,
                            'INVITATION',
                            $firstReservation,
                            "Vous êtes invité à confirmer votre participation pour {$count} créneaux BiblioBox (une seule confirmation du groupe suffit).",
                            ['token' => $token, 'batchSlots' => $batchSlots],
                        );
                    }
                } elseif (($results[0]['reservation']['status'] ?? '') === ReservationStatus::CONFIRMED->value) {
                    $this->notifier->notify(
                        $actor->id,
                        'CONFIRMED',
                        $firstReservation,
                        "{$count} créneaux BiblioBox confirmés.",
                        ['batchSlots' => $batchSlots],
                    );
                }
            }

            return [
                'message' => $count > 1
                    ? ($isPendingMembers
                        ? "{$count} créneaux réservés — invitations envoyées pour confirmation."
                        : "{$count} créneaux réservés avec succès.")
                    : $results[0]['message'],
                'reservation' => $results[0]['reservation'],
                'reservations' => array_map(fn ($r) => $r['reservation'], $results),
            ];
        });
    }

    /**
     * @param  array<int, Reservation>  $reservations
     * @return array<int, array{resourceName: string, dateStr: string, timeStr: string}>
     */
    private function formatBatchSlots(array $reservations): array
    {
        $tz = CampusTime::tz();

        return array_map(function (Reservation $r) use ($tz) {
            $start = $r->start_time->copy()->setTimezone($tz);
            $end = $r->end_time->copy()->setTimezone($tz);

            return [
                'resourceName' => $r->resource?->name ?? 'Box Biblio',
                'dateStr' => $start->locale('fr')->isoFormat('dddd D MMMM YYYY'),
                'timeStr' => $start->format('H:i').' – '.$end->format('H:i'),
            ];
        }, $reservations);
    }

    /**
     * @return array{message: string, results: array<int, array<string, mixed>>}
     */
    public function bulkReserveBoxes(User $actor, string $date, int $boxCount, string $period, string $purpose): array
    {
        return $this->withLock(function () use ($actor, $date, $boxCount, $period, $purpose) {
            if (! CampusPermissions::hasPriority($actor, ResourceType::BOX)) {
                throw new HttpException(403, 'Accès refusé.');
            }

            $periodUpper = strtoupper($period);
            if ($boxCount < 1 || $boxCount > 8 || ! in_array($periodUpper, ['MORNING', 'AFTERNOON', 'ALL_DAY', 'EVENING'], true)) {
                throw new HttpException(422, 'Période ou nombre de boxes invalide.');
            }

            $boxes = Resource::query()
                ->where('type', ResourceType::BOX->value)
                ->where('status', 'AVAILABLE')
                ->orderBy('id')
                ->limit($boxCount)
                ->get();

            if ($boxes->count() < $boxCount) {
                throw new HttpException(422, 'Nombre de boxes indisponible.');
            }

            $nextDay = Carbon::createFromFormat('Y-m-d', $date, CampusTime::tz())->addDay()->format('Y-m-d');
            [$startClock, $endClock, $endDate] = match ($periodUpper) {
                'MORNING' => ['08:00', '12:00', $date],
                'AFTERNOON' => ['14:00', '18:00', $date],
                'EVENING' => ['18:00', '22:00', $date],
                'ALL_DAY' => ['07:00', '02:00', $nextDay],
            };

            try {
                $startUtc = CampusTime::campusDateTimeToUtc($date, $startClock);
                $endUtc = CampusTime::campusDateTimeToUtc($endDate, $endClock);
            } catch (\InvalidArgumentException $e) {
                throw new HttpException(422, $e->getMessage());
            }

            $nowUtc = now('UTC');
            if ($endUtc->lte($nowUtc)) {
                throw new HttpException(422, 'La période sélectionnée est déjà écoulée.');
            }
            if ($startUtc->lt($nowUtc)) {
                $startUtc = $nowUtc->copy()->addSecond();
            }

            $results = [];
            foreach ($boxes as $box) {
                $results[] = $this->createOrUpdateLocked($actor, [
                    'resourceId' => $box->id,
                    'startTime' => CampusTime::toIsoZ($startUtc),
                    'endTime' => CampusTime::toIsoZ($endUtc),
                    'purpose' => $purpose !== '' ? $purpose : 'Réservation administrative groupée',
                    'participantIds' => [],
                ]);
            }

            return [
                'message' => 'Réservation groupée enregistrée.',
                'results' => $results,
            ];
        });
    }

    /**
     * @return array{message: string, reservation: array<string, mixed>}
     */
    public function review(User $actor, int $reservationId, string $decision, string $note = ''): array
    {
        return $this->withLock(function () use ($actor, $reservationId, $decision, $note) {
            $nowUtc = now('UTC');
            $res = Reservation::with('resource')->lockForUpdate()->find($reservationId);
            if (! $res) {
                throw new HttpException(404, 'Réservation introuvable.');
            }

            $kind = $res->resource?->type;
            if (! $kind || ! in_array($kind, [ResourceType::ROOM, ResourceType::MUSIC], true) || ! CampusPermissions::isManager($actor, $kind)) {
                throw new HttpException(403, 'Accès refusé.');
            }

            if (! in_array($res->status, [ReservationStatus::PENDING_SCOLARITE, ReservationStatus::PENDING_CAMPUS], true)) {
                throw new HttpException(422, 'Demande déjà traitée.');
            }

            if ($kind === ResourceType::ROOM && $actor->role !== UserRole::PLATFORM_ADMIN) {
                if (
                    ($res->status === ReservationStatus::PENDING_SCOLARITE && $actor->role !== UserRole::SCOLARITE_STAFF)
                    || ($res->status === ReservationStatus::PENDING_CAMPUS && $actor->role !== UserRole::CAMPUS_STAFF)
                ) {
                    throw new HttpException(403, 'Service non compétent.');
                }
            }

            if ($res->end_time->lte($nowUtc)) {
                throw new HttpException(422, 'Demande expirée.');
            }

            if (! in_array($decision, ['APPROVE', 'REJECT'], true)) {
                throw new HttpException(422, 'Décision invalide.');
            }

            $cleanNote = trim($note);
            if ($decision === 'REJECT' && $cleanNote === '') {
                throw new HttpException(422, 'Motif de refus obligatoire.');
            }

            if ($decision === 'APPROVE') {
                $conflict = Reservation::query()
                    ->where('resource_id', $res->resource_id)
                    ->where('id', '!=', $res->id)
                    ->where('start_time', '<', $res->end_time)
                    ->where('end_time', '>', $res->start_time);
                $this->scopeActive($conflict, $nowUtc);

                $blocked = BlockedSlot::query()
                    ->where('resource_id', $res->resource_id)
                    ->where('start_time', '<', $res->end_time)
                    ->where('end_time', '>', $res->start_time)
                    ->exists();

                if ($conflict->exists() || $blocked) {
                    throw new HttpException(422, 'Le créneau n’est plus disponible.');
                }
            }

            $res->forceFill([
                'status' => $decision === 'APPROVE' ? ReservationStatus::CONFIRMED : ReservationStatus::REJECTED,
                'reviewed_by_id' => $actor->id,
                'reviewed_at' => $nowUtc,
                'updated_at' => $nowUtc,
                'admin_message' => $decision === 'APPROVE' && $cleanNote !== '' ? mb_substr($cleanNote, 0, 2000) : null,
                'key_pickup_instructions' => $kind === ResourceType::MUSIC && $decision === 'APPROVE' && $cleanNote !== '' ? mb_substr($cleanNote, 0, 2000) : null,
                'rejection_reason' => $decision === 'REJECT' ? mb_substr($cleanNote, 0, 2000) : null,
            ])->save();

            $event = $kind === ResourceType::MUSIC ? 'MUSIC_DECISION' : 'ROOM_DECISION';
            $this->notifier->notify(
                $res->user_id,
                $event,
                $res,
                $cleanNote !== '' ? $cleanNote : 'Décision enregistrée.',
            );

            if ($kind === ResourceType::ROOM && $decision === 'APPROVE') {
                $guards = User::query()
                    ->where('role', UserRole::SECURITY_GUARD->value)
                    ->whereNotNull('email_verified_at')
                    ->pluck('id');

                foreach ($guards as $guardId) {
                    $this->notifier->notify($guardId, 'SECURITY_APPROVED', $res, 'Accès à la salle autorisé.');
                }
            }

            return [
                'message' => 'Action enregistrée.',
                'reservation' => ApiSerializer::reservation($res->fresh()),
            ];
        });
    }

    /**
     * @return array{message: string, reservation: array<string, mixed>}
     */
    public function cancel(User $actor, int $reservationId): array
    {
        return $this->withLock(function () use ($actor, $reservationId) {
            $nowUtc = now('UTC');
            $res = Reservation::with(['resource', 'participants'])->lockForUpdate()->find($reservationId);
            if (! $res) {
                throw new HttpException(404, 'Réservation introuvable.');
            }

            $kind = $res->resource?->type;
            if ($res->user_id !== $actor->id && (! $kind || ! CampusPermissions::isManager($actor, $kind))) {
                throw new HttpException(403, 'Accès refusé.');
            }

            if (in_array($res->status, [ReservationStatus::COMPLETED, ReservationStatus::NO_SHOW], true)) {
                throw new HttpException(422, 'Réservation terminée.');
            }

            $wasCancelled = $res->status === ReservationStatus::CANCELLED;
            $res->forceFill([
                'status' => ReservationStatus::CANCELLED,
                'updated_at' => $nowUtc,
            ])->save();

            if (! $wasCancelled) {
                $targets = array_unique([
                    $res->user_id,
                    ...$res->participants->pluck('user_id')->all(),
                ]);
                foreach ($targets as $pid) {
                    $this->notifier->notify($pid, 'CANCELLED', $res, 'Réservation annulée. Votre quota est restitué.');
                }
            }

            return [
                'message' => 'Action enregistrée.',
                'reservation' => ApiSerializer::reservation($res->fresh()),
            ];
        });
    }

    /**
     * Handles respond (ACCEPT/DECLINE), join (open SPORT), and leave (open/invited).
     *
     * @return array{message: string, reservation: array<string, mixed>}
     */
    public function participate(User $actor, int $reservationId, string $action, string $decision = 'ACCEPT', ?string $token = null): array
    {
        return $this->withLock(function () use ($actor, $reservationId, $action, $decision, $token) {
            $nowUtc = now('UTC');

            if ($actor->role !== UserRole::STUDENT) {
                throw new HttpException(403, 'Participation réservée aux étudiants.');
            }

            $res = Reservation::with('resource')->lockForUpdate()->find($reservationId);
            if (! $res) {
                throw new HttpException(404, 'Réservation introuvable.');
            }

            $kind = $res->resource?->type;
            if (
                $res->start_time->lte($nowUtc)
                || in_array($res->status, [
                    ReservationStatus::CANCELLED,
                    ReservationStatus::REJECTED,
                    ReservationStatus::COMPLETED,
                    ReservationStatus::NO_SHOW,
                ], true)
            ) {
                throw new HttpException(422, 'Session non disponible.');
            }

            if ($res->user_id === $actor->id) {
                throw new HttpException(422, 'Le demandeur doit gérer sa réservation.');
            }

            $member = ReservationParticipant::query()
                ->where('reservation_id', $res->id)
                ->where('user_id', $actor->id)
                ->lockForUpdate()
                ->first();

            if ($action === 'join') {
                if ($kind !== ResourceType::SPORT || ($res->is_private ?? true) || $res->status !== ReservationStatus::CONFIRMED) {
                    throw new HttpException(422, 'Session privée ou non confirmée.');
                }
                if (! $member) {
                    $member = ReservationParticipant::create([
                        'reservation_id' => $res->id,
                        'user_id' => $actor->id,
                        'status' => 'PENDING',
                        'invited_at' => $nowUtc,
                        'expires_at' => $res->start_time,
                    ]);
                }
            } elseif (! $member) {
                throw new HttpException(404, 'Invitation introuvable.');
            }

            $finalDecision = $action === 'leave' ? 'DECLINE' : strtoupper($decision);
            if (! in_array($finalDecision, ['ACCEPT', 'DECLINE'], true)) {
                throw new HttpException(422, 'Réponse invalide.');
            }

            if ($action === 'respond' && $member->status === 'PENDING' && $member->expires_at->lte($nowUtc)) {
                throw new HttpException(422, 'Invitation expirée.');
            }

            if ($token !== null && $token !== '' && $member->status === 'PENDING') {
                if (! $member->confirmation_token_hash || ! hash_equals($member->confirmation_token_hash, hash('sha256', $token))) {
                    throw new HttpException(422, 'Lien invalide.');
                }
            }

            $siblings = ($kind === ResourceType::BOX && $res->batch_id !== null && $action === 'respond')
                ? Reservation::with('resource')
                    ->where('batch_id', $res->batch_id)
                    ->whereNotIn('status', [
                        ReservationStatus::CANCELLED->value,
                        ReservationStatus::REJECTED->value,
                        ReservationStatus::COMPLETED->value,
                        ReservationStatus::NO_SHOW->value,
                    ])
                    ->orderBy('id')
                    ->lockForUpdate()
                    ->get()
                : collect([$res]);

            if ($finalDecision === 'ACCEPT') {
                $slotsNeedingConfirmation = 0;
                foreach ($siblings as $sib) {
                    $sibMember = $sib->id === $res->id
                        ? $member
                        : ReservationParticipant::query()
                            ->where('reservation_id', $sib->id)
                            ->where('user_id', $actor->id)
                            ->lockForUpdate()
                            ->first();
                    if (! $sibMember || $sibMember->status === 'CONFIRMED') {
                        continue;
                    }
                    $confirmedCount = ReservationParticipant::query()
                        ->where('reservation_id', $sib->id)
                        ->where('status', 'CONFIRMED')
                        ->count();
                    if ($confirmedCount + 1 >= $sib->resource->capacity) {
                        throw new HttpException(422, 'Capacité atteinte.');
                    }
                    $slotsNeedingConfirmation++;
                }

                if ($kind === ResourceType::BOX && $slotsNeedingConfirmation > 0) {
                    $used = $this->quotas->usedHours($actor->id, ResourceType::BOX, $res->start_time);
                    $limit = $this->settings->float('biblio_weekly_limit_sessions', (float) config('campus.biblio_weekly_limit_sessions', 5));
                    if ($used + $slotsNeedingConfirmation > $limit + 1e-6) {
                        throw new HttpException(422, 'Quota hebdomadaire dépassé.');
                    }
                }
            }

            $confirmedStamp = $nowUtc->copy();
            if ($finalDecision === 'ACCEPT' && $kind === ResourceType::BOX) {
                [, , $isoWeek, $isoYear] = CampusTime::mondayBoundsUtc($res->start_time);
                $latestReset = QuotaReset::query()
                    ->where('user_id', $actor->id)
                    ->where('quota_type', QuotaType::BIBLIO_SESSIONS->value)
                    ->where('year', $isoYear)
                    ->where('week_number', $isoWeek)
                    ->max('reset_at');
                if ($latestReset) {
                    $resetUtc = CampusTime::parseIsoToUtc(
                        is_string($latestReset) ? str_replace(' ', 'T', $latestReset).'Z' : $latestReset->toIso8601String()
                    );
                    if ($confirmedStamp->lte($resetUtc)) {
                        $confirmedStamp = $resetUtc->copy()->addSecond();
                    }
                }
            }

            $newlyConfirmed = [];
            $newlyCancelled = [];

            foreach ($siblings as $sib) {
                $sibMember = $sib->id === $res->id
                    ? $member
                    : ReservationParticipant::query()
                        ->where('reservation_id', $sib->id)
                        ->where('user_id', $actor->id)
                        ->lockForUpdate()
                        ->first();
                if (! $sibMember) {
                    continue;
                }

                $sibMember->forceFill([
                    'status' => $finalDecision === 'ACCEPT' ? 'CONFIRMED' : 'DECLINED',
                    'confirmed_at' => $finalDecision === 'ACCEPT' ? ($sibMember->confirmed_at ?? $confirmedStamp) : $sibMember->confirmed_at,
                    'confirmation_token_hash' => null,
                ])->save();

                $nonDeclinedCount = ReservationParticipant::query()
                    ->where('reservation_id', $sib->id)
                    ->where('status', '!=', 'DECLINED')
                    ->count();

                $confirmedCount = ReservationParticipant::query()
                    ->where('reservation_id', $sib->id)
                    ->where('status', 'CONFIRMED')
                    ->count();

                $required = $sib->required_confirmations ?? ($kind === ResourceType::BOX ? 1 : 0);

                if ($finalDecision === 'DECLINE' && $nonDeclinedCount < $required) {
                    $sib->forceFill([
                        'status' => ReservationStatus::CANCELLED,
                        'updated_at' => $nowUtc,
                    ])->save();
                    $newlyCancelled[] = $sib;
                } elseif ($sib->status === ReservationStatus::PENDING_MEMBERS && $confirmedCount >= $required) {
                    $sib->forceFill([
                        'status' => ReservationStatus::CONFIRMED,
                        'updated_at' => $nowUtc,
                    ])->save();
                    $newlyConfirmed[] = $sib;
                }

                $sib->forceFill([
                    'participant_count' => 1 + $confirmedCount,
                ])->save();
            }

            if ($newlyCancelled !== []) {
                $firstCancelled = $newlyCancelled[0];
                $batchExtra = count($newlyCancelled) > 1 ? ['batchSlots' => $this->formatBatchSlots($newlyCancelled)] : [];
                $allTargets = array_unique([
                    $firstCancelled->user_id,
                    ...ReservationParticipant::where('reservation_id', $firstCancelled->id)->pluck('user_id')->all(),
                ]);
                foreach ($allTargets as $pid) {
                    $this->notifier->notify(
                        $pid,
                        'CANCELLED',
                        $firstCancelled,
                        'Réservation annulée après le retrait des participants requis. Quota restitué.',
                        $batchExtra,
                    );
                }
            } elseif ($newlyConfirmed !== []) {
                $firstConfirmed = $newlyConfirmed[0];
                $batchExtra = count($newlyConfirmed) > 1 ? ['batchSlots' => $this->formatBatchSlots($newlyConfirmed)] : [];
                $confirmedTargets = array_unique([
                    $firstConfirmed->user_id,
                    ...ReservationParticipant::where('reservation_id', $firstConfirmed->id)->where('status', 'CONFIRMED')->pluck('user_id')->all(),
                ]);
                foreach ($confirmedTargets as $pid) {
                    $this->notifier->notify(
                        $pid,
                        'CONFIRMED',
                        $firstConfirmed,
                        count($newlyConfirmed) > 1
                            ? count($newlyConfirmed).' créneaux BiblioBox confirmés.'
                            : 'Réservation confirmée par les participants.',
                        $batchExtra,
                    );
                }
            }

            return [
                'message' => 'Action enregistrée.',
                'reservation' => ApiSerializer::reservation($res->fresh()),
            ];
        });
    }

    /**
     * @return array{message: string}
     */
    public function resetQuota(User $actor, int $targetUserId, ResourceType $kind): array
    {
        return $this->withLock(function () use ($actor, $targetUserId, $kind) {
            if (! in_array($kind, [ResourceType::BOX, ResourceType::LAUNDRY], true) || ! CampusPermissions::isManager($actor, $kind)) {
                throw new HttpException(403, 'Accès refusé.');
            }

            $student = User::query()
                ->where('id', $targetUserId)
                ->where('role', UserRole::STUDENT->value)
                ->whereNotNull('email_verified_at')
                ->first();

            if (! $student) {
                throw new HttpException(404, 'Étudiant introuvable.');
            }

            $nowUtc = now('UTC');
            [, , $isoWeek, $isoYear] = CampusTime::mondayBoundsUtc($nowUtc);

            QuotaReset::create([
                'user_id' => $student->id,
                'quota_type' => $kind === ResourceType::BOX
                    ? QuotaType::BIBLIO_SESSIONS->value
                    : QuotaType::LAUNDRY_HOURS->value,
                'week_number' => $isoWeek,
                'year' => $isoYear,
                'reset_at' => $nowUtc,
                'reset_by_id' => $actor->id,
            ]);

            return ['message' => 'Quota de la semaine réinitialisé.'];
        });
    }
}
