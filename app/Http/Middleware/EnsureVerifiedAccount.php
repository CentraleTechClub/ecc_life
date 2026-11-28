<?php

namespace App\Http\Middleware;

use App\Enums\UserRole;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class EnsureVerifiedAccount
{
    public function handle(Request $request, Closure $next)
    {
        $user = $request->user();

        if (! $user) {
            return response()->json(['message' => 'Non authentifié.'], 401);
        }

        $invalidStudentDomain = $user->role === UserRole::STUDENT
            && ! preg_match('/^[^@\s]+@centrale-casablanca\.ma$/i', $user->email);

        if (! $user->isVerified() || $invalidStudentDomain) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return response()->json(['message' => 'Compte non vérifié ou non admissible.'], 403);
        }

        return $next($request);
    }
}
