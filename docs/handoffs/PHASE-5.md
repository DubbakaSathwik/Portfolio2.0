# Phase 5 handoff: visitor analytics, alerts and the installable CMS

## A. Phase
**Phase 5: Analytics, alerts, installable CMS** (owner request), 2026-12-05.

**Status: built and tested locally; not deployed.** Three parts depend on live services and are first exercised after deploy: Netlify's location header, real Telegram delivery of the new designs, and phone push (it needs two new public keys, see H).

## B. Completed
- **Visitor analytics (CMS → Analytics):**
  - a visit beacon on every public page records the visitor (random ID in the browser, no cookies), each visit (session) and its pages, the IP, approximate location from the IP (city, region, country, coordinates), device, browser, OS, screen, language, time zone, the referring site and how often they came back;
  - a **bot check**: known crawlers and scripts are "bots", headless or webdriver-driven browsers are "automated", and a **genuine visitor** is a real browser that interacted with the page;
  - the page shows totals, visits per day, a world dot map, top countries, cities, pages, referrers, devices, browsers and OSs, and a searchable visitor list (24 h to 180 days);
  - each visitor has a detail view with every visit and its pages (with times), all facts (IP, coordinates linking to OpenStreetMap, browser string…), a **tag** (e.g. "Recruiter · Acme") that appears in later alerts, and **erase**;
  - deep links: `/cms#analytics/<visitorId>` (used by the alerts).
- **Privacy notice** at `/privacy`, linked from both footers: what is recorded, why, 180-day retention, no cookies, how to ask for deletion.
- **Alerts (CMS → Alerts), applied immediately (no publish):**
  - 7 events: genuine visitor, new message, security, resume downloaded, CMS changes, weekly backup, delivery failures;
  - Telegram and phone, each with a master switch and a per-event switch (defaults: CMS changes and backups Telegram only);
  - visitor rule: **once per visitor per day** (default), first visit only, or every visit;
  - optional Telegram **digest** (5–120 min) for quiet events; messages, security and failures are never delayed; "Send digest now";
  - a **Telegram** and a **Phone** test button for every event, sending a realistic sample of that design.
- **Telegram redesign:** HTML cards with an emoji and bold title, a divider, labelled rows, a link straight into the right CMS page, and the time in IST. Every visitor-supplied value is escaped.
- **Security alerts:** blocked CMS access (with the account's email), failed or replayed spam checks, contact/analytics rate limits, and each owner sign-in, with IP and place. Throttled to one per kind per source per 30 minutes.
- **Installable CMS:** web app manifest (`/cms` scope, app shortcuts to Analytics, Messages and Alerts), a service worker, an **Install app** button when Chrome offers it, and per-platform instructions otherwise (iPhone needs *Add to Home Screen*).
- **Phone notifications:** Firebase Cloud Messaging web push. The service worker draws every notification with the site icon and opens the right CMS page when tapped. Devices are listed (with last delivery) and can be removed; dead devices are removed automatically.
- **Alert settings moved out of content:** migration `0004` carries the old switches over and removes them from content and restore points.
- **Docs:** DECISIONS, SECURITY, DATABASE, DEPLOYMENT, FEATURE_MATRIX, TEST_REPORT, PROJECT_STATE, `.env.example`.

## C. Verified
- Locally on a production build with MongoDB 7 and the Auth emulator: all suites green (D).
- Screenshots of Analytics, a visitor, Alerts and `/privacy` on desktop (1440) and phone (390): layouts checked; 0 console errors.
- Migration 0004 applied to the local dev database; running it again keeps the owner's settings.

## D. Test results
| Suite | Result |
|---|---|
| Unit | 57 ✅ (+24) |
| Integration (real MongoDB, Auth emulator) | 96 ✅ (+30) |
| Coverage | lines 91.4 % · statements 89.3 % · functions 93 % · branches 73.5 % (thresholds unchanged) |
| E2E + accessibility (production build) | 28 ✅ (+5) |

Bugs the new tests found and fixed: Firefox's macOS version was cut short; a fast first scroll could be lost (the "engaged" signal now waits for the page view); scrolls inside inner elements were not counted.

## E. Security review
- **New personal data** (IP, location, device, pages): disclosed on `/privacy`, 180-day TTL, erasable per visitor. This deliberately reverses the earlier "no raw IPs" analytics rule, at your choice (DECISIONS.md). Rate limiting still stores only an HMAC of the IP.
- Referrers lose their query strings; the site's own pages are never stored as referrers.
- Alert text is HTML-escaped (tested with injected tags); notification links can open only `/cms` pages.
- Visitor alerts need real interaction and never fire for bots or automated browsers; security alerts are throttled.
- Push tokens never leave the server (keyed by SHA-256). New admin routes are owner-only; erase checks token revocation; the digest endpoint uses `CRON_SECRET` with a constant-time compare.
- CSP: only FCM endpoints added to `connect-src`.

## F. Issues (unresolved, nothing hidden)
1. **Not deployed.** Same as Phase 4: needs your merge to `main` (CI deploys).
2. **Location only works on Netlify.** Local runs have no location header, so maps and places stay empty there.
3. **Phone push needs two keys** (H) and a real phone to verify. Until then the Alerts page says what is missing, and Telegram works on its own.
4. **iPhone:** push works only after *Add to Home Screen* (iOS 16.4+), Apple's rule.
5. **Function usage:** each page visit now makes one or two small function calls, plus the hourly `alert-digest` function. Expected to stay well inside the free plan at portfolio traffic; watch the Netlify usage page.
6. **Playwright visits show as "Automated"** (the browser is driven by automation), which is correct.

## G. Files / architecture
- **Site:** `src/components/site/visit.ts` (beacon), `src/app/privacy/page.tsx`, footer links in `sections.tsx` and `DetailPage.tsx`.
- **Shared:** `src/lib/visitor.ts` (UA, bot check, geo), `src/lib/alerts.ts` (events + settings schema).
- **Server:**
  - `services/visits.ts`, `services/alerts.ts`, `services/alert-templates.ts`, `services/push.ts`;
  - `repositories/visitors.ts`, `repositories/alerts.ts`;
  - migration `0004`.
- **Routes:**
  - public: `analytics/visit` (replaces `analytics/hit`);
  - owner: `admin/visitors` (+ `stats`, `[id]`), `admin/alerts` (+ `test`, `flush`), `admin/push-devices` (+ `[id]`);
  - internal: `internal/alerts`;
  - scheduled function: `netlify/functions/alert-digest.mts`.
- **CMS:** `pages/Analytics.tsx`, `pages/Alerts.tsx`, `push.ts`, nav entries, `public/cms.webmanifest`, `public/cms-sw.js`.

## H. Environment
New, both public, both optional (Firebase → Project settings → Cloud Messaging; DEPLOYMENT.md §3):
- `NEXT_PUBLIC_FIREBASE_VAPID_KEY`: Web Push certificate → *Generate key pair* → the public key.
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`: the Sender ID on the same page.

Add them to `.env.local` and to Netlify. Nothing else changed.

## I. Test accounts
None real. Owner access as before (`npm run admin:grant`).

## J. Backend summary
- **New collections:** `visitors`, `visits` (both 180-day TTL), `settings`, `alert_queue`, `push_devices`.
- **Content:** `settings.alerts` removed from the content model (moved to `settings`).
- **New scheduled function:** `alert-digest` (hourly).

## K. Storage summary
Unchanged (Netlify Blobs).

## L. Completion checklist
- [x] Analytics page with location, coordinates, device, visit counts, pages, referrers, bot check
- [x] Alerts page: per-event channels, digest, visitor rule, tests of every design
- [x] Telegram designs redesigned and escaped
- [x] Installable CMS + phone notifications for visitors, messages and security
- [x] Privacy notice and retention
- [x] All suites green; coverage above thresholds; docs updated
- [ ] Live checks after deploy (yours): Telegram designs, phone push, location

## M. What happens next (owner)
1. Review and merge the pull request into `main`.
2. Locally: `git pull`, then `npm run migrate` (applies 0004 to your database), then restart `npm run dev`.
3. Optional, for phone notifications: add the two keys from H to `.env.local` and Netlify.
4. After deploy:
   - in **CMS → Alerts**, press the Telegram test buttons;
   - install the CMS on your phone (Chrome ⋮ → *Add to Home screen*), open it, choose **Enable on this device**, and press a Phone test button.

## N. Handoff for any future session
- Read `PROJECT_STATE.md`, `DECISIONS.md` (Phase 5 entry), `SECURITY.md` (Visitor data and alerts), then this file.
- Alerts go through `alert(event, rich)` in `src/server/services/alerts.ts`; designs live in `alert-templates.ts`.
- **Never** send unescaped user text to Telegram's HTML mode.
- **Never** deploy outside CI.
