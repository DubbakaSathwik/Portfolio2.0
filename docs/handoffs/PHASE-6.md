# Phase 6 handoff: polish, AI and final changes (pull requests #16–#22)

## A. Phase
**Phase 6: everything after Phase 5**, owner requests, 2026-12-05 to 2026-12-06. Seven pull requests into `main`; #16–#21 are merged, #22 is open for review.

**Status: built and tested locally; not deployed.** Deployment is not authorized and the CI deploy job runs only on `main`.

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

## C. Verified
- Production build with MongoDB 7 and the Auth emulator, plus screenshots of each change on desktop and phone.
- The tour test fails without the tour fix and passes with it (checked by reverting).
- The `#e85d04` text colour fails WCAG contrast (3.3:1 light, 3.7:1 dark), which is why the glow uses it and the text uses nearby shades.

## D. Test results (on #22)
| Suite | Result |
|---|---|
| `tsc`, `eslint`, `prettier --check` | clean |
| Unit + integration (real MongoDB, Auth emulator) | 186 ✅ (18 files) |
| E2E + accessibility (desktop and phone) | 38 ✅ |
| Coverage thresholds (lines 85, statements 82, functions 85, branches 68) | met; none weakened |

## E. Security review
- Website AI chat: same-origin only, App Check token, per-visitor and daily limits, hidden sections never sent, visitor text cannot override the prompt.
- Provider keys live only in `.env.local` and Netlify; none are in the repository.
- AI text is rendered through the marks parser, not as HTML.
- No new personal data beyond Phase 5. The cursor effects run client-side only.

## F. Issues (unresolved, nothing hidden)
1. **Not deployed.** Needs your merge to `main`.
2. **Publish needed.** The cursor setting and any CMS content change go live only after **Publish**.
3. **Provider keys:** `NVIDIA_API_KEY`, `GROQ_API_KEY` and optionally `GEMINI_API_KEY` must be set in Netlify. Use CMS → System check → AI to test them. The NVIDIA router uses the same model until `NVIDIA_ROUTER_MODEL` is set.
4. **Live services never exercised here:** real provider calls, Netlify location, Telegram delivery and phone push are checked only after deploy.
5. **Cursor effects:** the trail effect and the CMS Settings select were built and type-checked, but only the doodles were checked by screenshot.
6. **Typing cards:** run once per visit and skip under reduced motion by design.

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
- [ ] Review and merge #22
- [ ] Set provider keys in Netlify, then deploy (needs your go-ahead)
- [ ] Publish in the CMS; check cursor, AI chat and phone push on the live site

## M. Next steps
1. Review and merge #22.
2. Add the AI keys in Netlify and test with System check → AI.
3. Deploy only when you say so, then do the live checks in L.

## N. Next-phase handoff (for a fresh session)
Branch from `main`. Read DECISIONS.md (latest three entries) and this file. Keep the rules: no deploy without approval, no secrets in the repository, never lower the coverage thresholds or skip tests. Local services need `docker start pf-mongo` and `npm run emulators`.
