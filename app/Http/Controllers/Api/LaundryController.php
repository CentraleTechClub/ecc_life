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
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LaundryController extends Controller
{
    public function schedule(Request $request, BookingEngineService $engine): JsonResponse
    {
        $rawGroupParam = $request->query('group');
        $rawGroup = strtoupper(is_string($rawGroupParam) && $rawGroupParam !== '' ? $rawGroupParam : 'OM');
        $siteCode = (str_contains($rawGroup, 'PENT') || $rawGroup === 'PE') ? 'PE' : 'OM';
        $rawDate = $request->query('date');
        $date = is_string($rawDate) && $rawDate !== '' ? $rawDate : now(CampusTime::tz())->format('Y-m-d');

        [$startUtc, $endUtc] = CampusTime::dayBoundsUtc($date, false);
        $actor = $request->user();

        $machines = Resource::query()
            ->where('type', ResourceType::LAUNDRY->value)
            ->orderBy('id')
            ->get()
            ->filter(fn (Resource $m) => str_contains(strtoupper($m->code), $siteCode))
            ->values();

        $reservations = Reservation::query()
            ->whereIn('resource_id', $machines->pluck('id'))
            ->where('start_time', '<', $endUtc)
            ->where('end_time', '>', $startUtc)
            ->where('status', ReservationStatus::CONFIRMED->value)
            ->tap(fn ($q) => $engine->scopeActive($q))
            ->with(['resource', 'participants'])
            ->get();

        $nowUtc = now('UTC');
        $todayCampus = now(CampusTime::tz())->format('Y-m-d');
        $nextDay = Carbon::createFromFormat('Y-m-d', $date, CampusTime::tz())->addDay()->format('Y-m-d');

        $serializedReservations = $reservations->map(function (Reservation $r) use ($actor) {
            $row = ApiSerializer::reservation($r);
            if (! CampusPermissions::canReadReservation($actor, $r)) {
                $row['userId'] = null;
                $row['purpose'] = 'Créneau occupé';
            }

            return $row;
        })->values();

        $machinesWithSchedule = $machines->map(function (Resource $machine) use ($reservations, $date, $nextDay, $nowUtc, $todayCampus, $actor) {
            $machineRes = $reservations->where('resource_id', $machine->id);
            $slots = [];

            for ($h = 7; $h < 24; $h++) {
                $startClock = str_pad((string) $h, 2, '0', STR_PAD_LEFT).':00';
                $endClock = $h + 1 === 24 ? '00:00' : str_pad((string) ($h + 1), 2, '0', STR_PAD_LEFT).':00';
                $endDate = $h + 1 === 24 ? $nextDay : $date;

                $slotStart = CampusTime::campusDateTimeToUtc($date, $startClock);
                $slotEnd = CampusTime::campusDateTimeToUtc($endDate, $endClock);

                $booking = $machineRes->first(
                    fn (Reservation $r) => $r->start_time->lt($slotEnd) && $r->end_time->gt($slotStart)
                );

                $isPast = $slotStart->lt($nowUtc) && $date <= $todayCampus;

                $bookingPayload = null;
                if ($booking) {
                    $bookingPayload = ApiSerializer::reservation($booking);
                    if (! CampusPermissions::canReadReservation($actor, $booking)) {
                        $bookingPayload['userId'] = null;
                        $bookingPayload['purpose'] = 'Créneau occupé';
                    }
                }

                $slots[] = [
                    'hour' => $startClock.' - '.str_pad((string) ($h + 1), 2, '0', STR_PAD_LEFT).':00',
                    'startTime' => CampusTime::toIsoZ($slotStart),
                    'endTime' => CampusTime::toIsoZ($slotEnd),
                    'isAvailable' => $booking === null && ! $isPast && $machine->status === 'AVAILABLE',
                    'isPast' => $isPast,
                    'booking' => $bookingPayload,
                ];
            }

            return [
                'machine' => ApiSerializer::resource($machine),
                'slots' => $slots,
            ];
        })->values();

        return response()->json([
            'date' => $date,
            'group' => $siteCode,
            'machines' => $machinesWithSchedule,
            'reservations' => $serializedReservations,
        ]);
    }

    public function reserve(Request $request, BookingEngineService $engine): JsonResponse
    {
        $startTime = (string) $request->input('startTime', '');
        $endTime = (string) $request->input('endTime', '');
        $date = (string) $request->input('date', '');

        if ($startTime === '' && $request->filled('timeSlot') && $date !== '') {
            $parts = array_map('trim', explode('-', (string) $request->input('timeSlot')));
            if (count($parts) === 2) {
                CampusTime::dayBoundsUtc($date, false);
                $nextDay = Carbon::createFromFormat('Y-m-d', $date, CampusTime::tz())->addDay()->format('Y-m-d');
                $endDate = $parts[1] === '24:00' ? $nextDay : $date;
                $endClock = $parts[1] === '24:00' ? '00:00' : $parts[1];
                $startTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($date, $parts[0]));
                $endTime = CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($endDate, $endClock));
            }
        }

        $result = $engine->createOrUpdate($request->user(), [
            'resourceId' => (int) ($request->input('machineId') ?? $request->input('resourceId')),
            'startTime' => $startTime,
            'endTime' => $endTime,
            'purpose' => $request->input('purpose', 'Créneau Laverie'),
            'participantIds' => [],
        ]);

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

        return response()->json($engine->resetQuota($request->user(), $targetUserId, ResourceType::LAUNDRY));
    }
}
