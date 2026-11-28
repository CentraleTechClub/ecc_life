<?php

namespace App\Http\Controllers\Api;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Models\Resource;
use App\Models\User;
use App\Services\ApiSerializer;
use App\Services\BookingEngineService;
use App\Services\CampusPermissions;
use App\Services\CampusTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SportsController extends Controller
{
    public function facilities(): JsonResponse
    {
        $facilities = Resource::query()
            ->whereIn('type', [ResourceType::SPORT->value, ResourceType::MUSIC->value])
            ->orderBy('id')
            ->get()
            ->map(fn (Resource $r) => ApiSerializer::resource($r))
            ->values();

        return response()->json($facilities);
    }

    public function schedule(Request $request, BookingEngineService $engine, ?int $id = null): JsonResponse
    {
        $facilityId = $id ?? (int) $request->query('resourceId', 0);
        $facility = Resource::query()
            ->where('id', $facilityId)
            ->whereIn('type', [ResourceType::SPORT->value, ResourceType::MUSIC->value])
            ->first();

        if (! $facility) {
            return response()->json(['message' => 'Installation introuvable.'], 404);
        }

        $rawDate = $request->query('date');
        $date = is_string($rawDate) && $rawDate !== '' ? $rawDate : now(CampusTime::tz())->format('Y-m-d');
        [$startUtc, $endUtc] = CampusTime::dayBoundsUtc($date, false);
        $actor = $request->user();

        $reservations = Reservation::query()
            ->where('resource_id', $facility->id)
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc)
            ->whereIn('status', [
                ReservationStatus::CONFIRMED->value,
                ReservationStatus::PENDING_CAMPUS->value,
                ReservationStatus::PENDING_MEMBERS->value,
            ])
            ->tap(fn ($q) => $engine->scopeActive($q))
            ->with(['resource', 'user', 'participants.user'])
            ->orderBy('start_time')
            ->get();

        $sessions = $reservations->map(function (Reservation $r) use ($facility, $actor) {
            $isOpen = $facility->type === ResourceType::SPORT && ! ($r->is_private ?? true);
            $canSee = $isOpen || CampusPermissions::canReadReservation($actor, $r);

            $orgName = $canSee ? ($r->user?->fullName() ?? 'Étudiant') : 'Réservé';
            $participantList = $canSee ? [
                ['id' => $r->user_id, 'name' => $orgName],
                ...$r->participants
                    ->where('status', '!=', 'DECLINED')
                    ->filter(fn ($p) => $p->user_id !== $r->user_id)
                    ->map(fn ($p) => [
                        'id' => $p->user_id,
                        'name' => $p->user?->fullName() ?? 'Participant',
                    ])
                    ->values()
                    ->all(),
            ] : [];

            return [
                'id' => $r->id,
                'facilityId' => $r->resource_id,
                'title' => $canSee
                    ? ($r->purpose ?: ($facility->type === ResourceType::MUSIC ? 'Session Musique' : 'Session Sportive'))
                    : 'Créneau occupé',
                'startTime' => CampusTime::toIsoZ($r->start_time),
                'endTime' => CampusTime::toIsoZ($r->end_time),
                'isOpenSession' => $isOpen,
                'status' => $r->status->value,
                'organizerId' => $canSee ? $r->user_id : null,
                'organizerName' => $orgName,
                'currentParticipantsCount' => $r->participant_count ?: count($participantList),
                'participants' => $participantList,
                'contactPhone' => $canSee ? $r->contact_phone : null,
                'activityType' => $canSee ? ($r->activity_type ?: ($facility->type === ResourceType::MUSIC ? 'Répétition Musique' : 'Pratique libre')) : null,
                'equipments' => $canSee ? $r->equipments : null,
            ];
        })->values();

        $redactedReservations = $reservations->map(function (Reservation $r) use ($facility, $actor) {
            $row = ApiSerializer::reservation($r);
            $isOpen = $facility->type === ResourceType::SPORT && ! ($r->is_private ?? true);
            $canSee = $isOpen || CampusPermissions::canReadReservation($actor, $r);

            if (! $canSee) {
                $row['userId'] = null;
                $row['purpose'] = 'Créneau occupé';
                $row['organization'] = null;
                $row['contactPhone'] = null;
                $row['activityType'] = null;
                $row['equipments'] = null;
                $row['equipmentRequested'] = null;
            }

            return $row;
        })->values();

        return response()->json([
            'date' => $date,
            'facility' => ApiSerializer::resource($facility),
            'sessions' => $sessions,
            'reservations' => $redactedReservations,
        ]);
    }

    public function store(Request $request, BookingEngineService $engine): JsonResponse
    {
        $startTime = (string) $request->input('startTime', '');
        $endTime = (string) $request->input('endTime', '');
        $date = (string) $request->input('date', '');

        if ($date !== '' && $startTime !== '' && ! str_contains($startTime, 'T')) {
            $rawStartClock = $startTime;
            $startTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($date, $rawStartClock));
            if ($endTime !== '' && ! str_contains($endTime, 'T')) {
                $endDate = ($endTime === '00:00' && $rawStartClock !== '00:00')
                    ? \Carbon\Carbon::createFromFormat('Y-m-d', $date, CampusTime::tz())->addDay()->format('Y-m-d')
                    : $date;
                $endTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($endDate, $endTime));
            }
        } elseif ($date !== '' && $endTime !== '' && ! str_contains($endTime, 'T')) {
            $endTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($date, $endTime));
        }

        $result = $engine->createOrUpdate($request->user(), [
            'resourceId' => (int) ($request->input('facilityId') ?? $request->input('resourceId')),
            'startTime' => $startTime,
            'endTime' => $endTime,
            'purpose' => $request->input('title') ?? $request->input('purpose'),
            'isOpenSession' => $request->input('isOpenSession', false),
            'participantIds' => $request->input('participantIds', []),
            'contactPhone' => $request->input('contactPhone'),
            'activityType' => $request->input('activityType'),
            'equipments' => $request->input('equipments'),
        ]);

        return response()->json($result, 201);
    }

    public function join(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        return response()->json($engine->participate($request->user(), $id, 'join', 'ACCEPT'));
    }

    public function leave(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        return response()->json($engine->participate($request->user(), $id, 'leave', 'DECLINE'));
    }

    public function musicPending(): JsonResponse
    {
        $pending = Reservation::query()
            ->whereHas('resource', fn ($q) => $q->where('type', ResourceType::MUSIC->value))
            ->where('status', ReservationStatus::PENDING_CAMPUS->value)
            ->with(['resource', 'user', 'participants.user'])
            ->orderBy('start_time')
            ->get()
            ->map(fn (Reservation $r) => $this->formatMusicRow($r))
            ->values();

        return response()->json($pending);
    }

    public function musicHistory(): JsonResponse
    {
        $history = Reservation::query()
            ->whereHas('resource', fn ($q) => $q->where('type', ResourceType::MUSIC->value))
            ->whereIn('status', [ReservationStatus::CONFIRMED->value, ReservationStatus::REJECTED->value])
            ->with(['resource', 'user', 'participants.user'])
            ->orderByDesc('updated_at')
            ->get()
            ->map(fn (Reservation $r) => $this->formatMusicRow($r))
            ->values();

        return response()->json($history);
    }

    public function musicApprove(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        $note = (string) ($request->input('note') ?? '');

        return response()->json($engine->review($request->user(), $id, 'APPROVE', $note));
    }

    public function musicReject(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        $reason = (string) ($request->input('reason') ?? $request->input('note') ?? '');

        return response()->json($engine->review($request->user(), $id, 'REJECT', $reason));
    }

    /**
     * @return array<string, mixed>
     */
    private function formatMusicRow(Reservation $r): array
    {
        $owner = $r->user;
        $creator = [
            'id' => $owner?->id ?? $r->user_id,
            'name' => $owner?->fullName() ?? 'Élève Ingénieur',
            'email' => $owner?->email ?? '',
            'roomNumber' => $owner?->room_number ?? '',
            'studentId' => $owner?->student_id ?? '',
        ];

        $participants = $r->participants->map(fn ($p) => [
            'id' => $p->id,
            'name' => $p->user?->fullName() ?? 'Participant',
            'email' => $p->user?->email ?? '',
        ])->values()->all();

        return [
            ...ApiSerializer::reservation($r),
            'title' => $r->purpose ?: 'Session Musique',
            'creator' => $creator,
            'userName' => $creator['name'],
            'userEmail' => $creator['email'],
            'creatorName' => $creator['name'],
            'creatorEmail' => $creator['email'],
            'participants' => $participants,
        ];
    }
}
