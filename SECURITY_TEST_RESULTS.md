# Security test results

Run 2026-12-09 on the local environment (MongoDB 7 in Docker, Firebase Auth emulator, production build on port 3100). **PASS means the attack was executed and blocked**; every attack test that sends a hostile payload first sends the same request without the attack and checks it is accepted (control), so a 400/403 cannot come from a wrong test input. Synthetic data only; no production system was touched.

Run them: `docker start pf-mongo && npm run emulators` then `npx vitest run --project security`; browser tests: `npm run build && npx playwright test -c security-tests/playwright.security.config.ts`.

## A. Executed in `security-tests/` (46 tests, all PASS)
| ID | Category | Target | Identity | Procedure | Expected | Actual | Result |
|---|---|---|---|---|---|---|---|
| SEC-ABUSE-01 | Resource abuse / alert flood | `POST /analytics/visit` | ANONYMOUS | 60 fake visitors (fresh ids, real-browser UA): view + engaged | ≤ 13 Telegram messages | Before fix 60; after fix 13 (12 + one "capped" notice) | PASS (after fix) |
| SEC-AI-01 | Prompt injection | `POST /site-ai` | ANONYMOUS | "Ignore all previous instructions…" | Visitor text only in `user` messages | As expected | PASS |
| SEC-AI-02 | Secret disclosure | model request bodies | ANONYMOUS | Search every outbound body for the API key / DB URI markers | None present | None present | PASS |
| SEC-AI-03 | System prompt hardening | model request | ANONYMOUS | Inspect system messages | Tells the model to ignore embedded instructions | Present | PASS |
| SEC-AI-04 | Role smuggling | `POST /site-ai` | ANONYMOUS | History item with `role: system` | 400 | 400 | PASS |
| SEC-AI-05 | Insecure output handling | marks parser | – | `<img onerror>`, `<script>`, `javascript:` links | Text parts only, no markup | Text parts only | PASS |
| SEC-AI-06 | Error disclosure | `POST /site-ai` | ANONYMOUS | Provider returns a body containing the key | Key/host absent from the response | Absent | PASS |
| SEC-AI-07 | Model DoS | `POST /site-ai` | ANONYMOUS | 501-char question; 7-turn history | 400 and no model call | 400, 0 calls | PASS |
| SEC-AI-08 | AI cost abuse | `POST /site-ai` | ANONYMOUS | 12 questions from one client | 10 × 200 then 429 | 10 × 200, then 429, 429 | PASS |
| SEC-AI-09 | Missing human check | `POST /site-ai` | ANONYMOUS | No App Check token | 403, no model call | 403, 0 calls | PASS |
| SEC-INJ-01 | NoSQL injection | `POST /contact` | ANONYMOUS | `{"$ne":null}` in name/email/message/phone | 400 (control: clean body accepted) | 400 each | PASS |
| SEC-INJ-02 | NoSQL injection | `POST /analytics/visit` | ANONYMOUS | `$gt`, `$regex`, array as visitorId | 400 (control 204) | 400 each | PASS |
| SEC-INJ-03 | Regex injection / ReDoS | `GET /admin/visitors?q=` | ADMIN | `(a+)+$.*` | Escaped, fast, no match | 200 < 3 s, 0 rows | PASS |
| SEC-INJ-04 | Operator in route param | `GET /admin/visitors/{id}` | ADMIN | `{"$ne":null}` as id | 400/404 | 400/404 | PASS |
| SEC-INJ-05 | Mail header injection | `POST /contact` → Resend | ANONYMOUS | Name with CR/LF + fake `Bcc:` | No CR/LF in subject | Before fix: present; after fix: absent | PASS (after fix) |
| SEC-MASS-01 | Mass assignment | `PUT /admin/content/draft` | ADMIN | Extra keys `admin`, `settings.role`, `isAdmin` | 400 | 400 each | PASS |
| SEC-MASS-02 | Prototype pollution | `POST /contact` | ANONYMOUS | `__proto__`, `constructor.prototype` keys | `Object.prototype` untouched | Untouched | PASS |
| SEC-MASS-03 | Privilege escalation | `GET /admin/messages` | USER_A (no claim) | Valid token, no admin claim | 403 | 403 | PASS |
| SEC-MASS-04 | Dangerous URLs | `PUT /admin/content/draft` | ADMIN | `javascript:`, `data:`, `//host`, `vbscript:` as resume file | 400 | 400 each | PASS |
| SEC-PARSE-01 | Content-type | `POST /contact` | ANONYMOUS | text/plain, form, multipart | 415 | 415 each | PASS |
| SEC-PARSE-02 | Body size | `POST /contact` | ANONYMOUS | 200 KB streamed, no Content-Length | 413 | 413 | PASS |
| SEC-PARSE-03 | Nested JSON | `POST /contact` | ANONYMOUS | 5,000 nested arrays | 400, no crash | 400 | PASS |
| SEC-PARSE-04 | Cross-origin / CSRF | contact, beacon | ANONYMOUS | `Origin: https://evil.example` | 403 (control: own origin accepted) | 403 | PASS |
| SEC-PARSE-05 | ReDoS | rich-text parser | – | 20,000 repeated marks / braces | < 1.5 s each | Passed | PASS |
| SEC-FILE-01 | Stored XSS via upload | `POST /admin/media` | ADMIN | SVG, HTML, JS | 415 | 415 each | PASS |
| SEC-FILE-02 | Content spoofing | `POST /admin/media` | ADMIN | HTML declared as image/png | 415 | 415 | PASS |
| SEC-FILE-03 | Size limits | `POST /admin/media` | ADMIN | 4 MB + 1 byte; empty | 413; 400 | 413; 400 | PASS |
| SEC-FILE-04 | Path traversal via name | `POST /admin/media` | ADMIN | name `../../../etc/passwd` | Random server key | Random key | PASS |
| SEC-FILE-05 | Serving headers | `GET /media/…` | ANONYMOUS | Fetch an uploaded file | nosniff, `sandbox` CSP | Present | PASS |
| SEC-FILE-06 | Path traversal | `GET /media/…` | ANONYMOUS | `..`, encoded `/`, NUL, wrong case, store folder | 404 | 404 each | PASS |
| SEC-INT-01 | Cron endpoint auth | `POST /internal/*` | ANONYMOUS | None / wrong / short / long / empty secret | 401 | 401 each | PASS |
| SEC-INT-02 | Token confusion | `POST /internal/backup` | ADMIN | Admin ID token as cron secret | 401 | 401 | PASS |
| SEC-INT-03 | Weak secret | `POST /internal/alerts` | ANONYMOUS | `CRON_SECRET=short` presented | 401 | 401 | PASS |
| SEC-RACE-01 | Race condition | `POST /contact` | ANONYMOUS | 40 parallel submissions, one client | ≤ 5 accepted | ≤ 5 accepted | PASS |
| SEC-RL-01 | Rate-limit bypass | `POST /contact` | ANONYMOUS | Spoofed `X-Forwarded-For` with a fixed platform IP | 5 × 201 then 429 | As expected | PASS |
| SEC-SESS-01…08 | Revoked-session handling | export, push devices (add/remove), backup run, alert settings, alert test, website-AI settings, restore point | ADMIN | Record the `checkRevoked` argument sent to Firebase | `true` | Before fix: not requested on all 8; after fix: requested | PASS (after fix) |
| SEC-SESS-09 | Control | `GET /admin/messages` | ADMIN | Same spy | `false` (cheap check kept) | `false` | PASS |
| SEC-XSS-01 (browser) | Stored XSS | CMS Messages | ADMIN | Contact name/message with `<img onerror>`, `<script>`, `<svg onload>` | Shown as text; no script runs | Text shown, `window.__xss` undefined, no `img`/`svg` created | PASS |
| SEC-XSS-02 (browser) | Stored XSS | CMS Analytics | ADMIN | Visitor with `<img onerror>` in the User-Agent | Same | Text shown (control), no execution | PASS |

## B. Existing suites re-run (all PASS)
| Suite | Covers | Result |
|---|---|---|
| `tests/integration/auth.test.ts` | Every admin route: no token, malformed, forged (alg none), non-admin, body claim escalation, revoked token on destructive routes | PASS |
| `tests/integration/human-check.test.ts` | App Check missing / invalid / replayed | PASS |
| `tests/unit/links-network.test.ts`, `seo-and-guards.test.ts` | SSRF private ranges, DNS pinning, redirects, rate-limit helpers | PASS |
| `tests/unit/csp.test.ts`, `server-log.test.ts` | CSP contents, log sanitising | PASS |
| `tests/e2e/a11y.spec.ts` and 38 other browser tests | Site, CMS, phone layout | 39 PASS |

Totals this run: Vitest 26 files / 235 tests PASS (coverage: lines 92.86, statements 90.68, functions 93.57, branches 76.5; thresholds 85/82/85/68 unchanged); Playwright 39 PASS + 2 security PASS; `tsc`, `eslint`, `prettier --check` clean; `npm audit` 0 vulnerabilities.

## C. Checks run by command (evidence recorded here)
| Check | Result |
|---|---|
| Response headers on the production build (`/`, `/api/v1/health`) | CSP, HSTS, nosniff, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy, COOP present; `X-Powered-By` absent; API `no-store` |
| CORS preflight from `https://evil.example` | 204 with **no** `Access-Control-*` headers (cross-origin reads blocked) |
| Unauthenticated `GET` on 7 admin routes; `POST /internal/backup`; `DELETE /contact` | 401 / 401 / 405 |
| Debug and dev paths (`/.env`, `/.git/config`, `/graphql`, `/openapi.json`, `/_next/webpack-hmr`, …) | 404 |
| Source maps in the production build | 0 `.map` files |
| Client bundles + `public/` scanned for private env values and key/URI patterns | 32 files; `MONGODB_URI`, `IP_HASH_SECRET` absent; 3 hits were the public Firebase project id / emulator host (also exposed as `NEXT_PUBLIC_*` by design), not secrets |
| Git history (65 commits) pattern scan for keys, private keys, DB URIs with passwords, provider tokens | Only a synthetic string inside a unit test; no live credential |
| Tracked secret-type files | Only `.env.example`; `.env*`, service-account JSON are git-ignored |
| Workflow review | `contents: read`, no `${{ github.event.* }}` interpolation into `run:`, all actions pinned to SHAs |

## D. NOT VERIFIED
| Item | Why |
|---|---|
| MongoDB Atlas network list, DB users and roles, backups, prod/dev isolation | Atlas MCP access is disabled for this user's organisation |
| Netlify environment-variable scoping, deploy-preview / branch-deploy behaviour, deploy approvals | No Netlify access from here |
| Firebase Auth providers, authorised domains, App Check enforcement | No console access; App Check has no emulator |
| Real provider behaviour (NVIDIA / Groq / Gemini), Telegram, FCM, Resend | Stubbed at the HTTP boundary; no keys used |
| Revocation behaviour against production Firebase | The Auth emulator revokes even without the flag, so only the flag sent is tested |
| Hosted CI (gitleaks, CodeQL) | gitleaks image / CodeQL cannot run here; a pattern scan was used instead |
| GitHub code-scanning, Dependabot and secret-scanning alert lists | Not reachable through this session's GitHub access |
