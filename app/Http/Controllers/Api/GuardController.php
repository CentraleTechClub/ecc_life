<?php

namespace App\Http\Controllers\Api;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Services\CampusSettingsService;
use App\Services\CampusTime;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GuardController extends Controller
{
    public function approved(Request $request, CampusSettingsService $settings): JsonResponse
    {
        $rawDate = $request->query('date');
        $date = is_string($rawDate) && $rawDate !== '' ? $rawDate : now(CampusTime::tz())->format('Y-m-d');
        $rawCategory = $request->query('category');
        $category = strtoupper(is_string($rawCategory) && $rawCategory !== '' ? $rawCategory : 'ALL');
        $eveningOnly = filter_var($request->query('eveningOnly', false), FILTER_VALIDATE_BOOLEAN);

        CampusTime::dayBoundsUtc($date, false);
        $tz = CampusTime::tz();
        $nextDay = \Carbon\Carbon::createFromFormat('Y-m-d', $date, $tz)->addDay()->format('Y-m-d');
        $windowStart = CampusTime::campusDateTimeToUtc($date, $eveningOnly ? '18:00' : '00:00');
        $windowEnd = CampusTime::campusDateTimeToUtc($nextDay, $eveningOnly ? '02:00' : '00:00');

        $allowedTypes = [ResourceType::ROOM->value, ResourceType::SPORT->value, ResourceType::MUSIC->value];
        if ($category !== 'ALL' && in_array($category, $allowedTypes, true)) {
            $allowedTypes = [$category];
        } elseif ($category !== 'ALL') {
            return response()->json([]);
        }

        $musicManagerName = $settings->string('music_manager_name', 'Jovite Jean-Paul Gbatta');

        $rows = Reservation::query()
            ->whereHas('resource', fn ($q) => $q->whereIn('type', $allowedTypes))
            ->whereIn('status', [ReservationStatus::CONFIRMED->value, ReservationStatus::MEMBER_CONFIRMED->value])
            ->where('start_time', '<', $windowEnd)
            ->where('end_time', '>', $windowStart)
            ->with(['resource', 'user'])
            ->orderBy('start_time')
            ->get()
            ->map(function (Reservation $r) use ($tz, $musicManagerName) {
                $res = $r->resource;
                $owner = $r->user;
                $type = $res?->type->value ?? 'ROOM';

                $startClock = $r->start_time->copy()->setTimezone($tz)->format('H:i');
                $endClock = $r->end_time->copy()->setTimezone($tz)->format('H:i');
                $isEvening = $startClock >= '18:00' || $endClock <= '02:00';

                $defaultLocation = match ($type) {
                    'ROOM' => 'Bâtiment Principal',
                    'SPORT' => 'Complexe Sportif',
                    default => 'Foyer des Élèves',
                };

                $defaultInstructions = match ($type) {
                    'MUSIC' => 'Clé remise par '.$musicManagerName,
                    'ROOM' => 'Remise de la clé physique à la loge des gardes',
                    default => 'Accès libre au terrain',
                };

                $ownerName = $owner?->fullName() ?? 'Élève Ingénieur';

                return [
                    'id' => $r->id,
                    'roomName' => $res?->name ?? 'Espace #'.$r->resource_id,
                    'roomCode' => $res?->code ?? '',
                    'resourceType' => $type,
                    'roomLocation' => $res?->location ?: $defaultLocation,
                    'userName' => $ownerName,
                    'userEmail' => $owner?->email ?? '',
                    'responsiblePerson' => $ownerName,
                    'responsibleEmail' => $owner?->email ?? '',
                    'responsiblePhone' => $r->contact_phone ?: 'Non renseigné',
                    'roomNumber' => $owner?->room_number ?? '',
                    'startTime' => CampusTime::toIsoZ($r->start_time),
                    'endTime' => CampusTime::toIsoZ($r->end_time),
                    'participantCount' => $r->participant_count ?: 1,
                    'purpose' => $r->purpose ?: 'Activité campus autorisée',
                    'equipmentRequested' => is_array($r->equipments) ? implode(', ', $r->equipments) : ($r->equipment_requested ?? ''),
                    'instructions' => $r->key_pickup_instructions ?: ($r->admin_message ?: $defaultInstructions),
                    'keyRequired' => $type === 'ROOM',
                    'isEvening' => $isEvening,
                ];
            })
            ->values();

        return response()->json($rows);
    }
}
