# Security Architecture & Audit Overview — ECC Campus

This document summarizes the security controls implemented in **ECC Campus** (`CentraleTechClub/ecc_life`) for external security reviewers and École Centrale Casablanca IT administrators.

---

## 1. Architecture & Trust Boundaries

- **Web / App Tier:** Apache 2.4 (`public/` document root) -> PHP 8.3 + Laravel 12 (`routes/web.php`, `app/Http/Controllers/Api/*`). Zero Node.js processes run in production; the React 19 + TypeScript frontend is compiled at build time into static assets under `public/build/`.
- **Database Tier:** MySQL 8.x (`ecc_campus_v1`) with an isolated least-privilege database user in production; SQLite for local development and automated testing. All timestamps are stored and compared in UTC (`+00:00`), with explicit conversion to `Africa/Casablanca` in `App\Services\CampusTime`.
- **Storage Tier:** Uploaded announcement assets and weekly timetable (EDT) PDFs are stored on the local `public` disk (`storage/app/public/`), served statically by Apache via `public/storage` with PHP execution disabled (`php_flag engine off`, `<FilesMatch>` deny rules for `.php*`, `.phtml`, `.phar`, `.svg`, `.html*`, `.js`, etc.), `X-Content-Type-Options: nosniff`, and restrictive `Content-Security-Policy`.

---

## 2. Authentication, Sessions & Cryptography

- **Password Policy (`App\Rules\SafePassword`):** Minimum 12 characters, maximum 72 bytes (bcrypt truncation boundary), null-byte rejection, hashed with bcrypt (`Hash::make`).
- **Constant-Time Login (`AuthController::login`):** Performs a dummy bcrypt work factor when the email does not match any account to eliminate account-enumeration timing side channels. Registration (`POST /api/auth/register`) and password reset (`POST /api/auth/forgot-password`) always return uniform generic responses.
- **Session Security (`config/session.php`):**
  - `SESSION_DRIVER=database`, encrypted payload (`encrypt: true`), `HttpOnly`, `SameSite=lax`, and `SESSION_SECURE_COOKIE=true` in production.
  - CSRF protection (`X-CSRF-TOKEN`) enforced on all state-changing `/api/*` endpoints via Laravel's `web` middleware group.
  - **Instant Session Revocation (`ValidateSessionVersion`):** `users.session_version` is bound to `auth_version` in the session at login and incremented on password reset or privilege changes. Mismatched or unverified accounts are immediately logged out with HTTP `401`.
- **Single-Use Tokens:** Email verification (`email_verification_links`), password resets (`password_reset_links`), and group invitations (`reservation_participants`) issue 64-character random tokens stored exclusively as `SHA-256` hashes (`token_hash`) with strict expiration windows and `lockForUpdate()` consumption. Password reset and verification jobs implement `ShouldBeEncrypted`.
- **Canonical Host Enforcement (`RequireCanonicalHost`):** Enforces `APP_URL` host and HTTPS scheme in production; `trustHosts` restricts accepted `Host` headers.

---

## 3. Authorization, PII Redaction & Concurrency

- **Server-Side RBAC (`App\Services\CampusPermissions` & `RequireRole`):** All 9 roles (`STUDENT`, `CLUB_LEAD`, `SCOLARITE_STAFF`, `CAMPUS_STAFF`, `BIBLIO_ADMIN`, `LAUNDRY_ADMIN`, `MUSIC_APPROVER`, `SECURITY_GUARD`, `PLATFORM_ADMIN`) are enforced server-side on every endpoint and service method.
- **Permanent Super-Admin & Step-Up Confirmation (`/admin`):** `centraletech@centrale-casablanca.ma` is permanently locked as `PLATFORM_ADMIN` and cannot be demoted or deleted via API or CLI. Additional `PLATFORM_ADMIN` accounts operate as flat peers (able to promote, demote, or self-demote without hierarchy). Creating accounts, changing roles, or deleting users requires re-entering the actor's `currentPassword` and revokes target active sessions via `session_version`.
- **PII Redaction:** Public/shared schedules (BiblioBox, Laundry, Sports & Music) redact `userId`, `purpose`, `contactPhone`, `equipments`, and `organization` (`"Créneau occupé"`) for private bookings unless the caller is the organizer, a confirmed/invited participant, or an authorized module administrator (`CampusPermissions::canReadReservation`).
- **Atomic Concurrency Control (`App\Services\BookingEngineService`):** All booking mutations, cancellations, participant responses, priority displacements, and quota resets execute inside `Cache::store('database')->lock('campus:booking-engine', 10)` + `DB::transaction(..., 3)` to prevent double-booking and weekly quota race conditions across MySQL and SQLite.

---

## 4. Input Validation, File Uploads & HTTP Hardening

- **File Uploads (`StorageController`, `EdtController`, `AnnouncementController`):**
  - Strict allowlists (`mimes` + `mimetypes` + resolved extension checks) and `%PDF-` magic-byte verification for PDF uploads.
  - Size limits enforced server-side: 20 MB per file, 50 MB combined per announcement, max 10 attachments.
  - Per-user directory isolation (`campus-files/announcements/{actorId}/`) with path-traversal rejection (`..`) and server-side reconstruction of stored attachment metadata (`url`, `size`, `mimeType`) from disk.
  - External announcement links (`imageUrl`, `registrationLink`) require `https://`.
- **Security Headers (`App\Http\Middleware\SecurityHeaders`):**
  - `Content-Security-Policy` (`default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'`, etc.)
  - `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`, and `Strict-Transport-Security` over HTTPS / in production.
- **Rate Limiting (`AppServiceProvider`):**
  - `login`: 5 attempts/minute per `email|IP`
  - `signup`: 10 attempts/hour per `IP`
  - `reset`: 5 attempts/15 minutes per `email|IP`
  - `uploads`: 15 uploads/minute per `user|IP`
  - `api-write`: 60 state-changing requests/minute per `user|IP`
  - `api-read`: 120 read requests/minute per `user|IP`

---

## 5. Email Delivery Safety

- Controlled via `.env` (`CAMPUS_EMAIL_DELIVERY_MODE=redirect` vs `live`) through `App\Support\MailRecipientResolver`, ensuring non-production or staging environments never send mail to real campus users unless explicitly switched to `live`.

---

## 6. Vulnerability Reporting

To report a security issue or request a review follow-up, contact:
- **Anwar Mounir:** `anwar.mounir@centrale-casablanca.ma`
- **Centrale Tech Club:** `centraletech@centrale-casablanca.ma`
