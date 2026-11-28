<?php

namespace Tests\Feature;

use App\Enums\ReservationStatus;
use App\Enums\ResourceType;
use App\Enums\UserRole;
use App\Jobs\SendCampusTransactionalMail;
use App\Models\Reservation;
use App\Models\User;
use App\Services\CampusTime;
use App\Services\QuotaCalculatorService;
use Carbon\Carbon;
use Database\Seeders\CampusCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class BookingEngineTest extends TestCase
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

    public function test_room_routing_and_owner_edit_preserves_review_history(): void
    {
        $student = $this->makeUser('room.s@centrale-casablanca.ma', UserRole::STUDENT);
        $scolarite = $this->makeUser('scolarite@centrale-casablanca.ma', UserRole::SCOLARITE_STAFF);

        // Next Monday 10:00 Casablanca -> PENDING_SCOLARITE
        $monday = now(CampusTime::tz())->next(Carbon::MONDAY)->setTime(10, 0);
        $startIso = CampusTime::toIsoZ($monday->copy()->utc());
        $endIso = CampusTime::toIsoZ($monday->copy()->addHours(2)->utc());

        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $create = $this->postJson('/api/rooms/requests', [
            'resourceId' => 1,
            'startTime' => $startIso,
            'endTime' => $endIso,
            'purpose' => 'Conférence',
            'participantCount' => 20,
            'contactPhone' => '+212611223344',
        ])->assertStatus(201);

        $resId = $create->json('reservation.id');
        $this->assertSame('PENDING_SCOLARITE', $create->json('reservation.status'));

        // Scolarite rejects with reason
        $this->actingAs($scolarite)->withSession(['auth_version' => 1]);
        $this->postJson("/api/rooms/admin/review/{$resId}", [
            'action' => 'REJECT',
            'note' => 'Préciser le matériel requis.',
        ])->assertOk();

        // Owner edits -> revision increments, reviewHistory stores rejection, status resets to PENDING_CAMPUS (20:00)
        $evening = $monday->copy()->setTime(20, 0);
        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $updated = $this->putJson("/api/rooms/requests/{$resId}", [
            'resourceId' => 1,
            'startTime' => CampusTime::toIsoZ($evening->copy()->utc()),
            'endTime' => CampusTime::toIsoZ($evening->copy()->addHours(2)->utc()),
            'purpose' => 'Conférence mise à jour',
            'participantCount' => 20,
            'contactPhone' => '+212611223344',
        ])->assertOk();

        $this->assertSame(1, $updated->json('reservation.revision'));
        $this->assertSame('PENDING_CAMPUS', $updated->json('reservation.status'));
        $this->assertCount(1, $updated->json('reservation.reviewHistory'));
        $this->assertSame('Préciser le matériel requis.', $updated->json('reservation.reviewHistory.0.rejectionReason'));
    }

    public function test_biblio_group_consent_quota_and_admin_displacement_with_refund(): void
    {
        $s1 = $this->makeUser('b1@centrale-casablanca.ma', UserRole::STUDENT);
        $s2 = $this->makeUser('b2@centrale-casablanca.ma', UserRole::STUDENT);
        $s3 = $this->makeUser('b3@centrale-casablanca.ma', UserRole::STUDENT);
        $biblioAdmin = $this->makeUser('bibliobox@centrale-casablanca.ma', UserRole::BIBLIO_ADMIN);

        $slot = now(CampusTime::tz())->addDays(2)->setTime(14, 0);
        $startIso = CampusTime::toIsoZ($slot->copy()->utc());
        $endIso = CampusTime::toIsoZ($slot->copy()->addHours(2)->utc());

        $this->actingAs($s1)->withSession(['auth_version' => 1]);

        // Fewer than 2 invitees fails
        $this->postJson('/api/biblio/reserve', [
            'boxId' => 23,
            'startTime' => $startIso,
            'endTime' => $endIso,
            'purpose' => 'Projet',
            'participantIds' => [$s2->id],
        ])->assertStatus(422);

        // Valid 3-student booking
        $res = $this->postJson('/api/biblio/reserve', [
            'boxId' => 23,
            'startTime' => $startIso,
            'endTime' => $endIso,
            'purpose' => 'Projet',
            'participantIds' => [$s2->id, $s3->id],
        ])->assertStatus(201);

        $resId = $res->json('reservation.id');
        $this->assertSame('PENDING_MEMBERS', $res->json('reservation.status'));

        // Single invitee (s2) accepting immediately confirms the BiblioBox reservation
        $this->actingAs($s2)->withSession(['auth_version' => 1]);
        $confirm = $this->postJson('/api/reservations/respond', ['reservationId' => $resId, 'decision' => 'ACCEPT'])->assertOk();
        $this->assertSame('CONFIRMED', $confirm->json('reservation.status'));

        // Biblio Admin bulk-reserves boxes -> displaces s1's booking and refunds quota
        $this->actingAs($biblioAdmin)->withSession(['auth_version' => 1]);
        $this->postJson('/api/biblio/bulk-reserve', [
            'date' => $slot->format('Y-m-d'),
            'boxCount' => 2,
            'period' => 'AFTERNOON',
            'purpose' => 'Jurys',
        ])->assertStatus(201);

        $this->assertSame(ReservationStatus::CANCELLED, Reservation::find($resId)->status);

        // s1 quota is restored to 0
        $this->actingAs($s1)->withSession(['auth_version' => 1]);
        $this->getJson('/api/auth/me')->assertJsonPath('quotas.biblio.used', 0);
    }

    public function test_laundry_quota_reset_and_strict_ban_on_displacement(): void
    {
        $student = $this->makeUser('l1@centrale-casablanca.ma', UserRole::STUDENT);
        $laundryAdmin = $this->makeUser('laundry@centrale-casablanca.ma', UserRole::LAUNDRY_ADMIN);
        $superAdmin = $this->makeUser('anwar.mounir@centrale-casablanca.ma', UserRole::PLATFORM_ADMIN);

        $baseDay = now(CampusTime::tz())->addDay();
        $this->actingAs($student)->withSession(['auth_version' => 1]);

        // Book 4 x 2h = 8h (hits weekly limit)
        for ($i = 0; $i < 4; $i++) {
            $s = $baseDay->copy()->setTime(8 + ($i * 2), 0);
            $this->postJson('/api/laundry/reserve', [
                'machineId' => 31,
                'startTime' => CampusTime::toIsoZ($s->copy()->utc()),
                'endTime' => CampusTime::toIsoZ($s->copy()->addHours(2)->utc()),
            ])->assertStatus(201);
        }

        // 5th booking exceeds 8h quota
        $extra = $baseDay->copy()->setTime(16, 0);
        $this->postJson('/api/laundry/reserve', [
            'machineId' => 31,
            'startTime' => CampusTime::toIsoZ($extra->copy()->utc()),
            'endTime' => CampusTime::toIsoZ($extra->copy()->addHours(2)->utc()),
        ])->assertStatus(422);

        // Even superadmin CANNOT displace an existing Laundry slot
        $this->actingAs($superAdmin)->withSession(['auth_version' => 1]);
        $s0 = $baseDay->copy()->setTime(8, 0);
        $this->postJson('/api/laundry/reserve', [
            'machineId' => 31,
            'startTime' => CampusTime::toIsoZ($s0->copy()->utc()),
            'endTime' => CampusTime::toIsoZ($s0->copy()->addHour()->utc()),
        ])->assertStatus(422);

        // Laundry admin resets student's weekly quota -> student can book again
        $this->actingAs($laundryAdmin)->withSession(['auth_version' => 1]);
        $this->postJson("/api/laundry/quota-reset/{$student->id}")->assertOk();

        $this->actingAs($student)->withSession(['auth_version' => 1]);
        $this->postJson('/api/laundry/reserve', [
            'machineId' => 32,
            'startTime' => CampusTime::toIsoZ($extra->copy()->utc()),
            'endTime' => CampusTime::toIsoZ($extra->copy()->addHours(2)->utc()),
        ])->assertStatus(201);
    }

    public function test_sports_open_join_leave_and_bds_priority_displacement(): void
    {
        $organizer = $this->makeUser('sp1@centrale-casablanca.ma', UserRole::STUDENT);
        $joiner = $this->makeUser('sp2@centrale-casablanca.ma', UserRole::STUDENT);
        $bds = $this->makeUser('bds.ecc@centrale-casablanca.ma', UserRole::CLUB_LEAD);

        $slot = now(CampusTime::tz())->addDays(3)->setTime(18, 0);
        $startIso = CampusTime::toIsoZ($slot->copy()->utc());
        $endIso = CampusTime::toIsoZ($slot->copy()->addHours(2)->utc());

        $this->actingAs($organizer)->withSession(['auth_version' => 1]);
        $open = $this->postJson('/api/sports/sessions', [
            'facilityId' => 44,
            'startTime' => $startIso,
            'endTime' => $endIso,
            'title' => 'Foot amical',
            'isOpenSession' => true,
        ])->assertStatus(201);

        $openId = $open->json('reservation.id');

        $this->actingAs($joiner)->withSession(['auth_version' => 1]);
        $this->postJson("/api/sports/sessions/{$openId}/join")->assertOk()
            ->assertJsonPath('reservation.participantCount', 2);
        $this->postJson("/api/sports/sessions/{$openId}/leave")->assertOk()
            ->assertJsonPath('reservation.participantCount', 1);

        // BDS displaces the student match atomically
        $this->actingAs($bds)->withSession(['auth_version' => 1]);
        $this->postJson('/api/sports/sessions', [
            'facilityId' => 44,
            'startTime' => $startIso,
            'endTime' => $endIso,
            'title' => 'Tournoi BDS',
            'isOpenSession' => false,
        ])->assertStatus(201);

        $this->assertSame(ReservationStatus::CANCELLED, Reservation::find($openId)->status);
    }

    public function test_biblio_batch_selection_reserves_multiple_slots_and_rolls_back_on_quota_overflow(): void
    {
        $s1 = $this->makeUser('batch1@centrale-casablanca.ma', UserRole::STUDENT);
        $s2 = $this->makeUser('batch2@centrale-casablanca.ma', UserRole::STUDENT);
        $s3 = $this->makeUser('batch3@centrale-casablanca.ma', UserRole::STUDENT);

        $day = now(CampusTime::tz())->addDays(2);
        $start3h = CampusTime::toIsoZ($day->copy()->setTime(14, 0)->utc());
        $end3h = CampusTime::toIsoZ($day->copy()->setTime(17, 0)->utc());
        $end4h = CampusTime::toIsoZ($day->copy()->setTime(18, 0)->utc());

        $this->actingAs($s1)->withSession(['auth_version' => 1]);

        // > 3h single reservation is rejected
        $this->postJson('/api/biblio/reserve', [
            'boxId' => 23,
            'startTime' => $start3h,
            'endTime' => $end4h,
            'purpose' => 'Travail de groupe intensif',
            'participantIds' => [$s2->id, $s3->id],
        ])->assertStatus(422);

        // 6 reservations (> 5/week quota) -> entire batch rolls back atomically
        $sixSlots = array_map(fn (int $boxId) => [
            'boxId' => $boxId,
            'startTime' => $start3h,
            'endTime' => $end3h,
        ], [23, 24, 25, 26, 27, 28]);

        $this->postJson('/api/biblio/reserve', [
            'slots' => $sixSlots,
            'purpose' => 'Travail de groupe intensif',
            'participantIds' => [$s2->id, $s3->id],
        ])->assertStatus(422);

        $this->assertSame(0, Reservation::where('user_id', $s1->id)->count());

        // 5 reservations of 3h each <= 5/week quota -> all 5 succeed atomically
        $fiveSlots = array_slice($sixSlots, 0, 5);
        $ok = $this->postJson('/api/biblio/reserve', [
            'slots' => $fiveSlots,
            'purpose' => 'Travail de groupe intensif',
            'participantIds' => [$s2->id, $s3->id],
        ])->assertStatus(201);

        $this->assertCount(5, $ok->json('reservations'));
        $this->assertSame(5, Reservation::where('user_id', $s1->id)->where('status', ReservationStatus::PENDING_MEMBERS->value)->count());
        $this->assertSame(
            5.0,
            app(QuotaCalculatorService::class)->usedHours($s1->id, ResourceType::BOX, $day->copy()->utc())
        );
    }

    public function test_biblio_batch_sends_one_email_per_invitee_and_one_confirmation_confirms_entire_batch(): void
    {
        Bus::fake([SendCampusTransactionalMail::class]);

        $s1 = $this->makeUser('oneconf1@centrale-casablanca.ma', UserRole::STUDENT);
        $s2 = $this->makeUser('oneconf2@centrale-casablanca.ma', UserRole::STUDENT);
        $s3 = $this->makeUser('oneconf3@centrale-casablanca.ma', UserRole::STUDENT);

        $day = now(CampusTime::tz())->addDays(3);
        $start3h = CampusTime::toIsoZ($day->copy()->setTime(14, 0)->utc());
        $end3h = CampusTime::toIsoZ($day->copy()->setTime(17, 0)->utc());

        $fiveSlots = array_map(fn (int $boxId) => [
            'boxId' => $boxId,
            'startTime' => $start3h,
            'endTime' => $end3h,
        ], [23, 24, 25, 26, 27]);

        $this->actingAs($s1)->withSession(['auth_version' => 1]);
        $created = $this->postJson('/api/biblio/reserve', [
            'slots' => $fiveSlots,
            'purpose' => 'Session marathon 15h',
            'participantIds' => [$s2->id, $s3->id],
        ])->assertStatus(201);

        // Exactly 1 INVITATION email per invited student (2 total, not 10)
        Bus::assertDispatchedTimes(SendCampusTransactionalMail::class, 2);
        Bus::assertDispatched(SendCampusTransactionalMail::class, fn ($job) => $job->targetUserId === $s2->id && $job->eventKind === 'INVITATION' && count($job->extra['batchSlots'] ?? []) === 5);
        Bus::assertDispatched(SendCampusTransactionalMail::class, fn ($job) => $job->targetUserId === $s3->id && $job->eventKind === 'INVITATION' && count($job->extra['batchSlots'] ?? []) === 5);

        $firstResId = $created->json('reservation.id');

        // s2 declines -> reservation stays PENDING_MEMBERS because s3 is still pending
        $this->actingAs($s2)->withSession(['auth_version' => 1]);
        $this->postJson('/api/reservations/respond', ['reservationId' => $firstResId, 'decision' => 'DECLINE'])->assertOk();
        $this->assertSame(5, Reservation::where('user_id', $s1->id)->where('status', ReservationStatus::PENDING_MEMBERS->value)->count());

        // s3 sees 1 grouped invitation and accepts -> all 5 slots become CONFIRMED atomically
        $this->actingAs($s3)->withSession(['auth_version' => 1]);
        $this->getJson('/api/reservations/invitations')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.slotCount', 5);

        $this->postJson('/api/reservations/respond', ['reservationId' => $firstResId, 'decision' => 'ACCEPT'])->assertOk();
        $this->assertSame(5, Reservation::where('user_id', $s1->id)->where('status', ReservationStatus::CONFIRMED->value)->count());
    }
}
