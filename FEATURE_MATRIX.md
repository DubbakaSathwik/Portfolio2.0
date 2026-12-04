# Feature matrix

**Status (end of Phase 1, 2026-12-05).** "API ☑" = backend implemented and covered by integration tests; UI is Phase 2.

**Status values:** ☐ not started · ◐ in progress · ☑ implemented, verified · ⚠ implemented, not fully verified · ⛔ blocked.

**Access:** P = public, A = admin (`requireAdmin`), A! = admin with a revocation check.

| Feature | REQ | Screens / components | API | Collections / repo fns | Access | Tests | Status |
|---|---|---|---|---|---|---|---|
| F-01 Loader | 001 | `Loader` | none | none (reads `published.loader`) | P | e2e: shows once, Enter/Skip | ☐ |
| F-02 Header, tabs, wheel | 002–003 | `SiteHeader`, `SectionTabs`, `Wheel` | none | none | P | e2e: tab click scrolls, active pill; phone tabs | ☐ |
| F-03 Sections ×12 | 004 | `Hero`, `About`, `Skills`, `Projects`, `Creative`, `Journey`, `Events`, `Certificates`, `Press`, `Blog`, `ResumeCentre`, `Contact`, `Footer` | none | `contentRepo.getPublished` | P | unit: section mappers; e2e: all visible; visual ×3 sizes | ☐ |
| F-04 Rich text | 005 | `Rich` | none | none | P | unit: variants, no HTML injection | ☐ |
| F-05 Detail popup | 006 | `DetailModal` | none | none | P | e2e: open, keys, prev/next, sheet on phone | ☐ |
| F-06 Detail pages | 007 | `app/(site)/[kind]/[slug]` | none | `contentRepo.getPublished` | P | e2e: each kind renders, 404 for unknown slug; JSON-LD | ☐ |
| F-07 404 | 008 | `not-found.tsx` | none | none | P | e2e | ☐ |
| F-08 Theme | 009 | `ThemeSwitch`, inline no-flash script | none | none | P | e2e: persists across reload | ☐ |
| F-09 Motion/fx | 010 | `useFx`, doodles, reveals | none | none | P | e2e with reduced motion: content visible | ☐ |
| F-10 Responsive | 011 | all | none | none | P | visual at 1440 / 834 / 390 | ☐ |
| F-11 Wilder bot | 012 | `bot/engine.ts`, `BotOverlay` | contact (via cf flow) | none (reads `published.bot`) | P | unit: engine helpers, matcher; e2e: menu, FAQ, tour | ☐ |
| F-12 Resume centre | 013 | `ResumeCentre` | GET `/resume/[id]` | `analyticsRepo.countDownload` | P | integration: count + redirect | ⚠ API ☑, UI ☐ |
| F-13 Contact | 014–015 | `ContactForm`, bot cf flow | POST `/contact` | `messagesRepo.create`, `rateLimit` | P + Turnstile | integration: valid / invalid / limit / injection; email + Telegram mocked at the HTTP boundary | ⚠ API ☑, UI ☐ |
| F-14 SEO files | 016 | metadata, JSON-LD | `sitemap.xml`, `robots.txt`, `llms.txt` | `contentRepo.getPublished` | P | integration: output reflects content and toggles | ☑ |
| F-15 Analytics | 017 | beacon | POST `/analytics/hit` | `analyticsRepo.hit` | P + rate limit | integration | ⚠ API ☑, beacon ☐ |
| F-16 Fallback content | 019 | `getPublishedContent` | none | none | P | unit: DB failure → seed | ☑ |
| F-20 CMS auth | 101, 201 | `CmsLock`, `useAdmin` | GET `/admin/me` | none | A | integration: none, invalid, non-admin, admin; e2e via the emulator | ⚠ API ☑, UI ☐ |
| F-21 Dashboard | 102 | `CmsDashboard` | draft, notes, messages, analytics | several | A | e2e | ☐ |
| F-22 Content editor | 103, 114 | `CmsContent`, field renderers, search | GET/PUT `/admin/content/draft` | `contentRepo.getDraft`, `.saveDraft` (version check) | A | integration: version conflict 409, schema rejects bad fields; e2e edit | ⚠ API ☑, UI ☐ |
| F-23 Media | 104 | `CmsMedia`, slot pickers | `/admin/media` | `mediaRepo.*`, Blobs | A | integration: type / size / magic bytes, delete | ⚠ API ☑ (fs driver), UI ☐ |
| F-24 Publish | 105 | `CmsPublish` | POST `/admin/content/publish` | `contentRepo.publish`, `snapshotsRepo.create` | A! | integration + e2e: change appears on `/` | ⚠ API ☑, UI ☐ |
| F-25 Restore points | 106 | backup page | `/admin/snapshots` | `snapshotsRepo` | A / A! | integration | ⚠ API ☑, UI ☐ |
| F-26 Bot studio | 107 | `CmsBot` | draft | `contentRepo` | A | e2e | ☐ |
| F-27 Notes | 108 | `CmsNotes` | `/admin/notes` | `notesRepo` | A | integration CRUD | ⚠ API ☑, UI ☐ |
| F-28 Inbox | 109 | `CmsMessages` | `/admin/messages` | `messagesRepo` | A / A! | integration | ⚠ API ☑, UI ☐ |
| F-29 Backup / import | 110 | `CmsBackup` | `/admin/export`, `/admin/import` | `contentRepo`, `legacyConverter` | A / A! | unit: converter on the real legacy file; integration | ⚠ API ☑, UI ☐ |
| F-30 SEO page | 111 | `CmsSeo` | draft | `contentRepo` | A | e2e | ☐ |
| F-31 AI assistant | 112 | `AiDrawer`, `CmsAi` | POST `/admin/ai/suggest` | `aiService` | A + rate limit | integration with Gemini mocked; "not configured" state | ⚠ API ☑ (Gemini stubbed), UI ☐ |
| F-32 Settings | 113 | `CmsSettings` | draft | `contentRepo` | A | e2e | ☐ |
| F-33 Health, activity, analytics | 115–116 | dashboard panels | `/admin/health`, `/activity`, `/analytics` | `activityRepo`, `analyticsRepo` | A | integration | ⚠ API ☑, UI ☐ |
| F-34 Link checker | 117 | `CmsHealth` | POST `/admin/links/check` | none | A + rate limit | unit: SSRF guard | ⚠ API ☑, UI ☐ |
| F-35 CMS phone layout | 118 | tab bar, sheets | none | none | A | visual 390 | ☐ |
| F-40 Migrations | 206 | none | none | runner, `_migrations` | n/a | integration: run twice | ☑ |
| F-41 Weekly backup | 207 | none | scheduled function | `backupService` | n/a | integration (Blobs local store) | ⚠ job ☑, Netlify schedule unverified |
| F-42 CI/CD | 208 | none | none | none | n/a | actionlint; real GitHub run | ☐ |
