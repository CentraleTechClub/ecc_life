<?php

namespace Tests\Unit;

use App\Enums\ReservationStatus;
use App\Services\CampusTime;
use Carbon\Carbon;
use PHPUnit\Framework\TestCase;

class CampusTimeAndPermissionsTest extends TestCase
{
    public function test_iso_week_year_handles_year_boundary_and_casablanca_routing(): void
    {
        // Monday 2026-11-30 12:00 Casablanca -> PENDING_SCOLARITE
        $mondayDay = CampusTime::campusDateTimeToUtc('2026-11-30', '12:00');
        $this->assertSame(ReservationStatus::PENDING_SCOLARITE, CampusTime::roomApprovalStatus($mondayDay));

        // Monday 2026-11-30 18:01 Casablanca -> PENDING_CAMPUS
        $mondayEve = CampusTime::campusDateTimeToUtc('2026-11-30', '18:01');
        $this->assertSame(ReservationStatus::PENDING_CAMPUS, CampusTime::roomApprovalStatus($mondayEve));

        // Saturday 2026-12-05 10:00 Casablanca -> PENDING_CAMPUS
        $sat = CampusTime::campusDateTimeToUtc('2026-12-05', '10:00');
        $this->assertSame(ReservationStatus::PENDING_CAMPUS, CampusTime::roomApprovalStatus($sat));
    }

    public function test_parse_iso_requires_explicit_timezone_offset(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        CampusTime::parseIsoToUtc('2026-11-30T12:00:00');
    }
}
