# Phase 1 handoff: backend

## A. Phase
**Phase 1: Backend**, completed 2026-12-05. It ran on the stack the owner chose: Next.js Route Handlers + MongoDB Atlas + Firebase Auth + Netlify Blobs. The stack is not Supabase/R2, so sections J and K describe these services.

## B. Completed
- Project scaffold:
  - Next.js 16.5, React 19.3, TypeScript 6.0 strict (`noUncheckedIndexedAccess`), Tailwind 4 (configured), ESLint 9 + Prettier, Vitest 5;
  - exact pinned versions;
  - npm override that patches a vulnerable `@grpc/grpc-js`.
- **Content model** (`src/lib/content/schema.ts`): one strict Zod schema for all 15 sections, the bot, SEO and settings, derived from the CMS design.
  - Stable item ids, `shots[]` image lists, per-item SEO overrides.
- **Legacy converter** (`src/lib/content/legacy.ts`): turns the old site's backup into the new model. It keeps images and resume files and normalises links.
- **Seed** (`src/content/seed.json`, `npm run seed:build`): text from the design handoff, images from the old backup.
  - 50 images linked.
  - Missing files are dropped and listed (the 4 News Without the Noise images).
- **Migrations:**
  - `0001` creates 9 collections with strict `$jsonSchema` validators, unique and TTL indexes;
  - `0002` seeds the draft and published content only if missing;
  - a runner with dry run.
- **Auth:**
  - `requireAdmin()` verifies the Firebase ID token and the `admin` custom claim, with a revocation check on destructive routes;
  - `scripts/admin-bootstrap.ts` grants or revokes the claim.
- **Data-access layer:** repositories are the only database code, and admin functions need an `AdminContext` that only `requireAdmin()` can create.
- **Services:**
  - publish (snapshot → publish → refresh cache → activity log → Telegram);
  - contact (store first, then Resend email + Telegram, with the real delivery result recorded);
  - rate limits;
  - Turnstile;
  - Gemini "Ask AI";
  - storage (Netlify Blobs, or a local folder in development);
  - media uploads;
  - backup, import and export;
  - link checker with SSRF guard;
  - health.
- **30 route files (37 handlers):**
  - public: health, contact, analytics, resume download, media proxy, `sitemap.xml`, `robots.txt`, `llms.txt`;
  - 21 admin route files with 27 handlers: me, draft, changes, publish, snapshots, restore, notes, messages, media, import, export, backups, back up now, AI, health, activity, analytics, link check;
  - internal backup.
- **Weekly backup:** a Netlify scheduled function calls the internal backup route, authenticated with `CRON_SECRET`.
- **Operations:**
  - public pages are served from cached published content; publishing refreshes them **without a redeploy**;
  - if the database is unreachable, the bundled seed is served (not cached).
- **Configuration and documentation:**
  - baseline security headers;
  - `.env.example` with every variable documented;
  - `DATABASE.md`, `SECURITY.md`, `TEST_REPORT.md`; architecture, feature matrix, plan and state updated.

## C. Verified
Each item below was checked by running something; nothing here is assumed.
- Type check (0 errors), ESLint (0 problems), production build (all routes compile).
- 84 automated tests on a real MongoDB 7 and real Firebase emulator tokens: details in D.
- Migrations applied to `portfolio2_dev`; a second run applies nothing.
- HTTP smoke test of the built app (`next start`):
  - health and homepage;
  - robots and sitemap (35 URLs);
  - 401 for admin without a token;
  - 403 for a cross-site contact post;
  - resume 302 → PDF 200;
  - image 200;
  - path traversal 404.
- `npm audit`: 0 vulnerabilities.

## D. Test results
**84/84 passed:** 27 unit and 57 integration. Coverage: lines 90.1 %, statements 86.9 %, functions 90 %, branches 71.9 %; CI thresholds are set at 85 / 82 / 85 / 68.
- **Authorization:**
  - all 27 admin handlers (found automatically) returns **401** with no token, a malformed token or a forged `alg:none` token;
  - it returns **403** for a signed-in non-admin and for accounts with look-alike claims (`role:"admin"`, `admin:"true"`);
  - an admin gets **200**;
  - a revoked admin token gets **401** on publish.
- **Content:**
  - optimistic locking returns 409 when two tabs save;
  - invalid fields come back with field paths, e.g. `sections.projects.items.0.demo`;
  - `{"$gt":0}` and `$set` injection return 400;
  - wrong content type returns 415; over 1 MB returns 413;
  - publishing changes what visitors get, takes a restore point and clears the change list;
  - a stale publish returns 409 and leaves **no** stray restore point;
  - restore changes only the draft;
  - old-site import (preview, merge, replace) works on your **real** backup;
  - export → import round-trips exactly.
- **Contact:**
  - the message is saved, and email + Telegram are attempted;
  - "Telegram down" is recorded as `failed`, never as sent;
  - with nothing configured the message is still saved, with `delivered:false`;
  - a Turnstile failure returns 403 and saves nothing;
  - the honeypot works;
  - a cross-site post returns 403;
  - the 6th post in an hour returns 429 with Retry-After, and the raw IP is not stored.
- **Media:**
  - SVG, HTML, mismatched magic bytes, empty files and files over 4 MB are rejected;
  - keys are random;
  - responses carry `nosniff` and a sandbox CSP;
  - delete removes both the file and its record.
- **Other areas:**
  - notes CRUD;
  - inbox pagination and status;
  - analytics accepts only known page paths;
  - Gemini returns 503 when not configured, and 502 on quota errors or unreadable answers; the key is never in the URL;
  - backups run, list and download, and refuse traversal;
  - the cron endpoint needs the secret;
  - the link checker refuses private and metadata IPs;
  - architecture rules: no route touches the database directly, and every admin route goes through `adminRoute()`.
- **4 real bugs found by these tests and fixed:**
  1. `robots.txt` kept only the first blocked AI crawler.
  2. A `### heading` followed by text on the next line ate that text.
  3. A rejected publish still created a restore point.
  4. The link checker accepted `javascript:` URLs.

## E. Security review
Reviewed:
- token verification and claim checks;
- revocation on destructive routes;
- escalation attempts;
- strict validation and operator injection;
- request size limits;
- same-origin checks on public POSTs;
- rate limiting with an IP HMAC (no raw IPs);
- Turnstile on the server side;
- upload type and magic-byte checks, random keys, safe serving headers;
- SSRF guard on the link checker;
- secret handling: environment validation names variables only; log redaction; no `NEXT_PUBLIC_` server values; the Gemini key only in a header;
- JSON-LD script escaping;
- CSV formula neutralising;
- Telegram and email sent as plain text;
- dependency audit.

The full list is in `SECURITY.md`. Not reviewed yet: the Content-Security-Policy (Phase 2) and CI scanning (Phase 4).

## F. Issues (unresolved, nothing hidden)
1. **No real external service has been exercised yet**: Atlas cloud, the Firebase project, Resend, Telegram, Gemini, Turnstile and Netlify Blobs have not been called. No keys were supplied; the tests stub them at the HTTP boundary.
2. **Gemini model id** defaults to `gemini-3.8-flash`, found by a web search on 2026-12-05. It can be changed with `GEMINI_MODEL`; confirm it on the first live call.
3. **Netlify-specific behaviour has not been verified locally:**
   - the request-body limit (about 6 MB, hence the 4 MB upload cap);
   - Blobs strong consistency;
   - the scheduled-function trigger;
   - on-demand cache refresh (`revalidateTag`) on Netlify's adapter.
   All of these are checked on the first deploy preview.
4. **Link-checker DNS rebinding**: accepted low risk (admin-only, rate-limited); review 2027-06.
5. **Content-Security-Policy not yet set** (Phase 2).
6. The pages are still the placeholder from this phase (a heading and tagline). The real design is Phase 2.
7. 9 of 10 journey items and News Without the Noise have no images, because the old site had none for them either.

## G. Files / architecture
- `src/lib/content/{schema,rich,slug,legacy,seed-build,defaults,export}.ts`, `src/lib/seo/index.ts`, `src/lib/records.ts`: shared and pure.
- `src/server/{env,log}.ts`, `db/mongo.ts`, `auth/admin.ts`, `http/{errors,request,admin-route}.ts`.
- `src/server/repositories/{collections,content,records,health}.ts`.
- `src/server/services/{content,contact,notify,guards,ai,storage,media,backup,links}.ts`.
- `src/server/migrations/{index,validators}.ts`.
- `src/app/api/v1/**`, `src/app/media/[...key]`, `src/app/{sitemap.xml,robots.txt,llms.txt}`.
- `netlify/functions/weekly-backup.mts`.
- `scripts/{migrate,admin-bootstrap,build-seed}.ts`.
- `tests/{unit,integration,support}`.

Structural decisions:
1. A single Next.js app, with server-only code under `src/server`.
2. Same-origin API, Bearer tokens and no auth cookies (so no CSRF surface on admin routes).
3. Publish refreshes cached pages instead of redeploying (Netlify credits).
4. The design CSS will be reused verbatim in Phase 2.

## H. Environment (names only; see `.env.example`)
- **Server:** `APP_ENV`, `SITE_URL`, `MONGODB_URI`, `MONGODB_DB`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_AUTH_EMULATOR_HOST` (dev/test only), `IP_HASH_SECRET`, `STORAGE_DRIVER`, `TURNSTILE_SECRET_KEY`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TO`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `CRON_SECRET`.
- **Browser:** `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.

Production refuses to start with the emulator set, with the `fs` storage driver, or without the service account or Turnstile secret.

## I. Test accounts
- **No real accounts.** Tests create throwaway users in the **Firebase Auth emulator** (`userN@example.test`, password `Test-password-123`) and grant `admin` through the Admin SDK. They exist only while the emulator runs.
- **Turnstile:** the tests use Cloudflare's public always-pass test secret `1x0000000000000000000000000000000AA`.
- **Production admin:** after first signing in to `/cms` with your Google account, run `npm run admin:grant -- <your-gmail>` (with `FIREBASE_SERVICE_ACCOUNT` set).

## J. Backend summary (MongoDB Atlas + Firebase, in place of Supabase)
- **Database configuration:** databases `portfolio2_prod`, `portfolio2_dev` and `portfolio2_test` on the owner's existing Atlas cluster. The driver uses a pool of 5 with 5 s server selection.
- **Collections:** `content` (draft/published), `snapshots`, `messages`, `notes`, `media`, `analytics_daily`, `activity` (TTL 180 days), `rate_limits` (TTL), `_migrations`. Details in `DATABASE.md`.
- **Relationships:**
  - content items reference media and resume files by URL;
  - `media._id` is the blob key;
  - item ids are unique across the whole document and key the SEO overrides and page slugs.
- **Access rules (the equivalent of RLS):**
  - enforced in the data-access layer: admin repository functions require an `AdminContext`;
  - public functions are limited to published content, creating messages, counters, media MIME lookup and rate limits;
  - tests enforce that only repositories import the database.
- **Authentication:**
  - Firebase Google sign-in on the client (Phase 2) sends a Bearer ID token;
  - the server runs `verifyIdToken`, checks `admin` claim === true, and checks revocation on destructive routes;
  - there is no public registration path.
- **Functions:** Next.js Route Handlers (Netlify Functions via OpenNext), plus one scheduled function (`weekly-backup`).
- **Important operations:**
  - optimistic-locked draft save;
  - publish with snapshot and cache refresh;
  - restore and import into the draft with an automatic snapshot;
  - atomic upserts for counters and rate limits;
  - contact stored before delivery.
- **Migrations:** `0001_collections_validators_indexes`, `0002_seed_content`, run with `npm run migrate`. Both are idempotent and tested.

## K. Storage summary (Netlify Blobs, in place of R2)
- **Stores:** `media` (CMS uploads) and `backups` (weekly JSON backups).
- **Key structure:** `img/YYYY/MM/<24-hex>.{jpg,png,webp,gif}`, `doc/YYYY/MM/<24-hex>.pdf`, and `weekly/YYYY-MM-DD.json`.
- **Access model:**
  - media is publicly readable, but only through `/media/<key>`, and only for keys recorded in the `media` collection;
  - backups are private (admin API only).
- **Upload path:** CMS → `POST /api/v1/admin/media` (raw body, admin token) → type/size/magic-byte check → Blob `put` → metadata insert. The blob is rolled back if the insert fails.
- **Download path:** `GET /media/<key>` → key pattern + metadata check → Blob `get` → streamed response with immutable caching, `nosniff` and a sandbox CSP.
- **Presigned URLs:** none. The server proxies every download, so no direct bucket URLs are exposed.
- **CORS:** none needed, because the API and the site share one origin.
- **Validation:** JPG/PNG/WebP/GIF/PDF only, matched against magic bytes; 4 MB maximum; no SVG or HTML.
- **Metadata schema:** `{ _id: key, mime, size, name, alt, createdAt, createdBy }`.
- **Authorization:** upload, list and delete are admin only, with a revocation check on delete; reading is public only for recorded keys.
- **Lifecycle:**
  - deleting a file removes the record and then the blob;
  - weekly backups keep the newest 26;
  - the 80 legacy images are static files in `public/uploads/assets` (not in Blobs).
- **Known limitations:** Netlify's request-body limit (hence 4 MB); Blobs is not exercised locally (the `fs` driver stands in).

## L. Completion checklist
- [x] `npx tsc --noEmit` reports 0 errors
- [x] `npx eslint .` reports 0 problems
- [x] `npx vitest run --coverage` passes 84/84 and the coverage thresholds
- [x] `npm run build` succeeds
- [x] `npm run migrate` twice on a fresh database: 2 applied, then 0 applied
- [x] Every collection has a strict `$jsonSchema` validator (test: migrations)
- [x] Every admin route returns 401 without a token and 403 for a non-admin (test: auth)
- [x] No route, service or page imports the database client (test: architecture)
- [x] Publishing changes the content served to visitors without a redeploy (test: content)
- [x] A contact message is saved even when every delivery channel fails (test: public)
- [x] Raw client IPs are not stored (test: public)
- [x] Uploads reject SVG and mismatched file signatures (test: admin-features)
- [x] `npm audit` reports 0 vulnerabilities
- [ ] Live Atlas, Firebase, Resend, Telegram, Gemini, Turnstile and Netlify Blobs verified (blocked: no credentials)
- [ ] CI run on GitHub (Phase 4)

## M. Next phase (Phase 2: frontend) — what remains
1. **Foundation:**
   - import the design CSS verbatim (`design/handoff/design-source/site.css` + each screen's `<helmet><style>`) and the tokens;
   - fonts: Inter and JetBrains Mono from `design/handoff/assets/fonts`, Space Grotesk via `next/font`;
   - the real `layout.tsx` with a no-flash theme script and metadata;
   - the full CSP.
2. **Public site:** port each screen to React components bound to `getPublishedContent()`:
   - `Loader.dc.html`;
   - `Main.dc.html` (header, tabs, wheel, 12 sections, footer, detail popup, effects, doodles);
   - `ProjectPage.dc.html`, for `/[kind]/[slug]` across all 5 kinds;
   - `NotFound.dc.html`.
3. **Wilder bot:** port the engine class and overlay from the Main script (lines about 1810–2900): travel, activities, menu, tour, FAQ chat, contact flow, role matcher, mini-games, badges.
4. **CMS UI:** port `Cms.dc.html` at `/cms`: lock and sign-in, sidebar, top bar, search, every page and the phone tab bar, wired to a typed API client (full wiring is Phase 3).
5. **Checks:** compare against `design/handoff/screenshots` at 1440, 834 and 390 px; accessibility basics; build.

## N. Next-phase handoff (for a fresh session)
- **Read first:** `PROJECT_STATE.md`, `DECISIONS.md` (the stack is fixed and must not change to FastAPI or Supabase), `ARCHITECTURE.md`, `FEATURE_MATRIX.md`, `design/handoff/CLAUDE_CODE_HANDOFF.md`, then this file.
- **Rules from the owner:**
  - stop after each phase with a §71 handoff (A–N) in `docs/handoffs/PHASE-N.md`;
  - never deploy;
  - commit and push to `claude/focused-darwin-ij96ct` only.
- **Local services** (Docker and the emulator stop when the container restarts):
  ```bash
  dockerd >/tmp/dockerd.log 2>&1 &          # if `docker ps` fails
  docker start pf-mongo || docker run -d --name pf-mongo -p 27017:27017 mongo:7
  npm run emulators &                        # Firebase Auth emulator on 127.0.0.1:9099 (needs Java)
  ```
- **Develop:** create `.env.local` (git-ignored; copy `.env.example`, set `MONGODB_DB=portfolio2_dev`, `STORAGE_DRIVER=fs`, the emulator host and an `IP_HASH_SECRET` of 32+ characters). Then run `npm run migrate` and `npm run dev`.
- **Verify:** `npx tsc --noEmit && npx eslint . && npx vitest run --coverage && npm run build`.
- **Conventions:**
  - server code lives under `src/server` and imports `server-only`;
  - new admin endpoints must use `adminRoute()`;
  - only repositories may import `db/mongo`;
  - content shape changes go in `src/lib/content/schema.ts` and need a migration if stored documents change;
  - rich text is rendered from `parseRich()` parts, never as HTML.
- **Design facts:**
  - the main page's CSS is in `Main.dc.html` lines 15–1162 plus `site.css`;
  - its template is at lines 1163–1809 and its logic at lines 1810–3393 (bot engine first, then the page component with `renderVals`);
  - the CMS template is at lines 430–768, its logic at 769–1447, and its `SCHEMA` around line 772;
  - in the screenshots, the bot is desktop-only by design.
