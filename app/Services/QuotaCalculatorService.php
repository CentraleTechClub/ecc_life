<?php

namespace App\Services;

use App\Enums\QuotaType;
use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Models\QuotaReset;
use App\Models\Reservation;
use Carbon\CarbonInterface;

class QuotaCalculatorService
{
    public function __construct(
        private readonly CampusSettingsService $settings = new CampusSettingsService,
    ) {}
    public function usedHours(int $userId, ResourceType $kind, CarbonInterface $targetStartUtc): float
    {
        if (! in_array($kind, [ResourceType::BOX, ResourceType::LAUNDRY], true)) {
            return 0.0;
        }

        [$weekStartUtc, $weekEndUtc, $isoWeek, $isoYear] = CampusTime::mondayBoundsUtc($targetStartUtc);

        $quotaType = $kind === ResourceType::BOX
            ? QuotaType::BIBLIO_SESSIONS->value
            : QuotaType::LAUNDRY_HOURS->value;

        $latestReset = QuotaReset::query()
            ->where('user_id', $userId)
            ->where('quota_type', $quotaType)
            ->where('year', $isoYear)
            ->where('week_number', $isoWeek)
            ->max('reset_at');

        $cutoff = $latestReset ? CampusTime::parseIsoToUtc(
            is_string($latestReset) ? str_replace(' ', 'T', $latestReset).'Z' : $latestReset->toIso8601String()
        ) : \Carbon\Carbon::createFromTimestamp(0, 'UTC');

        $nowUtc = now('UTC');

        $reservations = Reservation::query()
            ->whereHas('resource', fn ($q) => $q->where('type', $kind->value))
            ->whereNotIn('status', [
                ReservationStatus::CANCELLED->value,
                ReservationStatus::REJECTED->value,
                ReservationStatus::DRAFT->value,
            ])
            ->where('start_time', '>=', $weekStartUtc)
            ->where('start_time', '<', $weekEndUtc)
            ->where(function ($q) use ($userId, $cutoff) {
                $q->where(function ($ownerQ) use ($userId, $cutoff) {
                    $ownerQ->where('user_id', $userId)
                        ->where('created_at', '>', $cutoff);
                })->orWhereHas('participants', function ($partQ) use ($userId, $cutoff) {
                    $partQ->where('user_id', $userId)
                        ->where('status', 'CONFIRMED')
                        ->where('confirmed_at', '>', $cutoff);
                });
            })
            ->with(['participants' => function ($q) use ($nowUtc) {
                $q->where('status', 'PENDING')->where('expires_at', '>', $nowUtc);
            }])
            ->get();

        $total = 0.0;
        foreach ($reservations as $res) {
            if ($res->status === ReservationStatus::PENDING_MEMBERS && $res->participants->isEmpty()) {
                continue;
            }

            if ($kind === ResourceType::BOX) {
                $total += 1.0;
            } else {
                $seconds = $res->end_time->getTimestamp() - $res->start_time->getTimestamp();
                $total += max(0.0, $seconds / 3600.0);
            }
        }

        return round($total, 4);
    }

    public function summaryForUser(int $userId, ?CarbonInterface $nowUtc = null): array
    {
        $instant = $nowUtc ?? now('UTC');
        $biblioUsed = $this->usedHours($userId, ResourceType::BOX, $instant);
        $biblioLimit = $this->settings->float('biblio_weekly_limit_sessions', (float) config('campus.biblio_weekly_limit_sessions', 5));

        $laundryUsed = $this->usedHours($userId, ResourceType::LAUNDRY, $instant);
        $laundryLimit = $this->settings->float('laundry_weekly_limit_hours', (float) config('campus.laundry_weekly_limit_hours', 8));

        return [
            'biblio' => [
                'used' => $biblioUsed,
                'limit' => $biblioLimit,
                'remaining' => max(0.0, $biblioLimit - $biblioUsed),
            ],
            'laundry' => [
                'used' => $laundryUsed,
                'limit' => $laundryLimit,
                'remaining' => max(0.0, $laundryLimit - $laundryUsed),
            ],
        ];
    }
}
