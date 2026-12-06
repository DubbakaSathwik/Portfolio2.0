# Architecture

## Request flow
```
Browser ──► Netlify CDN ──► Next.js (OpenNext adapter on Netlify Functions)
                              ├─ public pages: server-rendered from PUBLISHED content, cached; revalidated on publish
                              ├─ /api/*  Route Handlers ──► data-access layer ──► MongoDB Atlas (portfolio2_prod)
                              │                         ├─► Netlify Blobs (uploaded media, backups)
                              │                         ├─► Resend (email) · Telegram Bot API · Gemini · Turnstile
                              │                         └─► Firebase Admin (verify ID tokens, admin claim)
                              └─ /cms (client app) ── Firebase Web SDK (Google sign-in) ── Bearer ID token ──► /api/admin/*
Netlify Scheduled Function (weekly) ──► backup job
```
The frontend and the API are on the **same origin**, so CORS is closed to other origins: there is no cross-origin traffic and no auth cookies. Admin calls send `Authorization: Bearer <Firebase ID token>`.

## Hosting (gate selections)
| Part | Host | Constraints |
|---|---|---|
| Site and API | Netlify (Next.js 16 via the OpenNext adapter) | Functions are stateless and have no writable disk. Free plan: 300 credits/month, about 15 per production deploy, so **publish uses revalidation, not deploys**. |
| Database | Atlas free cluster (`portfolio2_prod`, `portfolio2_dev`) | About 512 MB. No automatic backups (hence weekly backups to Blobs). Idle clusters can pause. Network access 0.0.0.0/0 is needed because Netlify has no fixed IPs; see SECURITY.md. |
| Files | Netlify Blobs store `media` (uploads) and store `backups` | Served via `/media/<key>` with immutable caching. |
| Auth | Firebase project `potent-box-hs6r9`, Google provider | Authorized domains: the production domain, the `*.netlify.app` site and localhost. |

## Directory structure
```
/src/app                  Next.js App Router
  page.tsx, layout.tsx    single-page portfolio (Phase 2)
  [kind]/[slug]           detail pages (Phase 2)
  cms/                    Portfolio CMS (Phase 2, noindex)
  api/v1/**               Route Handlers: public + admin/** (adminRoute) + internal/backup (CRON_SECRET)
  media/[...key]          Netlify Blobs media proxy
  sitemap.xml, robots.txt, llms.txt   generated from published content
/src/lib                  shared, framework-free: content schema (Zod), rich text, slugs, legacy converter,
                          seed builder, SEO generators, exports, record constants
/src/content/seed.json    initial content (npm run seed:build); also the offline fallback
/src/server               server-only ("server-only" marker)
  env.ts, log.ts
  db/mongo.ts             client singleton (only repositories + migrations may import it)
  auth/admin.ts           requireAdmin(), AdminContext / SystemContext
  http/                   error envelope + route(), adminRoute(), size-limited JSON reader, IP HMAC
  repositories/           content, records (snapshots, messages, notes, media, analytics, activity, rate limits), health
  services/               content (cache + publish), contact, notify (Resend/Telegram), guards (rate limit, Turnstile),
                          ai (Gemini), storage (Blobs | fs), media, backup (export/import/weekly), links
  migrations/             validators.ts + numbered migrations + runner
/scripts                  migrate.ts, admin-bootstrap.ts, build-seed.ts
/netlify/functions        weekly-backup.mts (scheduled; calls /api/v1/internal/backup)
/tests                    unit/, integration/ (real MongoDB + Auth emulator), support/
/design/handoff           design source of truth (read-only)
/data/legacy              old backup (converter input)
```
Note: Netlify scheduled functions are bundled outside Next.js, so they cannot import `server-only` modules. The scheduled function therefore only calls an internal route protected by `CRON_SECRET`, and the work runs inside the Next.js app.

## API (version prefix `/api/v1`)
Error format: `{ "error": { "code": "VALIDATION_FAILED", "message": "…", "fields"?: {…} } }`, with a status of 400/401/403/404/409/413/429/500. Internal details are never returned.

| Method & path | Auth | Purpose |
|---|---|---|
| GET `/api/v1/health` | none | Quick database ping: `{ ok, db }` |
| POST `/api/v1/contact` | none + Turnstile + rate limit | Store the message, then send email and Telegram |
| POST `/api/v1/analytics/visit` | same-origin + rate limit | Visit beacon (Phase 5): records the visitor, session and page, updates daily counters; an "engaged" event may send a genuine-visitor alert |
| GET `/api/v1/admin/visitors`, `/visitors/stats`, GET/PATCH/DELETE `/visitors/[id]` | owner | Analytics: list, aggregates, detail, tag, erase |
| GET/PUT `/api/v1/admin/alerts`, POST `/alerts/test`, `/alerts/flush` | owner | Alert settings, test sends, digest now |
| GET/POST `/api/v1/admin/push-devices`, DELETE `/push-devices/[id]` | owner | Phone notification devices (FCM) |
| POST `/api/v1/internal/alerts` | `CRON_SECRET` | Hourly digest (scheduled function `alert-digest`) |
| POST `/api/v1/site-ai` | same-origin + App Check + rate limits + daily cap | Website AI chat: picks sections, streams the answer (one JSON line, then text) |
| GET/PUT `/api/v1/admin/site-ai` | owner | Website AI on/off, daily cap, providers, answered today |
| POST `/api/v1/admin/ai/chat` | owner + rate limit | CMS AI assistant: streamed answer about the chosen draft sections |
| GET `/api/v1/resume/[id]` | none | Count the download, redirect to the file |
| GET `/api/v1/admin/me` | admin | Who am I and my claims |
| GET/PUT `/api/v1/admin/content/draft` | admin | Read or replace the draft (optimistic `version`) |
| POST `/api/v1/admin/content/publish` | admin (revocation check) | Draft → published, snapshot, revalidate, Telegram |
| GET/POST `/api/v1/admin/snapshots`, POST `…/[id]/restore` | admin | Restore points |
| GET/POST/PATCH/DELETE `/api/v1/admin/notes[/id]` | admin | Notes |
| GET/PATCH/DELETE `/api/v1/admin/messages[/id]` | admin | Inbox |
| POST `/api/v1/admin/media` · GET list · DELETE `[key]` | admin | Upload to Blobs, with metadata in MongoDB |
| POST `/api/v1/admin/import` (preview / apply) | admin (revocation check) | CMS or legacy backup import |
| GET `/api/v1/admin/export?format=` | admin | JSON/CSV/MD/robots/sitemap/llms |
| POST `/api/v1/admin/ai/suggest` | admin + rate limit | Gemini: 3 options |
| GET `/api/v1/admin/health` · `/analytics` · `/activity` | admin | Maintenance panels |
| POST `/api/v1/admin/links/check` | admin + rate limit | Link checker (HEAD/GET, timeouts, http(s) only, private IPs blocked) |

## Data model (MongoDB; full detail in DATABASE.md)
| Collection | Shape (Zod) | Notes |
|---|---|---|
| `content` | `{ _id: 'draft'\|'published', version, data: SiteContent, updatedAt, publishedAt? }` | `SiteContent` = sections (fields, items, visible, order) + bot + settings + seo |
| `snapshots` | `{ reason, data, createdAt, createdBy }` | TTL-free; capped at the last 30 by the service |
| `messages` | `{ name, email, reason, body, status, delivery:{email,telegram}, createdAt }` | Index `createdAt`, `status` |
| `notes` | `{ type, title, body, tags, pin, due?, done, createdAt, updatedAt }` | |
| `media` | `{ key, mime, size, width?, height?, alt, usedBy[], createdAt }` | Unique `key` |
| `analytics_daily` | `{ day, path, views, uniques, downloads }` | Unique `(day, path)` |
| `activity` | `{ at, actor, action, detail }` | TTL 180 days |
| `rate_limits` | `{ _id: hmac(ip)+route+window, n, expiresAt }` | TTL on `expiresAt` |
| `_migrations` | `{ _id: '0001_…', appliedAt }` | |

**Ownership.** This is a single-tenant, single-owner system, so instead of per-user `owner_uid` filters the repositories enforce **two explicit access paths**:
- public functions return only published, visible data, projected to public fields;
- admin functions require a verified `AdminContext` argument, which only `requireAdmin()` can produce.

Routes cannot import collections; a test enforces this.

## Authentication and authorization
- `/cms` signs in with the Firebase Google provider, using a popup with a redirect fallback.
- `requireAdmin(req)`:
  - reads the Bearer token and calls `verifyIdToken(token, checkRevoked)`, with `checkRevoked` set to true on destructive or publish routes;
  - requires `claims.admin === true`;
  - returns 401 for a bad or missing token and 403 for a non-admin.
- `scripts/admin-bootstrap.ts <email>` sets the claim. It runs locally with the service account and is never exposed over HTTP.
- The UI's role checks only mirror the server's; the server is the authority.

## Rendering and caching
- `/` and the detail pages: server components read the published content through `getPublishedContent()`, cached with `unstable_cache` and the tag `content`. Publish calls `revalidateTag('content')` and `revalidatePath`.
- If the database read fails, the seed content (`src/content/seed.json`, built from the handoff and the legacy backup) is served and an error is logged.
- Interactive pieces (bot, popups, nav, fx) are client components hydrated over the server-rendered HTML.

## Styling
- The design CSS files are imported verbatim; tokens come from `design/handoff/design-system/tokens.css`.
- Tailwind 4 is mapped onto the same CSS variables, for new UI only.
- Fonts: Inter and JetBrains Mono (bundled WOFF), and Space Grotesk via `next/font/google`, self-hosted at build time.

## Security controls (detail in SECURITY.md)
- **Validation:** Zod `.strict()` on every input; Mongo queries only built from validated primitives; maximum body size of 64 KB for JSON and 8 MB for uploads.
- **Rate limits:** stored in MongoDB.
- **Browser headers:** CSP allowing self plus Firebase, Google sign-in, Turnstile and fonts, plus frame-ancestors none, nosniff, Referrer-Policy and Permissions-Policy.
- **Logging:** structured JSON; tokens, emails, IPs and message bodies are never logged.

## Capacity and upgrade path
- At about 60 concurrent visitors, the cached SSR pages and CDN make the database reads per page view about zero, since content is cached until publish.
- Writes are rare: contact messages, analytics counters (one small upsert per hit) and admin edits. The Atlas free tier is sufficient.
- **Upgrade path, configuration only:**
  - Atlas M10 for backups;
  - Netlify Personal or Pro for more credits;
  - nothing in the code changes.

## Testing strategy
- **Unit (Vitest):** rich text, slug, Zod schemas, legacy converter, rate-limit maths, bot pure helpers.
- **Integration (Vitest + real MongoDB 7 in Docker / CI service):** repositories, migrations (twice, for idempotency), every route handler, run with a fake token verifier injected *only in tests* or with the Firebase Auth emulator.
- **E2E (Playwright, desktop 1440 + phone 390):** site journeys, popup, theme, contact (Turnstile test keys), CMS sign-in via the emulator, edit → publish → visible.
- **Visual:** screenshots compared side by side with `design/handoff/screenshots`.
