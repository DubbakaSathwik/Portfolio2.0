# Phase 6 handoff: polish, AI, security audit, Netlify fixes and System check (pull requests #16–#29)

## A. Phase
**Phase 6: everything after Phase 5**, owner requests, 2026-12-05 to 2026-12-12. Pull requests #16–#29 are merged into `main`.

**Status: built, tested, and verified on a Netlify deploy preview (2026-12-12).** The first production build of `main` applies migration `0007`; see `PROJECT_STATE.md` for what is left before launch.

## B. Completed
- **#16 CMS Usage panel and photo cover/order:** a usage view in the CMS; each project/event photo can be made the cover and re-ordered.
- **#17 Alerts banner and AI errors:** fixed the "Unrecognized key: alerts" banner; AI failures now say which provider failed and why.
- **#18 Website polish A:**
  - card sections turn pages like a cube (at most 6 cards a page, 3 for events);
  - entrance and card reveals;
  - journey cards blurred until the reading line reaches them;
  - GitHub card rows link to their repositories;
  - popup photo fit;
  - Wilder bug fixes and a "party" mode.
- **#19, #20 Light/dark switch as vertical blinds:** 10 equal strips, 55 ms stagger, about 950 ms, strips drop from the top. Uses the View Transitions API; instant switch without support or under reduced motion.
- **#21 CMS and AI:**
  - providers NVIDIA Nemotron, Groq and Gemini through one OpenAI-compatible client, with fallback chains (website NVIDIA → Groq → Gemini; CMS Groq → NVIDIA → Gemini);
  - website AI chat: two steps (pick sections, then answer from only those), streamed, protected by App Check, 10 questions per visitor per hour and a daily cap (default 200; CMS → Settings → Website AI can switch it off);
  - CMS AI assistant as a chat, with a section picker, copy and "put into field";
  - System check → AI (a tiny real request per provider);
  - activity bar and press/spinner feedback across the CMS.
- **#22 Final polish (12 items):**
  - tour fix (Wilder follows the tour);
  - wave-edged blinds;
  - text marks `**bold**`, `##highlight##`, `__underline__` (the old `{…}` marks still work; every AI prompt gets the same rule);
  - glow highlight (`#e85d04` glow; text `#b74903` light, `#fc8336` dark, to pass WCAG AA);
  - frosted bot bubbles;
  - dark-mode nav icon;
  - cursor effects (falling doodles by default, orange line trail, or none; CMS → Settings → Appearance);
  - popup photos without blur, in a frame shaped like the photo, tap to enlarge;
  - taller Events and leadership cards;
  - Follow & connect grid with app icons;
  - About cards that type in once per visit;
  - new CMS logo and app icons (`public/cms-icons/`).
- **Docs:** DECISIONS.md has an entry for each part.

- **#23 Handoff docs · #24 Security fixes · #25 Netlify Git builds:** this handoff; link-checker address pinning and a per-IP daily cap on the website AI; the owner moved deploys from GitHub Actions to Netlify's own Git builds (production runs migrations first).
- **#27 Security audit (2026-12-09):** `SECURITY_AUDIT_REPORT.md`. Fixed: alert flooding by fake visitors, revoked sessions still working on sensitive admin routes, mail-header injection. 44 server-side and 2 browser regression tests in `security-tests/`.
- **#28 Netlify crash fix:** every route that loads Firebase Admin answered a bare HTTP 500 on Netlify. Cause: `firebase-admin` → `jwks-rsa` 4 → `jose` 6 (ES-module-only), which Netlify's runtime cannot `require()`. `package.json` pins `jose` 5.10.0 under `jwks-rsa`; `tests/unit/firebase-admin-load.test.ts` reproduces it with `--no-experimental-require-module`.
- **#29 System check explains every failure:** a shared error explainer (provider's own message, known causes mapped to fixes, secrets redacted); new checks (which deploy, environment values, server modules, database writes, recent server errors); a stored, redacted server error log (migration `0007_server_errors`, 14-day TTL); a Diagnostics card; settings errors name the variable; malformed optional model names fall back to their default; Google `AQ.` keys accepted and the Gemini header style probed.

## C. Verified
- Production build with MongoDB 7 and the Auth emulator, plus screenshots of each change on desktop and phone.
- The tour test fails without the tour fix and passes with it (checked by reverting).
- The `#e85d04` text colour fails WCAG contrast (3.3:1 light, 3.7:1 dark), which is why the glow uses it and the text uses nearby shades.

## D. Test results (on #29)
| Suite | Result |
|---|---|
| `tsc`, `eslint`, `prettier --check`, `npm audit` | clean · 0 vulnerabilities |
| Vitest: unit + integration (real MongoDB, Auth emulator) + security | 265 ✅ (30 files) |
| E2E + accessibility (production build, GitHub CI) | ✅ green |
| gitleaks (full history), CodeQL | ✅ green |
| Coverage (thresholds: lines 85, statements 82, functions 85, branches 68; unchanged) | lines 93.3 %, branches 77.1 % |

## E. Security review
- Website AI chat: same-origin only, App Check token, per-visitor and daily limits, hidden sections never sent, visitor text cannot override the prompt.
- Provider keys live only in `.env.local` and Netlify; none are in the repository.
- AI text is rendered through the marks parser, not as HTML.
- No new personal data beyond Phase 5. The cursor effects run client-side only.

## F. Issues (unresolved, nothing hidden)
1. **First production build not confirmed.** Netlify paused production deploys when credits ran out (seen 2026-12-12). Confirm in Netlify → Deploys that `main` was built; it applies migration `0007`.
2. **Publish needed.** The cursor setting and any CMS content change go live only after **Publish**.
3. **Netlify scans for "secrets" in the repository.** It treats the values of variables such as `GEMINI_MODEL` as secrets and fails a build if the same text appears in a file. `SECRETS_SCAN_OMIT_KEYS` in Netlify lists the public ones (model names and the `NEXT_PUBLIC_*` values). Do not disable the scanner (`DEPLOYMENT.md` §4).
4. **Previews hold the production secrets** (audit SEC-008): scope secrets to Production only.
5. **Gemini is slow** (12 s for one word). It is the last fallback and optional; a faster `GEMINI_MODEL` fixes it.
6. **Email (Resend) not set up.** Contact messages are saved and sent to Telegram.
7. **Browser tests could not run in the agent's container** (its Chromium is older than Playwright expects); GitHub CI runs them.

## G. Files / architecture
- **Site:** `components/site/` has `blinds.ts`, `cursor-fx.tsx`, `typein.ts`, `social-icons.tsx`, `chrome.tsx` (popup and photo zoom) and `sections.tsx`; the bot is in `src/bot/` (`engine.js`, `BotOverlay.tsx`).
- **Content marks:** `lib/content/rich.ts` (parser), `lib/content/marks.ts` (the AI rule).
- **AI:** `server/services/llm.ts` (providers, chains, streaming), `ai.ts` (CMS prompts), `site-ai.ts` (website chat), `src/cms/pages/Ai.tsx`, `src/components/site/SiteChat.tsx`.
- **CMS:** `src/cms/Logo.tsx`, `pages/Settings.tsx`.
- **Styles:** `styles/overrides/fx.css`, `site.css`, `cms.css`.

## H. Environment (names only; see `.env.example`)
`NVIDIA_API_KEY`, `NVIDIA_MODEL`, `NVIDIA_ROUTER_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, plus all earlier names.

## I. Test accounts
Same as Phase 5: the Auth emulator owner account for local runs. No real accounts are used.

## J. Backend summary
MongoDB + Firebase as before. One new content field: `settings.cursor` (`none | doodles | trail`, default `doodles`). No new migration; old content gets the default.

## K. Storage summary
Netlify Blobs as before. Static CMS icons are in `public/cms-icons/`.

## L. Completion checklist
- [x] All 12 owner items built and checked
- [x] tsc, eslint, prettier clean
- [x] 186 unit/integration and 38 E2E tests pass
- [x] DECISIONS.md and this handoff written
- [x] Review and merge #22–#29
- [x] Provider keys set in Netlify; System check verifies NVIDIA, Groq and Gemini
- [ ] Production build of `main` confirmed (credits permitting); migration 0007 applied
- [ ] Publish in the CMS; check cursor, AI chat and phone push on the live site

## M. Next steps
Go-live, in order (details in `DEPLOYMENT.md` §7): confirm the production build → connect `dubbakasathwik.in` and update the Firebase/App Check/SEO domains → SEO and Search Console → Resend → retire the old site → the full test.

## N. Next-phase handoff (for a fresh session)
Branch from `main`. Read DECISIONS.md (latest three entries) and this file. Keep the rules: no deploy without approval, no secrets in the repository, never lower the coverage thresholds or skip tests. Local services need `docker start pf-mongo` and `npm run emulators`. Never put a key-shaped literal in a test (build fakes at runtime: `tests/support/fake-secrets.ts`); gitleaks scans the whole history.
