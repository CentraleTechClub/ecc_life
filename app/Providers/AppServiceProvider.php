<?php

namespace App\Providers;

use App\Support\AccountInput;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        RateLimiter::for('login', function (Request $request) {
            $email = AccountInput::email($request->input('email'));
            $key = $email !== '' ? $email.'|'.$request->ip() : (string) $request->ip();

            return Limit::perMinute(5)->by($key)->response(function () {
                return response()->json([
                    'message' => 'Trop de tentatives de connexion. Réessayez dans une minute.',
                ], 429);
            });
        });

        RateLimiter::for('signup', function (Request $request) {
            return Limit::perHour(10)->by((string) $request->ip())->response(function () {
                return response()->json([
                    'message' => 'Trop de tentatives d’inscription depuis cette adresse. Réessayez plus tard.',
                ], 429);
            });
        });

        RateLimiter::for('reset', function (Request $request) {
            $email = AccountInput::email($request->input('email'));
            $key = $email !== '' ? $email.'|'.$request->ip() : (string) $request->ip();

            return Limit::perMinutes(15, 5)->by($key)->response(function () {
                return response()->json([
                    'message' => 'Trop de demandes. Veuillez patienter 15 minutes avant de réessayer.',
                ], 429);
            });
        });

        RateLimiter::for('uploads', function (Request $request) {
            $key = (string) ($request->user()?->id ?: $request->ip());

            return Limit::perMinute(15)->by($key)->response(function () {
                return response()->json([
                    'message' => 'Trop de téléversements. Veuillez patienter une minute.',
                ], 429);
            });
        });

        RateLimiter::for('api-read', function (Request $request) {
            if (! $request->isMethodSafe()) {
                return Limit::none();
            }

            $key = (string) ($request->user()?->id ?: $request->ip());

            return Limit::perMinute(120)->by($key)->response(function () {
                return response()->json([
                    'message' => 'Trop de requêtes de consultation. Veuillez patienter quelques secondes.',
                ], 429);
            });
        });

        RateLimiter::for('api-write', function (Request $request) {
            if ($request->isMethodSafe()) {
                return Limit::none();
            }

            $key = (string) ($request->user()?->id ?: $request->ip());

            return Limit::perMinute(60)->by($key)->response(function () {
                return response()->json([
                    'message' => 'Trop de requêtes modifiant les données. Réessayez dans une minute.',
                ], 429);
            });
        });
    }
}
