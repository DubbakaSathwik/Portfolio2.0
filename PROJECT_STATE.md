# Project state

- **Project:** Dubbaka Sathwik Portfolio 2.0 (public site + Portfolio CMS). Personal PO is out of scope.
- **Repository / branch:** `DubbakaSathwik/Portfolio2.0` @ `claude/focused-darwin-ij96ct`
- **Working mode:** stop after every phase with a §71 handoff in `docs/handoffs/PHASE-N.md` (owner, 2026-12-05)
- **Stack (owner-confirmed twice):**
  - Next.js 16 App Router (TypeScript strict) with Route Handlers as the backend, on Netlify;
  - MongoDB Atlas, Firebase Auth (Google, owner only), Netlify Blobs.
  - NOT FastAPI, NOT Supabase/R2 (see DECISIONS.md).

## Deployment selections
A0 Next.js Route Handlers on Netlify · B1 Netlify · C1 Atlas free (existing cluster, new `portfolio2_*` databases) · E4+E2 owner-only Google sign-in · D3 Netlify Blobs · ≤60 users · existing repository · F1′ auto-deploy from `main` to a NEW Netlify site (the agent never deploys).

## Phases
| Phase | Status |
|---|---|
| 0: Discovery and architecture | ☑ complete (2026-12-05) |
| 1: Backend | ☑ complete (2026-12-05), awaiting owner review: see `docs/handoffs/PHASE-1.md` |
| 2: Frontend (site + CMS UI) | ☐ not started |
| 3: Integration | ☐ not started |
| 4: Test, security, CI/CD, handoff | ☐ not started |

## Latest verification (2026-12-05)
- `tsc` 0 errors · ESLint 0 problems.
- Vitest **84/84** (27 unit + 57 integration on real MongoDB 7 and the Firebase Auth emulator); coverage 90 % lines.
- `npm run build` OK; `next start` smoke test OK; `npm audit` 0 vulnerabilities.
- CI on GitHub: **not yet run** (workflows come in Phase 4).

## Migration status
- `portfolio2_dev` (local Docker): 0001 and 0002 applied.
- `portfolio2_test`: rebuilt per test run.
- `portfolio2_prod`: **not created**; no credentials yet.

## Known blockers and items needed from the owner (none block Phase 2)
| Item | Needed by |
|---|---|
| News Without the Noise images (6) | before launch |
| Atlas `portfolio2_prod` user and connection string | Phase 3 live check / deploy |
| Firebase `potent-box-hs6r9`: Google provider on, web app config, service-account JSON, authorized domains | Phase 3 live sign-in |
| Resend key + DNS · Telegram bot token + chat ID · Gemini key · Turnstile keys · `CRON_SECRET` · `IP_HASH_SECRET` | deploy |
| New Netlify site + `NETLIFY_AUTH_TOKEN`/`NETLIFY_SITE_ID` GitHub secrets | Phase 4 deploy job |

## Next action
On the owner's go: **Phase 2, T-201**: import the design CSS, tokens and fonts, build the real layout and no-flash theme, then port the Loader, Main sections, popups, detail pages, 404 and the Wilder bot, then the CMS UI.

## Last verified checkpoint
Commit "Phase 1 complete: …" on `claude/focused-darwin-ij96ct` (see `git log`).
