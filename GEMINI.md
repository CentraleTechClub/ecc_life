# Gemini instructions for ECC Campus

@AGENTS.md

Read [AGENTS.md](AGENTS.md) before editing. ECC Campus runs on **PHP 8.3 + Laravel 12 + MySQL/SQLite** with **React 19 + React Router + Tailwind** compiled to `public/build/`.

Verify changes with:
1. `npm.cmd run build`
2. `php vendor/bin/phpunit --fail-on-warning`
3. `php tests/Integration/concurrency.php`
4. `npm.cmd run test:smoke`

Keep `CAMPUS_EMAIL_DELIVERY_MODE=redirect` in `.env.example` / tests and use the `CentraleTechClub` Git author documented in `AGENTS.md`.
