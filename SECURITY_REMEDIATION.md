# Security remediation (2026-12-09)

Every fix: root cause → smallest change → original attack re-run → regression test. All changes are uncommitted in the working tree of branch `claude/focused-darwin-ij96ct`.

| ID | Root cause | Change | Files | Attack re-run | Regression test |
|---|---|---|---|---|---|
| SEC-001 | "Genuine visitor" alerts had no ceiling for the whole site; visitor ids are client-chosen | A site-wide budget of 12 visitor alerts per hour (`VISIT_ALERTS_PER_HOUR`), checked after the per-visitor claim; past it the visit is still recorded, the alert is skipped and one "Visitor alerts capped" notice is sent per hour. Security alerts also get a site-wide ceiling of 20 per hour on top of the per-source throttle | `src/server/services/visits.ts`, `src/server/services/alerts.ts` | 60 fake visitors: 60 messages → 13 | `security-tests/abuse-alert-flood.test.ts` |
| SEC-002 | `checkRevoked` was set only on destructive routes | `{ checkRevoked: true }` added to export, push-device add/remove, backup run, restore-point create, alert settings, alert test, website-AI settings. Plain draft reads/edits keep the local check (one Firebase call is avoided per request) | `src/app/api/v1/admin/{export,backups/run,snapshots,push-devices,push-devices/[id],alerts,alerts/test,site-ai}/route.ts` | Flag was `false`/absent on all 8 → now `true` | `security-tests/session-revocation.test.ts` |
| SEC-003 | The visitor's name was concatenated into the mail subject without removing control characters | Control characters (incl. CR/LF, U+2028/2029) are replaced by a space before the subject is sent | `src/server/services/notify.ts` | Subject contained CR/LF → none | `security-tests/contact-email-injection.test.ts` |

## Supporting changes
- `vitest.config.ts`: new `security` project (`security-tests/**`), run by `npx vitest run`, so CI executes it with the existing step. No threshold was changed.
- `security-tests/`: 6 server-side files (44 tests), `e2e/stored-xss.spec.ts` (2 browser tests) and `playwright.security.config.ts`.

## Behaviour changes to know about
- More than 12 genuine-visitor alerts in an hour are not sent (they remain in Analytics). Change `VISIT_ALERTS_PER_HOUR` if your traffic is higher.
- Export, push-device, backup, restore-point and settings actions now make one extra Firebase call; a revoked session gets "Your session has expired" immediately instead of after up to an hour.

## Not fixed in code (needs your decision or access)
SEC-004, SEC-005, SEC-008, SEC-009: GitHub / Netlify / Atlas settings (steps 1–4 in `SECURITY_AUDIT_REPORT.md` section 8). SEC-006: accepted risk, see `SECURITY.md`.

## Verification after the fixes
`tsc` clean · `eslint` clean · `prettier --check` clean · Vitest 235/235 (coverage 92.86 / 90.68 / 93.57 / 76.5, thresholds unchanged) · Playwright 39/39 + 2/2 security · production build OK · `npm audit` 0 vulnerabilities.
