<?php

namespace Tests\Feature;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Enums\UserRole;
use App\Models\BlockedSlot;
use App\Models\Reservation;
use App\Models\Resource;
use App\Models\User;
use App\Services\BookingEngineService;
use App\Services\CampusPermissions;
use App\Services\CampusTime;
use App\Services\QuotaCalculatorService;
use Carbon\Carbon;
use Database\Seeders\CampusCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AdminConsoleAndSettingsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CampusCatalogueSeeder::class);
    }

    private function makeUser(string $email, UserRole $role): User
    {
        return User::create([
            'email' => $email,
            'password' => Hash::make('StrongPassword123!'),
            'first_name' => 'Test',
            'last_name' => $role->value,
            'role' => $role,
            'email_verified_at' => now('UTC'),
        ]);
    }

    public function test_admin_endpoints_are_restricted_to_platform_admin(): void
    {
        $student = $this->makeUser('student.rbac@centrale-casablanca.ma', UserRole::STUDENT);
        $campus = $this->makeUser('campus.rbac@centrale-casablanca.ma', UserRole::CAMPUS_STAFF);
        $superAdmin = $this->makeUser(CampusPermissions::PROTECTED_SUPERADMIN_EMAIL, UserRole::PLATFORM_ADMIN);

        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->getJson('/api/admin/overview')->assertStatus(403);
        $this->putJson('/api/admin/settings', ['biblio_weekly_limit_sessions' => 10])->assertStatus(403);

        $this->actingAs($campus)->withSession(['auth_version' => 1]);
        $this->getJson('/api/admin/users')->assertStatus(403);
        $this->postJson('/api/admin/quotas/reset-all', ['quotaType' => 'BIBLIO_SESSIONS'])->assertStatus(403);

        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $this->getJson('/api/admin/overview')->assertOk()->assertJsonPath('users.total', 3);
        $this->getJson('/api/admin/quotas')->assertOk();
        $this->getJson('/api/admin/settings')->assertOk();
        $this->getJson('/api/admin/resources')->assertOk();
        $this->getJson('/api/admin/users')->assertOk();
    }

    public function test_centraletech_is_permanently_protected_and_other_superadmins_are_flat_peers(): void
    {
        $centraleTech = $this->makeUser(CampusPermissions::PROTECTED_SUPERADMIN_EMAIL, UserRole::PLATFORM_ADMIN);
        $peer1 = $this->makeUser('peer1@centrale-casablanca.ma', UserRole::STUDENT);
        $peer2 = $this->makeUser('peer2@centrale-casablanca.ma', UserRole::STUDENT);

        $this->actingAs($centraleTech)->withSession(['auth_version' => 1]);

        // Wrong currentPassword is rejected
        $this->putJson("/api/admin/users/{$peer1->id}/role", [
            'role' => 'PLATFORM_ADMIN',
            'currentPassword' => 'WrongPassword123!',
        ])->assertStatus(403);

        // CentraleTech promotes peer1 and peer2 to PLATFORM_ADMIN
        $this->putJson("/api/admin/users/{$peer1->id}/role", [
            'role' => 'PLATFORM_ADMIN',
            'currentPassword' => 'StrongPassword123!',
        ])->assertOk()->assertJsonPath('user.role', 'PLATFORM_ADMIN');

        $this->putJson("/api/admin/users/{$peer2->id}/role", [
            'role' => 'PLATFORM_ADMIN',
            'currentPassword' => 'StrongPassword123!',
        ])->assertOk()->assertJsonPath('user.role', 'PLATFORM_ADMIN');

        // Peer1 cannot demote or delete centraletech@centrale-casablanca.ma
        $this->actingAs($peer1->fresh())->withSession(['auth_version' => $peer1->fresh()->session_version]);
        $this->putJson("/api/admin/users/{$centraleTech->id}/role", [
            'role' => 'STUDENT',
            'currentPassword' => 'StrongPassword123!',
        ])->assertStatus(422);

        $this->deleteJson("/api/admin/users/{$centraleTech->id}", [
            'currentPassword' => 'StrongPassword123!',
        ])->assertStatus(422);

        // Peer1 CAN demote peer2 (flat peer governance) and session_version is incremented (1 -> 2 on promote, 2 -> 3 on demote)
        $this->putJson("/api/admin/users/{$peer2->id}/role", [
            'role' => 'STUDENT',
            'currentPassword' => 'StrongPassword123!',
        ])->assertOk()->assertJsonPath('user.role', 'STUDENT');
        $this->assertSame(3, $peer2->fresh()->session_version);

        // Peer1 CAN demote itself
        $this->putJson("/api/admin/users/{$peer1->id}/role", [
            'role' => 'STUDENT',
            'currentPassword' => 'StrongPassword123!',
        ])->assertOk()->assertJsonPath('selfDemoted', true);
    }

    public function test_separate_biblio_and_laundry_global_quota_resets(): void
    {
        $superAdmin = $this->makeUser(CampusPermissions::PROTECTED_SUPERADMIN_EMAIL, UserRole::PLATFORM_ADMIN);
        $s1 = $this->makeUser('q1@centrale-casablanca.ma', UserRole::STUDENT);
        $s2 = $this->makeUser('q2@centrale-casablanca.ma', UserRole::STUDENT);
        $s3 = $this->makeUser('q3@centrale-casablanca.ma', UserRole::STUDENT);

        $monday = now(CampusTime::tz())->next(Carbon::MONDAY)->setTime(9, 0);
        $this->travelTo($monday->copy()->utc());

        $slot = $monday->copy()->addDays(2)->setTime(14, 0);
        $startIso = CampusTime::toIsoZ($slot->copy()->utc());
        $endIso = CampusTime::toIsoZ($slot->copy()->addHours(2)->utc());

        $this->actingAs($s1)->withSession(['auth_version' => 1]);
        $this->postJson('/api/biblio/reserve', [
            'boxId' => 23,
            'startTime' => $startIso,
            'endTime' => $endIso,
            'purpose' => 'Travail Biblio',
            'participantIds' => [$s2->id, $s3->id],
        ])->assertStatus(201);

        $laundrySlot = $monday->copy()->addDays(2)->setTime(10, 0);
        $this->postJson('/api/laundry/reserve', [
            'machineId' => 31,
            'startTime' => CampusTime::toIsoZ($laundrySlot->copy()->utc()),
            'endTime' => CampusTime::toIsoZ($laundrySlot->copy()->addHours(2)->utc()),
        ])->assertStatus(201);

        $quotas = app(QuotaCalculatorService::class);
        $this->assertSame(1.0, $quotas->usedHours($s1->id, ResourceType::BOX, $slot->copy()->utc()));
        $this->assertSame(2.0, $quotas->usedHours($s1->id, ResourceType::LAUNDRY, $laundrySlot->copy()->utc()));

        // Advance clock by 2 seconds so reset_at > created_at, then reset ONLY Biblio globally
        $this->travel(2)->seconds();
        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $this->postJson('/api/admin/quotas/reset-all', ['quotaType' => 'BIBLIO_SESSIONS'])
            ->assertOk()
            ->assertJsonPath('count', 3);

        $this->assertSame(0.0, $quotas->usedHours($s1->id, ResourceType::BOX, $slot->copy()->utc()));
        $this->assertSame(2.0, $quotas->usedHours($s1->id, ResourceType::LAUNDRY, $laundrySlot->copy()->utc()));

        $this->travelBack();
    }

    public function test_music_room_two_hour_advance_open_hours_and_daily_cap_and_dynamic_settings(): void
    {
        $student = $this->makeUser('music.adv@centrale-casablanca.ma', UserRole::STUDENT);
        $superAdmin = $this->makeUser(CampusPermissions::PROTECTED_SUPERADMIN_EMAIL, UserRole::PLATFORM_ADMIN);

        // Pick a future day where 10:00 (closed), 23:00-00:00 (open), and 12:00/14:00/16:00 (daily cap) are > 2h away
        $futureDay = now(CampusTime::tz())->addDays(2);
        $dateStr = $futureDay->format('Y-m-d');
        $nextDayStr = $futureDay->copy()->addDay()->format('Y-m-d');

        $this->actingAs($student)->withSession(['auth_version' => 1]);

        // 1. Less than 2 hours in advance must fail
        $tooSoonStart = now('UTC')->addMinutes(45);
        // Ensure it is within 11:00-00:00 if run during daytime, or test via Travel / direct timestamp:
        // Travel to 12:00 Casablanca tomorrow so 13:00 is in open hours (11:00-00:00) yet < 2h away
        $this->travelTo(CampusTime::campusDateTimeToUtc($dateStr, '12:00'));

        $this->postJson('/api/sports/sessions', [
            'facilityId' => 46,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($dateStr, '13:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($dateStr, '14:00')),
            'title' => 'Trop tôt',
            'contactPhone' => '+212611223344',
            'activityType' => 'REPETITION',
        ])->assertStatus(422);

        // 2. Outside open hours (10:00-11:00) on a day >= 2h away fails
        $laterDate = $futureDay->copy()->addDay()->format('Y-m-d');
        $this->postJson('/api/sports/sessions', [
            'facilityId' => 46,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '10:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '11:00')),
            'title' => 'Fermé',
            'contactPhone' => '+212611223344',
            'activityType' => 'REPETITION',
        ])->assertStatus(422);

        // 3. Valid open hours including 23:00 -> 00:00 midnight rollover succeed up to 2/day, 3rd/day rejected
        $this->postJson('/api/sports/sessions', [
            'facilityId' => 46,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '14:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '15:00')),
            'title' => 'Session 1',
            'contactPhone' => '+212611223344',
            'activityType' => 'REPETITION',
        ])->assertStatus(201);

        $this->postJson('/api/sports/sessions', [
            'facilityId' => 46,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '23:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc(
                Carbon::createFromFormat('Y-m-d', $laterDate, CampusTime::tz())->addDay()->format('Y-m-d'),
                '00:00'
            )),
            'title' => 'Session 2',
            'contactPhone' => '+212611223344',
            'activityType' => 'REPETITION',
        ])->assertStatus(201);

        $this->postJson('/api/sports/sessions', [
            'facilityId' => 46,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '16:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($laterDate, '17:00')),
            'title' => 'Session 3',
            'contactPhone' => '+212611223344',
            'activityType' => 'REPETITION',
        ])->assertStatus(422);

        // 4. SuperAdmin updates music_min_advance_hours to 0 and public settings reflect it
        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $this->putJson('/api/admin/settings', ['music_min_advance_hours' => 0])->assertOk();
        $this->getJson('/api/settings/public')->assertOk()->assertJsonPath('music_min_advance_hours', 0);

        $this->travelBack();
    }

    public function test_resource_maintenance_blocked_slots_same_day_bulk_reserve_and_room_pending_shape(): void
    {
        $superAdmin = $this->makeUser(CampusPermissions::PROTECTED_SUPERADMIN_EMAIL, UserRole::PLATFORM_ADMIN);
        $student = $this->makeUser('res.s@centrale-casablanca.ma', UserRole::STUDENT);
        $biblioAdmin = $this->makeUser('biblio.adm@centrale-casablanca.ma', UserRole::BIBLIO_ADMIN);

        // Resource maintenance toggle blocks booking
        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $this->putJson('/api/admin/resources/31', ['status' => 'MAINTENANCE'])
            ->assertOk()
            ->assertJsonPath('resource.status', 'MAINTENANCE');

        $tomorrow = now(CampusTime::tz())->addDay();
        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->postJson('/api/laundry/reserve', [
            'machineId' => 31,
            'startTime' => CampusTime::toIsoZ($tomorrow->copy()->setTime(10, 0)->utc()),
            'endTime' => CampusTime::toIsoZ($tomorrow->copy()->setTime(11, 0)->utc()),
        ])->assertStatus(422);

        // Blocked slot on Room 1 rejects room request
        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $blockDate = $tomorrow->copy()->addDay()->format('Y-m-d');
        $this->postJson('/api/admin/blocked-slots', [
            'resourceId' => 1,
            'title' => 'Examen Final',
            'date' => $blockDate,
            'startTime' => '09:00',
            'endTime' => '12:00',
        ])->assertStatus(201);

        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->postJson('/api/rooms/requests', [
            'resourceId' => 1,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($blockDate, '10:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($blockDate, '11:00')),
            'purpose' => 'Club',
            'participantCount' => 10,
            'contactPhone' => '+212611223344',
        ])->assertStatus(422);

        // Valid room request includes nested resource & requester in /api/rooms/admin/pending
        $this->postJson('/api/rooms/requests', [
            'resourceId' => 1,
            'startTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($blockDate, '14:00')),
            'endTime' => CampusTime::toIsoZ(CampusTime::campusDateTimeToUtc($blockDate, '16:00')),
            'purpose' => 'Atelier Code',
            'participantCount' => 12,
            'contactPhone' => '+212611223344',
        ])->assertStatus(201);

        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $this->getJson('/api/rooms/admin/pending')
            ->assertOk()
            ->assertJsonPath('0.resource.name', Resource::find(1)->name)
            ->assertJsonPath('0.requester.email', $student->email);

        // Same-day priority bulkReserveBoxes clamps startTime when period has already started
        $todayStr = $tomorrow->format('Y-m-d');
        $this->travelTo(CampusTime::campusDateTimeToUtc($todayStr, '10:00'));
        $this->actingAs($biblioAdmin)->withSession(['auth_version' => 1]);
        $this->postJson('/api/biblio/bulk-reserve', [
            'date' => $todayStr,
            'boxCount' => 1,
            'period' => 'MORNING',
            'purpose' => 'Jury urgent',
        ])->assertStatus(201);
        $this->travelBack();
    }
}
