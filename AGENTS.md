# ECC Campus: contributor and agent instructions

Read this file completely before editing. Preserve the private-property notices in [README.md](README.md) and [LICENSE](LICENSE).

## Stack & Architecture

- **Backend:** PHP 8.3 + Laravel 12 (`app/`, `database/`, `routes/web.php`, `resources/views/`). Database-backed sessions, cache/locks, and email queue (`SESSION_DRIVER=database`, `CACHE_STORE=database`, `QUEUE_CONNECTION=database`). Production uses MySQL (`ecc_campus_v1`); local dev & PHPUnit use SQLite.
- **Frontend:** React 19 + TypeScript + Tailwind CSS + React Router (`resources/js/`), compiled via Vite (`vite build --configLoader runner`) into static assets in `public/build/`. Zero Node.js process runs in production.
- **Navigation:** Real URLs (`/`, `/rooms`, `/rooms/my-requests`, `/biblio`, `/laundry`, `/sports`, `/approvals`, `/music-approvals`, `/music-approvals/history`, `/guards`, `/admin`, `/reset-password/:token`), smart `push` vs `replace` search params, and `useBackableOverlay` for mobile swipe-back on modals and drawers.

## Permissions & Business Rules

Read [docs/PERMISSIONS.md](docs/PERMISSIONS.md). All 9 roles (`STUDENT`, `CLUB_LEAD`, `SCOLARITE_STAFF`, `CAMPUS_STAFF`, `BIBLIO_ADMIN`, `LAUNDRY_ADMIN`, `MUSIC_APPROVER`, `SECURITY_GUARD`, `PLATFORM_ADMIN`) are enforced server-side in `App\Services\CampusPermissions`, middleware, `App\Http\Controllers\Api\AdminController`, and `App\Services\BookingEngineService`. `centraletech@centrale-casablanca.ma` is permanently `PLATFORM_ADMIN`; operational settings are stored in `platform_settings` via `App\Services\CampusSettingsService`.

- **Email delivery safety:** Controlled by `.env` `CAMPUS_EMAIL_DELIVERY_MODE=redirect` (defaulting to `anwar.mounir@centrale-casablanca.ma` in header and envelope) vs `live`. Never bypass `MailRecipientResolver`.
- **Never commit:** `.env`, `.env.*` (except `.env.example`), `.php-local.ini`, `vendor/`, `node_modules/`, `public/build/`, `public/storage`, `database/*.sqlite*`, credentials, or private audits.
- **Git:** Use `--author="CentraleTechClub <206868616+CentraleTechClub@users.noreply.github.com>"`. Never force-push `main`.

## Verification Commands

```powershell
composer audit --locked
npm.cmd audit --audit-level=moderate
npm.cmd run build
php vendor/bin/phpunit --fail-on-warning
php tests/Integration/concurrency.php
npm.cmd run test:smoke
```
