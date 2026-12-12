# Database (MongoDB Atlas)

**Databases:**
- `portfolio2_prod` (production)
- `portfolio2_dev` (local)
- `portfolio2_test` (tests, dropped and rebuilt on every run)

The old site's database is never used. The connection uses the official `mongodb` Node.js driver 7.x, with one client per function instance and a pool of 5 (`src/server/db/mongo.ts`).

## Collections
| Collection | Purpose | Key fields | Indexes |
|---|---|---|---|
| `content` | Exactly two docs: `_id: "draft"` (CMS edits) and `_id: "published"` (served to visitors) | `version` (int, optimistic lock), `data` (SiteContent), `updatedAt`, `updatedBy`, `publishedAt` | `_id` |
| `snapshots` | Restore points: automatic before every publish, import and restore, plus manual ones; the newest 30 are kept | `reason`, `data`, `createdAt`, `createdBy` | `createdAt -1` |
| `messages` | Contact-form inbox | `name`, `email`, `reason`, `body`, `source` (form/bot), `status` (New/Read/Replied/Archived), `delivery.{email,telegram}` (sent/failed/skipped) | `{status, _id}`, `createdAt -1` |
| `notes` | CMS notes, prompts, snippets and reminders | `type`, `title`, `body`, `tags`, `pin`, `due` (date/null), `done` | `{pin -1, updatedAt -1}` |
| `media` | Metadata for files in Netlify Blobs; `_id` is the blob key | `mime`, `size`, `name`, `alt`, `createdBy` | `createdAt -1` |
| `analytics_daily` | Daily counters per day and path (views, uniques, resume downloads); no IPs or user agents | `day` (YYYY-MM-DD), `path`, `views`, `uniques`, `downloads` | **unique** `{day, path}` |
| `visitors` | One doc per browser (`_id` = `v-…` random ID from localStorage); Phase 5, see /privacy | `firstSeen`, `lastSeen`, `visits`, `pageViews`, `kind` (human/bot/automated), `engaged`, `ip`, `geo` {country, countryCode, region, city, lat, lon, timezone}, `device` {type, browser, os, versions, screen, viewport, lang, tz}, `ua`, `firstReferrer`, `label` (owner's tag), `notifiedDay` | **TTL 180 days** on `lastSeen`; `lastSeen -1` |
| `visits` | One doc per session (`_id` = `<visitorId>:<sessionId>`) | `visitorId`, `n`, `startedAt`, `lastAt`, `pages[{path, at}]` (newest 60), `referrer`, `ip`, `geo`, `device`, `kind`, `reasons`, `engaged` | **TTL 180 days** on `startedAt`; `{visitorId, startedAt -1}` |
| `settings` | Owner settings that apply immediately (no publish); `_id: "alerts"` holds the alert switches | `value`, `updatedAt`, `updatedBy` | `_id` |
| `alert_queue` | Telegram alerts waiting for the digest | `event`, `text`, `at` | `at` |
| `push_devices` | Phones/browsers registered for push; `_id` = SHA-256 of the FCM token | `token` (never returned by the API), `label`, `createdAt`, `createdBy`, `lastOkAt` | `createdAt -1` |
| `activity` | Audit log: sign-ins, publishes, imports, restores, deletes, backups | `at`, `actor` (`admin:<uid>` / `system:<job>`), `action`, `detail` | **TTL 180 days** on `at` |
| `rate_limits` | Fixed-window counters; key = route + HMAC(IP) + window start | `n`, `expiresAt` | **TTL** on `expiresAt` |
| `_migrations` | Applied migration ids | `appliedAt` | `_id` |

**Relationships:**
- Content items reference media by URL (`shots[]`, `about.photo`, `resume.file`).
- Deleting a media file does not edit content. The CMS "Needs attention" list (Phase 2) flags references to missing files.
- Item ids (`p-intelli-query`…) are unique across the document (enforced by Zod) and key SEO overrides and detail-page slugs.

## Validation (two layers)
1. **Zod** (`src/lib/content/schema.ts`, route schemas):
   - every request is validated with `.strict()` objects (unknown keys are rejected);
   - field lengths, enums, safe links (`https:`, `mailto:` or site paths only), unique item ids.
2. **MongoDB `$jsonSchema`** (`src/server/migrations/validators.ts`):
   - `validationLevel: strict`, `validationAction: error`;
   - `additionalProperties: false` on every collection.

Both are tested: `tests/integration/migrations.test.ts` inserts malformed documents and expects rejection.

## Migrations
`src/server/migrations/index.ts`: numbered and ordered. Each applied id is stored in `_migrations`, and every migration is idempotent. A test also re-runs every migration body directly.

| Id | Does |
|---|---|
| `0001_collections_validators_indexes` | Creates collections (or `collMod` if they exist) with validators; creates indexes |
| `0002_seed_content` | Inserts `draft` and `published` from `src/content/seed.json` **only if missing** (`$setOnInsert`), so it never overwrites edits |

```bash
npm run migrate -- --dry-run   # list pending
npm run migrate                # apply (reads MONGODB_URI / MONGODB_DB from .env.local or the environment)
```
Migrations never drop or delete data. Run them against production **once, from your machine**, before the first deploy (DEPLOYMENT.md).

## Data-access layer and authorization
- **Only** `src/server/repositories/**` (and migrations) import the database client.
  - `tests/integration/admin-features.test.ts` fails if any route, service or page does.
- Admin repository functions require an `AdminContext`. It is a branded type that only `requireAdmin()` can create, after verifying a Firebase ID token with the `admin` custom claim.
- Public functions are few and narrow:
  - `getPublished` (published content only);
  - `messages.create`;
  - `analytics.hit` and `analytics.download`;
  - `media.publicMeta` (MIME type of a known key);
  - `rateLimits.consume`.
- No query is built by spreading request data. Ids are parsed with `oid()` (24-hex only; anything else is 404). Every value comes from a Zod-validated primitive, so `{"$gt": ""}`-style operator injection is rejected (tested).

## Backup and restore
- **Restore points** (`snapshots`): restore from the CMS into the draft, then publish.
- **Weekly server backup:** a Netlify scheduled function (Mondays 03:30 UTC) calls `/api/v1/internal/backup`, which writes `backups/weekly/YYYY-MM-DD.json` to Netlify Blobs. It keeps 26 and sends a Telegram result. "Back up now" in the CMS runs the same job.
- **Manual export:** CMS → Backup & import → Export JSON. Import it back with *replace*.
- **Full database dump** (Atlas free tier has no automatic backups):
  ```bash
  mongodump --uri "$MONGODB_URI" --db portfolio2_prod --out ./dump-$(date +%F)
  mongorestore --uri "$MONGODB_URI" --nsInclude 'portfolio2_prod.*' ./dump-YYYY-MM-DD   # restore
  ```

## `server_errors` (migration 0007, 2026-12-10)
Stored server errors for System check → Diagnostics. One row per distinct error (route + kind + message fingerprint) with a counter (`count`, `firstAt`, `lastAt`). `error` holds the error name, code and first message line with secrets removed (connection strings, API keys, tokens). Kept 14 days (TTL on `expiresAt`); at most 300 rows (past that only existing rows are counted). Written by the route wrapper for unexpected errors, settings errors and upstream failures; never for validation, sign-in or "feature is off" answers. Owner-only read and clear: `GET`/`DELETE /api/v1/admin/errors`.
