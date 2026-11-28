## Change

Describe the user-visible result. For UI work, include desktop/mobile screenshots or a preview.

## Feature preservation

- [ ] Existing journeys remain reachable on desktop and mobile; use the checklist in `docs/UI_CONTRIBUTING.md`.
- [ ] Forms still submit all required fields, handle errors and refresh after success.
- [ ] Role-specific tools, invitations, notifications, downloads and deep links remain available.
- [ ] No unapproved changes to permissions, quotas, email delivery, schema or production settings.
- [ ] Tests still assert behavior; selector changes are explained, no unexplained skips/removals.

## Validation

- [ ] `composer audit --locked` and `npm audit --audit-level=moderate` pass.
- [ ] `npm run build`, `php vendor/bin/phpunit --fail-on-warning`, `php tests/Integration/concurrency.php`, and `npm run test:smoke` pass (Windows: `npm.cmd`).
- [ ] The `Campus checks` CI job passes before merging; any remaining gaps are described below.

Remaining gaps / manual checks:
