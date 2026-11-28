<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\SendPasswordResetLink;
use App\Models\User;
use App\Rules\SafePassword;
use App\Support\AccountInput;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class PasswordResetController extends Controller
{
    public function sendResetLinkEmail(Request $request): JsonResponse
    {
        AccountInput::normalizeEmail($request);
        $request->validate(['email' => ['required', 'string', 'email', 'max:255']]);

        $user = User::where('email', $request->input('email'))->first();
        if ($user && $user->isVerified()) {
            try {
                DB::transaction(function () use ($user) {
                    $token = Str::random(64);
                    $now = now('UTC');
                    $id = DB::table('password_reset_links')->insertGetId([
                        'user_id' => $user->id,
                        'token_hash' => hash('sha256', $token),
                        'created_at' => $now,
                        'expires_at' => $now->copy()->addMinutes(60),
                    ]);

                    SendPasswordResetLink::dispatch($user->id, $id, $token)->afterCommit();
                });
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return response()->json([
            'message' => 'Si cette adresse correspond à un compte vérifié, vous recevrez un lien de réinitialisation valable 60 minutes.',
        ]);
    }

    public function reset(Request $request): JsonResponse
    {
        AccountInput::normalizeEmail($request);
        $data = $request->validate([
            'email' => ['required', 'string', 'email', 'max:255'],
            'token' => ['required', 'string', 'size:64'],
            'password' => ['required', 'string', 'confirmed', Password::min(12), new SafePassword],
        ], [
            'password.min' => 'Le mot de passe doit contenir au moins 12 caractères.',
            'password.confirmed' => 'La confirmation du mot de passe ne correspond pas.',
        ]);

        $changed = DB::transaction(function () use ($data) {
            $user = User::where('email', $data['email'])->lockForUpdate()->first();
            if (! $user || ! $user->isVerified()) {
                return false;
            }

            $now = now('UTC');
            $link = DB::table('password_reset_links')
                ->where('user_id', $user->id)
                ->where('token_hash', hash('sha256', $data['token']))
                ->whereNull('consumed_at')
                ->where('expires_at', '>', $now)
                ->lockForUpdate()
                ->first();

            if (! $link) {
                return false;
            }

            $user->forceFill([
                'password' => Hash::make($data['password']),
                'remember_token' => Str::random(60),
                'session_version' => $user->session_version + 1,
            ])->save();

            DB::table('password_reset_links')
                ->where('user_id', $user->id)
                ->whereNull('consumed_at')
                ->update(['consumed_at' => $now]);

            if (config('session.driver') === 'database') {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }

            DB::afterCommit(fn () => event(new PasswordReset($user)));

            return true;
        }, 5);

        if (! $changed) {
            return response()->json([
                'message' => 'Ce lien est invalide, expiré ou déjà utilisé. Veuillez refaire une demande.',
            ], 422);
        }

        return response()->json([
            'message' => 'Mot de passe réinitialisé avec succès. Veuillez vous reconnecter.',
        ]);
    }
}
