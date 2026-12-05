# Phase 3 handoff: integration

## A. Phase
**Phase 3: Integration**, 2026-12-05. **Status: complete except live-service verification, which is blocked on credentials** (F1). Stack as chosen: Next.js + MongoDB Atlas + Firebase Auth + Netlify Blobs.

## B. Completed
- **CMS ↔ API and site ↔ published content:** wired in Phase 2 and now verified end to end in a browser (C).
- **Demo-data audit (T-303):**
  - no sample messages, demo notes, fake AI, local-only restore points or "demo" text remain in production code;
  - the last visitor-facing "Screenshot coming soon" and "PDF coming soon" fallbacks were replaced with plain labels ("Project", "Event", "Available on request").
- **End-to-end suite: 18 Playwright tests** (16 desktop, 2 phone) on a production build, with real MongoDB and the Firebase Auth emulator. They cover:
  - **Site:**
    - contact form → stored → visible in the CMS inbox, with honest delivery status;
    - invalid form → field errors, nothing sent;
    - project popup (open, arrow key, Escape);
    - a detail page for each of the 5 kinds, with JSON-LD; unknown slug → 404;
    - theme persists across a reload;
    - resume download counted → 302 → PDF;
    - Wilder's menu and contact helper send a real message.
  - **CMS:**
    - owner-only sign-in;
    - edit → autosave → publish → live without a redeploy;
    - media upload and removal; a fake image is refused;
    - the old site's backup is recognised and previewed (cancel changes nothing);
    - a restore point is saved and listed;
    - notes are created, saved on the server and deleted;
    - invalid content (a `javascript:` link) is never saved, and the field shows why;
    - the System check runs and reports missing keys honestly.
  - **Phone:**
    - the CMS uses the tab bar and More sheet;
    - the site popup opens as a sheet, and Wilder stays off.
- **Deployment smoke test** (`npm run smoke -- <url>`): 12 checks, no secrets needed.
  - health and database;
  - home page content and JSON-LD;
  - security headers and CSP;
  - sitemap, robots and llms;
  - a detail page, and a 404;
  - the CMS has a noindex header;
  - admin API 401;
  - cross-site contact 403;
  - media traversal 404.
  - For you, and for the CI deploy job in Phase 4.

## C. Verified
- Playwright **18/18**, run twice with no flakes.
- Vitest **99/99**.
- Smoke test **12/12** on the local production build.
- Type check, lint, Prettier and the build are clean.

## D. Test results
- Unit 33 · integration 66 · e2e 18 · smoke 12. All pass.
- No new bugs were found by the e2e suite. The two failures during writing were test-side: an import shape, and Next's route announcer also having `role="alert"`.

## E. Security review
New tests now prove these behaviours in a real browser:
- a non-owner is refused;
- invalid links are never stored;
- fake images are refused at upload;
- cross-site contact posts and anonymous admin calls are refused on the built app.

The e2e helper that clears rate limits refuses any database whose name contains `prod`.

## F. Issues (unresolved, nothing hidden)
1. **Blocked: live services.** None of the following has been called for real:
   - Google sign-in on your Firebase project;
   - Atlas cloud (`portfolio2_prod`);
   - Resend email, Telegram, Gemini, Turnstile;
   - Netlify Blobs, the weekly scheduled function, and cache refresh on Netlify.

   They need your keys, which belong in Netlify's environment variables (never in chat). Once they are set on a deploy, the CMS **System check** page tests each one and says what is still wrong. `npm run smoke -- <url>` checks the public side.
2. **Old-site import:** not applied to the draft. The seed already contains that data (text from the design handoff, images and resumes from the backup). The preview works; merge or replace from Backup & import only if you want something it is missing.
3. Content gaps (yours): the News Without the Noise images, journey photos, Press mentions, one project without screenshots.

## G. Files / architecture
- `tests/e2e/{helpers.ts,cms-publish.spec.ts,cms-tools.spec.ts,site.spec.ts,layout.phone.spec.ts}`, `playwright.config.ts`.
- `scripts/smoke.mjs` (`npm run smoke`).
- Label fixes in `src/components/site/{chrome,sections}.tsx` and `src/components/detail/DetailPage.tsx`.

## H. Environment (names only)
Unchanged. Every variable to set on Netlify is listed in `.env.example`, and the System check names any that are missing.

## I. Test accounts
- Emulator users only (`e2e-owner@example.com`, `visitor-…@example.com`); they exist only while the emulator runs.
- No real accounts were created.

## J. Backend summary
Unchanged from Phase 2.

## K. Storage summary
Unchanged from Phase 2. Upload, display and removal are proven end to end on the local `fs` driver.

## L. Completion checklist
- [x] CMS edit → publish → public change, verified end to end
- [x] Contact message persists and reaches the inbox (e2e)
- [x] No demo data in production paths (audit)
- [x] E2E coverage of the main site, CMS and phone flows
- [ ] Live third-party services verified (blocked: keys)

## M. Next phase (Phase 4: verify and ship)
1. CI on GitHub Actions:
   - quality checks (types, lint, format);
   - unit and integration tests with a MongoDB service and the Auth emulator;
   - e2e tests;
   - security scans (npm audit, gitleaks, CodeQL);
   - build;
   - deploy to Netlify on `main` only, if the secrets are present;
   - smoke test of the deployed URL.
2. `netlify.toml`: Next.js runtime, the scheduled function, headers; Dependabot; a weekly security scan.
3. Accessibility pass; final `SECURITY.md`, `DEPLOYMENT.md`, `README.md` and `HANDOFF.md`.
4. When your keys exist: one live pass with the System check and the smoke test.

## N. Next-phase handoff
- **Read first:** `PROJECT_STATE.md`, `DECISIONS.md`, this file, then `PHASE-2.md` (section N has the local setup and conventions).
- **Run everything:**
  ```bash
  npx tsc --noEmit && npx eslint . && npx prettier --check . && npx vitest run --coverage && npm run build && npx playwright test --trace off && npm run smoke
  ```
- **Before e2e:** the Auth emulator and MongoDB must be running (Phase 2, section N). Playwright reuses a server on port 3100, or starts `next start` itself.
