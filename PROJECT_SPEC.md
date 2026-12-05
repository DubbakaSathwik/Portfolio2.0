# Project specification: Dubbaka Sathwik Portfolio 2.0

## Overview
A public, single-page professional portfolio at **dubbakasathwik.in** with standalone detail pages, plus a private **Portfolio CMS** at `/cms` that only the owner can use. Personal PO is out of scope.

**Inputs:** `design/handoff/` (the final design: website, CMS, tokens, content, screenshots), the PDFs (vision and MVP; only the portfolio parts apply), the old site `DubbakaSathwik/Dubbaka-Sathwik-Portfolio`, and its backup `data/legacy/portfolio-backup-2026-11-09.json`.

## Users and roles
| Role | Who | Access |
|---|---|---|
| Visitor | anyone | Published content, contact form, Wilder bot, resume downloads |
| Owner (admin) | Dubbaka Sathwik, signed in with Google whose account has the `admin` custom claim | Everything in `/cms` and every admin API |

Expected load: about 60 concurrent visitors and 1 owner. There is no public registration.

## Requirements
Priority: **M** mandatory · **I** important · **O** optional · **X** out of scope.

### Public site (handoff §2–§6)
| ID | Requirement | P |
|---|---|---|
| REQ-001 | Loader: pencil draws, name types letter by letter, 0→100 % counter with 4 steps, curtain opens to "Welcome in." (Enter / Replay). Length set in the CMS (3–8 s). Shown once per session; skippable. | M |
| REQ-002 | Two-row header: brand, availability pill, light/dark switch, Hire me; 12 section tabs with a sliding pill, scroll-spy and a 1.4 s nav lock. Phone and tablet behaviour per the handoff §3 table. | M |
| REQ-003 | Right-side section wheel "NN / 12" on desktop (hidden on tablet and phone). | M |
| REQ-004 | Twelve sections built from published content: Home (hero), About, Skills, Projects, Creative, Journey, Events, Certificates, Press, Blog, Resume, Contact. The CMS can show, hide and reorder sections. | M |
| REQ-005 | `{bold & highlight}` / `{bold}` rich-text tags render as bold orange / bold text. The parser tolerates the typo variants. No raw HTML from content is ever rendered. | M |
| REQ-006 | Detail popup for Projects, Creative, Journey, Events, Certificates and Blog: autoplay screenshot showcase that shrinks on scroll, facts, actions, full text, tags, prev/next, Esc/←/→, scroll lock. Bottom sheet on phones. | M |
| REQ-007 | Standalone detail pages `/projects/<slug>`, `/events/<slug>`, `/creative/<slug>`, `/achievements/<slug>`, `/blog/<slug>` in the ProjectPage design: slideshow, at-a-glance card, prev/next, more items, JSON-LD. | M |
| REQ-008 | 404 page in the design. | M |
| REQ-009 | Light/dark theme; preference saved; no flash of the wrong theme. | M |
| REQ-010 | Motion: reveals, count-ups, journey reading line, tilt and magnetic effects (desktop only), cursor glow, progress bar, scatterable doodles. All of it respects `prefers-reduced-motion`. | M |
| REQ-011 | Responsive layouts at ≤760, 761–1100 and ≥1101 px exactly as the handoff §3 tables describe. | M |
| REQ-012 | Wilder bot, desktop only:<br>• Section lines, travel by vehicle going down, no animation going up, idle activities after 8 s, sleep.<br>• Menu, tour, FAQ chat, conversational contact form, resume-to-role matcher, mini-games (catch, hide-and-seek, dance), badges, local memory, preference toggles.<br>• Settings come from the CMS Bot studio. | M |
| REQ-013 | Resume centre: list of resume versions, inline preview, download. Downloads are counted. | M |
| REQ-014 | Contact form: name, email, reason, message. Turnstile check. Saved to the inbox and sent by email (Resend) and Telegram. Honest success and failure states. | M |
| REQ-015 | Contact channels and social chips from the CMS; 3D cube lattice on desktop. | M |
| REQ-016 | SEO: per-page metadata and OG tags; `sitemap.xml`, `robots.txt` (AI-crawler toggles), `llms.txt` and Person / item JSON-LD, all **generated per request from the current published content**: a newly published project appears in them and gets its page immediately (owner, 2026-12-05). The content is not final; more will be entered through the CMS. | M |
| REQ-017 | Privacy-friendly analytics beacon: page views, unique visitors per day, resume downloads. No raw IPs, no fingerprinting, no cookies. | I |
| REQ-018 | Accessibility: semantic landmarks, keyboard access to the nav, popups and forms, focus management, alt text, AA contrast. | M |
| REQ-019 | The site keeps working if the database is unreachable: it falls back to the bundled seed content and labels the fallback in logs. | I |

### Portfolio CMS (`/cms`, handoff §2, §5, §6)
| ID | Requirement | P |
|---|---|---|
| REQ-101 | Google sign-in; only accounts with the `admin` claim get in. Lock screen; sign-out; session expiry handling. | M |
| REQ-102 | Dashboard: stats, quick actions, "Needs attention" validation list, coming-up reminders, recent changes, unpublished-change count. | M |
| REQ-103 | Content editor for every section in the handoff `SCHEMA`: section text, list items (add, edit, delete with a double-tap, reorder), show/hide, section order, field types (text, url, num, select, area, rich with a live preview, tags, bool), validation. | M |
| REQ-104 | Media: upload screenshots and images per item, plus profile photo and resume PDFs. Type, size and magic-byte checks. Stored in Netlify Blobs. Preview and delete. | M |
| REQ-105 | Draft → Publish. A Publish button with the change count, a publish confirmation and progress. Published changes appear on the site without a redeploy. | M |
| REQ-106 | Restore points: automatic before every publish and import, plus manual ones; restore into the draft. | M |
| REQ-107 | Bot studio: global switches, per-section arrival vehicle and activities, activity frequency, tour steps with preview, lines, FAQ. | M |
| REQ-108 | Notes: four types, pin, due date, done, tags. Stored server-side. | M |
| REQ-109 | Messages inbox: list, reader, status (New/Read/Replied/Archived), reply via `mailto:`, delete. | M |
| REQ-110 | Backup and import: export JSON/CSV/MD/robots/sitemap/llms; import CMS backups and the **old site backup format** with replace or merge, previewed before applying. | M |
| REQ-111 | SEO and discovery: per-page title/description/slug, Google preview, JSON-LD view, Person schema editor, robots toggles for AI crawlers, sitemap, llms.txt, Search Console verification, image alt text. | M |
| REQ-112 | AI assistant (Gemini): "Ask AI" on fields gives 3 options with `[BRACKETS]` placeholders; an assistant page; tone setting. Admin only, rate-limited, clear "not configured" state. | M |
| REQ-113 | Settings: site title, SEO description, keywords, default theme, doodles, motion, AI tone, Telegram alert toggles. | M |
| REQ-114 | Search across sections and items, with a results dropdown. | I |
| REQ-115 | Health panel: database, Blobs, Resend, Telegram, Gemini and Turnstile configured or reachable; last backup; analytics summary. | I |
| REQ-116 | Activity log: sign-ins, publishes, imports, restores, deletions. | I |
| REQ-117 | Link checker for item URLs, run on demand from the CMS. | O |
| REQ-118 | Phone layout: bottom tab bar, "More" sheet, full-screen editor sheets. | M |
| REQ-119 | **System check page** (owner, 2026-12-05): one click runs live checks of every key and service and shows OK / warning / problem / not set up, with plain fix steps and where to get each key:<br>• database and migrations; Firebase service account and admin role; Firebase web config;<br>• Netlify Blobs; weekly backup age; cron secret;<br>• Turnstile; Resend key and domain; Telegram token and chat; recent failed deliveries;<br>• Gemini key and model;<br>• content validity, unpublished changes, missing images or files, SEO readiness. | M |

### Platform and operations
| ID | Requirement | P |
|---|---|---|
| REQ-201 | Every admin API verifies the Firebase ID token and the `admin` claim; revocation is checked on destructive actions. | M |
| REQ-202 | Data-access layer only. A test fails if a route touches collections directly. | M |
| REQ-203 | Zod validation on every input; unknown keys rejected; NoSQL operator injection impossible. | M |
| REQ-204 | Rate limits: contact 5/hour/IP, AI 30/hour, analytics 120/minute/IP, a general cap, a body-size limit. | M |
| REQ-205 | Security headers and CSP via `netlify.toml` and Next headers. | M |
| REQ-206 | Versioned, idempotent migrations for validators and indexes; content seed migration. | M |
| REQ-207 | Weekly scheduled backup of the draft and published content to Blobs, plus a Telegram result. | I |
| REQ-208 | CI on every push: quality → tests (real MongoDB) → security → build → deploy (main only) → smoke test. Dependabot, weekly security scan. | M |
| REQ-209 | Documentation set per the master prompt §14. | M |

### Out of scope (X)
Personal PO (`/po`) and all its modules · multi-user accounts · AI chat for visitors · WhatsApp message delivery · native apps · spoken bot voice (the handoff marks it "coming later").

## Assumptions
- A1: The owner's Google account is the only admin; the bootstrap script grants the claim by email.
- A2: Content text follows the handoff JSON; the owner revises it later in the CMS (handoff §8).
- A3: Placeholders stay where real photos are missing (News Without the Noise, OG image). The "Needs attention" list flags them.
- A4: Dates in content are free text, as in the design, not parsed dates.

## Acceptance criteria (summary)
- Each REQ-0xx page matches the handoff screenshots at 1440, 834 and 390 px, checked by Playwright visual review.
- An edit → publish in the CMS appears on the public site within seconds, with no deploy.
- A non-admin Google account, or no token, gets 401/403 on every admin API.
- A contact submission is stored, and the email and Telegram deliveries are attempted with their status recorded.
- Every CI job passes on GitHub.
