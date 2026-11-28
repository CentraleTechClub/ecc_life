<?php

namespace Tests\Feature;

use App\Enums\ReservationStatus;
use App\Enums\UserRole;
use App\Models\Announcement;
use App\Models\Reservation;
use App\Models\User;
use App\Services\CampusTime;
use Database\Seeders\CampusCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PermissionsMatrixTest extends TestCase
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

    public function test_music_approver_cannot_review_rooms_and_campus_staff_cannot_review_music(): void
    {
        $student = $this->makeUser('s1@centrale-casablanca.ma', UserRole::STUDENT);
        $jovite = $this->makeUser('jovitejeanpaul.gbatta@centrale-casablanca.ma', UserRole::MUSIC_APPROVER);
        $campus = $this->makeUser('campus@centrale-casablanca.ma', UserRole::CAMPUS_STAFF);
        $scolarite = $this->makeUser('scolarite@centrale-casablanca.ma', UserRole::SCOLARITE_STAFF);

        $future = now('UTC')->addDays(2)->setTime(20, 0);
        $roomRes = Reservation::create([
            'user_id' => $student->id,
            'resource_id' => 1,
            'start_time' => $future,
            'end_time' => $future->copy()->addHours(2),
            'purpose' => 'Club',
            'contact_phone' => '+212600000000',
            'status' => ReservationStatus::PENDING_CAMPUS,
        ]);

        $musicRes = Reservation::create([
            'user_id' => $student->id,
            'resource_id' => 46,
            'start_time' => $future,
            'end_time' => $future->copy()->addHours(2),
            'purpose' => 'Jam',
            'contact_phone' => '+212600000000',
            'is_private' => true,
            'status' => ReservationStatus::PENDING_CAMPUS,
        ]);

        // Music approver is forbidden on room endpoints
        $this->actingAs($jovite)->withSession(['auth_version' => 1]);
        $this->getJson('/api/rooms/admin/pending')->assertStatus(403);
        $this->postJson("/api/rooms/admin/review/{$roomRes->id}", ['action' => 'APPROVE'])->assertStatus(403);
        $this->postJson("/api/sports/music-approve/{$musicRes->id}", ['note' => 'Clé OK'])->assertOk();

        // Campus staff cannot touch music endpoints or Scolarite queue
        $this->actingAs($campus)->withSession(['auth_version' => 1]);
        $this->getJson('/api/sports/music-pending')->assertStatus(403);
        $this->postJson("/api/sports/music-approve/{$musicRes->id}")->assertStatus(403);
        $this->postJson("/api/rooms/admin/review/{$roomRes->id}", ['action' => 'APPROVE'])->assertOk();

        // Scolarite cannot approve a PENDING_CAMPUS room request
        $roomCampus = Reservation::create([
            'user_id' => $student->id,
            'resource_id' => 2,
            'start_time' => $future,
            'end_time' => $future->copy()->addHours(2),
            'purpose' => 'Soirée',
            'contact_phone' => '+212600000000',
            'status' => ReservationStatus::PENDING_CAMPUS,
        ]);
        $this->actingAs($scolarite)->withSession(['auth_version' => 1]);
        $this->postJson("/api/rooms/admin/review/{$roomCampus->id}", ['action' => 'APPROVE'])->assertStatus(403);
    }

    public function test_announcements_are_owner_only_except_platform_admin(): void
    {
        $club1 = $this->makeUser('bde.ecc@centrale-casablanca.ma', UserRole::CLUB_LEAD);
        $club2 = $this->makeUser('bds.ecc@centrale-casablanca.ma', UserRole::CLUB_LEAD);
        $campus = $this->makeUser('campus@centrale-casablanca.ma', UserRole::CAMPUS_STAFF);
        $admin = $this->makeUser('anwar.mounir@centrale-casablanca.ma', UserRole::PLATFORM_ADMIN);
        $student = $this->makeUser('stud@centrale-casablanca.ma', UserRole::STUDENT);

        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->postJson('/api/clubs/announcements', [
            'title' => 'Test',
            'clubName' => 'Student',
            'description' => 'Nope',
        ])->assertStatus(403);

        $ann = Announcement::create([
            'title' => 'Gala BDE',
            'club_name' => 'BDE',
            'description' => 'Gala annuel',
            'created_by_id' => $club1->id,
        ]);

        // Another club or staff cannot delete BDE's announcement
        $this->actingAs($club2)->withSession(['auth_version' => 1]);
        $this->deleteJson("/api/clubs/announcements/{$ann->id}")->assertStatus(403);

        $this->actingAs($campus)->withSession(['auth_version' => 1]);
        $this->deleteJson("/api/clubs/announcements/{$ann->id}")->assertStatus(403);

        // Platform admin CAN delete
        $this->actingAs($admin)->withSession(['auth_version' => 1]);
        $this->deleteJson("/api/clubs/announcements/{$ann->id}")->assertOk();
    }

    public function test_security_guard_register_is_restricted_to_guard_campus_and_superadmin(): void
    {
        $student = $this->makeUser('s2@centrale-casablanca.ma', UserRole::STUDENT);
        $scolarite = $this->makeUser('scol2@centrale-casablanca.ma', UserRole::SCOLARITE_STAFF);
        $guard = $this->makeUser('securite@centrale-casablanca.ma', UserRole::SECURITY_GUARD);

        $today = now(CampusTime::tz())->format('Y-m-d');

        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->getJson("/api/guards/approved-reservations?date={$today}")->assertStatus(403);

        $this->actingAs($scolarite)->withSession(['auth_version' => 1]);
        $this->getJson("/api/guards/approved-reservations?date={$today}")->assertStatus(403);

        $this->actingAs($guard)->withSession(['auth_version' => 1]);
        $this->getJson("/api/guards/approved-reservations?date={$today}")->assertOk();
    }

    public function test_private_sports_and_music_reservations_redact_pii_for_other_students(): void
    {
        $s1 = $this->makeUser('music1@centrale-casablanca.ma', UserRole::STUDENT);
        $s2 = $this->makeUser('music2@centrale-casablanca.ma', UserRole::STUDENT);
        $jovite = $this->makeUser('jovitejeanpaul.gbatta@centrale-casablanca.ma', UserRole::MUSIC_APPROVER);

        $date = now(CampusTime::tz())->addDays(2)->format('Y-m-d');
        $start = CampusTime::campusDateTimeToUtc($date, '14:00');
        $end = CampusTime::campusDateTimeToUtc($date, '16:00');

        Reservation::create([
            'user_id' => $s1->id,
            'resource_id' => 46,
            'start_time' => $start,
            'end_time' => $end,
            'purpose' => 'Répétition secrète',
            'contact_phone' => '+212612345678',
            'equipments' => ['Guitare'],
            'is_private' => true,
            'status' => ReservationStatus::CONFIRMED,
        ]);

        // Another student must see redacted session and reservation fields
        $this->actingAs($s2)->withSession(['auth_version' => 1]);
        $res = $this->getJson("/api/sports/facilities/46/schedule?date={$date}")->assertOk();
        $res->assertJsonPath('sessions.0.contactPhone', null);
        $res->assertJsonPath('sessions.0.title', 'Créneau occupé');
        $res->assertJsonPath('reservations.0.userId', null);
        $res->assertJsonPath('reservations.0.contactPhone', null);
        $res->assertJsonPath('reservations.0.purpose', 'Créneau occupé');
        $res->assertJsonPath('reservations.0.equipments', null);

        // Organizer and Music Approver see full details
        $this->actingAs($s1)->withSession(['auth_version' => 1]);
        $this->getJson("/api/sports/facilities/46/schedule?date={$date}")
            ->assertOk()
            ->assertJsonPath('reservations.0.contactPhone', '+212612345678')
            ->assertJsonPath('reservations.0.purpose', 'Répétition secrète');

        $this->actingAs($jovite)->withSession(['auth_version' => 1]);
        $this->getJson("/api/sports/facilities/46/schedule?date={$date}")
            ->assertOk()
            ->assertJsonPath('reservations.0.contactPhone', '+212612345678');
    }

    public function test_announcement_enforces_https_image_url_and_rebuilds_attachment_urls_from_disk(): void
    {
        Storage::fake('public');
        $club = $this->makeUser('bde.ecc@centrale-casablanca.ma', UserRole::CLUB_LEAD);
        $path = "campus-files/announcements/{$club->id}/affiche.pdf";
        Storage::disk('public')->put($path, '%PDF-1.4 test');

        $this->actingAs($club)->withSession(['auth_version' => 1]);

        $this->postJson('/api/clubs/announcements', [
            'title' => 'Forum',
            'clubName' => 'BDE',
            'description' => 'Description',
            'imageUrl' => 'http://insecure.example.com/x.png',
        ])->assertStatus(422);

        $response = $this->postJson('/api/clubs/announcements', [
            'title' => 'Forum',
            'clubName' => 'BDE',
            'description' => 'Description',
            'imageUrl' => 'https://example.com/x.png',
            'attachments' => [
                [
                    'path' => $path,
                    'url' => 'javascript:alert(1)',
                    'name' => 'affiche.pdf',
                ],
            ],
        ])->assertCreated();

        $response->assertJsonPath('announcement.attachments.0.url', "/storage/{$path}");
        $response->assertJsonPath('announcement.attachments.0.path', $path);
    }

    public function test_security_headers_and_malformed_date_validation(): void
    {
        $web = $this->get('/');
        $web->assertOk();
        $this->assertNotEmpty($web->headers->get('Content-Security-Policy'));
        $web->assertHeader('X-Content-Type-Options', 'nosniff');
        $web->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $web->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

        $api = $this->getJson('/api/rooms');
        $api->assertOk();
        $api->assertHeader('X-Content-Type-Options', 'nosniff');

        $student = $this->makeUser('s3@centrale-casablanca.ma', UserRole::STUDENT);
        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->getJson('/api/laundry/group-schedule?date=invalid-date')->assertStatus(422);

        $guard = $this->makeUser('guard2@centrale-casablanca.ma', UserRole::SECURITY_GUARD);
        $this->actingAs($guard)->withSession(['auth_version' => 1]);
        $this->getJson('/api/guards/approved-reservations?date=2026-02-31')->assertStatus(422);
    }
}
