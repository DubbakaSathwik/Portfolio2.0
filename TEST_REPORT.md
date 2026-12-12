# Test report

## Environment (2026-12-05)
- Node 22.23.5, npm 10.9; Linux container.
- **MongoDB 7** in Docker (`mongo:7`); test database `portfolio2_test`, dropped and re-migrated per test file.
- **Firebase Auth emulator** (`firebase-tools@15.38.1`, project `demo-portfolio`). Tokens are real emulator-signed ID tokens.
- Third-party HTTP (Resend, Telegram, Turnstile, Gemini) is stubbed at the `fetch` boundary. This proves our request and response handling, **not** connectivity to those services.

## After Phase 6 (2026-12-12): security audit, Netlify fixes, System check
| Command | Result |
|---|---|
| `npx tsc --noEmit` · `npx eslint .` · `npx prettier --check .` · `npm audit` | ✅ clean · 0 vulnerabilities |
| `npx vitest run --coverage` | ✅ **265 / 265** in 30 files (unit, integration on real MongoDB 7 and the Auth emulator, security). Coverage lines 93.3 % · branches 77.1 % (thresholds 85 / 82 / 85 / 68, unchanged) |
| GitHub CI on pull request #29 | ✅ quality · unit + integration · E2E + accessibility (production build) · gitleaks (full history) · CodeQL |
| Netlify deploy preview + CMS → System check | ✅ built; 17 OK, 0 faults (5 warnings are owner setup items) |

New suites: `security-tests/` (alert flooding, injection, mass assignment, prototype pollution, uploads, internal endpoints, races, revoked sessions, AI request boundary, stored XSS in a real browser), `tests/unit/firebase-admin-load.test.ts` (reproduces the Netlify module-load crash), `tests/unit/check-errors.test.ts`, `tests/integration/system-check-errors.test.ts` and `tests/integration/server-errors.test.ts`.

**Verified on Netlify (preview) by the owner:** Firebase Admin routes (the 500 is fixed), Atlas reads and writes, Blobs, App Check, Telegram, NVIDIA, Groq, Gemini. **Not covered by automated tests:** real email delivery (Resend not set up yet), phone push, Chrome's install prompt.

**Known limit of the agent's container:** its Chromium is older than Playwright expects, so the browser suite runs in GitHub CI, not there.

## After Phase 5 (2026-12-05): usage panel, photo order, popup arrows
- Vitest **156 / 156** (`tests/integration/usage.test.ts`: counters count only accepted sends, India-time month, the report's database/files/month/history, owner-only).
- Playwright **30 / 30** (new: popup previous/next with wrap-around; Media cover, ‹ › and drag-and-drop order).

## Phase 5 (2026-12-05): analytics, alerts, installable CMS
| Command | Result |
|---|---|
| `npx tsc --noEmit` · `npx eslint src tests` · Prettier | ✅ clean |
| `npx vitest run --coverage` | ✅ **153 / 153**: unit 57, integration 96. Coverage lines 91.4 % · statements 89.3 % · functions 93 % · branches 73.5 % (thresholds 85 / 82 / 85 / 68, unchanged) |
| `npx playwright test` (production build) | ✅ **28 / 28**, including axe scans of `/privacy`, Analytics, a visitor and Alerts |
| `npm run migrate` (dev database) | ✅ 0004 applied (old alert switches carried over, 24 documents cleaned) |

New tests: `tests/unit/visitor-and-alerts.test.ts` (user agents, bot/automation check, Netlify geo header, India-time day, alert settings, HTML escaping and every alert design, digest size limit) and `tests/integration/visitors-alerts.test.ts` (visit beacon, once-per-day / first / every rules, bots never alert, switches, test sends, digest queue + flush + overdue + scheduled endpoint, security alerts throttled, push devices with the FCM client stubbed and dead tokens removed, Analytics list/stats/detail/tag/erase, publish summary, migration 0004). Bugs they found and fixed: macOS versions written with dots (Firefox) were cut short; an "engaged" signal could arrive before its page view was stored (the browser now waits for the view); inner-element scrolls did not count as interaction.

**Not verified here (needs the live services):** Netlify's location header, real Telegram delivery of the new designs, FCM delivery to a real phone, Chrome's install prompt on a phone.

## Commands and results (Phase 1)
| Command | Result |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errors (strict, `noUncheckedIndexedAccess`) |
| `npx eslint .` | ✅ 0 errors, 0 warnings |
| `npx vitest run --coverage` | ✅ **84 / 84 passed**: unit 27, integration 57 |
| Coverage (src/lib + src/server) | Lines 90.1 % · Statements 86.9 % · Functions 90 % · Branches 71.9 %. CI thresholds: 85 / 82 / 85 / 68 |
| `npm run build` | ✅ Next.js 16.5 production build; all 30 route files (37 handlers) and pages compiled |
| `npm run migrate` (dev database) | ✅ 2 migrations applied; re-run applies 0 |
| `npm audit` | ✅ 0 vulnerabilities |
| Smoke test of `next start` over HTTP | ✅ health up · home renders published content · robots.txt · sitemap with 35 URLs · admin without token 401 · cross-site contact 403 · resume redirect 302 → PDF 200 · image 200 · media path traversal 404 |

## What the tests cover
- **Unit (27):**
  - rich-text parser, including legacy typos and HTML staying text;
  - slugs (collisions, custom slugs, prototype-key safety);
  - link rules;
  - the legacy converter on the **real** 2026-11-09 backup (counts, images, resume mapping, no `data:` URLs);
  - seed validity and unique ids;
  - sitemap, robots and llms output;
  - JSON-LD script breakout;
  - CSV formula neutralising;
  - SSRF private-address detection;
  - AI prompt rules.
- **Migrations (6):** every migration recorded once · idempotent, also when re-executed directly · strict validators on every collection · unique and TTL indexes · valid seed · validators reject malformed documents.
- **Authorization (7):** all 27 admin handlers (21 route files, discovered automatically) against: no token, malformed or forged token, non-admin, claim-escalation attempts, admin, and a revoked token on publish.
- **Content (19):**
  - draft read and save;
  - 409 on a stale version;
  - field-level validation errors;
  - operator injection rejected;
  - 415 / 413 bodies;
  - publish → public content changes, a restore point is taken, the change list is cleared;
  - publish of a stale draft → 409, with no stray snapshot;
  - SEO files reflect the publish;
  - restore into the draft only;
  - malformed snapshot ids → 404;
  - legacy import preview, merge and replace;
  - JSON export → import round trip;
  - every export format;
  - activity log entries.
- **Public (11):**
  - contact: stored, email and Telegram attempted, and the **actual** delivery result recorded (Telegram down → `failed`); nothing configured → saved with `delivered:false`;
  - Turnstile failure → 403 with nothing stored;
  - validation messages, honeypot, cross-site 403;
  - rate limit 5 then 429 with Retry-After, per visitor, with no raw IP stored;
  - inbox pagination, status and delete;
  - analytics accepts only known paths and stores no personal data;
  - resume download count and redirect;
  - health.
- **Admin features (14):**
  - uploads: server-generated keys; nosniff and sandbox headers; SVG, HTML, mismatched magic bytes, empty and over-4 MB files rejected; delete removes the object and its metadata;
  - notes CRUD and validation;
  - Gemini: not-configured 503, success (key sent only in a header), quota and unreadable-answer 502s;
  - backups: run, list, download, traversal → 404; scheduled endpoint secret check;
  - health exposes no secrets;
  - link checker refuses private hosts;
  - architecture: no route, service or page imports the database; every admin route uses `adminRoute()`.

## Defects found by tests and fixed
| Defect | Fix |
|---|---|
| `robots.txt` de-duplicated `Disallow: /` lines, so only the first blocked AI crawler was actually blocked | Each blocked crawler now gets its own group |
| `### heading` followed by text on the next line swallowed that text into the heading (blog articles) | Line-based heading parser |
| A publish rejected with 409 still created a "Before publish" restore point | Version checked before the snapshot |
| The link checker accepted `javascript:` URLs (Zod 4 `z.url()` allows any scheme) | Restricted to `http(s)` |

## Not yet run / limitations
- **Real external services** (Atlas cluster, the Firebase project, Resend, Telegram, Gemini, Turnstile, Netlify Blobs) have not been tested; no credentials have been supplied yet.
- **Not in this phase:** browser end-to-end tests and visual comparison (Phases 2–4), and CI on GitHub (Phase 4; not yet run).

## Phase 2 results (2026-12-05)
| Command | Result |
|---|---|
| `npx tsc --noEmit` | ✅ 0 errors |
| `npx eslint .` | ✅ 0 problems (React Compiler rules on; no suppressions added) |
| `npx prettier --check .` | ✅ clean (the vendored bot engine is excluded on purpose) |
| `npx vitest run --coverage` | ✅ **99 / 99**: unit 33, integration 66. Lines 89.2 % · Statements 86.7 % · Functions 91.5 % · Branches 68.7 % (thresholds 85 / 82 / 85 / 68) |
| `npx playwright test` | ✅ **2 / 2** on a production build + real MongoDB + Auth emulator: a non-owner is refused; edit → autosave → publish → visible on `/` without a redeploy |
| `npm run build` | ✅ |
| `npm audit` | ✅ 0 vulnerabilities |

**Visual review** against `design/handoff/screenshots`, using `scripts/dev/shots.mjs` (site) and `scripts/dev/cms-shots.mjs` (CMS):
- public site at 1440 / 834 / 390, plus the project page, popup, 404 and the Wilder bot;
- CMS at 1440 and 390: every page, including the lock screen and the new System check page.
- All runs report **0 console errors and 0 CSP violations**.

Differences from the design are intentional and listed in `docs/handoffs/PHASE-2.md` (F).

**Bugs found and fixed in this phase:**
- a stale "discard" request left a stray restore point;
- the "failed delivery" Telegram alert had no code path;
- the CMS sidebar was widened by a long account email;
- the System check reported the emulator's missing web config as a production problem.

## Phase 3 results (2026-12-05)
- `npx playwright test`: ✅ **18 / 18**, run twice with no flakes (16 desktop at 1440 px, 2 phone on Pixel 7).
  - Real MongoDB + Auth emulator + production build.
  - Covers site, CMS and phone flows (list in `docs/handoffs/PHASE-3.md`).
- `npm run smoke -- http://localhost:3100`: ✅ **12 / 12**.
- Vitest: ✅ 99 / 99 (unchanged).
- Not run: anything against live third-party services (no keys).

## Phase 4 results (2026-12-05)
- **GitHub Actions** (run 47482591738, commit d512a8a): ✅ every job passed on GitHub's runners.
  - Types/lint/format/audit;
  - unit + integration on a MongoDB 7 service with the Auth emulator;
  - e2e + accessibility + smoke on a production build;
  - gitleaks secret scan.
  - The deploy job was skipped (not `main`), by design.
- **Playwright 23/23:** 18 functional, plus 5 axe-core WCAG 2.1 A/AA scans (home light + dark, a detail page, 404, CMS lock + dashboard). All have 0 violations.
- **Vitest:** 99/99. **npm audit:** 0 vulnerabilities. **actionlint:** clean.
- **gitleaks:** 1 finding, reviewed as a false positive (a forged test token). The test now builds that token at runtime, and the old commit is listed in `.gitleaksignore`.
- **Fixed by the accessibility pass:**
  - nested interactive cards (the card title is now a real button);
  - card labels not matching their text;
  - text contrast below 4.5:1 in light mode.
- **Not run:** CodeQL (it runs on `main`, on pull requests and weekly); live third-party services (no keys).
