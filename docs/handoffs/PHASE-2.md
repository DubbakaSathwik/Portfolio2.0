# Phase 2 handoff: frontend (public site + CMS)

## A. Phase
**Phase 2: Frontend**, completed 2026-12-05. It runs on the stack the owner chose: Next.js + MongoDB Atlas + Firebase Auth + Netlify Blobs. Sections J and K describe these services in place of Supabase and R2.

The CMS was wired to the real admin API in this phase, not to local demo state (DECISIONS.md). Phase 3 is therefore about live services and wider end-to-end tests, not rewiring.

## B. Completed
- **Design foundation:**
  - the design CSS is ported verbatim and scoped per screen (`.scr-main`, `.scr-pp`, `.scr-nf`, `.scr-cms`) by `scripts/dev/scope-css.mjs`;
  - fonts are self-hosted;
  - a pre-paint script prevents a flash of the wrong theme and repeat loader runs.
- **Public site (`/`):**
  - loader;
  - two-row header with sliding pill, scroll-spy and a 1.4 s nav lock;
  - section wheel;
  - all 12 sections, plus the footer;
  - detail popup (slideshow, keyboard, focus trap; bottom sheet on phones);
  - effects and doodles, which respect reduced motion;
  - light/dark mode;
  - contact form with Turnstile, a honeypot and field errors;
  - resume centre;
  - privacy-friendly analytics beacon.
- **Detail pages:** `/projects|events|creative|achievements|blog/<slug>`, with metadata and JSON-LD. Pages for newly published items render on demand.
- **404 page.**
- **Dynamic discovery files:** `sitemap.xml`, `robots.txt` and `llms.txt` are rebuilt from the live content on every request (owner request).
- **Wilder bot:**
  - the design's engine is vendored, and its tour, FAQ, lines, per-section vehicles, activities, resumes and role-matcher evidence come from the CMS and the content;
  - the contact helper sends real messages through Turnstile;
  - the résumé helper has a real download link;
  - demo-only text was removed.
- **CMS (`/cms`), every design page at laptop and phone size:**
  - lock screen with Google sign-in (owner claim only) and session-expiry handling;
  - dashboard: stats, quick actions, reminders, live "Needs attention" checks, activity, visitors over 7 days;
  - content: section order, show/hide, all fields, items with add/duplicate/reorder/delete, rich text with preview, social-link and fact tables, image/PDF upload fields;
  - Bot studio (6 tabs, with a tour preview);
  - media: screenshots uploaded to storage, cover picker, file library with "in use" status;
  - notes (server-stored, with reminders);
  - messages: inbox, delivery results, AI reply draft, `mailto:` reply, delete;
  - backup: exports, import with preview, restore points, weekly server backups with "Back up now";
  - SEO: page links, Google preview, overrides, profile, image alt text, robots, sitemap, llms.txt, Google setup. Every preview uses the same code as the live files;
  - AI assistant and "Ask AI" on fields (Gemini);
  - settings: site text, appearance, AI tone, Telegram alert switches, account;
  - publish and "discard all";
  - global search; deep links (`#section/projects/<id>`).
  - Autosave: ~0.8 s after each edit, validated in the browser first, with 409 conflict handling and a warning when leaving with unsaved edits.
- **System check page (your request, REQ-119):**
  - one click runs 17 live checks: database and migrations, Firebase service account and web config, storage, backups, cron secret, Turnstile, Resend, Telegram, failed deliveries, Gemini, content validity, unpublished changes, missing images, SEO;
  - each check gets OK / Warning / Problem / Not set up, with numbered fix steps and a link to the right console;
  - you can re-check a single item, and "Copy report" copies the results without any key values;
  - the same page has the link checker and the activity log.
- **Backend additions:**
  - `POST /api/v1/admin/content/discard` (tested);
  - the "failed delivery" Telegram alert is wired;
  - migration 0003 for the new design fields.
- **Full Content-Security-Policy** on every response.
- **Playwright e2e setup** (`playwright.config.ts`, `tests/e2e`).

## C. Verified
Each item below was checked by running something.
- Type check 0 errors; ESLint 0 problems; Prettier clean; production build OK.
- 99 Vitest tests on real MongoDB 7 and the Auth emulator.
- 2 Playwright tests on the production build:
  - a non-owner Google account is refused;
  - an owner edit autosaves, is **not** public before Publish, and is on `/` within seconds after Publish, with no redeploy.
- Browser review:
  - site at 1440 / 834 / 390, plus popup, project page, 404 and bot;
  - CMS at 1440 / 390;
  - all compared with the design screenshots;
  - **0 console errors and 0 CSP violations** in every run.
- The bot's contact helper delivered a message through the real API (local database).
- `npm audit`: 0 vulnerabilities.

## D. Test results
- **Vitest 99/99:**
  - 33 unit tests, now also covering the bot config builder and the CSP;
  - 66 integration tests, now also covering discard: stale request → 409 with no stray restore point, owner required.
  - Coverage: lines 89.2 %, statements 86.7 %, functions 91.5 %, branches 68.7 %. All thresholds pass.
- **Playwright 2/2** (see C).

Bugs found and fixed in this phase:
- a stale discard left a restore point;
- the failed-delivery alert had no code path;
- a long email widened the CMS sidebar;
- the System check flagged emulator mode as a production problem.

## E. Security review
- **CSP:**
  - `object-src 'none'`, `frame-ancestors 'none'`, `base-uri` and `form-action 'self'`;
  - scripts limited to the site, Turnstile and Google sign-in;
  - connections limited to the site, Turnstile and Firebase Auth.
  - Inline scripts are allowed on purpose, so pages can stay static (reasoning in DECISIONS.md and `src/lib/security/csp.ts`).
- **Rendering:** no content is ever rendered as HTML (rich text goes through `parseRich`); JSON-LD is escaped.
- **CMS:**
  - every call sends the Firebase ID token, and the server re-checks the owner claim on every request;
  - 401 locks the CMS; 403 shows "not the owner";
  - no secrets in the browser bundle: only `NEXT_PUBLIC_*` names, and the System check returns status only, never values.
- **Emulator sign-in** exists only when `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` is set, and production refuses to start with it.
- **Uploads** from the CMS go through the server's type, size and magic-byte checks; file names are server-generated.
- **Imports:** the old site's embedded `data:` PDFs are stripped in the browser before upload, and the server re-validates everything.

## F. Issues (unresolved, nothing hidden)
1. **No live third-party service has been called yet:** Google sign-in on the real Firebase project, Atlas cloud, Resend, Telegram, Gemini, Turnstile and Netlify Blobs. No keys were supplied. The System check will show each one as "Not set up" until its key is added.
2. **Google's sign-in popup could not be exercised here:** the sandbox cannot reach `apis.google.com`, so tests use the emulator-only form. The production popup path is standard Firebase code; it is checked on the first deploy preview.
3. **Intentional differences from the design:**
   - Press is hidden while it has no items;
   - project-page links use button styling;
   - project cards show real screenshots where the design had placeholder art;
   - the extra System check nav item;
   - Wilder's "Show on phones" is disabled with a reason;
   - the per-page "Show on Google" switch, backup "include" toggles and backup-frequency picker are not shown, because the server has no such behaviour;
   - AI provider is a status line.
4. **Netlify behaviour not verified locally:** body-size limit, Blobs, scheduled function, `revalidateTag` on Netlify's adapter (first deploy preview).
5. **Content gaps (yours to fill):** the News Without the Noise images; 9 of 10 journey items have no photos; Press has no mentions; one project has no screenshots.
6. **Partial e2e coverage:** two flows only; the full suite (contact, popup, bot, import, restore, phone layout) is Phase 4.

## G. Files / architecture
- `src/app/page.tsx`, `src/app/[kind]/[slug]/page.tsx`, `src/app/not-found.tsx`, `src/app/cms/page.tsx`.
- `src/components/site/*`: sections, chrome, contact form, Turnstile hook, preferences, effects.
- `src/components/detail/DetailPage.tsx`.
- `src/bot/{engine.js,engine.d.ts,config.ts,BotOverlay.tsx}`.
- `src/cms/`:
  - `CmsApp.tsx` (shell, lock, AI drawer), `store.tsx` (auth, draft, autosave), `api.ts`, `firebase.ts`;
  - `nav.tsx`, `schema-ui.ts` (field config), `fields.tsx`, `items.ts`, `icons.tsx`, `types.ts`;
  - `pages/*` (12 pages).
- `src/lib/security/csp.ts`; `src/styles/{design,overrides}/*.css`.
- `scripts/dev/{scope-css.mjs,dc2jsx.py,shots.mjs,cms-shots.mjs}`.
- `tests/e2e/*`.

## H. Environment (names only; see `.env.example`)
- Unchanged from Phase 1.
- New: `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST`, for development and test only. Production refuses it.

## I. Test accounts
- **No real accounts.** E2E and screenshot runs use emulator users such as `owner@example.com` and `e2e-owner@example.com`, granted `admin` through the Admin SDK. They exist only while the emulator runs.
- **Your production access:** sign in at `/cms` with your Google account once, then run `npm run admin:grant -- <your-gmail>` with `FIREBASE_SERVICE_ACCOUNT` set, and sign in again.

## J. Backend summary (MongoDB + Firebase)
Same as Phase 1, plus:
- the discard endpoint;
- migration `0003_design_fields_and_message_phone` (applied to `portfolio2_dev`);
- the CMS reads and writes only through `/api/v1/admin/*` with Bearer ID tokens.

## K. Storage summary (Netlify Blobs)
Same as Phase 1. The CMS now uploads to it:
- screenshots from Media;
- the profile photo and resume PDFs from their fields.

The Media "All uploads" list shows whether each file is still used before you delete it.

## L. Completion checklist
- [x] Every screen in the handoff screenshot index is implemented (site at 3 sizes, CMS at laptop and phone)
- [x] No placeholder screens, dead buttons or fake success messages: design controls without behaviour were removed or made honest (F3)
- [x] Type check, lint, format, 99 tests, 2 e2e tests and the build all pass
- [x] Content-Security-Policy in place, with 0 violations in browser runs
- [x] The System check page you asked for
- [x] Discovery files and pages for new items are generated from live content
- [ ] Live services verified (blocked: keys, see PROJECT_STATE.md)
- [ ] CI on GitHub (Phase 4)

## M. Next phase (Phase 3: integration)
1. With your keys:
   - create `portfolio2_prod` and run the migrations;
   - set up the Firebase web app and service account, then grant your admin claim;
   - add the Resend, Telegram, Gemini and Turnstile keys and `CRON_SECRET`.
   - Use the System check page until everything is green.
2. Verify live: Google sign-in, publish → live, contact → email and Telegram, Ask AI, uploads to Blobs, weekly backup.
3. Import your old-site backup through the CMS (preview, then merge) if you want anything beyond the seed.
4. Extend the e2e suite: contact form and bot flow, popup and keyboard, import and restore, media upload, phone layout.

## N. Next-phase handoff (for a fresh session)
- **Read first:** `PROJECT_STATE.md`, `DECISIONS.md`, this file, then `docs/handoffs/PHASE-1.md` (sections J, K and N).
- **Local services** (they stop when the container restarts):
  ```bash
  dockerd >/tmp/dockerd.log 2>&1 &
  docker start pf-mongo || docker run -d --name pf-mongo -p 27017:27017 mongo:7
  npm run emulators &
  ```
- **Verify:**
  ```bash
  npx tsc --noEmit && npx eslint . && npx prettier --check . && npx vitest run --coverage && npm run build && npx playwright test --trace off
  ```
- **CMS locally:**
  - run `npm run build && npx next start -p 3100`, open `/cms`, and use the "Emulator sign-in" form;
  - the first attempt is refused (not the owner): run `npm run admin:grant -- <email>` and sign in again;
  - `node scripts/dev/cms-shots.mjs` captures every page.
- **Conventions:**
  - CMS pages read the draft from `useCms()` and change it only through `edit(label, fn)`;
  - new editable fields go in `src/lib/content/schema.ts` (with a migration if needed) **and** `src/cms/schema-ui.ts`;
  - never read refs during render or set state synchronously in effects (the React Compiler lint enforces this);
  - no `eslint-disable`.
