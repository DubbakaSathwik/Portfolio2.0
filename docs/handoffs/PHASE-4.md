# Phase 4 handoff: verify and ship (final)

## A. Phase
**Phase 4: Verify and ship**, 2026-12-05. This is the last planned phase.

**Status: the code is ready to deploy. Going live waits on your keys and secrets** (F1); `DEPLOYMENT.md` is the step-by-step guide. The agent did not deploy anything.

## B. Completed
- **CI/CD (`.github/workflows/ci.yml`):**
  - quality: types, lint, format, `npm audit`;
  - unit + integration tests on a MongoDB 7 service with the Auth emulator;
  - e2e + accessibility + smoke on a production build;
  - gitleaks;
  - **deploy only on `main`** after every job passes. It fails with a clear message if the secrets are missing, runs migrations, deploys with Netlify CLI 27.23.0, then smoke-tests the live URL.
- **Other workflows and config:**
  - `codeql.yml` (security-extended; `main`, pull requests, weekly);
  - `security-scheduled.yml` (weekly audit + full-history gitleaks);
  - `dependabot.yml` (npm weekly, Actions monthly);
  - `netlify.toml` (Next.js runtime plugin pinned as a dev dependency, scheduled functions folder, Node 22).
- **Accessibility pass** (axe-core, WCAG 2.1 A/AA):
  - cards no longer nest links inside a `role="button"`. Each card's title is a real button, the whole card stays clickable with a mouse, and the demo/GitHub links are their own controls;
  - light-mode text contrast raised to 4.5:1 with the smallest change. Muted grey `#66778A` → `#556474`; orange text → `#9A4A12`, a tone the design already used for hover. Bright orange is kept for buttons, icons and accents;
  - 5 automated a11y tests.
- **Secret scan:** one false positive (a forged test token) was reviewed. The test now builds it at runtime, and its old commit is listed in `.gitleaksignore`.
- **Docs:**
  - `README.md`;
  - `DEPLOYMENT.md`: Atlas, Firebase, every key, Netlify, GitHub secrets, first deploy, admin grant, domain move, rollback, credits;
  - `SECURITY.md` (CSP, CMS, accessibility, CI scanning);
  - `TEST_REPORT.md`, `FEATURE_MATRIX.md`, `PROJECT_STATE.md`.

## C. Verified
- **GitHub Actions run 47482591738** (commit `d512a8a`): every job green on GitHub's runners. Deploy was skipped (not `main`), as designed.
- **Locally:** Vitest 99/99 · Playwright 23/23 · smoke 12/12 · `npm audit` 0 · actionlint clean · gitleaks clean after review · build OK.

## D. Test results
| Suite | Result |
|---|---|
| Unit | 33 ✅ |
| Integration (real MongoDB, Auth emulator) | 66 ✅; coverage 89 % lines |
| E2E (production build) | 18 ✅ |
| Accessibility (axe, WCAG 2.1 AA) | 5 ✅ |
| Smoke (`npm run smoke`) | 12 ✅ |

## E. Security review
Summarised in `SECURITY.md`:
- owner-only auth checked on every admin call;
- strict validation in the browser and on the server;
- rate limits with hashed IPs only;
- Turnstile;
- upload magic-byte checks;
- SSRF guard;
- CSP and security headers;
- no secrets in the bundle, logs or System check output;
- production refuses emulator settings;
- secret scanning and dependency audit on every push;
- CodeQL on `main`, pull requests and weekly.

Accepted risks are listed with review dates.

## F. Issues (unresolved, nothing hidden)
1. **Not live yet.** Needs your keys and secrets (`DEPLOYMENT.md` steps 1–5): Atlas `portfolio2_prod` user; Firebase web config + service account; Turnstile; and optionally Resend, Telegram and Gemini. Then `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID`, `MONGODB_URI` and `MONGODB_DB` as GitHub secrets.
2. **Never exercised against the real services:** Google's sign-in popup, Netlify Blobs, the weekly schedule, and cache refresh on Netlify. They run for the first time on the first deploy. The CMS **System check** and `npm run smoke -- <url>` verify them then.
3. **CodeQL has not run yet.** It triggers on `main`, on pull requests and weekly.
4. **CodeRabbit review not run:** the CodeRabbit connection is missing the "review" permission (see the chat for options).
5. **Content gaps (yours):** News Without the Noise images, journey photos, Press mentions, one project's screenshots.
6. **Visual change for accessibility:** highlighted words are a deeper orange in light mode (B).

## G. Files / architecture
- `.github/workflows/{ci,codeql,security-scheduled}.yml`, `.github/dependabot.yml`, `netlify.toml`, `.gitleaksignore`.
- `tests/e2e/a11y.spec.ts`.
- Card markup in `src/components/site/sections.tsx`; contrast overrides in `src/styles/overrides/{site,project,cms}.css`.
- `README.md`, `DEPLOYMENT.md`, `SECURITY.md`.

## H. Environment
- Every variable, and where to get it: `DEPLOYMENT.md` §4 and `.env.example`.
- **GitHub secrets:** `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID`, `MONGODB_URI`, `MONGODB_DB`.
- **Optional:** a `production` environment approval rule.

## I. Test accounts
None real. After the first deploy, grant yourself the owner role with `npm run admin:grant -- <your-google-email>` (DEPLOYMENT.md §6).

## J. Backend summary
- Unchanged.
- Migrations now run automatically in the deploy job before each deploy (idempotent).

## K. Storage summary
- Unchanged.
- `STORAGE_DRIVER=blobs` is required in production (enforced at startup).

## L. Completion checklist
- [x] All suites green locally and on GitHub Actions
- [x] Security checklist (`SECURITY.md`) complete; secret scan and audit in CI
- [x] Accessibility: 0 WCAG 2.1 AA violations on the scanned pages
- [x] Documentation complete (README, DEPLOYMENT, SECURITY, TEST_REPORT, DECISIONS, PROJECT_STATE, handoffs)
- [x] Status reported truthfully: **ready to deploy, not deployed, live services unverified**
- [ ] Live deploy and live-service verification (yours: keys + merge to `main`)

## M. What happens next (owner)
1. Follow `DEPLOYMENT.md` steps 1–5 (about 30–45 minutes).
2. Merge this branch into `main` through a pull request. CI deploys and smoke-tests the site; CodeQL runs on the pull request.
3. Sign in at `/cms`, grant yourself the owner role, run **System check** until it's green, and publish.
4. Add your content and the missing images, then move `dubbakasathwik.in` when you're ready (§7).

## N. Handoff for any future session
- **Read first:** `PROJECT_STATE.md`, `DECISIONS.md`, `DEPLOYMENT.md`, then the handoffs.
- **Local setup:** `PHASE-2.md` section N.
- **All checks:** `README.md` → Checks.
- **The stack is fixed:** Next.js on Netlify + MongoDB Atlas + Firebase + Netlify Blobs; no FastAPI, no Supabase.
- **Never deploy** outside the CI job, and never weaken checks to pass them.
