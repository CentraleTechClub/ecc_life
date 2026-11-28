<?php

namespace App\Services;

use App\Enums\ReservationStatus;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use InvalidArgumentException;

class CampusTime
{
    public static function tz(): string
    {
        if (function_exists('app') && app()->bound('config')) {
            return (string) config('campus.timezone', 'Africa/Casablanca');
        }

        return 'Africa/Casablanca';
    }

    public static function parseIsoToUtc(string $value): Carbon
    {
        if (! preg_match('/(?:Z|[+-]\d{2}:\d{2})$/', $value)) {
            throw new InvalidArgumentException('Fuseau horaire obligatoire.');
        }

        try {
            return Carbon::parse($value)->utc();
        } catch (\Throwable) {
            throw new InvalidArgumentException('Horaires invalides.');
        }
    }

    public static function campusDateTimeToUtc(string $date, string $time): Carbon
    {
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || ! preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $time)) {
            throw new InvalidArgumentException('Date ou heure invalide.');
        }

        $tz = self::tz();
        $local = Carbon::createFromFormat('Y-m-d H:i', $date.' '.$time, $tz);
        if (! $local || $local->format('Y-m-d H:i') !== $date.' '.$time) {
            throw new InvalidArgumentException('Horaire ambigu ou indisponible lors du changement d’heure.');
        }

        return $local->copy()->utc();
    }

    public static function dayBoundsUtc(string $date, bool $includeOvernight = false): array
    {
        if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
            throw new InvalidArgumentException('Date invalide.');
        }

        $tz = self::tz();

        try {
            $startLocal = Carbon::createFromFormat('Y-m-d H:i:s', $date.' 00:00:00', $tz);
        } catch (\Throwable) {
            throw new InvalidArgumentException('Date invalide.');
        }

        if (! $startLocal || $startLocal->format('Y-m-d') !== $date) {
            throw new InvalidArgumentException('Date invalide.');
        }

        $endLocal = $startLocal->copy()->addDay();
        if ($includeOvernight) {
            $endLocal->addHours(2);
        }

        return [$startLocal->utc(), $endLocal->utc()];
    }

    /**
     * Returns [weekStartUtc, weekEndUtc, isoWeek, isoYear] for the Monday-Sunday
     * week containing $instantUtc in Africa/Casablanca.
     */
    public static function mondayBoundsUtc(CarbonInterface $instantUtc): array
    {
        $local = $instantUtc->copy()->setTimezone(self::tz());
        $mondayLocal = $local->copy()->startOfWeek(CarbonInterface::MONDAY);
        $nextMondayLocal = $mondayLocal->copy()->addWeek();

        return [
            $mondayLocal->copy()->utc(),
            $nextMondayLocal->copy()->utc(),
            (int) $mondayLocal->format('W'),
            (int) $mondayLocal->format('o'),
        ];
    }

    public static function roomApprovalStatus(CarbonInterface $startUtc): ReservationStatus
    {
        $local = $startUtc->copy()->setTimezone(self::tz());
        $weekday = (int) $local->format('N'); // 1 (Mon) .. 7 (Sun)
        $clock = $local->format('H:i');

        $scolariteStart = '08:30';
        $scolariteEnd = '18:00';
        try {
            $settings = new CampusSettingsService;
            $scolariteStart = $settings->string('room_scolarite_start', '08:30');
            $scolariteEnd = $settings->string('room_scolarite_end', '18:00');
        } catch (\Throwable) {
            // Fall back to canonical campus hours when running outside DB context
        }

        if ($weekday >= 1 && $weekday <= 5 && $clock >= $scolariteStart && $clock <= $scolariteEnd) {
            return ReservationStatus::PENDING_SCOLARITE;
        }

        return ReservationStatus::PENDING_CAMPUS;
    }

    public static function currentEdtWeekMonday(?CarbonInterface $nowUtc = null): string
    {
        $local = ($nowUtc ? $nowUtc->copy() : now('UTC'))->setTimezone(self::tz());
        $monday = $local->copy()->startOfWeek(CarbonInterface::MONDAY);
        if ((int) $local->format('N') > 5) {
            $monday->addWeek();
        }

        return $monday->format('Y-m-d');
    }

    public static function toIsoZ(?CarbonInterface $dt): ?string
    {
        if (! $dt) {
            return null;
        }

        return $dt->copy()->utc()->format('Y-m-d\TH:i:s\Z');
    }
}
