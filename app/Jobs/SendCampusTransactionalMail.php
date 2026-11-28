<?php

namespace App\Jobs;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Mail\CampusTemplatedMail;
use App\Models\Reservation;
use App\Models\ReservationParticipant;
use App\Services\CampusSettingsService;
use App\Services\CampusTime;
use App\Services\QuotaCalculatorService;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Mail;

class SendCampusTransactionalMail implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 30;

    public function backoff(): array
    {
        return [30, 120, 300];
    }

    /**
     * @param  array<string, mixed>  $reservationSnapshot
     * @param  array<string, mixed>  $extra
     */
    public function __construct(
        public int $targetUserId,
        public string $recipientEmail,
        public string $recipientName,
        public string $eventKind,
        public string $message,
        public array $reservationSnapshot,
        public array $extra = [],
    ) {}

    public function handle(QuotaCalculatorService $quotas): void
    {
        $reservationId = (int) ($this->reservationSnapshot['id'] ?? 0);

        // Skip stale or superseded invitations right before calling SMTP.
        if ($this->eventKind === 'INVITATION' && $reservationId > 0) {
            $token = (string) ($this->extra['token'] ?? '');
            $participant = ReservationParticipant::query()
                ->where('reservation_id', $reservationId)
                ->where('user_id', $this->targetUserId)
                ->first();

            $reservation = Reservation::find($reservationId);
            $validStatuses = [
                ReservationStatus::PENDING_MEMBERS->value,
                ReservationStatus::PENDING_CAMPUS->value,
                ReservationStatus::PENDING_SCOLARITE->value,
                ReservationStatus::CONFIRMED->value,
            ];

            if (
                ! $participant
                || ! $reservation
                || $participant->status !== 'PENDING'
                || $participant->expires_at->lte(now('UTC'))
                || ! in_array($reservation->status->value, $validStatuses, true)
                || $token === ''
                || ! $participant->confirmation_token_hash
                || ! hash_equals($participant->confirmation_token_hash, hash('sha256', $token))
            ) {
                return;
            }
        }

        $tz = CampusTime::tz();
        $start = CampusTime::parseIsoToUtc((string) $this->reservationSnapshot['startTime'])->setTimezone($tz);
        $end = CampusTime::parseIsoToUtc((string) $this->reservationSnapshot['endTime'])->setTimezone($tz);

        $dateStr = $start->locale('fr')->isoFormat('dddd D MMMM YYYY');
        $timeStr = $start->format('H:i').' – '.$end->format('H:i');

        $resourceType = (string) ($this->reservationSnapshot['resourceType'] ?? 'ROOM');
        $resourceName = (string) ($this->reservationSnapshot['resourceName'] ?? 'Espace');
        $status = (string) ($this->reservationSnapshot['status'] ?? '');
        $appUrl = rtrim((string) config('app.url'), '/');

        $remainingQuotaHours = null;
        $settings = new CampusSettingsService;
        if ($resourceType === ResourceType::BOX->value) {
            $used = $quotas->usedHours($this->targetUserId, ResourceType::BOX, $start->copy()->utc());
            $limit = $settings->float('biblio_weekly_limit_sessions', (float) config('campus.biblio_weekly_limit_sessions', 5));
            $remainingQuotaHours = max(0.0, $limit - $used);
        }

        [$view, $subject, $data] = $this->resolveTemplate(
            $resourceType,
            $resourceName,
            $status,
            $dateStr,
            $timeStr,
            $appUrl,
            $remainingQuotaHours,
            $settings,
        );

        Mail::send(new CampusTemplatedMail(
            intendedRecipient: $this->recipientEmail,
            baseSubject: $subject,
            templateView: $view,
            templateData: $data,
            customMessageId: 'ecc-res-'.$reservationId.'-'.$this->targetUserId.'-'.strtolower($this->eventKind).'@centrale-casablanca.ma',
        ));
    }

    /**
     * @return array{0: string, 1: string, 2: array<string, mixed>}
     */
    private function resolveTemplate(
        string $resourceType,
        string $resourceName,
        string $status,
        string $dateStr,
        string $timeStr,
        string $appUrl,
        ?float $remainingQuotaHours,
        CampusSettingsService $settings,
    ): array {
        $r = $this->reservationSnapshot;
        $baseData = [
            'recipientName' => $this->recipientName,
            'recipientEmail' => $this->recipientEmail,
            'resourceName' => $resourceName,
            'resourceType' => $resourceType,
            'dateStr' => $dateStr,
            'timeStr' => $timeStr,
            'purpose' => (string) ($r['purpose'] ?? ''),
            'requesterName' => (string) ($r['requesterName'] ?? ''),
            'requesterEmail' => (string) ($r['requesterEmail'] ?? ''),
            'contactPhone' => (string) ($r['contactPhone'] ?? ''),
            'reviewerName' => (string) ($r['reviewerName'] ?? 'Administration ECC'),
            'coParticipants' => $r['coParticipants'] ?? [],
            'messageText' => $this->message,
            'appUrl' => $appUrl,
        ];

        if ($this->eventKind === 'INVITATION') {
            $token = rawurlencode((string) ($this->extra['token'] ?? ''));
            $batchSlots = is_array($this->extra['batchSlots'] ?? null) ? $this->extra['batchSlots'] : [];
            $actionPath = $resourceType === 'BOX' ? '/confirm-biblio' : '/confirm-sport';
            $confirmUrl = $appUrl.$actionPath.'?reservationId='.$r['id'].'&token='.$token;
            $slotCount = count($batchSlots);

            return [
                'emails.invitation',
                $slotCount > 1
                    ? "Invitation à confirmer — {$slotCount} créneaux BiblioBox ({$dateStr})"
                    : "Invitation à confirmer — {$resourceName} ({$dateStr})",
                [
                    ...$baseData,
                    'confirmUrl' => $confirmUrl,
                    'batchSlots' => $batchSlots,
                ],
            ];
        }

        if ($this->eventKind === 'MUSIC_PENDING') {
            return [
                'emails.music-pending-jovite',
                "Nouvelle demande Salle de Musique — {$r['requesterName']} ({$dateStr})",
                [
                    ...$baseData,
                    'activityType' => (string) ($r['activityType'] ?? 'Répétition'),
                    'equipments' => $r['equipments'] ?? [],
                    'reviewUrl' => $appUrl.'/music-approvals',
                ],
            ];
        }

        if ($this->eventKind === 'MUSIC_DECISION') {
            $approved = $status === ReservationStatus::CONFIRMED->value;

            return [
                'emails.music-decision',
                $approved
                    ? "Salle de Musique approuvée ({$dateStr})"
                    : "Demande Salle de Musique refusée ({$dateStr})",
                [
                    ...$baseData,
                    'approved' => $approved,
                    'noteOrReason' => (string) ($approved ? ($r['keyPickupInstructions'] ?? $r['adminMessage'] ?? '') : ($r['rejectionReason'] ?? '')),
                    'musicManagerName' => $settings->string('music_manager_name', 'Jovite Jean-Paul Gbatta'),
                    'musicWhatsappPhone' => $settings->string('music_whatsapp_phone', ''),
                ],
            ];
        }

        if ($this->eventKind === 'ROOM_DECISION') {
            $approved = $status === ReservationStatus::CONFIRMED->value;

            return [
                'emails.room-decision',
                $approved
                    ? "Salle confirmée — {$resourceName} ({$dateStr})"
                    : "Demande de salle refusée — {$resourceName} ({$dateStr})",
                [
                    ...$baseData,
                    'approved' => $approved,
                    'reviewerNotes' => (string) ($approved ? ($r['adminMessage'] ?? '') : ($r['rejectionReason'] ?? '')),
                ],
            ];
        }

        if ($this->eventKind === 'SECURITY_APPROVED') {
            return [
                'emails.security-approved',
                "Accès salle autorisé — {$resourceName} ({$dateStr})",
                [
                    ...$baseData,
                    'guardsUrl' => $appUrl.'/guards',
                ],
            ];
        }

        if ($this->eventKind === 'DISPLACED') {
            return [
                'emails.displaced-booking',
                "Créneau réquisitionné — {$resourceName} ({$dateStr})",
                [
                    ...$baseData,
                    'priorityAuthority' => (string) ($r['rejectionReason'] ?? 'Administration ECC'),
                ],
            ];
        }

        if ($this->eventKind === 'CONFIRMED' && $resourceType === 'BOX') {
            $batchSlots = is_array($this->extra['batchSlots'] ?? null) ? $this->extra['batchSlots'] : [];
            $slotCount = count($batchSlots);

            return [
                'emails.biblio-confirmed',
                $slotCount > 1
                    ? "Confirmation de réservation — {$slotCount} créneaux BiblioBox ({$dateStr})"
                    : "Confirmation de réservation — {$resourceName} ({$dateStr})",
                [
                    ...$baseData,
                    'remainingQuotaHours' => $remainingQuotaHours ?? 0,
                    'biblioUrl' => $appUrl.'/biblio',
                    'batchSlots' => $batchSlots,
                ],
            ];
        }

        return [
            'emails.generic-reservation',
            "[ECC Campus] Réservation — {$resourceName}",
            $baseData,
        ];
    }
}
