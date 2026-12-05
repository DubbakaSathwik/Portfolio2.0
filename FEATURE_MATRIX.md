# Feature matrix

**Status (end of Phase 4, 2026-12-05).** ☑ = built and verified in a browser and/or by tests on a real database. ⚠ = built, but it depends on a live third-party service or Netlify behaviour that has not been called yet (no credentials).

**Status values:** ☐ not started · ◐ in progress · ☑ implemented, verified · ⚠ implemented, not fully verified · ⛔ blocked.

**Access:** P = public, A = admin (`requireAdmin`), A! = admin with a revocation check.

| Feature | REQ | Screens / components | API | Collections / repo fns | Access | Tests | Status |
|---|---|---|---|---|---|---|---|
| F-01 Loader | 001 | `Loader` | none | none (reads `published.loader`) | P | e2e: shows once, Enter/Skip | ☑ |
| F-02 Header, tabs, wheel | 002–003 | `SiteHeader`, `SectionTabs`, `Wheel` | none | none | P | e2e: tab click scrolls, active pill; phone tabs | ☑ |
| F-03 Sections ×12 | 004 | `Hero`, `About`, `Skills`, `Projects`, `Creative`, `Journey`, `Events`, `Certificates`, `Press`, `Blog`, `ResumeCentre`, `Contact`, `Footer` | none | `contentRepo.getPublished` | P | unit: section mappers; e2e: all visible; visual ×3 sizes | ☑ |
| F-04 Rich text | 005 | `Rich` | none | none | P | unit: variants, no HTML injection | ☑ |
| F-05 Detail popup | 006 | `DetailModal` | none | none | P | e2e: open, keys, prev/next, sheet on phone | ☑ |
| F-06 Detail pages | 007 | `app/(site)/[kind]/[slug]` | none | `contentRepo.getPublished` | P | e2e: each kind renders, 404 for unknown slug; JSON-LD | ☑ |
| F-07 404 | 008 | `not-found.tsx` | none | none | P | e2e | ☑ |
| F-08 Theme | 009 | `ThemeSwitch`, inline no-flash script | none | none | P | e2e: persists across reload | ☑ |
| F-09 Motion/fx | 010 | `useFx`, doodles, reveals | none | none | P | e2e with reduced motion: content visible | ☑ |
| F-10 Responsive | 011 | all | none | none | P | visual at 1440 / 834 / 390 | ☑ |
| F-11 Wilder bot | 012 | `bot/engine.js` (vendored), `bot/config.ts`, `BotOverlay` | contact (via cf flow) | none (reads `published.bot`) | P | unit: config builder; browser: intro, menu, contact flow sent | ☑ |
| F-12 Resume centre | 013 | `ResumeCentre` | GET `/resume/[id]` | `analyticsRepo.countDownload` | P | integration: count + redirect | ☑ |
| F-13 Contact | 014–015 | `ContactForm`, bot cf flow | POST `/contact` | `messagesRepo.create`, `rateLimit` | P + Turnstile | integration: valid / invalid / limit / injection; email + Telegram mocked at the HTTP boundary | ⚠ form + bot flow ☑ (stored, e2e in a browser); Resend/Telegram/Turnstile not called live |
| F-14 SEO files | 016 | metadata, JSON-LD | `sitemap.xml`, `robots.txt`, `llms.txt` | `contentRepo.getPublished` | P | integration: output reflects content and toggles | ☑ |
| F-15 Analytics | 017 | beacon | POST `/analytics/visit` (was `/analytics/hit`; extended in Phase 5, see F-43) | `analyticsRepo.hit`, `visitors` | P + rate limit | integration | ☑ |
| F-16 Fallback content | 019 | `getPublishedContent` | none | none | P | unit: DB failure → seed | ☑ |
| F-20 CMS auth | 101, 201 | `CmsLock`, `useAdmin` | GET `/admin/me` | none | A | integration: none, invalid, non-admin, admin; e2e via the emulator | ⚠ ☑ on the emulator (e2e: owner in, non-owner refused); real Google sign-in needs the Firebase web config |
| F-21 Dashboard | 102 | `CmsDashboard` | draft, notes, messages, analytics | several | A | e2e | ☑ |
| F-22 Content editor | 103, 114 | `CmsContent`, field renderers, search | GET/PUT `/admin/content/draft` | `contentRepo.getDraft`, `.saveDraft` (version check) | A | integration: version conflict 409, schema rejects bad fields; e2e edit | ☑ (e2e: edit → autosave) |
| F-23 Media | 104 | `CmsMedia`, slot pickers | `/admin/media` | `mediaRepo.*`, Blobs | A | integration: type / size / magic bytes, delete | ⚠ ☑ with the fs driver; Netlify Blobs not called |
| F-24 Publish | 105 | `CmsPublish` | POST `/admin/content/publish` | `contentRepo.publish`, `snapshotsRepo.create` | A! | integration + e2e: change appears on `/` | ☑ (e2e: publish → live, no redeploy) |
| F-25 Restore points | 106 | backup page | `/admin/snapshots` | `snapshotsRepo` | A / A! | integration | ☑ |
| F-26 Bot studio | 107 | `CmsBot` | draft | `contentRepo` | A | e2e | ☑ |
| F-27 Notes | 108 | `CmsNotes` | `/admin/notes` | `notesRepo` | A | integration CRUD | ☑ |
| F-28 Inbox | 109 | `CmsMessages` | `/admin/messages` | `messagesRepo` | A / A! | integration | ☑ |
| F-29 Backup / import | 110 | `CmsBackup` | `/admin/export`, `/admin/import` | `contentRepo`, `legacyConverter` | A / A! | unit: converter on the real legacy file; integration | ☑ |
| F-30 SEO page | 111 | `CmsSeo` | draft | `contentRepo` | A | e2e | ☑ |
| F-31 AI assistant | 112 | `AiDrawer`, `CmsAi` | POST `/admin/ai/suggest` | `aiService` | A + rate limit | integration with Gemini mocked; "not configured" state | ⚠ UI ☑, "not configured" state ☑; no live Gemini call yet |
| F-32 Settings | 113 | `CmsSettings` | draft | `contentRepo` | A | e2e | ☑ |
| F-33 Health, activity, analytics | 115–116 | dashboard panels | `/admin/health`, `/activity`, `/analytics` | `activityRepo`, `analyticsRepo` | A | integration | ☑ |
| F-34 Link checker | 117 | `CmsHealth` | POST `/admin/links/check` | none | A + rate limit | unit: SSRF guard | ☑ |
| F-35 CMS phone layout | 118 | tab bar, sheets | none | none | A | visual 390 | ☑ (visual 390) |
| F-40 Migrations | 206 | none | none | runner, `_migrations` | n/a | integration: run twice | ☑ |
| F-41 Weekly backup | 207 | none | scheduled function | `backupService` | n/a | integration (Blobs local store) | ⚠ job ☑, Netlify schedule unverified (first deploy) |
| F-42 CI/CD | 208 | none | none | none | n/a | actionlint; real GitHub run | ☑ (GitHub Actions green on run 47482591738; deploy job skipped off `main` by design) |
| F-36 System check (owner request) | 119 | `SystemPage` | POST `/admin/system-check` | health repo, all services | A + rate limit | integration (17 checks); browser run | ☑ (each live service reports "not set up" until its key is added) |
| F-37 Content-Security-Policy | 205 | `next.config.ts`, `lib/security/csp.ts` | all responses | none | n/a | unit; 0 violations in browser runs | ☑ |
| F-38 Accessibility | 018 | all | none | none | P / A | axe-core WCAG 2.1 AA e2e (5 pages, light + dark) | ☑ |
| F-43 Visitor analytics (Phase 5) | owner request | `trackVisit`, `AnalyticsPage` | POST `/analytics/visit`; `/admin/visitors`, `/visitors/stats`, `/visitors/[id]` | `visitors` repo | P (beacon) / A | unit: UA, bot check, geo; integration; e2e + axe | ⚠ ☑ locally; location needs Netlify (local runs have none) |
| F-44 Alerts: Telegram designs, per-event channels, digest (Phase 5) | owner request | `AlertsPage` | `/admin/alerts`, `/alerts/test`, `/alerts/flush`, `/internal/alerts` | `alerts` service + repo | A / cron | unit: escaping, designs; integration: switches, digest, throttling | ⚠ ☑ with Telegram stubbed; first real Telegram test after deploy |
| F-45 Installable CMS + phone push (Phase 5) | owner request | manifest, `cms-sw.js`, `push.ts` | `/admin/push-devices` | `push` service | A | integration with the FCM client stubbed; e2e "not available" path | ⚠ needs VAPID key + a real phone after deploy |
| F-46 Privacy notice (Phase 5) | owner request | `/privacy`, footer links | none | none | P | e2e + axe | ☑ |
