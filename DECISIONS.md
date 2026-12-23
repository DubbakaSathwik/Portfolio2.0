# Decisions

Every significant decision, with its reason. Changing a gate selection needs the owner's explicit instruction. A change must also be reflected in DEPLOYMENT.md, the CI workflows and PROJECT_STATE.md.

## Deployment Selection Gate (answered 2026-12-05: "use your recommendations")

| # | Topic | Selection | Reason |
|---|---|---|---|
| 1 | Backend | **[A0] Next.js Route Handlers (TypeScript) on Netlify**, not FastAPI on Render | Owner's explicit instruction ("everything on Netlify"). It outranks the master prompt's mandatory-stack rule (input hierarchy #1). The old site worked the same way. |
| 2 | Frontend | **[B1] Netlify** | The live site is already on Netlify. |
| 3 | Database | **[C1] MongoDB Atlas free cluster**, the owner's existing cluster | New databases: `portfolio2_prod`, `portfolio2_dev`. The old site's database is never written to. CI uses a throwaway MongoDB service container. |
| 4 | Sign-in | **[E4 + E2] No public login.** Owner-only Google sign-in at `/cms` | Only one person edits the site. Admin rights come from a Firebase custom claim `admin: true`, set by a server-side bootstrap script. |
| 5 | File uploads | **[D3] Netlify Blobs** for new CMS uploads; the existing 80 images stay in `public/` | No billing account needed, and it keeps everything on Netlify. Netlify functions have no writable disk. Large files never go into MongoDB. |
| 6 | Users | Public visitors; 1 authenticated user; design target ≤ 60 concurrent | Portfolio scale. |
| 7 | Repository | `DubbakaSathwik/Portfolio2.0` | Already exists. Work happens on `claude/focused-darwin-ij96ct`. |
| 8 | Deploy mode | **[F1′]** Automatic deploy from `main` after CI passes, to a **new Netlify site**. The owner moves `dubbakasathwik.in` over manually. | The old site stays live until the owner chooses to switch. |

## Stack translation (FastAPI/Python rules → TypeScript)

The master prompt's Python-specific rules map to TypeScript equivalents. Every security and quality rule still applies.

| Master prompt | This project |
|---|---|
| FastAPI + Pydantic | Next.js Route Handlers + **Zod** schemas for every request, response and stored document |
| PyMongo async | Official **`mongodb`** Node.js driver, one client reused per function instance |
| Firebase Admin (Python) | **`firebase-admin`** (Node.js) |
| Ruff / mypy | **ESLint** + **Prettier** + `tsc --noEmit` (strict) |
| pytest | **Vitest** (unit + integration against a real MongoDB) |
| Bandit / pip-audit | **Semgrep / CodeQL** (JavaScript/TypeScript) + **`npm audit`** |
| `/backend/migrations` | `src/server/migrations` (numbered, idempotent, tracked in `_migrations`) |
| `/frontend` + `/backend` folders | One Next.js app at the repo root; server-only code in `src/server/**` (marked `import "server-only"`) |

## Product decisions

- **Scope: portfolio only.** Personal PO (`/po`) is out of scope (owner, 2026-12-04). `robots.txt` disallows `/po/` and `/cms/`.
- **Design source of truth:** `design/handoff/`, the final canvas `1796422085-453c`. Where the handoff and the PDFs disagree, the handoff wins (palette, Space Grotesk headings, single-page site, Blog/Press, Certificates).
- **Content:** the text comes from `design/handoff/data/*.json`, which is newer and curated. Images and resume links come from the legacy backup (`data/legacy/`). The two are merged by a one-time converter.
- **Design CSS ported as-is:** the canvas CSS (`site.css` plus each screen's `<helmet><style>`) is the computed visual source of truth. It is imported as global/component CSS with unchanged class names. Tailwind CSS 4 is configured with the design tokens and used for new UI that has no design CSS. This gives the highest fidelity at the lowest risk; rewriting about 1,500 lines of tuned CSS as utilities would invite regressions.
- **Publishing model:** the CMS edits a *draft* document. **Publish** copies it to the *published* document and calls on-demand revalidation. **Publishing never triggers a Netlify deploy**, which matters because of the Netlify credit limits; see DEPLOYMENT.md.
- **Contact form:** delivered to email (**Resend**) and **Telegram**, and stored in the CMS inbox. WhatsApp delivery is dropped (owner, 2026-12-05).
- **AI:** "Ask AI" in the CMS uses **Gemini**, server-side only, admin only, rate-limited. Wilder's chat answers come from the CMS FAQ list, not from AI (handoff §8).
- **Firebase project:** a new project, `dubbakasathwikportfolio` (owner, 2026-12-05; earlier plan was to reuse `potent-box-hs6r9`).
- **Kept and added maintenance features** (owner: "add all features that help me maintain the website"):
  - Telegram alerts: new message, publish, failed delivery, weekly backup result, resume downloads (toggleable).
  - Privacy-friendly visitor analytics: daily page views, unique visitors and resume downloads. No raw IPs and no fingerprinting are stored. **Superseded on 2026-12-05 (Phase 5, owner choice): see below.**
  - A spam check on the contact form (now Firebase App Check, see below), plus server-side rate limits.
  - Scheduled weekly backup of content to Netlify Blobs, with restore points.
  - A health panel in the CMS showing the database, storage, email, Telegram, Gemini and spam-check configuration status.
  - A link checker for project, demo, GitHub and credential links.
  - An activity log of logins, publishes, imports and restores.
- **Rate limiting:** stored in MongoDB with TTL-expiring counters keyed by an HMAC of the client IP. In-memory limits don't work across serverless instances.
- **Images:** the existing images keep their legacy `/uploads/assets/...` paths. The six News Without the Noise images are missing; the owner will supply them.
- **Fonts:** Space Grotesk via `next/font`, self-hosted at build time. Inter and JetBrains Mono come from the handoff's WOFF files.
- **Scheduled checks:** no keep-alive pings are needed, because Netlify functions have no long sleep. Atlas free-cluster idle pausing is covered by the pre-demo checklist.

## Process decisions

- **2026-12-05: the owner asked to stop after every phase** and get a phase handoff, overriding the master prompt's "continue without stopping". Each phase ends with `docs/handoffs/PHASE-N.md` and a summary.

## 2026-12-05: second master prompt (Supabase/R2 variant)
- The owner sent a second master prompt that specifies Supabase + Cloudflare R2. **The owner chose to keep MongoDB Atlas + Firebase Auth + Netlify Blobs.** The second prompt applies only for its process rules and the **§71 phase-handoff format (A–N)**.
  - In each handoff, section J ("Backend summary") describes MongoDB/Firebase.
  - Section K ("R2 summary") describes Netlify Blobs: stores, key structure, access model, upload and download path, validation, metadata, lifecycle.
- **Pacing:** stop after each phase with a §71 handoff in `docs/handoffs/PHASE-N.md`.
- **Deployment is not performed by the agent.** The CI deploy job only runs when the owner merges to `main` after adding the Netlify secrets, and it fails clearly if they are missing. The agent never deploys, publishes or touches production resources.

## 2026-12-05: owner requests during Phase 2
- **Discovery files are dynamic:** `sitemap.xml`, `robots.txt` and `llms.txt` render per request from the cached published content (`force-dynamic`). Detail pages for new items render on demand (`dynamicParams`).
- **Content is not final.** The owner will add much more content through the CMS, so nothing on the site may depend on today's data. All counts, filters, links, nav entries and art are derived from content.
- **System check** (REQ-119): `POST /api/v1/admin/system-check` runs about 17 live checks, each isolated with a 20 s timeout, and returns status, detail and fix steps (with links to each provider's console). Secret values are never returned. It powers the CMS "System check" page.
- **Design gaps filled with editable fields** (so nothing is hard-coded):
  - section kickers; About status, role, sub-line, facts and tags;
  - Skills "Learning next"; Projects GitHub showcase text;
  - Events leadership rows; Contact social links;
  - event poster words; resume notes.
  Migration 0003 backfills them, and `upgradeContent()` upgrades old restore points and backups.
- **Press** hides itself while it has no items; the design's bracketed placeholders are never shown to visitors.
- **Certificates and Blog** use the same "View all" toggle the design gave Projects, instead of placeholder pagination.
- **Wilder engine:** the design's 132 KB bot engine is kept as a vendored JavaScript module (`src/bot/engine.js`) with a TypeScript declaration file, instead of a manual rewrite. A rewrite would risk changing its tuned behaviour. It is linted, and its content (tour, FAQ, lines, resumes, skills evidence, section settings) is supplied from the CMS. The design's debug-only menu items (test recovery, demo speed) are removed.
- **CMS built on the real API in Phase 2** (not on local demo state first). There is no demo data layer to remove later; Phase 3 becomes live-service verification plus end-to-end tests.
- **Content-Security-Policy** (`src/lib/security/csp.ts`): public pages are static/ISR, so a visit costs no Netlify function time. Next.js inlines per-page bootstrap scripts that hashes cannot cover, and a nonce would force every visit to render on demand. So `script-src` allows inline scripts plus only Turnstile and Google sign-in. Everything else is locked down: `object-src 'none'`, `frame-ancestors 'none'`, `base-uri`/`form-action 'self'`, and limited connect/frame sources. XSS defence rests on never rendering content as HTML (REQ-005). Revisit if Next.js ships hash support for its inline scripts.
- **Emulator-only sign-in form** on the CMS lock screen. Google's popup needs `apis.google.com`, which sandboxes and CI cannot reach. When `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST` is set, the lock screen also offers an email form that signs in to the Auth emulator with an unsigned Google credential. Production refuses that variable (env.ts), so the form cannot exist there.
- **"Discard all"** (Publish page) got a real endpoint, `POST /api/v1/admin/content/discard`: the draft becomes the published content again, after saving a restore point.
- **Design controls without behaviour were made honest, not faked:**
  - "Show on phones" for Wilder is shown disabled with the reason (the bot is wide-screen only by design);
  - "Change theme only when a visitor asks" became "Let visitors switch the theme from his menu" and now controls that menu item;
  - the per-page "Show on Google" switch is not shown (the content model has no per-item noindex);
  - the backup "include" toggles and the "automatic backup frequency" selector are replaced by what the server actually does (one full backup format; weekly on Mondays);
  - the AI provider picker became a status line (Gemini, configured on the server).
- **Telegram "failed delivery" alert** is now sent when the email copy of a contact message fails (the setting existed but had no code path).

## 2026-12-05: spam check moved to Firebase (owner request)
- **Firebase App Check with reCAPTCHA v3 replaces Cloudflare Turnstile** on the contact form and in Wilder's contact helper (owner: "use Firebase human verification instead of Cloudflare").
  - Invisible to visitors (no checkbox). The reCAPTCHA script loads only when a visitor actually sends a message, so ordinary visits get no Google scripts or cookies.
  - Each message carries a **limited-use** token; the server verifies it with the Admin SDK and **consumes** it, so a token cannot be replayed (tested).
  - The reCAPTCHA *secret* lives in the Firebase console, not in our environment; the only new variable is the public `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` (required in production). `NEXT_PUBLIC_APPCHECK_DEBUG` is development-only and refused in production.
  - Google's notice ("Protected by reCAPTCHA… Privacy Policy and Terms apply") is shown under the form instead of the floating badge.
  - Trade-off: reCAPTCHA is Google's, so its privacy footprint is larger than Turnstile's; limited by loading it only on send.
- **System check → Send a test notification** (owner request): sends a real test email (to `MAIL_TO`) and a real Telegram message and shows the provider's answer, including the reason when it fails. Owner-only, rate-limited, logged in the activity log.
- **Provider: Fraud Defense (formerly reCAPTCHA Enterprise) by default** (2026-12-05): the Firebase console marks reCAPTCHA Classic (v3) as deprecated and new keys from Google's console are Enterprise keys (site key only, no secret). `NEXT_PUBLIC_RECAPTCHA_PROVIDER` selects `enterprise` (default) or `v3`; the server-side verification is the same for both. System check reads the matching App Check registration and confirms the registered site key equals `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`.

## 2026-12-05: visitor analytics, alerts and the installable CMS (Phase 5, owner request)
- **Full visitor detail, with a notice** (owner chose "Full detail + notice" over privacy-light counting). This reverses the earlier "no raw IPs" analytics decision for the new `visitors`/`visits` collections only:
  - stored per visitor: IP address, approximate location from the IP (Netlify's `x-nf-geo` header: city, region, country, coordinates rounded to 0.01°), device/browser/OS from the user agent, screen and window size, language, time zone, a random visitor ID kept in the browser's localStorage (no cookies), pages with times, the referring site (host and path only; query strings are dropped because they can hold tokens or emails), and the bot check;
  - kept **180 days** after the last visit (TTL indexes); the owner can erase a visitor from the CMS;
  - a public **/privacy** page explains all of this and is linked from both footers;
  - no GPS prompt (owner chose "Approximate, from IP").
  - Rate-limit keys still use only an HMAC of the IP (unchanged).
- **"Genuine visitor"** = a real browser (not a known crawler, script, headless or webdriver-driven browser) that interacted with the page (scroll, wheel, tap, key, or several mouse moves). Only genuine visitors can alert. Default: **once per visitor per day** (owner choice); "first visit only" and "every visit" are options.
- **Alerts moved out of the content document** into a `settings` doc (`_id: "alerts"`). Alert switches apply immediately; they no longer need a publish. Migration 0004 carries the old switches over and removes `settings.alerts` from content and restore points; `upgradeContent()` drops it from old backups.
- **Channels per event** (owner: "Both, set per event"): Telegram and phone push, each with a master switch and a per-event switch. Defaults: visitors, messages, security, resume downloads and failures on both; CMS changes and backups Telegram only.
- **Telegram redesign:** HTML cards (emoji + bold title, divider, labelled rows, a button-like link into the right CMS page, India time). Every dynamic value is HTML-escaped. Optional **digest** groups quiet events (visitors, resume downloads, CMS changes, backups) every 5–120 minutes; messages, security and failures are never delayed. Serverless has no timers, so a due digest is sent with the next alert, by an hourly scheduled function (`alert-digest`, kept hourly to save Netlify credits), or with "Send digest now".
- **Security alerts:** blocked CMS access (signed-in non-owner), failed or replayed spam checks, contact/analytics rate limits, and owner sign-ins. Throttled to one per kind per source per 30 minutes so an attacker cannot flood the phone.
- **Installable CMS + phone notifications:** a web app manifest scoped to `/cms` and a small service worker (`public/cms-sw.js`, no caching: the CMS always needs the live server). Pushes use **Firebase Cloud Messaging** as data-only messages so the service worker draws the same notification everywhere; dead tokens are removed automatically. Tokens are stored server-side (`push_devices`, id = SHA-256 of the token) and never returned to the browser. iPhone needs "Add to Home Screen" first (Apple's rule); the Alerts page says so. New public variables: `NEXT_PUBLIC_FIREBASE_VAPID_KEY`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`. With the Auth emulator, push reports "not available" instead of pretending.
- **Analytics map** is a dot map on a latitude/longitude grid (no third-party map tiles or scripts, nothing new in the CSP); each visitor's coordinates link out to OpenStreetMap.

## 2026-12-05: usage panel and photo order (owner requests)
- **System check → Usage:** database size against the Atlas free limit (data + indexes, as Atlas counts it) with per-collection sizes, uploaded media and weekly backups in Netlify Blobs, and this month's page views, visit requests, messages, emails, Telegram messages, phone notifications and AI requests, plus earlier months. Sends are counted in a small monthly `usage` collection (migration 0005) only when the provider accepted them. Netlify credits and bandwidth have no API, so the panel links to Netlify's usage page instead of guessing.
- **Photo order:** the first photo of an item is its cover (cards, popups, link previews). CMS → Media marks it "★ Cover"; any photo can be made the cover, moved with ‹ › buttons, or dragged into place.
- **Popup photo navigation:** previous/next buttons, an "n / total" counter and swipe on phones, like the project page. The arrow keys still move between items.

## 2026-12-05: website polish (owner requests, pull request A)
- **Card sections turn pages like a 3D cube** instead of growing (`src/components/site/cube.tsx`): Projects, Creative, Certificates 6 per page; Events, Leadership, Press and Blog 3 per page; 3 per page on phones. Arrows, dots and swipe; a filter returns to page 1; short rows are centred. "View all" buttons are gone.
- **Reveals:** the design's tilt rule replaced the reveal transitions, so cards popped in; both are combined now. Cards rise out of depth with a light sweep; the page enters in a staggered rise as the loader lifts (or on load when the loader is skipped). Reduced motion turns all of it off.
- **Journey:** cards are blurred until the reading line reaches them, then clear line by line (only when the reading line runs, so cards are never hidden without it).
- **Theme switch in stages:** 2–3 pieces, then about half, then the whole page. **Replaced on 2026-12-06 by vertical blinds (below).**
- **Contact/Press flicker:** their animated background layer was about 24 M pixels (inset −145 % and rotated), too big for the GPU, so Chrome showed white/black tiles. It is now sized to just cover the section and paused off screen.
- **Highlights:** light-mode orange raised from `#9A4A12` to `#B84A06` (still 4.5:1 on the page background) with a soft marker underneath; brighter in dark mode.
- **Popup photos** are shown whole (contain) with a blurred copy behind, never cropped.
- **GitHub card:** each row links to its repository; "Recent commits" opens the GitHub profile from Contact → links.
- **Wilder:** speech bubble above his head (beside him only near the top of the stage); he walks back to his spot after every activity; the VR party turns the site dark and back; the party has beams, a disco ball, floor spots and a soft strobe (no strobe under reduced motion).

## 2026-12-06: light ⇄ dark as vertical blinds (owner request)
- Replaces the staged switch completely. The viewport is cut into **10 equal vertical strips** that drop from the top down (owner follow-up: "strips go down from up"), one after another with a **55 ms** stagger, finishing in **~950 ms** (`src/components/site/blinds.ts`). Light → dark runs left to right, dark → light right to left.
- Built on the View Transitions API: the browser snapshots the page before and after the theme changes, and the new snapshot is revealed by one animated `clip-path` polygon (all strips in one shape, in %, so it fits every screen size). Clipping happens on the compositor: no layout shift. Fully open strips overlap by 0.08 % so no seam can show between them.
- Browsers without View Transitions, and visitors who ask for reduced motion, get an instant switch. Wilder's party uses the same path.
- The pasted spec mentioned "ThemeLab" with five other animations; this site has no ThemeLab and had a single transition, so there was nothing else to preserve.

## 2026-12-06: AI providers, website AI chat, CMS assistant (owner requests, pull request B)
- **Providers:** NVIDIA Nemotron (`nvidia/nemotron-3-ultra-550b-a55b`, owner's choice), Groq (`llama-3.3-70b-versatile`) and Gemini (optional), all through their OpenAI-compatible chat API (`src/server/services/llm.ts`). Chains: website **NVIDIA → Groq → Gemini**; CMS **Groq → NVIDIA → Gemini** (Groq is fastest for editing). A provider that fails (network, timeout, quota, 5xx, refused key) hands over to the next; one time budget covers the whole chain so it stays under Netlify's ~26 s. Reasoning models' `<think>` text is removed, also when the tag arrives split across streamed pieces. Models are settings (`NVIDIA_MODEL`, `NVIDIA_ROUTER_MODEL`, `GROQ_MODEL`, `GEMINI_MODEL`). The owner gave one NVIDIA model id; the router uses the same model until `NVIDIA_ROUTER_MODEL` is set.
- **Website AI chat** (separate chat box, owner choice): two steps. (1) A model reads a short directory of the site (section names and item titles) and names the 1–3 sections the question needs, or marks it off-topic; if that fails, sections are guessed from the question's words. (2) A model answers, streamed word by word, from the text of only those sections; the visitor sees which sections were used and can jump to them. The prompt forbids invented facts and ignores instructions inside visitor messages. Hidden sections are never given to it.
- **Protection:** same-origin only; an App Check (reCAPTCHA) token per question; 10 questions per visitor per hour; a daily cap for everyone together (default 200; CMS → Settings → Website AI, which can also switch the chat off). Answers are counted in `usage.siteai`.
- **CMS AI assistant:** a chat. A section picker chooses what the AI reads (several sections, or the whole site; the draft, hidden sections included); the conversation is kept in the browser until "New chat"; answers can be copied or put straight into a section's text field (an edit to the draft, so it still needs Publish). "Ask AI" buttons on fields use the same CMS chain.
- **System check → AI:** one check per provider: the key is accepted and a tiny real request is timed (warns over 15 s).
- **CMS feedback:** a thin activity bar shows whenever anything loads or saves; buttons have press feedback and spinners while working; section on/off switches say the change goes live on Publish, with a Publish button in the message (the owner's "switches do nothing" report was the draft not being saved, then not published).


## 2026-12-06: "almost final" polish (owner requests, 12 items)
- **Tour fix:** when the tour moved to the next section, the page scrolled but Wilder's stage stayed in Home's slot. `hostNav` now moves the stage to the new section's slot after the scroll.
- **Theme switch as a wave:** the same 10 strips and timing, but each strip's leading edge is a curve (9 points). The curve is deepest mid-drop and flat at the start and end, so the staggered strips ripple and the end is a clean cover.
- **Text marks:** `**bold**`, `##highlight##` and `__underline__`. The old `{bold & highlight}` and `{bold}` still work. Every AI prompt (CMS field helpers, CMS chat, website chat) gets the same rule (`src/lib/content/marks.ts`), and the CMS toolbar inserts the new marks.
- **Highlight is a glow:** an `#e85d04` text-shadow glow. The text itself is a nearby shade, because `#e85d04` as text fails WCAG AA (3.3:1 on light, 3.7:1 on dark): `#b74903` in light mode, `#fc8336` in dark mode (owner chose this, option b).
- **Wilder's messages:** a frosted-glass bubble sized to its text (up to 320 px), with its tail pointing at him.
- **Cursor:** the old glow is gone. CMS → Settings → Appearance → "Cursor effect" picks:
  - falling doodles (the default);
  - an orange line trail (after the owner's `useCanvasCursor`);
  - none.

  Mouse only (fine pointer), never under reduced motion, and it sleeps when idle.
- **Popup photos:** no blurred fill. The frame takes the photo's own shape inside the space, and tapping the photo enlarges it full screen (arrows and Escape work; Escape closes only the enlarged photo).
- **Events & leadership cards:** taller, with a larger picture, the date, the place and a "View details" line.
- **Follow & connect:** 3 buttons per row (2 on phones), each with the app's icon.
- **About cards type in:** the quote, "My Journey" and "My Philosophy" show blank, then type their text in about 1.2 s.
  - Only the first time per visit (sessionStorage).
  - The full text is in the server HTML, so search engines and screen readers are unaffected.
  - Card heights are held, so nothing jumps.
- **Dark mode nav:** the active button's icon was orange on orange; it is now dark.
- **CMS logo:** a "DS" monogram in a rounded square with an orange pen nib. It appears in the app, on the sign-in screen, in the install icons (192/512/maskable/Apple) and in the notification badge.

## 2026-12-10: Firebase Admin crashed on Netlify (ERR_REQUIRE_ESM); jose pinned to 5
- **Symptom:** on Netlify every route that loads Firebase Admin (all `/api/v1/admin/**`, `analytics/visit`) answered a bare HTTP 500 with no app log line, even signed out, while `/api/v1/health` (MongoDB only) worked. The deploy preview of the same code failed the same way.
- **Cause (read from the preview with the temporary `/api/v1/diag` probe):** `require() of ES Module …/jose/dist/webapi/index.js from …/jwks-rsa/src/utils.js not supported`. firebase-admin 14.5.1 → jwks-rsa 4.1.0 → jose 6, which is ES-module-only. Local Node can `require()` it, Netlify's function runtime cannot. Only `firebase-admin/auth` and `/app-check` load jwks-rsa, so `app` and `messaging` still loaded.
- **Fix:** `package.json` overrides pin `jose` to 5.10.0 under `jwks-rsa` (jose 5 ships CommonJS and ESM; jwks-rsa only uses `importJWK` and `exportSPKI`, which are unchanged).
- **Tests:** `tests/unit/firebase-admin-load.test.ts` loads each Firebase Admin entry point in a child Node with `--no-experimental-require-module` (reproduces Netlify; fails on the old versions) and checks jwks-rsa still turns a served JWKS into a usable public key.
- **Ruled out:** a first guess (Turbopack's hashed external aliases, switching to `next build --webpack`) was tried and did not fix the preview, so it was reverted.
- **Confirmed on the Netlify deploy preview (2026-12-10):** the temporary probe listed every Firebase Admin module as loaded.
- **Kept as a feature:** System check → Diagnostics (owner request) shows the module load check via the owner-only `GET /api/v1/admin/diag`, plus the failed requests this browser saw, marking host-level failures (no app JSON) separately from app errors. The temporary public `/api/v1/diag` was removed.

## 2026-12-12: System check explains every failure (owner request)
- **Why:** a Gemini key that worked locally failed on Netlify with only "400", and several earlier failures hid their real cause (a crashing check said "network or service error"; the database check dropped the reason; invalid settings became a generic 500).
- **Explainer:** `check-errors.ts` reads the provider's own error text, maps known causes to plain fixes (bad key, region not supported, key restricted, API not enabled, quota, wrong model) and redacts secrets.
- **New checks:** which deploy/context this is (Netlify applies variable changes only to new deploys, and previews use their own values), environment values (quotes, spaces, placeholders, shape), server modules load on this host, the database accepts writes, recent server errors.
- **Stored errors:** migration `0007_server_errors` adds a small collection (14-day TTL); `route()` records unexpected errors. This is the only database change; it runs with the normal production build migration step.
- **Settings errors:** `ConfigError` (503, variable names only); optional model names no longer break the whole server when malformed.
- **Removed:** the temporary module-probe route; its job is now the "modules" check.

## 2026-12-12: new site logo "Code & create" and the full favicon set (owner request)
- **Logo:** a dark badge with a white D, an orange S and a cursor line (option B of three; the owner's pick). Drawn as vector paths from Space Grotesk Bold, so it looks the same where the font is not loaded (browser tab, Google). One component, `src/components/site/Logo.tsx`, replaces the old text "DS" box in the header, the opening loader, the footer, the project/blog pages and the 404/privacy pages. The CMS keeps its own app logo.
- **Icons:** `public/logo.svg`, `favicon.svg`, `favicon.ico` (16/32/48), 48/96/192 px PNGs and the Apple touch icon, declared in `src/app/layout.tsx`. Cause of the old icon in Google: the new site served only an SVG, while Google's icon crawler wants `/favicon.ico` and square PNGs in multiples of 48 px, so it kept the previous site's cached icon. Google refreshes icons over days to weeks; requesting indexing of the home page in Search Console helps.
- **Share image** carries the new logo; the JPG version (about 70 KB) is the one for WhatsApp, which prefers images under about 300 KB.
- **Old assets:** `public/legacy-brand/` still holds the previous site's icons (not referenced by the code); delete them when you no longer need the old brand files.

## 2026-12-12: WhatsApp Share button, with its message editable in the CMS (owner request)
- **What:** a round WhatsApp button sits beside "Hire me" in the site header (on phones, where "Hire me" is hidden, it stays). CMS → SEO & discovery → **Share** sets the message, switches the button on or off, previews what people receive, and has an **Ask AI** helper for the wording. `{url}` in the message becomes the site address; if it is left out, the address is added at the end.
- **How it sends:** WhatsApp cannot attach a picture from a link. On phones the button uses the browser's share sheet with the share image as a file plus the message, so the picture goes with it. On computers (and if a phone cannot share files) it opens `wa.me/?text=…`, and WhatsApp builds its own preview card from the page's og:image. The image is fetched in advance on touch devices so the share sheet opens inside the tap.
- **Data:** `seo.share = { on, message }`. The schema has a default, and `upgradeContent` fills it into older stored drafts (the CMS crashed on the new tab without that). No migration is needed.
- **Tests:** unit tests for the link, message, share-sheet and fallback logic; an integration test for old drafts; browser tests for the public button and the CMS tab; the accessibility scans still pass.
- **Owner action:** upload the small (about 70 KB) share image JPG after the deploy; WhatsApp can skip previews for pictures over about 300 KB.

## 2026-12-12: WhatsApp preview card details and a richer default share message (owner request)
- **Why:** the owner wanted the shared message to look like a product share: a large image card with the title, description and domain, followed by a customised message. A desktop share (`wa.me` link) can only show WhatsApp's own preview card, and the card shown was the small-thumbnail style.
- **Card:** the home page now declares the share image's size (1200 × 630), alt text and a large-image Twitter card, so WhatsApp, LinkedIn and Facebook can pick the large layout without fetching the picture first. WhatsApp itself decides the layout, and it may skip images over about 300 KB, so the CMS now warns after an upload when the picture is heavy, small or oddly shaped.
- **Message:** the standard message is now several lines with WhatsApp bold and bullets, and the link on its own line. Messages already saved keep their text; the Share tab's "Use the standard message" button switches to the new one.
- **Not changed:** phones still send the image itself with the message through the share sheet; computers get the preview card. WhatsApp caches a link's preview for days, so test a changed card with a new address such as `https://dubbakasathwik.in/?v=2`.

## 2026-12-12: phone notifications explained, and designable, schedulable reminders (owner request)
- **Why phone alerts do not arrive (found in the Netlify build log):** the variables the build saw had no `NEXT_PUBLIC_FIREBASE_VAPID_KEY` and no `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`. Without them no phone can register, so "new visitor" and "new message" reach Telegram only. They are built into the page, so they need a redeploy after being set, and every address (the old `netlify.app`, the new domain) needs its own phone registration. The code path itself (FCM sending, dead-token cleanup) is unchanged and tested.
- **System check:** two new rows. "Phone notifications" names the missing keys and the Firebase console steps, then the missing registration, then confirms registered phones and the last delivery. "Scheduled reminders" reports how many are on and when one last went out, and warns when nothing could deliver them.
- **Reminders:** CMS → Alerts → Reminders. Each reminder has a name, a notification title and message (with Ask AI), where a tap opens in the CMS, days of the week, a time and time zone, and channels (phone and/or Telegram), with a live preview, test buttons and a "last sent" line. Up to 6. A weekly "Time to update your portfolio" reminder (Sundays, 10:00 India) exists by default. Edited as a draft and saved with one button.
- **Sending:** the existing hourly `alert-digest` function (kept hourly to save Netlify credits) also sends due reminders, so one can arrive up to an hour after its time; it is still sent within 3 hours of its time and at most once a day. A reminder counts as sent only if a channel delivered it, so a failed attempt is retried by the next check. When it last went out is kept in its own record, so saving the settings never resets it.
- **Data:** `alerts.reminders` in the alert settings (validated: time, days, a real time zone, unique ids, at most 6; old documents get the default reminder); `reminder-state` in the settings collection. No migration.
- **Tests:** the due-time rules (time zones, day change, grace window, once a day), the schema, sending/escaping/retry, the scheduled call, the test route, the System check rows, and a browser test for the card.

## 2026-12-20: AI assistant history and follow-ups; Wilder's idle timeline (owner request)
- **History:** CMS → AI assistant now saves every conversation (collection `ai_chats`, private to the admin who made it, newest 50 kept, no migration needed). A History panel lists them (open, delete with a second tap) and the page reopens the chat you left. The old browser-only chat is imported once. Routes: `GET/POST admin/ai/chats`, `GET/PUT/DELETE admin/ai/chats/[id]`.
- **Why follow-ups:** the AI keeps no memory between calls, and sending the whole conversation every time wastes the free-tier allowance. So each question is now sent on its own. Under every answer: **Follow up** attaches that question + answer to the next question (a highlighted chip shows what is attached, click it to remove), **Different version** and **Shorter** send a one-tap follow-up on that answer. At most **3** answers can be attached; the server enforces the same shape (0–3 question/answer pairs, then the new question) and refuses anything else before it reaches the AI.
- **Wilder's idle timeline:** the engine used one number, "fall asleep after" (default 240 s), and derived the doodles (¼) and the VR party (½) from it, so the owner could not set them. Bot studio now has three steps, each measured from the one before: the doodles start after *N* s idle (60), the VR party starts *N* s after the doodles start (60), and he falls asleep *N* s after the party starts (120). The defaults are the old behaviour (1:00, 2:00, 4:00). `upgradeContent` converts the old `sleepAfter` into the three values, so nothing changes for stored content. "A new activity about every N seconds" (the old "Start playing after") is a different setting: how often he picks coffee, coding, a game… while free.
- **Accessibility:** CMS switches now include their visible On/Off text in their accessible name, and the greyed-out "Show on phones" button's name starts with "Off" (both failed axe's *label in name* rule once the Bot studio and AI pages were scanned).
- **Tests:** follow-up context and limits, history rules, the idle timeline and its upgrade (unit); saved chats, privacy between admins, pruning, and what reaches the AI (integration); History, follow-up limits and the timeline controls (browser); the AI and Bot pages in the accessibility scan.

## 2026-12-20: "AI fill" in the item editors (owner request)
- **What:** every item editor (projects, creative pieces, milestones, certificates, blog…) has an **AI fill** button next to its title. The owner pastes everything about the item; the AI extracts the form fields it can find (name, category, year, status, summary, overview, tech stack, links…). Fields the text does not mention are **left alone** and listed as "not found". A chat box under the result changes the proposal ("make the summary shorter", "the year is 2025", "add Docker to the tech stack"); **Apply** writes the ticked fields into the draft. Nothing is written until Apply, and fields the owner unticks are left alone too.
- **How:** `POST admin/ai/fill` (admin-only, same rate limit as the other AI calls) sends the field list (derived from the CMS field definitions, so it works for every item kind), the pasted text and, when chatting, the values so far plus the instruction. Stateless like the rest of the AI: nothing is remembered between calls. The prompt tells the AI to use only the owner's facts, leave unknown keys out and never use placeholders.
- **The AI's answer is untrusted:** `cleanValues` (shared by the server and the CMS) keeps only known keys and values that fit the field: text within its length, links that are real http(s) addresses, a select value that is one of the options, unique short tags, numbers, booleans. Anything else becomes "not found". Images and files (screenshots, PDFs) are never filled by AI.
- **Accessibility:** the "All sections" row button in the Content page now has an accessible name (its text is hidden when the rail is narrow); found by scanning the item editor.
- **Tests:** the cleaning rules and request shape (unit); the route, prompts, chat request and refusals (integration); the whole flow with the AI answer stubbed, and an accessibility scan of the panel (browser).

## 2026-12-20: project cards keep one size (owner request)
- **Why:** a project with a long summary and many tech tags (Pulse Desk) made its card, and the whole row, taller than the others, leaving blank space in the neighbouring cards.
- **Rule:** on the card the title shows at most 2 lines, the summary at most **3 lines** (ending in "…"), and the tech tags **one row** (a tag that would wrap is hidden whole). Every card also reserves the full space for those lines, so all cards are exactly the same height at every screen width. "View details" (the popup) and the project's own page still show everything.
- **Not changed:** the content in the CMS; only what the card shows. The same card style is also used for creative pieces and blog posts, so they follow the same rule.
- **Test:** a browser test checks that every card on a page has the same layout height, the 3-line limit and one row of tags, and that the popup still shows the full text.

## 2026-12-22: project page pictures and a "Visit portfolio" button (owner request)
- **Thumbnails:** the strip under the preview showed empty dark numbered boxes. It now shows the real pictures (lazy-loaded) with the number as a small badge.
- **"More projects" cards:** they showed a generic coloured tile with text. They now show the first picture of that project (cover, from the top) with the kind as a small tag; items without a picture keep the tile.
- **Preview window:** the picture was cropped ("cover") and made the window taller than the screen. The window stays 16:9 but never taller than 70% of the screen height, and the picture is shown whole ("contain"), filling the window's full height (or width), with dark bars for the rest.
- **"Visit portfolio"** button in the page header (to the main page), next to "Hire me"; on phones "All projects" is hidden as before, so the three buttons still fit.
- **Test:** the button, the whole-picture fit and window size, and that thumbnails and card pictures really load.

## 2026-12-22: the preview bar shows only the name (owner request)
- The top bar of the picture preview on project pages showed the page address (`dubbakasathwik.in/projects/<long-slug>`), which was long, hard to read and wrapped onto two lines on phones. It now shows only the item's name, on one line (a very long name ends in "…"), slightly larger and brighter. The three circles are unchanged.
- The unused `slug` prop of the detail page was removed with it.

## 2026-12-23: Telegram sign-in codes and session lock-out (owner request)
- **Sign-in:** after Google sign-in the CMS shows a "Check your Telegram" screen. A 6-digit code is sent to the owner's Telegram chat (once on arrival; the server refuses another within 45 s, so reloading cannot flood the chat). Typing it opens this browser's session.
- **How it is enforced:** the server, not the page. `adminRoute` now also requires a session for every admin API route (`OTP_REQUIRED` otherwise), except `me`, `otp/*` and `sessions/end`, which run before the code is typed. The session is a random 256-bit secret in an **HttpOnly, SameSite=Strict** cookie (`ds_sid`, a browser-session cookie that is also valid for 12 h at most); only its hash is stored. The Google token alone is no longer enough, and the cookie alone is not either (both are needed, bound to the same account), which also keeps it safe from cross-site requests.
- **The code:** random, 5-minute life, single use, stored only as a keyed hash, 5 wrong tries cancel it (and send a security alert), at most 5 codes per 15 minutes per account, 10 tries per 15 minutes per account and 20 per address. The Telegram message shows the code, the account, where the sign-in comes from and the device, and says what to do if it was not you.
- **Lock-out (CMS → Settings → Security):** the browsers signed in with a code are listed (this one marked); each can be signed out; **Sign out all other browsers**; **Lock out all sessions** ends every session including this browser's and revokes the Google refresh tokens. All of them alert Telegram. "Lock the CMS" now ends the session on the server too.
- **When codes apply (`ADMIN_OTP`):** `auto` (default) = on whenever Telegram is set up; `on` = always required, and sign-in is refused while Telegram is not set up (fail closed); `off` = the emergency switch if Telegram is ever unreachable. The Auth emulator (development, tests) never asks unless `ADMIN_OTP=on`. System check has a "Telegram sign-in codes" row.
- **Risk to know:** if Telegram is down or the bot is blocked, nobody can sign in until `ADMIN_OTP=off` is set in Netlify and the site redeployed. The owner chose this trade-off; the lock-out button and this switch are the ways out.
- **Tests:** 22 integration tests (when codes apply, refusals, expiry, single use, tries and rate limits, cookie flags and hashing, account binding, sessions list/revoke/lock-out, 12-hour expiry) and browser tests for the code screen and the Security card, with an accessibility scan of both.

## 2026-12-23: website lock-out: the maintenance page (owner request)
- **What:** CMS → Settings → *Website lock-out* switches the whole public website (home page and every project/creative/event/blog page) to a maintenance page: the owner's title and message beside an animated printing press in the site's colours (the press is a pure-CSS Uiverse.io design by preet_7613, recoloured: dark slate, white paper, one orange sheet, orange roller caps; it pauses under "reduce motion"). A preview is always at `/maintenance`. The CMS and its API keep working, the privacy notice stays readable, and the contact form and website AI are closed (503) while it is on.
- **Confirmation:** switching ON asks for a **code sent to your Telegram** (a separate code from the sign-in one: random, single use, 5 minutes, 5 tries, rate limited, hashed, with its own message "Website lock-out code"). Switching OFF and editing the text need no code, because you are already signed in with one. Where sign-in codes are off (development, or Telegram not set up) a plain confirmation tap replaces the code.
- **How:** the switch is one document (`settings` / `maintenance`). The public pages read it through a cache and are rebuilt the moment it changes (the same refresh that publishing uses), so visitors see the change at once without a redeploy. If the database cannot be read the site stays open. The pages carry `noindex, nofollow` while locked.
- **Trade-off:** the maintenance page is served with status 200 (the pages are statically built, which cannot send 503), so a lock-out that lasts days can make search engines drop pages; the card says so. Keep it short.
- **Also fixed:** two icon-only AI buttons on phones (top bar "AI", Notes "Use in AI") had no accessible name.
- **Tests:** integration (switch, text, validation, code needed/wrong/once-only/separate from the sign-in code, closed contact form, System check), unit (rules, metadata), browser (a real lock and reopen as a visitor, the code step with stubbed answers) and accessibility scans of the page (desktop and phone) and the card.

## 2026-12-24: fix: "The content was changed somewhere else" when importing, restoring or publishing
- **Cause:** Import, Restore, Publish and Discard first save any unsaved edit (`flush()`), which raises the draft's version by one, and then sent the version taken from a copy made BEFORE that save. So the CMS conflicted with its own save: one tab, nothing changed elsewhere. It showed up after a redeploy because the CMS then re-saves the draft once (content upgrade), so there is almost always an unsaved change at that moment.
- **Fix:** the store exposes `getVersion()`, which reads the newest version at the moment of the call; all four actions use it after the save. Test: edit, press Import straight away, and the import must carry the version returned by that save (it failed with 273 vs 274 before the fix).
