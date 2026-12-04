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
- **Firebase project:** reuse the old site's project `potent-box-hs6r9` (owner's choice). The master prompt prefers a new project; that is overridden by the owner.
- **Kept and added maintenance features** (owner: "add all features that help me maintain the website"):
  - Telegram alerts: new message, publish, failed delivery, weekly backup result, resume downloads (toggleable).
  - Privacy-friendly visitor analytics: daily page views, unique visitors and resume downloads. No raw IPs and no fingerprinting are stored.
  - Cloudflare Turnstile on the contact form, plus server-side rate limits.
  - Scheduled weekly backup of content to Netlify Blobs, with restore points.
  - A health panel in the CMS showing the database, storage, email, Telegram, Gemini and Turnstile configuration status.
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
