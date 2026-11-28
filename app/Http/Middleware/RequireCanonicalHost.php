<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class RequireCanonicalHost
{
    public function handle(Request $request, Closure $next)
    {
        $configuredHost = strtolower((string) parse_url((string) config('app.url'), PHP_URL_HOST));
        $allowed = array_filter([$configuredHost]);

        if (app()->environment('local', 'testing')) {
            $allowed = array_unique([...$allowed, 'localhost', '127.0.0.1']);
        }

        if ($allowed !== [] && ! in_array(strtolower($request->getHost()), $allowed, true)) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json(['message' => 'Hôte de requête non autorisé.'], 400);
            }
            abort(400, 'Unexpected request host.');
        }

        return $next($request);
    }
}
