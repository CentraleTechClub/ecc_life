<?php

namespace App\Http\Controllers\Api;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Jobs\SendEmailVerificationLink;
use App\Models\User;
use App\Rules\SafePassword;
use App\Services\ApiSerializer;
use App\Services\QuotaCalculatorService;
use App\Support\AccountInput;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class AuthController extends Controller
{
    public function csrf(Request $request): JsonResponse
    {
        return response()->json(['csrfToken' => $request->session()->token()]);
    }

    public function register(Request $request): JsonResponse
    {
        AccountInput::normalizeEmail($request);

        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255', 'regex:/^[^@\s]+@centrale-casablanca\.ma$/i'],
            'password' => ['required', 'string', Password::min(12), new SafePassword],
            'firstName' => ['required', 'string', 'min:1', 'max:100'],
            'lastName' => ['required', 'string', 'min:1', 'max:100'],
        ], [
            'email.regex' => 'Une adresse institutionnelle @centrale-casablanca.ma est requise.',
            'password.min' => 'Le mot de passe doit contenir au moins 12 caractères.',
        ]);

        $email = AccountInput::email($data['email']);
        $firstName = trim($data['firstName']);
        $lastName = trim($data['lastName']);

        try {
            DB::transaction(function () use ($email, $data, $firstName, $lastName) {
                $existing = User::where('email', $email)->lockForUpdate()->first();

                if ($existing && $existing->isVerified()) {
                    // Do not leak account status or overwrite an already-verified account.
                    return;
                }

                if ($existing) {
                    $existing->forceFill([
                        'password' => Hash::make($data['password']),
                        'first_name' => $firstName,
                        'last_name' => $lastName,
                        'role' => UserRole::STUDENT,
                    ])->save();
                    $user = $existing;
                } else {
                    $user = User::create([
                        'email' => $email,
                        'password' => Hash::make($data['password']),
                        'first_name' => $firstName,
                        'last_name' => $lastName,
                        'role' => UserRole::STUDENT,
                    ]);
                }

                $token = Str::random(64);
                $now = now('UTC');
                $linkId = DB::table('email_verification_links')->insertGetId([
                    'user_id' => $user->id,
                    'token_hash' => hash('sha256', $token),
                    'created_at' => $now,
                    'expires_at' => $now->copy()->addHours(24),
                ]);

                SendEmailVerificationLink::dispatch($user->id, $linkId, $token)->afterCommit();
            }, 3);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Inscription temporairement indisponible. Réessayez plus tard.',
            ], 503);
        }

        return response()->json([
            'message' => 'Si votre inscription est admissible, un lien de confirmation vous sera envoyé par e-mail.',
        ]);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $token = (string) ($request->input('token') ?? $request->query('token') ?? '');
        if (strlen($token) !== 64) {
            return response()->json(['message' => 'Lien d’activation invalide ou expiré.'], 422);
        }

        $verified = DB::transaction(function () use ($token) {
            $now = now('UTC');
            $link = DB::table('email_verification_links')
                ->where('token_hash', hash('sha256', $token))
                ->whereNull('consumed_at')
                ->where('expires_at', '>', $now)
                ->lockForUpdate()
                ->first();

            if (! $link) {
                return false;
            }

            $user = User::where('id', $link->user_id)->lockForUpdate()->first();
            if (! $user) {
                return false;
            }

            if (! $user->isVerified()) {
                $user->forceFill(['email_verified_at' => $now])->save();
            }

            DB::table('email_verification_links')
                ->where('user_id', $user->id)
                ->whereNull('consumed_at')
                ->update(['consumed_at' => $now]);

            return true;
        }, 3);

        if (! $verified) {
            return response()->json(['message' => 'Lien d’activation invalide, expiré ou déjà utilisé.'], 422);
        }

        return response()->json(['message' => 'Compte activé avec succès ! Vous pouvez maintenant vous connecter.']);
    }

    public function resendVerification(Request $request): JsonResponse
    {
        AccountInput::normalizeEmail($request);
        $data = $request->validate(['email' => ['required', 'string', 'email', 'max:255']]);
        $email = AccountInput::email($data['email']);

        $user = User::where('email', $email)->first();
        if ($user && ! $user->isVerified()) {
            try {
                DB::transaction(function () use ($user) {
                    $token = Str::random(64);
                    $now = now('UTC');
                    $linkId = DB::table('email_verification_links')->insertGetId([
                        'user_id' => $user->id,
                        'token_hash' => hash('sha256', $token),
                        'created_at' => $now,
                        'expires_at' => $now->copy()->addHours(24),
                    ]);

                    SendEmailVerificationLink::dispatch($user->id, $linkId, $token)->afterCommit();
                });
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return response()->json([
            'message' => 'Si ce compte attend une activation, un nouveau lien vient d’être envoyé par e-mail.',
        ]);
    }

    public function login(Request $request, QuotaCalculatorService $quotas): JsonResponse
    {
        AccountInput::normalizeEmail($request);

        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'password' => ['required', 'string', new SafePassword],
        ]);

        $email = AccountInput::email($data['email']);
        $user = User::where('email', $email)->first();

        if (! $user) {
            Hash::make($data['password']);

            return response()->json(['message' => 'Adresse e-mail ou mot de passe incorrect.'], 401);
        }

        if (! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Adresse e-mail ou mot de passe incorrect.'], 401);
        }

        if (! $user->isVerified()) {
            return response()->json([
                'message' => 'Adresse e-mail non confirmée. Veuillez cliquer sur le lien d’activation reçu par e-mail.',
                'requiresVerification' => true,
            ], 403);
        }

        if ($user->role === UserRole::STUDENT && ! preg_match('/^[^@\s]+@centrale-casablanca\.ma$/i', $user->email)) {
            return response()->json(['message' => 'Compte étudiant non admissible.'], 403);
        }

        Auth::login($user, false);
        $request->session()->regenerate();
        $request->session()->put('auth_version', $user->session_version);

        return response()->json([
            'user' => ApiSerializer::user($user, $quotas->summaryForUser($user->id)),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'success' => true,
            'csrfToken' => $request->session()->token(),
        ]);
    }

    public function me(Request $request, QuotaCalculatorService $quotas): JsonResponse
    {
        $user = $request->user();

        return response()->json(
            ApiSerializer::user($user, $quotas->summaryForUser($user->id))
        );
    }

    public function studentsList(): JsonResponse
    {
        $students = User::query()
            ->where('role', UserRole::STUDENT->value)
            ->whereNotNull('email_verified_at')
            ->orderBy('last_name')
            ->orderBy('first_name')
            ->orderBy('id')
            ->get()
            ->map(fn (User $u) => ApiSerializer::studentDirectoryItem($u))
            ->values();

        return response()->json($students);
    }
}
