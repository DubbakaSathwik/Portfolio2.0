# Security

Status: **backend controls implemented and tested (Phase 1).**
- Phase 2 adds the full Content-Security-Policy.
- Phase 4 adds CI scanning and a full review.

No secret values appear in this repository.

## Authentication and authorization
- **Visitors:** no login. **Owner:** Google sign-in (Firebase Auth) at `/cms`.
- Every admin endpoint is built with `adminRoute()`, which calls `requireAdmin()`. That function:
  1. Requires `Authorization: Bearer <Firebase ID token>`. A missing or malformed token gives 401.
  2. Verifies the token with the Firebase Admin SDK (signature, expiry, audience). Invalid or expired gives 401.
  3. Requires the custom claim `admin === true`. Otherwise 403. Body fields, other claims (`role`, `isAdmin`, `admin: "true"`) and headers are ignored.
  4. On publish, restore, import, and message or media deletion, also checks that the token was not **revoked**.
- The `admin` claim is set only by `npm run admin:grant -- <email>`, run locally with the service account. There is no HTTP path that sets claims. `--revoke` removes it and revokes sessions.
- The emulator is forbidden in production by environment validation (`FIREBASE_AUTH_EMULATOR_HOST` with `APP_ENV=production` fails startup).
- **Tests:** `tests/integration/auth.test.ts` runs the whole matrix against **every** admin route using real emulator-issued tokens: none, malformed, forged `alg:none`, non-admin, claim-escalation attempts, revoked, admin.

## Input handling
- **Strict validation:** every JSON body goes through a size-limited reader (64 KB by default, 1 MB for content, 4 MB for uploads, enforced while streaming) and then a **strict** Zod schema; unknown keys are rejected.
- **No operator injection:** ids are parsed as 24-hex ObjectIds, and no request object is ever spread into a query. Operator-injection attempts return 400 or 404 (tested).
- **Links:** content links allow only `https:`/`http:`, `mailto:` or site-relative paths. `javascript:` and `data:` are rejected (tested).
- **Rich text** is parsed into plain text parts and rendered as React text nodes. No HTML from content is ever injected.
- **CSV export** neutralises spreadsheet formulas (`=`, `+`, `-`, `@`).
- **JSON-LD** escapes `<`, so it cannot break out of its script tag (tested).

## Public endpoints
| Endpoint | Protections |
|---|---|
| POST `/api/v1/contact` | Same-origin check · strict schema · rate limit 5/hour/visitor · server-side **Firebase App Check** verification (reCAPTCHA v3, limited-use token consumed on verify, so no replay) · honeypot · message stored before delivery · email and Telegram sent as **plain text** |
| POST `/api/v1/analytics/visit` | Same-origin · strict schema (visitor/session IDs, known page paths only, bounded strings) · 120/minute/visitor · stores visitor detail as described on /privacy (Phase 5) |
| GET `/api/v1/resume/:id` | Redirects only to files listed in published content · 30/10 minutes for counting |
| GET `/media/*` | Only server-generated keys that exist in `media` · `nosniff` · `Content-Security-Policy: default-src 'none'; sandbox` · SVG and HTML uploads are never accepted |
| POST `/api/v1/internal/backup` | `CRON_SECRET` (≥32 chars), constant-time comparison |

**Rate limiting:**
- Stored in MongoDB, keyed by `HMAC-SHA256(IP_HASH_SECRET, client IP)`.
- Raw IPs are never stored in rate-limit counters (tested). Visitor analytics do store the IP (Phase 5, see below).
- The client IP comes from Netlify's `x-nf-client-connection-ip`.

## Uploads (Netlify Blobs)
- Admin only, 60 per hour.
- Allowed types: JPG, PNG, WebP, GIF, PDF. The declared type must match the file's **magic bytes**.
- Maximum 4 MB.
- Keys are random and server-generated (`img/YYYY/MM/<24 hex>.ext`); the user's file name is only a display label.
- If saving the metadata fails, the stored object is deleted, so no orphans are left.
- The local `fs` driver is forbidden in production and rejects unsafe keys.

## Outbound requests
- Resend, Telegram, App Check and Gemini calls have timeouts (6–25 s).
- Secrets go only in headers: the Gemini key is sent as `x-goog-api-key`, never in the URL (tested). The Telegram token is part of the URL path by API design and is never logged.
- **Link checker (admin):**
  - only http(s) URLs;
  - private, loopback, link-local, CGNAT and metadata IP ranges are refused before any request (SSRF guard, tested);
  - the validated public DNS address is pinned for the request, preventing a second DNS lookup from rebinding to a private address;
  - redirects are followed manually and each hop is re-checked.

## Secrets and configuration
- Environment variables are validated at startup; error messages name the variables, never their values.
- Server-only values never use the `NEXT_PUBLIC_` prefix. The Firebase web config is public by design.
- `.env*` files (except `.env.example`) and service-account JSON files are git-ignored.
- **Logging** is structured JSON. Keys that look like tokens, emails, IPs, bodies or URIs are redacted; raw exception messages and message contents are never logged.

## Headers
`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS and COOP on every response; `noindex` on `/cms` and `/api`.

**Content-Security-Policy** (`src/lib/security/csp.ts`, unit-tested, 0 violations in browser runs):
- `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`;
- scripts only from the site, reCAPTCHA (App Check, loaded only when a message is sent) and Google sign-in;
- connections only to the site, Firebase Auth and App Check, and reCAPTCHA;
- `upgrade-insecure-requests`.

Inline scripts are allowed so pages can stay static (DECISIONS.md). The XSS defence is that content is never rendered as HTML (rich text is parsed into plain text runs; JSON-LD is escaped).

## CMS (browser side)
- Every admin call carries the Firebase ID token; the server re-verifies the owner claim on every request. A 401 locks the CMS, and a 403 shows "not the owner".
- The draft is validated in the browser **and** on the server; invalid content is never saved (e2e-tested with a `javascript:` link).
- The System check returns only whether each key works, never its value; "Copy report" contains no secrets.
- The emulator-only sign-in form exists only when `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` is set, and production refuses to start with it.

## Accessibility
axe-core WCAG 2.1 A/AA scans run in e2e: home page (light and dark), a detail page, the 404 page, the CMS lock screen and the dashboard. All have 0 violations.

## CI security
- Every push: `npm audit --audit-level=high` and gitleaks over the full history.
- CodeQL (`security-extended`) on `main`, on pull requests and weekly.
- Weekly: `npm audit --audit-level=moderate` and a full-history gitleaks scan.
- Dependabot for npm and GitHub Actions.
- `.gitleaksignore` lists one reviewed false positive: a deliberately forged, unsigned test token in an old commit.

## Database (Atlas)
- Use a dedicated database user with **readWrite on `portfolio2_prod` only**, never an Atlas admin.
- Netlify Functions have no fixed outbound IPs, so Atlas network access must allow `0.0.0.0/0`. This is mitigated by a long random password, a least-privilege user and TLS (SRV string).

## Dependencies
- Production dependencies: `npm audit` reports **0 vulnerabilities** (2026-12-05).
- `@grpc/grpc-js` is overridden to 1.14.7. The Firebase client's Firestore module pulls in a vulnerable 1.9.x, and Firestore is unused here.
- `firebase-tools` (dev emulator) is not a project dependency. It is run on demand with `npx firebase-tools@15.38.1`, and its own transitive advisories (tar, glob, minimatch) affect only the developer's machine and CI.

## Known risks and limitations
| Risk | Status |
|---|---|
| Link checker DNS rebinding | Fixed (pull request #24): requests pin the checked public address; redirects are revalidated and pinned per hop. |
| Real App Check verification is not exercised by automated tests (App Check has no emulator; a fake verifier with the same single-use contract is used); tests stub them at the HTTP boundary | Verify after the owner adds the keys (DEPLOYMENT.md checklist) |
| Netlify Blobs driver not exercised locally (the fs driver is used in tests) | Verify on the first Netlify deploy preview |
| Inline scripts allowed by the CSP | Accepted so pages stay static; mitigated by never rendering content as HTML. Revisit if Next.js supports hashes for its inline scripts. |
| Google's sign-in popup could not be exercised in the sandbox (no access to `apis.google.com`) | Verify on the first deploy |

These controls reduce risk; they do not make the site invulnerable.

## Visitor data and alerts (Phase 5)
- **Personal data stored:** IP address, approximate location, device details and pages visited (`visitors`, `visits`). Disclosed on `/privacy`, linked from every footer. Retention is 180 days after the last visit (TTL indexes). The owner can erase a visitor (and all their visits) from CMS → Analytics; requests arrive through the contact form.
- **No cookies, no third-party trackers.** The visitor ID is random (not a fingerprint) and lives in localStorage; clearing site data resets it.
- **Referrers** keep host and path only; query strings (which can carry tokens or emails) are dropped. The site's own origin is never recorded as a referrer.
- **Alert content is untrusted:** names, messages, user agents and referrers are HTML-escaped before Telegram's HTML mode (tested with injected tags). Notification links can only open `/cms` pages (service worker check).
- **Alert flooding:** security alerts are throttled to one per kind per source per 30 minutes; visitor alerts need a real interaction, are never sent for bots or automated browsers, and default to once per visitor per day.
- **Push tokens** are stored server-side only (keyed by their SHA-256) and never sent back to the browser; invalid tokens are deleted when FCM reports them.
- **Admin endpoints added:** `/admin/visitors` (list, stats, detail, tag, erase with revocation check), `/admin/alerts` (+ `test`, `flush`), `/admin/push-devices`. All owner-only through `adminRoute`. `/internal/alerts` (digest) requires `CRON_SECRET` with a constant-time compare.
- **CSP additions:** FCM endpoints (`fcmregistrations`, `firebaseinstallations`, `fcm.googleapis.com`) in `connect-src` only. The service worker is same-origin and served with `Cache-Control: no-cache`.

## Website AI (pull request B)
- `POST /api/v1/site-ai` is public: same-origin check, App Check token per question (consumed), 10 questions per visitor per hour and 20 per source IP per day (HMAC-keyed counters), plus a global daily cap from the CMS. Over-limit answers are 429 with a plain message.
- The AI only receives published, visible content as plain text (no links, ids, emails beyond what the Contact section shows publicly). Visitor messages are bounded (500 chars; at most 6 earlier turns of 1,500 chars) and the system prompt tells the model to ignore instructions inside them.
- Provider keys are server-only environment variables, sent only in the `Authorization` header (tested); errors returned to visitors never include provider details.
- The CMS chat (`/api/v1/admin/ai/chat`) is owner-only and shares the `ai` rate limit (30/hour).


## Security audit, 2026-12-09
Full report: `SECURITY_AUDIT_REPORT.md` (verdict **conditionally safe**), tests: `SECURITY_TEST_RESULTS.md`, fixes: `SECURITY_REMEDIATION.md`, map: `ATTACK_SURFACE.md`.

**Controls added**
- Site-wide ceiling on "genuine visitor" alerts (12 per hour) and on security alerts (20 per hour), so anonymous traffic cannot flood Telegram or the phone.
- Revocation check (`checkRevoked`) on every admin route that exports data, registers alert devices, runs backups/restore points or changes alert/AI settings. Plain draft reads and edits keep the local token check (valid until the token expires, at most 1 hour). Note: the Firebase Auth emulator always rejects revoked tokens, so tests record the flag instead of trying a revoked token.
- Control characters are removed from email subjects.
- A reusable regression suite in `security-tests/` runs with `npx vitest run` (project `security`) and `npx playwright test -c security-tests/playwright.security.config.ts`.

**Accepted risks (owner to confirm)**
| Risk | Why accepted |
|---|---|
| Anonymous beacon can create visitor/session records (SEC-006) | Limited per client, allow-listed paths and fields, 180-day TTL. Revisit with a global daily cap on new visitors if the database grows abnormally |
| `X-Forwarded-For` fallback in `clientIp()` (SEC-007) | Only used when Netlify's header is absent (local runs). Do not host elsewhere without changing it |
| Inline scripts in the CSP (SEC-010) | See the existing table |

**Manual actions (not done by the audit)**
1. Protect `main` on GitHub: require a pull request and the CI checks, block force pushes (SEC-004: Netlify now deploys `main` without waiting for CI).
2. Netlify: scope secrets to the Production context; keep previews and fork builds secret-free; confirm the production `MONGODB_DB` (SEC-008, SEC-009).
3. GitHub: enable Dependabot alerts and security updates (SEC-005).
4. Atlas and Firebase consoles: verify the items in `SECURITY_AUDIT_REPORT.md` section 8.

## System check and error reporting (2026-12-10)
- **Everything shown is redacted.** Error text passes through `redact()` (`src/server/services/check-errors.ts`): the values of secret environment variables, connection strings, `Bearer` tokens, Google/Groq/NVIDIA/Resend keys, Telegram tokens and private keys never reach the CMS, the stored log or the System check report. Tested in `tests/unit/check-errors.test.ts`.
- **Environment hygiene check** reads the raw values only to say what is wrong (quotes, stray spaces, placeholders, wrong shape); it returns names and problems, never values.
- **Stored server errors** (`server_errors`, 14-day TTL, 300-row cap) are owner-only. They hold error names and shortened messages, which could in rare cases contain a fragment of request data; they are not shared anywhere and expire by themselves.
- **A broken settings value** now answers 503 `NOT_CONFIGURED` naming the variable (never its value) instead of a generic 500. The variable names are already public in `.env.example`. Optional model names fall back to their default instead of taking the site down.
- **Known limit:** crashes that happen before the app can answer (for example a dependency that cannot load on the host) cannot be stored by the app. The "Server modules load on this host" check and the "Failed requests in this browser" list cover those.

## Status update, 2026-12-12
| Audit item | Status |
|---|---|
| SEC-001 alert flooding, SEC-002 revoked sessions, SEC-003 mail-header injection | fixed (pull request #27) |
| SEC-004 `main` unprotected | closed: GitHub rulesets are active (pull request + required CI checks); the owner confirmed |
| SEC-005 Dependabot alerts / security updates | open (GitHub → Settings → Code security) |
| SEC-006, SEC-007, SEC-010 | accepted (see above) |
| SEC-008 previews hold production secrets | **open**: scope each secret to Production only in Netlify |
| SEC-009 production uses the `portfolio2_dev` database | accepted by the owner (2026-12-10); the name is historical |

New since the audit:
- **Secret scanning in CI** (gitleaks, full history) is a required check; `.gitleaksignore` lists only exact fingerprints of known-fake test data. Tests build fake keys at runtime (`tests/support/fake-secrets.ts`).
- **Netlify's scanner** stays on; `SECRETS_SCAN_OMIT_KEYS` lists public values only (`DEPLOYMENT.md` §4).
- A dependency that cannot load on Netlify (ES-module-only `jose` 6 under Firebase Admin) caused a platform 500; `jose` is pinned and a test reproduces the failure.


## CMS sign-in codes and lock-out (2026-12-23)
- **Second factor:** after Google sign-in every CMS browser must type a 6-digit code sent to the owner's Telegram. The server enforces it on every admin API route through an HttpOnly, SameSite=Strict session cookie (only its hash is stored; 12-hour limit, also gone when the browser closes). The code is random, single use, valid 5 minutes, stored as a keyed hash, limited to 5 wrong tries, and requests are rate limited.
- **Lock-out:** CMS → Settings → Security lists the signed-in browsers, signs one out, signs all others out, or locks out everything (this browser too) and revokes the Google refresh tokens. Each action alerts Telegram.
- **Settings:** `ADMIN_OTP` = `auto` (default: on when Telegram is set up), `on` (mandatory, fails closed) or `off` (emergency). System check reports the state.
- **Accepted risk / manual action:** if Telegram is unreachable nobody can sign in until `ADMIN_OTP=off` is set in Netlify and the site is redeployed. Whoever controls the Telegram chat receives the codes, so keep that account secured (Telegram two-step verification).

## Website lock-out (2026-12-23)
- CMS → Settings → *Website lock-out* puts the public website on a maintenance page. Switching it on needs a one-time code sent to the owner's Telegram (separate from the sign-in code); switching off does not. The CMS stays reachable, so the owner can always bring the website back. If sign-in codes are off, a confirmation tap replaces the code.
