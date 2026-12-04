# Project state

- **Project:** Dubbaka Sathwik Portfolio 2.0 (public site + Portfolio CMS)
- **Repository / branch:** `DubbakaSathwik/Portfolio2.0` @ `claude/focused-darwin-ij96ct`
- **Working mode:** stop after every phase with a handoff (owner, 2026-12-05)

## Deployment selections
A0 Next.js Route Handlers on Netlify · B1 Netlify · C1 Atlas free (existing cluster, new `portfolio2_*` databases) · E4+E2 owner-only Google sign-in · D3 Netlify Blobs · ≤60 users · existing repository · F1′ auto-deploy from `main` to a new Netlify site. Details are in DECISIONS.md.

## Phases
| Phase | Status |
|---|---|
| 0: Discovery and architecture | ☑ complete (2026-12-05), awaiting owner review |
| 1: Backend | ☐ not started |
| 2: Frontend | ☐ not started |
| 3: Integration | ☐ not started |
| 4: Test, security, CI/CD, handoff | ☐ not started |

## Verified so far
- 80 legacy images and 2 resume PDFs are in `public/`; both PDFs are valid PDF files (`file`).
- The design handoff is copied to `design/handoff/` (read-only reference).
- The local toolchain is available: Node 22.23, npm 10.9, pnpm 10.28, Docker with the `mongo:7` image (pulled), Java (for the Firebase emulator), Playwright with Chromium.
- No application code exists yet, so there are no tests and no CI run yet ("not yet run on GitHub").

## Known blockers and items needed from the owner
| Item | Needed by |
|---|---|
| News Without the Noise images (6) | before launch; a placeholder is shown until then |
| Atlas connection string for `portfolio2_prod` (Netlify environment) and a database user with readWrite on `portfolio2_*` only | Phase 3 live check / deploy |
| Firebase service-account JSON for `potent-box-hs6r9` (Netlify environment) + Google provider enabled + authorized domains | Phase 3 live check / deploy |
| Resend API key + DNS records for dubbakasathwik.in | deploy |
| Telegram bot token + chat ID | deploy |
| Gemini API key | deploy |
| Cloudflare Turnstile site key + secret | deploy |
| Netlify: new site, `NETLIFY_AUTH_TOKEN` + `NETLIFY_SITE_ID` as GitHub secrets | Phase 4 deploy job |

Development and CI need **none** of these: tests use local MongoDB, the Firebase Auth emulator, Turnstile's official test keys and mocked HTTP for Resend, Telegram and Gemini.

## Assumptions
See PROJECT_SPEC.md → Assumptions.

## Next action
On the owner's go: start **Phase 1, T-101** (scaffold the Next.js app and tooling).

## Last verified checkpoint
Commit after the Phase 0 documents (this commit).
