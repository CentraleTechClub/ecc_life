<?php

namespace App\Http\Controllers\Api;

use App\Enums\ReservationStatus;
use App\Http\Controllers\Controller;
use App\Models\ReservationParticipant;
use App\Services\BookingEngineService;
use App\Services\CampusTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReservationController extends Controller
{
    public function cancel(Request $request, int $id, BookingEngineService $engine): JsonResponse
    {
        return response()->json($engine->cancel($request->user(), $id));
    }

    public function invitations(Request $request): JsonResponse
    {
        $nowUtc = now('UTC');
        $rows = ReservationParticipant::query()
            ->where('user_id', $request->user()->id)
            ->where('status', 'PENDING')
            ->where('expires_at', '>', $nowUtc)
            ->whereHas('reservation', function ($q) use ($nowUtc) {
                $q->where('start_time', '>', $nowUtc)
                    ->whereIn('status', [
                        ReservationStatus::PENDING_MEMBERS->value,
                        ReservationStatus::PENDING_CAMPUS->value,
                        ReservationStatus::PENDING_SCOLARITE->value,
                        ReservationStatus::CONFIRMED->value,
                    ]);
            })
            ->with(['reservation.resource'])
            ->orderBy('reservation_id')
            ->get();

        $grouped = [];
        foreach ($rows as $p) {
            $batchKey = $p->reservation->batch_id ? 'batch:'.$p->reservation->batch_id : 'single:'.$p->reservation_id;
            if (! isset($grouped[$batchKey])) {
                $grouped[$batchKey] = [
                    'reservationId' => $p->reservation_id,
                    'resourceName' => $p->reservation->resource?->name ?? 'Espace Campus',
                    'startTime' => CampusTime::toIsoZ($p->reservation->start_time),
                    'endTime' => CampusTime::toIsoZ($p->reservation->end_time),
                    'slotCount' => 1,
                ];
            } else {
                $grouped[$batchKey]['slotCount']++;
            }
        }

        return response()->json(array_values($grouped));
    }

    public function respond(Request $request, BookingEngineService $engine): JsonResponse
    {
        $reservationId = (int) $request->input('reservationId', 0);
        $decision = strtoupper((string) $request->input('decision', 'ACCEPT'));
        $token = $request->input('token');

        return response()->json(
            $engine->participate(
                actor: $request->user(),
                reservationId: $reservationId,
                action: 'respond',
                decision: $decision,
                token: is_string($token) ? $token : null,
            )
        );
    }
}
