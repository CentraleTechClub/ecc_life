<?php

namespace App\Http\Controllers\Api;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Models\Resource;
use App\Services\ApiSerializer;
use App\Services\BookingEngineService;
use App\Services\CampusPermissions;
use App\Services\CampusTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BiblioController extends Controller
{
    public function boxes(): JsonResponse
    {
        $boxes = Resource::query()
            ->where('type', ResourceType::BOX->value)
            ->orderBy('id')
            ->get()
            ->map(fn (Resource $r) => ApiSerializer::resource($r))
            ->values();

        return response()->json($boxes);
    }

    public function schedule(Request $request, BookingEngineService $engine): JsonResponse
    {
        $date = (string) ($request->query('date') ?: now(CampusTime::tz())->format('Y-m-d'));
        [$startUtc, $endUtc] = CampusTime::dayBoundsUtc($date, true);
        $actor = $request->user();

        $boxes = Resource::query()
            ->where('type', ResourceType::BOX->value)
            ->orderBy('id')
            ->get();

        $reservations = Reservation::query()
            ->whereIn('resource_id', $boxes->pluck('id'))
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc)
            ->whereIn('status', [
                ReservationStatus::CONFIRMED->value,
                ReservationStatus::PENDING_MEMBERS->value,
            ])
            ->tap(fn ($q) => $engine->scopeActive($q))
            ->with(['resource', 'user', 'participants.user'])
            ->get();

        $serializedAll = [];
        $boxesWithReservations = $boxes->map(function (Resource $box) use ($reservations, $actor, &$serializedAll) {
            $boxRows = $reservations->where('resource_id', $box->id)->map(function (Reservation $r) use ($actor) {
                $canSeeDetails = CampusPermissions::canReadReservation($actor, $r);
                $row = ApiSerializer::reservation($r);

                if (! $canSeeDetails) {
                    $row['userId'] = null;
                    $row['purpose'] = 'Créneau occupé';
                    $row['creatorName'] = $r->user?->fullName() ?? 'Étudiant';
                    $row['participants'] = [];

                    return $row;
                }

                $creatorName = $r->user?->fullName() ?? 'Étudiant';
                $row['creatorName'] = $creatorName;
                $row['participants'] = [
                    ['id' => $r->user_id, 'name' => $creatorName, 'status' => 'CONFIRMED'],
                    ...$r->participants
                        ->where('status', '!=', 'DECLINED')
                        ->map(fn ($p) => [
                            'id' => $p->user_id,
                            'name' => $p->user?->fullName() ?? 'Participant',
                            'status' => $p->status,
                        ])
                        ->values()
                        ->all(),
                ];

                return $row;
            })->values()->all();

            foreach ($boxRows as $item) {
                $serializedAll[] = $item;
            }

            return [
                'box' => ApiSerializer::resource($box),
                'reservations' => $boxRows,
            ];
        })->values();

        return response()->json([
            'date' => $date,
            'boxes' => $boxesWithReservations,
            'reservations' => $serializedAll,
        ]);
    }

    public function reserve(Request $request, BookingEngineService $engine): JsonResponse
    {
        $slots = $request->input('slots');
        $date = (string) $request->input('date', '');

        if (is_array($slots) && $slots !== []) {
            $normalizedSlots = array_map(function ($slot) use ($date) {
                $slotDate = (string) ($slot['date'] ?? $date);
                $startTime = (string) ($slot['startTime'] ?? '');
                $endTime = (string) ($slot['endTime'] ?? '');

                if ($slotDate !== '' && $startTime !== '' && ! str_contains($startTime, 'T')) {
                    $startTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($slotDate, $startTime));
                }
                if ($slotDate !== '' && $endTime !== '' && ! str_contains($endTime, 'T')) {
                    $endTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($slotDate, $endTime));
                }

                return [
                    'boxId' => $slot['boxId'] ?? $slot['resourceId'] ?? 0,
                    'startTime' => $startTime,
                    'endTime' => $endTime,
                ];
            }, $slots);

            $result = $engine->reserveBiblioBatch(
                actor: $request->user(),
                slots: $normalizedSlots,
                purpose: $request->input('purpose'),
                participantIds: (array) $request->input('participantIds', []),
            );

            return response()->json($result, 201);
        }

        $startTime = (string) $request->input('startTime', '');
        $endTime = (string) $request->input('endTime', '');

        if ($date !== '' && $startTime !== '' && ! str_contains($startTime, 'T')) {
            $startTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($date, $startTime));
        }
        if ($date !== '' && $endTime !== '' && ! str_contains($endTime, 'T')) {
            $endTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($date, $endTime));
        }

        $result = $engine->createOrUpdate($request->user(), [
            'resourceId' => (int) ($request->input('resourceId') ?? $request->input('boxId')),
            'startTime' => $startTime,
            'endTime' => $endTime,
            'purpose' => $request->input('purpose'),
            'participantIds' => $request->input('participantIds', []),
        ]);

        return response()->json($result, 201);
    }

    public function bulkReserve(Request $request, BookingEngineService $engine): JsonResponse
    {
        $result = $engine->bulkReserveBoxes(
            actor: $request->user(),
            date: (string) $request->input('date', ''),
            boxCount: (int) $request->input('boxCount', 0),
            period: (string) $request->input('period', ''),
            purpose: (string) $request->input('purpose', 'Réservation administrative groupée'),
        );

        return response()->json($result, 201);
    }

    public function cancel(Request $request, BookingEngineService $engine, ?int $id = null): JsonResponse
    {
        $reservationId = $id ?? (int) $request->input('reservationId');

        return response()->json($engine->cancel($request->user(), $reservationId));
    }

    public function resetQuota(Request $request, BookingEngineService $engine, ?int $id = null): JsonResponse
    {
        $targetUserId = $id ?? (int) $request->input('userId');

        return response()->json($engine->resetQuota($request->user(), $targetUserId, ResourceType::BOX));
    }
}
