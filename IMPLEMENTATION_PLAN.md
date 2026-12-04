# Implementation plan

The owner reviews a **phase handoff** (`docs/handoffs/PHASE-N.md`) after each phase before the next one starts.

| Task | REQs | Depends | Approach | Verify | Status |
|---|---|---|---|---|---|
| **Phase 0** | | | | | |
| T-001 Inputs inventoried, handoff copied to `design/`, media migrated | all | none | already done | files present | ☑ |
| T-002 Phase 0 documents | 209 | T-001 | this document set | review | ☑ |
| **Phase 1: backend** | | | | | |
| T-101 Scaffold Next.js 16 + TS strict + Tailwind 4 + ESLint/Prettier + Vitest; `public/` at the root | 208 | T-002 | `create-next-app`-equivalent by hand, pinned versions | `tsc`, lint, build | ☑ |
| T-102 Zod content schema (`SiteContent`) from the handoff `SCHEMA`, `BOT0`, `SET0`, `SEO0` | 103 | T-101 | `src/lib/content/schema.ts` | unit: seed parses | ☑ |
| T-103 Seed builder: handoff `site-content.json` + `detail-popups.json` + legacy images → `seed.json` | 004, 019 | T-102 | `scripts/build-seed.ts`; uses the legacy converter | unit: every item has a slug; image paths exist | ☑ |
| T-104 Legacy backup converter (old CMS format → `SiteContent`) | 110 | T-102 | pure function | unit on the real backup | ☑ |
| T-105 Mongo client, error envelope, Zod parse, body limit, rate limit, logging | 203–204 | T-101 | `src/server/http/*` | unit + integration | ☑ |
| T-106 Migrations runner + 0001 validators/indexes + 0002 seed content | 206 | T-102, T-105 | `$jsonSchema` derived per collection | integration: run twice | ☑ |
| T-107 Auth: `requireAdmin`, bootstrap script | 101, 201 | T-105 | `firebase-admin`; a token-verifier interface (real one in prod, emulator or a fake *in tests only*) | integration: 401/403/200 | ☑ |
| T-108 Repositories: content, snapshots, messages, notes, media, analytics, activity, rateLimit | 202 | T-106 | admin fns require `AdminContext` | integration + architecture test | ☑ |
| T-109 Services: publish (+revalidate), mail (Resend), Telegram, Turnstile, Gemini, Blobs, backup, link check | 014, 104–112, 207 | T-108 | `fetch` with timeouts; storage adapter (Blobs in prod, filesystem in dev/test) | integration with HTTP mocked at the boundary | ⚠ ☑ code + tests; real providers unverified (no keys) |
| T-110 Route handlers (public + admin) | all API | T-107–T-109 | thin handlers: parse → auth → service → envelope | integration per route | ☑ |
| T-111 SEO route handlers: sitemap, robots, llms; JSON-LD builders | 016 | T-108 | from published content | integration | ☑ |
| T-112 Scheduled weekly backup function | 207 | T-109 | Netlify scheduled function | integration | ⚠ ☑ job + endpoint; Netlify schedule unverified |
| **Phase 2: frontend** | | | | | |
| T-201 Design CSS + tokens + fonts imported; layout, theme no-flash | 009 | T-101 | copy CSS verbatim | visual | ☐ |
| T-202 Loader | 001 | T-201 | port `Loader.dc.html` | e2e + visual | ☐ |
| T-203 Header/tabs/wheel/progress/fx/doodles | 002–003, 010 | T-201 | port the Main fx code into hooks | e2e + visual | ☐ |
| T-204 Twelve sections + footer bound to content | 004–005, 013–015 | T-203 | one component per section | visual ×3 sizes | ☐ |
| T-205 Detail popup | 006 | T-204 | port `md*` | e2e | ☐ |
| T-206 Detail pages + 404 | 007–008 | T-204 | port ProjectPage/NotFound | e2e + visual | ☐ |
| T-207 Wilder bot engine + overlay | 012 | T-204 | port the engine class to TS; overlay JSX | unit + e2e | ☐ |
| T-208 CMS shell, lock, nav, top bar, search, phone tab bar | 101, 114, 118 | T-201 | port `Cms.dc.html` | visual | ☐ |
| T-209 CMS pages: dashboard, content, bot, media, notes, messages, backup, SEO, AI, settings, publish | 102–113 | T-208 | port | e2e | ☐ |
| **Phase 3: integration** | | | | | |
| T-301 CMS ↔ API (auth, draft autosave, publish, media, notes, messages, import/export, AI) | 101–117 | P1, P2 | typed API client with token refresh, 401 → lock | e2e on real MongoDB + emulator | ☐ |
| T-302 Site ↔ published content + revalidation; contact; analytics; resume counter | 004, 014, 017 | P1, P2 | | e2e: edit → publish → visible | ☐ |
| T-303 Remove shortcuts (demo data, localStorage-only notes and messages) | all | T-301 | grep audit | review | ☐ |
| **Phase 4: verify and ship** | | | | | |
| T-401 Full test suites, visual comparison, accessibility pass | all | P3 | | `TEST_REPORT.md` | ☐ |
| T-402 Security review + scans (gitleaks, npm audit, Semgrep, bundle secret check) | 201–205 | P3 | | `SECURITY.md` | ☐ |
| T-403 `ci.yml`, `security-scheduled.yml`, `dependabot.yml`, `netlify.toml`; real GitHub run | 208 | T-401 | | Actions green | ☐ |
| T-404 README, DATABASE, DEPLOYMENT, TEST_REPORT, SECURITY, HANDOFF | 209 | all | | review | ☐ |

## Acceptance gates per phase
- **Phase 1:**
  - migrations are idempotent;
  - every route has integration tests on a real MongoDB, covering 401/403/400/429 paths;
  - the architecture test passes;
  - lint, type checks and build are clean.
- **Phase 2:**
  - every screen in the handoff screenshot index is implemented at 3 sizes;
  - there are no placeholder screens;
  - the build is clean.
- **Phase 3:**
  - CMS edit → publish → public change, verified end to end;
  - the contact message persists;
  - no demo data remains in production paths.
- **Phase 4:**
  - all suites are green locally and on GitHub Actions;
  - the security checklist is complete;
  - documentation is complete;
  - the status is assigned truthfully.
