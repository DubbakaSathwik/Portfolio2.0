# Project state

- **Project:** Dubbaka Sathwik Portfolio 2.0 (public site + Portfolio CMS). Personal PO is out of scope.
- **Repository / branch:** `DubbakaSathwik/Portfolio2.0` @ `initia` (security remediations; based on `main`)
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
| 1: Backend | ☑ complete (2026-12-05): `docs/handoffs/PHASE-1.md` |
| 2: Frontend (site + CMS UI) | ☑ complete (2026-12-05): `docs/handoffs/PHASE-2.md` |
| 3: Integration | ◐ complete except live-service checks (blocked: keys): `docs/handoffs/PHASE-3.md` |
| 4: Test, security, CI/CD, handoff | ☑ complete (2026-12-05): `docs/handoffs/PHASE-4.md`. |
| 5: Analytics, alerts, installable CMS (owner request) | ☑ complete (2026-12-05): `docs/handoffs/PHASE-5.md`. **Ready to deploy; not deployed.** |
| 6: Polish, AI and final changes | ☑ complete; PR #22 merged into `main` (2026-12-07). Not deployed. |
| Security remediation | ◐ implemented on `initia`; local checks recorded below, hosted CI pending. |

## Security remediation on `initia`
- Pin link-checker HTTP requests to validated public DNS results; revalidate each redirect.
- Add a 20-request daily website AI cap per source IP; stop logging raw exception messages.
- Pin GitHub Actions to immutable commit SHAs and add regression coverage for these controls.
- Adjust the E2E loader helper to dismiss the overlay without disabling motion assertions.
- Docker is unavailable locally, so MongoDB/Auth integration and browser E2E checks require hosted CI or a local service environment.

## Latest verification (2026-12-05, end of Phase 5)
- `tsc` 0 errors · ESLint 0 problems · Prettier clean · `npm run build` OK.
- Vitest **153/153** (57 unit + 96 integration on real MongoDB 7 and the Auth emulator); coverage lines 91.4 % · statements 89.3 % · functions 93 % · branches 73.5 %.
- Playwright **28/28** (functional + accessibility) on a production build; 0 console errors on the new pages.

## Earlier verification (end of Phase 4)
- `tsc` 0 errors · ESLint 0 problems · Prettier clean.
- Vitest **99/99** (33 unit + 66 integration on real MongoDB 7 and the Auth emulator); coverage 89 % lines.
- Playwright **23/23** (18 functional + 5 accessibility) on a production build; smoke test 12/12 (`npm run smoke`).
- `npm run build` OK · `npm audit` 0 vulnerabilities · 0 console errors / CSP violations in browser runs.
- CI on GitHub: ✅ green (run 47482591738); deploy skipped off `main` by design.
- Accessibility: axe-core WCAG 2.1 AA, 0 violations on 5 scanned pages.

## Migration status
- `portfolio2_dev` (local Docker): 0001–0004 applied.
- `portfolio2_test`: rebuilt per test run.
- `portfolio2_prod`: **not created**; no credentials yet.

## Known blockers and items needed from the owner
| Item | Needed by |
|---|---|
| News Without the Noise images (6) | before launch |
| Atlas `portfolio2_prod` user and connection string | Phase 3 live check / deploy |
| Firebase `dubbakasathwikportfolio`: ✅ working locally (owner, 2026-12-05) · add Netlify + live domains to authorized domains | deploy |
| Resend key + DNS · Telegram bot token + chat ID · Gemini key · reCAPTCHA v3 site key + secret in App Check · `CRON_SECRET` · `IP_HASH_SECRET` | deploy |
| New Netlify site + `NETLIFY_AUTH_TOKEN`/`NETLIFY_SITE_ID` GitHub secrets | Phase 4 deploy job |

## Next action
**Owner:** follow `DEPLOYMENT.md` (keys, Netlify site, GitHub secrets), then merge to `main` through a pull request. CI deploys and smoke-tests the site. Then run the CMS System check and publish.

## Last verified checkpoint
Commit "Phase 4 complete: …" (latest) on `claude/focused-darwin-ij96ct` (see `git log`).
