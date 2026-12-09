# Attack surface map

Audit date 2026-12-09, `main` @ 7b7b294 plus the fixes in `SECURITY_REMEDIATION.md`. Built from the code, not from the docs; where a doc and the code differ, the code is described.

## Stack (discovered)
| Layer | What is used |
|---|---|
| App | Next.js 16 App Router, React 19, TypeScript strict, Route Handlers as the API (`src/app/api/v1/**`) |
| Data | MongoDB (driver 7), strict Zod 4 schemas, collection validators and indexes in `src/server/migrations` |
| Identity | Firebase Auth (Google sign-in) with a server-checked `admin` custom claim; Firebase App Check (reCAPTCHA) on public forms |
| Storage | Netlify Blobs (`media`, `backups`); local folder driver in dev/test only |
| Third parties | Resend (mail), Telegram Bot API, Firebase Cloud Messaging, NVIDIA / Groq / Gemini (OpenAI-compatible chat) |
| Hosting | Netlify (Git builds from `main`; `npm run migrate && npm run build` in the production context), two scheduled functions (`alert-digest`, `weekly-backup`) |
| CI | GitHub Actions: quality, integration (Mongo + Auth emulator), e2e, gitleaks; CodeQL; weekly audit. Actions pinned to commit SHAs, `contents: read` |
| Not present | Payments, coupons, refunds, user registration, multi-tenancy, SQL, WebSockets, Docker/container images, XML, server-side templates, subprocess execution |

## Trust boundaries and entry points
| # | Surface | Who can reach it | Controls found |
|---|---|---|---|
| 1 | Public pages (`/`, `/[kind]/[slug]`, `/privacy`, `robots`, `sitemap`, `llms.txt`) | Anyone | Content never rendered as HTML (React text, parsed marks); JSON-LD escapes `<`; CSP, HSTS, nosniff, frame deny on every response |
| 2 | `POST /api/v1/contact` | Anyone | Same-origin check, strict JSON, 64 KB streaming limit, 5/hour per client, App Check token (single use), honeypot |
| 3 | `POST /api/v1/analytics/visit` | Anyone | Same-origin, 2 KB, strict schema, page-path allow-list, 120/min per client. **Alert ceiling added (SEC-001)** |
| 4 | `POST /api/v1/site-ai` | Anyone | Same-origin, App Check token, 10/hour per client, 20/day per client, global daily cap, strict schema, visitor text only in user messages |
| 5 | `GET /api/v1/resume/[id]`, `GET /media/[...key]` | Anyone | Id looked up in published content; media key regex + metadata lookup; nosniff + `sandbox` CSP |
| 6 | `GET /api/v1/health` | Anyone | Returns only `{ok, db}` |
| 7 | `POST /api/v1/internal/{alerts,backup}` | Scheduled functions | `CRON_SECRET` (≥ 32 chars), constant-time compare |
| 8 | `/api/v1/admin/**` (45 handlers) | Owner only | `adminRoute()`: bearer token, signature/issuer/audience via Firebase Admin, `admin` claim, 600/10 min rate limit; architecture test enforces the wrapper. **Revocation check widened (SEC-002)** |
| 9 | CMS (`/cms`, service worker, web manifest) | Owner (UI is public, data is not) | No cookies: Bearer header only, so no CSRF surface; service worker validates notification URLs |
| 10 | Link checker (`admin/links/check`) | Owner | http(s) only, public addresses only, address pinned per request, redirects re-validated |
| 11 | Uploads (`admin/media`) | Owner | Allow-list (JPG/PNG/WebP/GIF/PDF), magic bytes must match, 4 MB, random server-made keys |
| 12 | Import / restore / export / backups | Owner | Strict schema, 1 MB limit, revocation check on import and restore |
| 13 | Outbound: AI providers, Telegram, Resend, FCM | Server only | Keys server-side, `Authorization` header only, errors scrubbed |
| 14 | Build and deploy | Repository / Netlify | See SEC-004, SEC-008 |

## Attack chains considered
| Chain | Entry | Needs | Sequence | Impact | Existing defence | Result |
|---|---|---|---|---|---|---|
| Notification flood | Anonymous | Nothing | Invent visitor ids → `engaged` events → one Telegram/push each | Owner spammed; Telegram rate-limit blocks real alerts | Per-client beacon limit only | **Real, fixed (SEC-001)** |
| Stolen admin token persists | Attacker with a stolen ID token | Token | Owner revokes sessions → attacker still exports, adds a push device, runs backups for up to 1 h | Data exfiltration, alert redirection | Revocation check only on destructive routes | **Real, fixed (SEC-002)** |
| Stored XSS → admin takeover | Anonymous | Nothing | Hostile name/message/User-Agent → rendered in CMS | Admin session theft | React text rendering | Tried in a real browser: blocked |
| Mail header injection | Anonymous | Nothing | CR/LF in contact name → subject | Spoofed headers / extra recipients | none | **Real, fixed (SEC-003)** |
| SSRF via link checker | Owner token | Token | Private/metadata address, DNS rebinding, redirect | Internal access | Address pinning, per-hop checks | Covered by existing tests |
| Prompt injection → tool abuse | Anonymous | Nothing | Hostile question | Secret leak, data access | The AI has no tools and gets only published, visible text; secrets never enter a prompt | Tested at the request boundary |
| Push to `main` deploys | Repo write access / stolen token | Account | Push → Netlify builds and migrates production | Unreviewed code live | CI no longer gates the deploy | **Open (SEC-004)** |
| Preview/branch build with production secrets | Anyone who can open a PR/branch | Repo access | Build script runs with Netlify env | Secret exposure | Unknown | **Not verified (SEC-008)** |
