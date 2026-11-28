<?php

namespace Tests\Feature;

use App\Enums\ReservationStatus;
use App\Enums\UserRole;
use App\Jobs\SendCampusTransactionalMail;
use App\Jobs\SendPasswordResetLink;
use App\Mail\CampusTemplatedMail;
use App\Models\Reservation;
use App\Models\ReservationParticipant;
use App\Models\User;
use App\Services\QuotaCalculatorService;
use App\Support\MailRecipientResolver;
use Database\Seeders\CampusCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class EmailAndReadinessTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(CampusCatalogueSeeder::class);
    }

    public function test_email_redirect_mode_vs_live_mode_and_freshness_window(): void
    {
        config()->set('campus.email_delivery_mode', 'redirect');
        config()->set('campus.email_redirect_to', 'anwar.mounir@centrale-casablanca.ma');

        $redirected = MailRecipientResolver::resolve('student@centrale-casablanca.ma');
        $this->assertSame('anwar.mounir@centrale-casablanca.ma', $redirected['to']);
        $this->assertSame('[ECC Campus - TEST] ', $redirected['subjectPrefix']);
        $this->assertSame('student@centrale-casablanca.ma', $redirected['testBannerRecipient']);

        config()->set('campus.email_delivery_mode', 'live');
        $live = MailRecipientResolver::resolve('student@centrale-casablanca.ma');
        $this->assertSame('student@centrale-casablanca.ma', $live['to']);
        $this->assertSame('', $live['subjectPrefix']);
        $this->assertNull($live['testBannerRecipient']);
    }

    public function test_stale_reset_link_and_superseded_invitation_are_skipped_before_smtp(): void
    {
        Mail::fake();
        config()->set('campus.email_delivery_mode', 'redirect');

        $user = User::create([
            'email' => 'stale@centrale-casablanca.ma',
            'password' => Hash::make('StrongPassword123!'),
            'first_name' => 'Stale',
            'last_name' => 'User',
            'role' => UserRole::STUDENT,
            'email_verified_at' => now('UTC'),
        ]);

        // Link older than 15-minute delivery window must be skipped
        $token = Str::random(64);
        $linkId = DB::table('password_reset_links')->insertGetId([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $token),
            'created_at' => now('UTC')->subMinutes(20),
            'expires_at' => now('UTC')->addMinutes(40),
        ]);

        (new SendPasswordResetLink($user->id, $linkId, $token))->handle();
        Mail::assertNothingSent();

        // Superseded (cancelled) invitation must be skipped
        $res = Reservation::create([
            'user_id' => $user->id,
            'resource_id' => 23,
            'start_time' => now('UTC')->addDays(2),
            'end_time' => now('UTC')->addDays(2)->addHours(2),
            'status' => ReservationStatus::CANCELLED,
        ]);

        $invitee = User::create([
            'email' => 'invitee@centrale-casablanca.ma',
            'password' => Hash::make('StrongPassword123!'),
            'first_name' => 'Inv',
            'last_name' => 'Tee',
            'role' => UserRole::STUDENT,
            'email_verified_at' => now('UTC'),
        ]);

        $invToken = Str::random(64);
        ReservationParticipant::create([
            'reservation_id' => $res->id,
            'user_id' => $invitee->id,
            'status' => 'PENDING',
            'confirmation_token_hash' => hash('sha256', $invToken),
            'invited_at' => now('UTC'),
            'expires_at' => now('UTC')->addHours(24),
        ]);

        $job = new SendCampusTransactionalMail(
            targetUserId: $invitee->id,
            recipientEmail: $invitee->email,
            recipientName: $invitee->fullName(),
            eventKind: 'INVITATION',
            message: 'Invitation',
            reservationSnapshot: [
                'id' => $res->id,
                'resourceName' => 'A101',
                'resourceType' => 'BOX',
                'startTime' => $res->start_time->format('Y-m-d\TH:i:s\Z'),
                'endTime' => $res->end_time->format('Y-m-d\TH:i:s\Z'),
                'status' => 'CANCELLED',
            ],
            extra: ['token' => $invToken],
        );
        $job->handle(app(QuotaCalculatorService::class));
        Mail::assertNothingSent();

        // Active reset link sends via CampusTemplatedMail in redirect mode
        $freshToken = Str::random(64);
        $freshId = DB::table('password_reset_links')->insertGetId([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $freshToken),
            'created_at' => now('UTC'),
            'expires_at' => now('UTC')->addMinutes(60),
        ]);
        (new SendPasswordResetLink($user->id, $freshId, $freshToken))->handle();
        Mail::assertSent(CampusTemplatedMail::class, fn (CampusTemplatedMail $m) => $m->hasTo('anwar.mounir@centrale-casablanca.ma'));
    }

    public function test_artisan_seed_catalogue_and_expire_invitations_succeed(): void
    {
        $this->artisan('campus:seed-catalogue')->assertExitCode(0);
        $this->artisan('campus:expire-invitations')->assertExitCode(0);
    }
}
