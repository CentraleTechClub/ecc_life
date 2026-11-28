<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Jobs\SendEmailVerificationLink;
use App\Jobs\SendPasswordResetLink;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class AuthAndPasswordResetTest extends TestCase
{
    use RefreshDatabase;

    public function test_signup_requires_institutional_email_and_safe_password(): void
    {
        Queue::fake();

        $this->postJson('/api/auth/register', [
            'email' => 'outsider@gmail.com',
            'password' => 'StrongPassword123!',
            'firstName' => 'Test',
            'lastName' => 'User',
        ])->assertStatus(422);

        $this->postJson('/api/auth/register', [
            'email' => 'student.new@centrale-casablanca.ma',
            'password' => str_repeat('a', 73),
            'firstName' => 'Test',
            'lastName' => 'User',
        ])->assertStatus(422);

        $this->postJson('/api/auth/register', [
            'email' => 'student.new@centrale-casablanca.ma',
            'password' => "ValidPass\0Hidden",
            'firstName' => 'Test',
            'lastName' => 'User',
        ])->assertStatus(422);

        $this->postJson('/api/auth/register', [
            'email' => 'STUDENT.NEW@centrale-casablanca.ma',
            'password' => 'StrongPassword123!',
            'firstName' => 'Karim',
            'lastName' => 'Alami',
        ])->assertOk();

        $user = User::where('email', 'student.new@centrale-casablanca.ma')->firstOrFail();
        $this->assertSame(UserRole::STUDENT, $user->role);
        $this->assertNull($user->email_verified_at);
        Queue::assertPushed(SendEmailVerificationLink::class);
    }

    public function test_unverified_user_cannot_login_until_activation_link_is_consumed(): void
    {
        $user = User::create([
            'email' => 'verify.me@centrale-casablanca.ma',
            'password' => Hash::make('StrongPassword123!'),
            'first_name' => 'Verify',
            'last_name' => 'Me',
            'role' => UserRole::STUDENT,
            'email_verified_at' => null,
        ]);

        $token = Str::random(64);
        DB::table('email_verification_links')->insert([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $token),
            'created_at' => now('UTC'),
            'expires_at' => now('UTC')->addHours(24),
        ]);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'StrongPassword123!',
        ])->assertStatus(403);

        $this->postJson('/api/auth/verify-email', ['token' => $token])->assertOk();
        // Single-use token cannot be replayed
        $this->postJson('/api/auth/verify-email', ['token' => $token])->assertStatus(422);

        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'StrongPassword123!',
        ])->assertOk()->assertJsonPath('user.email', $user->email);
    }

    public function test_password_reset_revokes_existing_sessions_and_increments_session_version(): void
    {
        Queue::fake();

        $user = User::create([
            'email' => 'reset.student@centrale-casablanca.ma',
            'password' => Hash::make('OldPassword123!'),
            'first_name' => 'Reset',
            'last_name' => 'Student',
            'role' => UserRole::STUDENT,
            'email_verified_at' => now('UTC'),
        ]);

        // Log in first to establish an active session
        $this->postJson('/api/auth/login', [
            'email' => $user->email,
            'password' => 'OldPassword123!',
        ])->assertOk();

        $this->getJson('/api/auth/me')->assertOk();

        // Request reset link
        $this->postJson('/api/auth/forgot-password', [
            'email' => $user->email,
        ])->assertOk();

        Queue::assertPushed(SendPasswordResetLink::class);

        $token = Str::random(64);
        DB::table('password_reset_links')->insert([
            'user_id' => $user->id,
            'token_hash' => hash('sha256', $token),
            'created_at' => now('UTC'),
            'expires_at' => now('UTC')->addMinutes(60),
        ]);

        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'NewPassword123!',
            'password_confirmation' => 'NewPassword123!',
        ])->assertOk();

        $user->refresh();
        $this->assertSame(2, $user->session_version);
        $this->assertTrue(Hash::check('NewPassword123!', $user->password));

        // Simulate a fresh HTTP request (clear in-memory guard cache) -> session is rejected
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/auth/me')->assertStatus(401);

        // Token cannot be reused
        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $token,
            'password' => 'AnotherPassword123!',
            'password_confirmation' => 'AnotherPassword123!',
        ])->assertStatus(422);
    }

    public function test_login_rate_limiter_triggers_429_after_five_failures(): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', [
                'email' => 'throttle@centrale-casablanca.ma',
                'password' => 'WrongPassword123!',
            ])->assertStatus(401);
        }

        $this->postJson('/api/auth/login', [
            'email' => 'throttle@centrale-casablanca.ma',
            'password' => 'WrongPassword123!',
        ])->assertStatus(429);
    }
}
