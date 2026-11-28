<?php

namespace App\Http\Controllers\Api;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\BlockedSlot;
use App\Models\Reservation;
use App\Models\Resource;
use App\Services\ApiSerializer;
use App\Services\BookingEngineService;
use App\Services\CampusPermissions;
use App\Services\CampusTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoomController extends Controller
{
    public function index(): JsonResponse
    {
        $rooms = Resource::query()
            ->where('type', ResourceType::ROOM->value)
            ->orderBy('id')
            ->get()
            ->map(fn (Resource $r) => ApiSerializer::resource($r))
            ->values();

        return response()->json($rooms);
    }

    public function schedule(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        $room = Resource::where('id', $id)->where('type', ResourceType::ROOM->value)->first();
        if (! $room) {
            return response()->json(['message' => 'Salle introuvable.'], 404);
        }

        $date = (string) ($request->query('date') ?: now(CampusTime::tz())->format('Y-m-d'));
        [$startUtc, $endUtc] = CampusTime::dayBoundsUtc($date, false);
        $actor = $request->user();

        $reservations = Reservation::query()
            ->where('resource_id', $room->id)
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc)
            ->whereIn('status', [
                ReservationStatus::PENDING_SCOLARITE->value,
                ReservationStatus::PENDING_CAMPUS->value,
                ReservationStatus::CONFIRMED->value,
            ])
            ->tap(fn ($q) => $engine->scopeActive($q))
            ->with(['resource', 'user', 'participants'])
            ->get()
            ->map(function (Reservation $r) use ($actor) {
                $item = ApiSerializer::reservation($r);
                if (CampusPermissions::canReadReservation($actor, $r)) {
                    $item['requesterName'] = $r->user?->fullName() ?? 'Étudiant';
                } else {
                    $item['userId'] = null;
                    $item['purpose'] = 'Créneau occupé';
                    $item['contactPhone'] = null;
                    $item['organization'] = null;
                    $item['requesterName'] = null;
                }

                return $item;
            })
            ->values();

        $blocked = BlockedSlot::query()
            ->where('resource_id', $room->id)
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc)
            ->get()
            ->map(fn (BlockedSlot $b) => ApiSerializer::blockedSlot($b))
            ->values();

        return response()->json([
            'room' => ApiSerializer::resource($room),
            'date' => $date,
            'reservations' => $reservations,
            'blockedSlots' => $blocked,
        ]);
    }

    public function myRequests(Request $request): JsonResponse
    {
        $requests = Reservation::query()
            ->where('user_id', $request->user()->id)
            ->whereHas('resource', fn ($q) => $q->where('type', ResourceType::ROOM->value))
            ->with(['resource', 'participants'])
            ->orderByDesc('created_at')
            ->get()
            ->map(function (Reservation $r) {
                $row = ApiSerializer::reservation($r);
                $row['roomName'] = $r->resource?->name ?? 'Salle #'.$r->resource_id;

                return $row;
            })
            ->values();

        return response()->json($requests);
    }

    public function store(Request $request, BookingEngineService $engine): JsonResponse
    {
        $payload = $this->normalizeRoomPayload($request);
        $result = $engine->createOrUpdate($request->user(), $payload);

        return response()->json($result, 201);
    }

    public function update(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        $payload = $this->normalizeRoomPayload($request);
        $result = $engine->createOrUpdate($request->user(), $payload, $id);

        return response()->json($result);
    }

    public function pending(Request $request): JsonResponse
    {
        $actor = $request->user();
        $allowedStatuses = match ($actor->role) {
            UserRole::SCOLARITE_STAFF => [ReservationStatus::PENDING_SCOLARITE->value],
            UserRole::CAMPUS_STAFF => [ReservationStatus::PENDING_CAMPUS->value],
            default => [ReservationStatus::PENDING_SCOLARITE->value, ReservationStatus::PENDING_CAMPUS->value],
        };

        $pending = Reservation::query()
            ->whereHas('resource', fn ($q) => $q->where('type', ResourceType::ROOM->value))
            ->whereIn('status', $allowedStatuses)
            ->with(['resource', 'user', 'participants'])
            ->orderBy('start_time')
            ->get()
            ->map(function (Reservation $r) {
                $row = ApiSerializer::reservation($r);
                $userName = $r->user?->fullName() ?? 'Étudiant';
                $userEmail = $r->user?->email ?? '';
                $row['roomName'] = $r->resource?->name ?? 'Salle #'.$r->resource_id;
                $row['roomCode'] = $r->resource?->code ?? '';
                $row['userName'] = $userName;
                $row['userEmail'] = $userEmail;
                $row['resource'] = $r->resource ? ApiSerializer::resource($r->resource) : [
                    'id' => $r->resource_id,
                    'name' => $row['roomName'],
                    'code' => '',
                    'location' => '',
                ];
                $row['requester'] = [
                    'id' => $r->user_id,
                    'name' => $userName,
                    'email' => $userEmail,
                    'roomNumber' => $r->user?->room_number ?? '',
                ];

                return $row;
            })
            ->values();

        return response()->json($pending);
    }

    public function review(Request $request, BookingEngineService $engine, ?int $id = null): JsonResponse
    {
        $reservationId = $id ?? (int) $request->input('reservationId');
        $rawAction = strtoupper((string) $request->input('action', ''));

        $decision = match ($rawAction) {
            'APPROVE', 'APPROVE_WITH_MSG' => 'APPROVE',
            'REJECT', 'REJECT_WITH_MSG' => 'REJECT',
            default => '',
        };

        $note = (string) ($request->input('note') ?? $request->input('rejectionReason') ?? $request->input('adminMessage') ?? '');

        return response()->json($engine->review($request->user(), $reservationId, $decision, $note));
    }

    /**
     * @return array<string, mixed>
     */
    private function normalizeRoomPayload(Request $request): array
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

        return [
            'resourceId' => $request->input('resourceId'),
            'startTime' => $startTime,
            'endTime' => $endTime,
            'purpose' => $request->input('purpose'),
            'organization' => $request->input('organization'),
            'participantCount' => $request->input('participantCount', 1),
            'equipmentRequested' => $request->input('equipmentRequested', $request->input('equipment')),
            'contactPhone' => $request->input('contactPhone'),
            'participantIds' => [],
        ];
    }
}
