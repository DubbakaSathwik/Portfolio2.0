# Project state

- **Project:** Dubbaka Sathwik Portfolio 2.0 (public site + Portfolio CMS). Personal PO is out of scope.
- **Repository:** `DubbakaSathwik/Portfolio2.0`. Two long-lived branches (owner, 2026-12-12): **`main`** (production; protected by rulesets: pull request + the four CI checks; Netlify deploys it) and **`develop`** (staging). Work happens on short-lived branches and goes in through pull requests.
- **Working mode:** a handoff per phase in `docs/handoffs/PHASE-N.md` (owner, 2026-12-05). Nothing is deployed or merged without the owner's go-ahead.
- **Stack (owner-confirmed twice):**
  - Next.js 16 App Router (TypeScript strict) with Route Handlers as the backend, on Netlify;
  - MongoDB Atlas, Firebase Auth (Google, owner only), Netlify Blobs.
  - NOT FastAPI, NOT Supabase/R2 (see DECISIONS.md).

## Deployment
- **Netlify builds from Git** (`main` → production, pull requests → deploy previews; branch deploys are off). GitHub Actions only runs checks. See `DEPLOYMENT.md`.
- **Production database:** the Atlas database `portfolio2_dev` (owner decision 2026-12-10: reuse it; the name is historical). The production build runs `npm run migrate` before `next build`; previews do not migrate.
- **Netlify credits:** production deploys pause when the team's credits run out (seen 2026-12-12); check Netlify → Deploys before expecting a change to be live.

## Phases
| Phase | Status |
|---|---|
| 0: Discovery and architecture | ☑ complete (2026-12-05) |
| 1: Backend | ☑ complete (2026-12-05): `docs/handoffs/PHASE-1.md` |
| 2: Frontend (site + CMS UI) | ☑ complete (2026-12-05): `docs/handoffs/PHASE-2.md` |
| 3: Integration | ☑ complete; live services verified through System check on a Netlify preview (2026-12-12) |
| 4: Test, security, CI/CD, handoff | ☑ complete (2026-12-05): `docs/handoffs/PHASE-4.md` |
| 5: Analytics, alerts, installable CMS | ☑ complete (2026-12-05): `docs/handoffs/PHASE-5.md` |
| 6: Polish, AI, security audit, Netlify fixes, System check | ☑ complete; pull requests #16–#29 merged: `docs/handoffs/PHASE-6.md` |
| Go-live (domain, SEO, email, final test) | ◐ in progress: checklist in `DEPLOYMENT.md` §7 |

## Latest verification (2026-12-12, pull request #29)
- `tsc` 0 errors · ESLint 0 problems · Prettier clean · `npm audit` 0 vulnerabilities.
- Vitest **265 / 265** (30 files: unit, integration on real MongoDB 7 and the Auth emulator, security suite). Coverage lines 93.3 % · branches 77.1 % (thresholds 85 / 82 / 85 / 68, unchanged).
- GitHub CI green: quality, unit + integration, **E2E + accessibility** (production build), gitleaks secret scan (full history), CodeQL.
- Netlify deploy preview of #29: built; CMS → System check: 17 OK, 5 warnings that are setup items (see below), 0 real faults. Live checks passed: Firebase service account, Atlas (reads and writes), Blobs, App Check, Telegram, NVIDIA, Groq, Gemini.

## Migration status
- Production database (`portfolio2_dev`): 0001–0006 applied; **0007 (`server_errors`) applies on the first production build after #29** (a preview shows it as "not applied"; that is expected).
- `portfolio2_test`: rebuilt per test run.

## Open items for the owner
| Item | Notes |
|---|---|
| Move `dubbakasathwik.in` to the new site and retire the old one | `DEPLOYMENT.md` §7 |
| SEO: Google Search Console code, social share image, 9 pages without an image, SITE_URL = SEO domain | CMS → SEO & discovery, Media |
| Resend (email delivery) | key + domain DNS + `MAIL_FROM` / `MAIL_TO`; contact messages reach Telegram and the inbox meanwhile |
| Weekly backup | CMS → Backup & import → Back up now (first one) |
| Firebase authorized domains | remove old `deploy-preview-N--…` entries; add the live domain |
| Netlify: scope secrets to Production only | previews currently get the same values (audit SEC-008) |
| Gemini model is slow (12 s for one word) | optional; set a faster `GEMINI_MODEL` |
| Dependabot alerts / security updates | GitHub → Settings → Code security (audit SEC-005) |
| News Without the Noise images (6) | before launch |

## Next action
Follow the go-live checklist in `DEPLOYMENT.md` §7, then run the full test listed there.
