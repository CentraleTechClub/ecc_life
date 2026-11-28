# UI changes and regression checks

Keep functional behavior intact across visual updates. [AGENTS.md](../AGENTS.md) is the shared repository map.

## Preservation checklist

For each touched screen, verify role-gated controls, mobile navigation, forms, dialogs, loading/empty/error states, refreshes, file actions, links, and printing against [resources/js/lib/api.ts](../resources/js/lib/api.ts) and the Laravel controllers in `app/Http/Controllers/Api/`.

- **Home:** club filters, pinned posts, owned create/delete/arrange, uploads, previews/downloads, registration links and read state; seven EDT cohorts, PDF/download, Scolarité upload/reference restoration; student/intern shuttles, portals, and support.
- **Auth:** signup, login, session restoration, forgot/reset password, email verification, logout, errors.
- **Rooms:** date/resource, schedule, complete request payload (especially phone), tracking, edit/cancel, staff decisions/reasons and student-visible outcome.
- **Biblio:** eight boxes (`A101`–`A108`), dates/overnight planning, multi-slot grid selection, participant selection, consent, reserve/cancel, admin bulk booking, priority displacement, and quota reset.
- **Laundry:** OM/PE machines, dates, free/busy/past slots, confirm/cancel, and admin quota reset.
- **Sports/Music:** facility/date, open/closed sessions, invitations, join/leave/cancel, priority, music phone/instruments/activity, specialized decisions, and key instructions.
- **Personal/Staff/Admin:** accept/decline, authenticated confirmation URLs, notifications/read state, room/music review, security day/night/type filters, phone links, A4 printing, and `/admin` console tabs (`overview`, `quotas`, `settings`, `resources`, `users`).

Use semantic controls, associated labels, and meaningful accessible names. Keep keyboard/focus usable and mobile actions reachable.

## Local checks

Use Node from `.node-version`, npm, and the lockfile. On Windows use `npm.cmd`/`npx.cmd`.

```powershell
composer audit --locked
npm.cmd audit --audit-level=moderate
npm.cmd run build
php vendor/bin/phpunit --fail-on-warning
php tests/Integration/concurrency.php
npm.cmd run test:smoke
```

## CI coverage

[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs `Campus checks` on pull requests to `main`, `main` pushes, and merge-queue checks. Jobs enforce timeouts, read-only `contents` permissions, SHA-pinned actions, `composer audit --locked`, `npm audit --audit-level=moderate`, Vite production build, PHPUnit (`--fail-on-warning`), multi-process concurrency race tests, and Playwright E2E tests on desktop & mobile viewports.

Read [deployment guidance](../DEPLOYMENT_CHECKLIST.md) and [SECURITY.md](../SECURITY.md) before operational changes.
