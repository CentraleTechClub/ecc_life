<?php

use App\Http\Middleware\EnsureVerifiedAccount;
use App\Http\Middleware\RequireCanonicalHost;
use App\Http\Middleware\RequireRole;
use App\Http\Middleware\SecurityHeaders;
use App\Http\Middleware\ValidateSessionVersion;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withEvents(discover: false)
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->prepend(SecurityHeaders::class);
        $middleware->prepend(RequireCanonicalHost::class);
        $middleware->alias([
            'verified.account' => EnsureVerifiedAccount::class,
            'session.version' => ValidateSessionVersion::class,
            'role' => RequireRole::class,
        ]);
        $middleware->trustHosts(at: fn () => array_map(
            fn ($host) => '^'.preg_quote($host, '/').'$',
            array_filter(array_unique([
                parse_url(config('app.url'), PHP_URL_HOST),
                ...(app()->environment('local', 'testing') ? ['localhost', '127.0.0.1'] : []),
            ]))
        ), subdomains: false);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->shouldRenderJsonWhen(function (Request $request, Throwable $e) {
            return $request->is('api/*') || $request->expectsJson();
        });

        $exceptions->render(function (TokenMismatchException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'message' => 'Session expirée ou jeton CSRF invalide. Veuillez recharger la page.',
                ], 419);
            }

            return response()->view('errors.419', [], 419);
        });

        $exceptions->render(function (InvalidArgumentException $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                return response()->json([
                    'message' => $e->getMessage() ?: 'Requête invalide.',
                ], 422);
            }

            return null;
        });

        $exceptions->render(function (HttpExceptionInterface $e, Request $request) {
            if ($request->is('api/*') || $request->expectsJson()) {
                $status = $e->getStatusCode();
                $defaultMessage = match ($status) {
                    401 => 'Non authentifié.',
                    403 => 'Accès refusé.',
                    404 => 'Point d’entrée API introuvable.',
                    429 => 'Trop de tentatives. Veuillez réessayer dans quelques instants.',
                    default => $e->getMessage() ?: 'Une erreur est survenue.',
                };

                return response()->json(['message' => $defaultMessage], $status);
            }

            return null;
        });
    })->create();
