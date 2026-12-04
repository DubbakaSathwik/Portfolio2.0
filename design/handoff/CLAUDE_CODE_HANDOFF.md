# Dubbaka Sathwik — Portfolio 2.0 · Claude Code handoff (FINAL design)

This ZIP is the single source of truth for the **portfolio** (public website + its private Portfolio CMS) exactly as it stands at the end of the design process (canvas version `1796422085-453c`, 4–5 Dec 2026).
Everything here reflects the **latest** design. Earlier implementations are superseded wherever they differ.

> Scope: portfolio only. The separate **Personal PO** app (`/po`) and the old **Avatar playground** board are deliberately left out. The bot from the Avatar board is fully embedded in `Main.dc.html`, and that embedded version is the one to build.

---

## 1. What's in the ZIP

```
portfolio-handoff/
├─ CLAUDE_CODE_HANDOFF.md      ← this file
├─ design-source/              ← the exact canvas files (byte-identical to the final canvas)
│   ├─ Main.dc.html            website (all 12 sections, header, footer, bot, popups, animations)
│   ├─ Loader.dc.html          loading screen + "Welcome in" screen
│   ├─ ProjectPage.dc.html     standalone page for one project (/projects/<slug>)
│   ├─ NotFound.dc.html        404 page
│   ├─ Cms.dc.html             Portfolio CMS (one responsive app: laptop + phone)
│   ├─ CmsMobile.dc.html       phone artboard (390×844) that mounts Cms.dc.html
│   ├─ ProjectPageMobile.dc.html  phone artboard (390×844) that mounts ProjectPage.dc.html
│   ├─ site.css                shared stylesheet used by Main/Loader (was /_blob/1774416b… on the canvas)
│   └─ canvas.json             canvas index: board sizes, titles, sticky notes
├─ prototype/                  ← runnable copy (same files, local CSS/fonts + runtime)
│   ├─ index.html → Loader.dc.html
│   ├─ *.dc.html, css/site.css, fonts/, support.js (Design-canvas runtime, bundles React)
├─ design-system/
│   ├─ tokens.css              CSS custom properties (site light/dark + CMS light/dark)
│   └─ tokens.json             same tokens as data (colours, type, radii, shadows, motion, breakpoints)
├─ assets/
│   ├─ fonts/                  Inter 400/500/600/700, JetBrains Mono 400/700 (WOFF, Latin subset) + fonts.css + licences
│   ├─ brand/                  ds-mark.svg, ds-mark-dark.svg (the "DS" logo mark)
│   └─ icons/
│       ├─ named/              43 clean stroke icons by name (24×24, currentColor)
│       ├─ extracted/          126 SVGs pulled verbatim from every screen (incl. single-use art)
│       └─ _manifest.json      which file is used on which screen
├─ data/
│   ├─ site-content.json       all website content (sections, items) — seeded from the user's backup
│   └─ detail-popups.json      long-form content for popups / project pages (36 items)
└─ screenshots/                every screen & state at 1440 (desktop), 834 (tablet), 390 (phone)
```

### Running the prototype
```
cd prototype && python3 -m http.server 8080   # then open http://localhost:8080
```
A plain `file://` open won't work, because the runtime fetches files. Space Grotesk still loads from Google Fonts (see §4.3).

### How the `.dc.html` files work (read before porting)
Each screen is a "Design Component": HTML template inside `<x-dc>`, page CSS in `<helmet><style>`, and logic in a `<script type="text/x-dc">` class `Component extends DCLogic` (React class component semantics: `state`, `setState`, lifecycle).
- `{{path}}` = value from `renderVals()`; `<sc-for list= as=>` = loop; `<sc-if value=>` = conditional; `onClick="{{fn}}"` = handler.
- `support.js` is the canvas runtime. **Do not ship it.** Port each screen to the real stack, for example React/Next or plain components: templates → JSX, `renderVals()` → derived props/state.
- All visual rules live in `<helmet><style>` of each file plus `site.css`. Later rules override earlier ones, and the Main file adds large override blocks for mobile, tablet, fx, popup and so on. Port the **computed result**; the screenshots show the intended output.

---

## 2. Screens & canvas sizes

| # | Screen (file) | Canvas board | Category | Notes |
|---|---|---|---|---|
| 1 | Loading screen (`Loader.dc.html`) | 1440×900 | Desktop; responsive to phone | 5 s by default (`seconds` prop 3–8 s) |
| 2 | Website — single page (`Main.dc.html`) | 1440 wide, `expand: fill` (≈20 000 px tall page) | Desktop; responsive tablet + phone | All 12 sections |
| 3 | Project page (`ProjectPage.dc.html`) | 1440×2400, fill | Desktop; responsive | `project` tweak picks which of 8 projects |
| 4 | Project page — phone (`ProjectPageMobile.dc.html`) | **390×844** | Phone (iPhone 12–15 size) | Same component mounted at 390 px |
| 5 | 404 (`NotFound.dc.html`) | 1440×900, fill | Desktop; responsive | |
| 6 | Portfolio CMS — laptop (`Cms.dc.html`) | 1440×1100, fill | Laptop/desktop | Single-page app with internal pages |
| 7 | Portfolio CMS — phone (`CmsMobile.dc.html`) | **390×844** | Phone | Same app mounted at 390 px |

Screenshots were also taken at **834×1112** (iPad Air portrait) to document the tablet layout. There's no separate tablet board: tablet is a dedicated CSS layout inside Main.

---

## 3. Breakpoints & responsive behaviour

### Breakpoints
| Name | Range | Where |
|---|---|---|
| Phone | `max-width: 760px` | Main, Loader, Cms, ProjectPage (and 404 grid) |
| Tablet | `761px – 1100px` | Main (dedicated block), Cms (`max-width:1100px` collapses grids) |
| Narrow desktop | `≤1000px` | ProjectPage (body → one column, side cards → 2-up) |
| Desktop | `≥1101px` | Reference width **1440px**; content max-width 1240px |
| Legacy site.css rules | 1100 / 980 / 600 | still apply under the newer blocks; keep their effect |
| Bot stage | any width | scaled `min(1, innerWidth/1440)`; there's no "tall mode" anymore |

### Website (Main) — by size
| Element | Desktop ≥1101 | Tablet 761–1100 | Phone ≤760 |
|---|---|---|---|
| Header row 1 (DS mark, name, availability pill, theme switch, Hire me) | Visible at top; scrolls away (`top:-69px`) once you scroll | Visible; availability pill hidden | Slim 56 px bar (brand + theme switch); Hire me and pill hidden; slides up (`translateY(-56px)`) after 160 px scroll |
| Section tabs (row 2) | 12 tabs with icon + label, sliding dark pill (orange in dark mode) | Same, horizontally scrollable with edge fade | Icon-only 42 px tiles; active tab expands (max-width anim) to icon + label; strip auto-centres the active tab |
| Right-side section wheel ("01 / 12") | Visible | **Hidden** | **Hidden** |
| Bot "Wilder" + section line + Wilder home button | Visible | **Hidden** | **Hidden** |
| Background tech doodles | Visible, scatter on click | Visible | Visible at 42 % opacity, 62 % size, scatter on tap |
| Cursor glow, 3D card tilt, magnetic buttons | On | Tilt off | Off (touch) |
| Hero | Text + 3D rod/ball machine visual; stats 4 cards in a row | Visual hidden; one column; stats 2×2 | Visual hidden; roles as pills; CTAs full-width stacked; stats 2×2; entrance stagger + orange sheen across name |
| About profile card | Banner + 320 px photo column + details | 240 px photo column + details; facts one column | Single column, order: photo → "Hello, I'm" → name → role → college/location → availability pill → links (2×2) → facts → internships/learning → stats (2×2) → tags → tech stack → quick contact |
| My Journey / My Philosophy | Side by side, collapsed with "Read …" buttons | Stacked | Stacked; buttons full width; shorter preview |
| Skills / Projects / Creative / Certificates / Blog grids | 3–4 columns | 2 columns | 1 column; filter pills scroll horizontally |
| Events grid | 4 columns | 2 columns | 1 column |
| Journey timeline | Alternating left/right on centre line | Single column, line at left | Single column, line at left |
| Contact | Two columns + 3D cube lattice | One column; cubes hidden | One column; cubes hidden |
| Footer | Brand + 3 link columns | Brand + 3 columns | Brand centred on top, then 3 equal centred columns |
| Detail popup | Centred 860 px panel | ≤760 px panel | Bottom sheet (92 vh) with grab handle |

### CMS — by size
| Element | Laptop ≥1101 | ≤1100 | Phone ≤760 |
|---|---|---|---|
| Navigation | Left sidebar 264 px (nav, draft card, profile + lock) | same | Sidebar hidden → bottom tab bar: Home · Content · Bot · Notes · More (sheet: Media, Messages, Backup & import, AI, SEO, Settings, Publish, dark mode, View site, Lock) |
| Top bar | Title, search with results dropdown, AI, theme, View site, Publish (+count) | same | Compact; search wraps to its own full-width row; "View site" hidden |
| Content right-side page nav | 248 px panel listing every page (icon, name, count, visibility dot) | Collapses to 64 px icon rail | Horizontal swipeable chip strip pinned under the top bar |
| Item / note / message / SEO editors | Side panel next to list (sticky) | same | Full-screen sheet sliding up from bottom |
| AI drawer | Right side panel 460 px | same | Bottom sheet |
| Grids (stats, quick actions, sections, bot sections, media, exports) | 2–4 columns | 1–2 columns | 1–2 columns |

### Project page — by size
Desktop: content + 320 px sticky side column. ≤1000: one column, side cards 2-up. ≤760: header trims to mark + theme + Hire me; slideshow arrows hidden (swipe/dots/thumbs); actions full width; prev/next and "More projects" stack.

### Loader — by size
Desktop: 900 px stage. Phone: full viewport (`100svh`), smaller pencil/name, counter 76 px bottom-left, steps bottom-right, bar above home indicator (safe-area aware); welcome buttons stacked full width.

---

## 4. Design system

### 4.1 Colour
Light: field `#EAEFEF`, surface `#F7F9F9`, surface-2 `#DFE6E8`, rails `#BFC9D1` / `#D4DCE1`, ink `#25343F`, ink-2 `#4C5D6A`, muted `#66778A`, **accent `#FF9B51`**, accent-deep `#B85A17`, highlight text `#E8711A`, screen `#1B2731`.
Dark: field `#25343F`, surface `#2C3D4A`, ink `#EAEFEF`, accent `#FF9B51`, accent-deep `#FFB57E`.
CMS dark uses a deeper field `#141D24` (see `tokens.css`). Success `#2E7D32`, danger `#B3261E`.
Rule: orange is the single "signal" colour. No gradient washes behind text, and no glows on stat cards; those were replaced by crisp half-visible corner circles.

### 4.2 Rich-text tag `{bold & highlight}`
Content uses `{bold & highlight}text{bold & highlight}` and `{bold}text{bold}`. Render highlight as **bold, orange text** (`#E8711A` on light, `#FF9B51` on dark/inverted). There's **no highlighter background**; that was explicitly changed. The backup also has typos like `{bold &highlight}` and `{highlight}`, and the parser must accept them.

### 4.3 Typography
| Role | Family | Weights | Use |
|---|---|---|---|
| Display | **Space Grotesk** | 500, 600, 700 (800 requested for hero name/big words) | headings, numbers, brand |
| Body | **Inter** | 400, 500, 600, 700 | all text |
| Mono | **JetBrains Mono** | 400, 500 | kickers, labels, code, counters |
Bundled: Inter 400–700 and JetBrains Mono 400/700 as WOFF in `assets/fonts` (500 maps to the 400 file). **Space Grotesk couldn't be bundled offline.** Install `@fontsource/space-grotesk` (500, 600, 700) or keep the Google Fonts link:
`https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Space+Grotesk:wght@500;600;700&display=swap`

### 4.4 Shape, elevation, motion
Radii: 10 / 12 (inputs) / 14 / 20 (cards) / 28 (profile card) / pill. Shadows: `--shadow`, `--shadow-lg`. Easing: `cubic-bezier(.16,1,.3,1)` for entrances, `.2,.8,.2,1` for hovers, `.65,0,.35,1` for slides. **Everything respects `prefers-reduced-motion`.**

### 4.5 Scrollbars & dropdowns
Thin orange gradient pill thumb, `#DDE4E7` track (`#141D24` dark). Selects have a custom orange chevron, a 12 px radius and an orange focus ring. In Chromium, `appearance: base-select` gives a styled floating option panel: an option that is checked is dark with an orange dot, and hovered options get an orange tint. Other browsers fall back to the native list.

---

## 5. Components (inventory)
Website: two-row header + section-tab pill nav (icons per section), right wheel nav, hero (roles, CTA "fancy" buttons with key corners, machine visual, 4 stat cards light/dark alternating with icon tiles + count-up), About profile card (banner grid, 3:4 photo frame with animated gradient border + corner brackets + shine sweep, availability pulse pill, Internships tile + Currently-learning tile, tech-stack chips, quick-contact rows, fact tiles with line icons, gradient-outline tags, 4 dark stat cards with corner circles), feature quote card, collapsible Story/Mindset boxes, skill cards, filter pills, project cards, creative cards, journey timeline with live reading line, event cards, certificate cards, press placeholders, blog cards, resume centre, contact channels + form + social chips, footer, detail popup (screenshot showcase), scroll progress bar, cursor glow, click ripple, doodles layer, toast-like badges, bot overlay (stage, line, menu, chat bubbles, vehicles).
Project page: sticky header, breadcrumb, chips, slideshow with browser-frame bar/arrows/dots/thumbnails, article, at-a-glance facts, tech tags, CTA card, prev/next, more-projects cards, footer.
CMS: sidebar nav + badges, top bar + search results, stat tiles, quick actions, attention list, section rows (switch + reorder), right page nav, field renderers (text, url, number, select, area, rich with Bold/Highlight/Clear + live preview, tags, switch), list items with reorder, editor panel/sheet, AI drawer with modes + 3 options + "Use this", segmented tabs, bot section cards with vehicle select + activity chips, tour step cards + live tour preview stage, lines editor, FAQ cards, media screenshot slots (file input), SEO page list + Google preview + JSON-LD block, robots toggles, code blocks, checklist, notes cards (4 types) + editor, inbox list + reader + reply, export tiles, import drop zone + replace/merge options, restore points, publish progress, lock screen, toast, more sheet, bottom tab bar.

---

## 6. Interactions (key behaviours)
**Loader:** pencil draws, name types letter by letter, counter 0→100 % with 4 ticking steps; the curtain splits to "Welcome in." (Enter / Replay).

**Header & nav:** a click on a tab smooth-scrolls to the section (offset under the bar) and locks the active tab for 1.4 s so the pill doesn't flicker through intermediate sections. The pill glides with `transform/width`, and the active icon pops. Light/dark switch.

**Scroll effects:** reveal on enter (fade-up + blur on desktop; 3D hinge rise on phone) with stagger, then any element still hidden appears after 1.5 s; heading underline draws in; kicker letter-spacing opens; progress bar; count-up numbers; journey line fills to 55 % of viewport, passed dots become orange ring + white gap + orange core, and the current one pulses with an orange-bordered card.

**About:** "Read my full journey / Read my philosophy" expand smoothly (mask fade when collapsed).

**Detail popup:** opens from cards in Projects, Creative, Journey, Events, Certificates and Blog.
- **Showcase:** a top screenshot showcase autoplays every ~3.5 s and pauses on hover. Dots jump between slides, and as you scroll the showcase shrinks, rounds and fades.
- **Content:** meta, title, lead, fact cards, action buttons, full write-up, tags.
- **Controls:** Prev/Next with a counter. Esc closes, ← → move, and the backdrop closes it. Page scroll is locked while open, and the bot is hidden. Links on cards open their URL and don't open the popup.

**Projects:** "View all 8 projects / Show fewer".

**Doodles:** click or tap anywhere to scatter them with an orange burst.

**Bot "Wilder" (desktop only):**
- **Line:** a 190 px orange stub line sits at the bottom of the current section. It's sticky in a holder after each section, and clicking it calls him.
- **Travel down:** going down a section, he leaves left and arrives by lift, rope swing, fireman pole, bike, parachute or skateboard; skipping 2+ sections triggers the plane.
- **Travel up:** no animation at all when scrolling up.
- **While you scroll:** every scroll stops his activity and returns him to the line, and nothing new starts until 8 s idle. Then he codes, plays, has coffee, peeks, strolls or taps around (ripples), with VR and sleep when idle.
- **Theme:** he never changes the site theme by himself; only the menu or the header switch does.
- **Menu:** a scrollable menu (2 items visible) and a Home button bottom-right.

**CMS:** everything is client-side demo.
- **Editing:** edits become drafts and are counted on Publish; Publish is simulated.
- **AI:** "Ask AI" is a local demo generator that gives 3 options, with `[BRACKETS]` for you to fill in.
- **Notes and restore points:** saved in `localStorage`.
- **Backups:** export downloads JSON / CSV / MD / robots / sitemap / llms files. Import reads CMS backups and converts the **old site backup format**.
- **Deleting:** tap twice to confirm.
- **Lock:** shows the sign-in screen.

---

## 7. Assets & where they're used
- `assets/brand/ds-mark*.svg`: header, footer, loader corner, CMS, 404, project page (the canvas draws it in CSS; the SVG is the export).
- `assets/icons/named/*`: CMS navigation & actions, section icons (home, user, layers, code, palette, route, calendar, award, news, pen, file, mail, loader, header, footer, globe, note, inbox, archive …), plus utility icons (close, chevrons, plus, search, sun/moon, lock, trash, external, download/upload, more, pin, link).
- `assets/icons/extracted/*`: every inline SVG from the final screens, including single-use art: hero machine pieces, doodle shapes, bot vehicle SVGs (plane, parachute, balloon, bike, skateboard, lift, pole, rope), certificate art, project thumbnails, social/contact icons, section-tab mask icons (`main-nav-*`). Files marked `has_template_holes` in `_manifest.json` contain `{{…}}` placeholders that are filled at runtime.
- There are **no raster images** in the design; all art is CSS/SVG.
- `data/*.json`: real content for all sections and popups.

---

## 8. Things that couldn't be exported / still to supply
- **Space Grotesk font files** (see §4.3).
- **Real photos:** profile photo, project/creative/certificate screenshots, resume PDFs, OG share image, favicon. All have placeholders ("DS" frame, "Screenshot N" slides). The user will supply them.
- **Backend-dependent behaviour:**
  - auth (Firebase Google sign-in limited to the owner);
  - saving and publishing content;
  - contact form delivery to email + Telegram (+ WhatsApp);
  - real AI provider (Ollama/Gemini/OpenAI);
  - server-side backups;
  - reminder notifications;
  - generating the real `/projects/<slug>` pages, `sitemap.xml`, `robots.txt`, `llms.txt` and JSON-LD from CMS data.
- Text content will be revised by the user after the backend is done.
- The bot's **Ask Wilder chat** answers are the FAQ list in the CMS; a real AI chat is out of scope for now.

---

## 9. Significant changes made after the first implementation (all included)
1. Palette switched to `#EAEFEF/#BFC9D1/#25343F/#FF9B51` with light default + dark toggle.
2. Bot moved from its own board into Main as an overlay that never shifts layout. Each section got its own sticky line, which was later shortened to a 190 px stub; travel vehicles were restored, he taps around instead of playing with doodles, and his Home button got a fixed spot.
3. Bot: no travel animation when scrolling up, including no plane; he returns to his line after every scroll; activities stop while the user scrolls; the tall-viewport "top mode" was removed (it caused him to float mid-page); and he no longer auto-switches dark mode.
4. Bot menu shows 2 items and scrolls.
5. Backup JSON imported as the demo content; `{bold & highlight}` rendering changed from a highlighter background to bold orange text.
6. About redesigned:
   - **Layout:** banner card, 3:4 portrait frame, tech stack + quick contact under the photo, and stats row.
   - **Tiles:** Internships "3" + Currently learning replaced the 3rd/NSS/IEEE tiles.
   - **Polish:** animated ring, name gradient, glows.
   - **Story:** the feature quote moved out into its own card, and Journey/Philosophy became collapsible.
7. Header: row 1 scrolls away; section tabs became professional line icons with a sliding pill; on phone the tabs are icon-only with the active label expanding; smoothness fixes (no height change, nav lock).
8. Site-wide motion: reveals, tilt, magnetic buttons, cursor glow, progress bar, ripples, count-ups, underline draw.
9. Mobile layout (phone) and later tablet layout; doodles re-enabled on mobile at low opacity.
10. Hero stats redesigned as separate light/dark cards with icons; "Internships" label font fixed; stat glows replaced by crisp half-visible corner circles.
11. Journey: live reading line with ring/core dots (the tick mark was removed).
12. Detail popup for every card type, then an enlarged autoplay screenshot showcase that shrinks on scroll.
13. Footer mobile layout: brand centred, 3 equal centred columns.
14. Contact 3D cubes moved below the "Follow & connect" buttons.
15. Styled scrollbars and dropdowns.
16. Loader mobile layout.
17. Projects "View all" in place of fake pagination.
18. New screens: Project page (+ phone), 404, and the full Portfolio CMS (laptop + phone). The CMS has a right-side page nav, Bot studio, Notes, Messages, Backup/export/import, SEO & discovery (page links, Person schema, image alt text, robots.txt with AI-crawler toggles, sitemap.xml, llms.txt, Google setup), AI assistant, Settings and Publish.

---

## 10. Screenshot index
`screenshots/<size>__<nn>-<screen>.jpg` where size ∈ `desktop-1440`, `tablet-834`, `mobile-390`.
01–02 loader · 10–24 website sections (top → footer) · 25–26 project popup (open, scrolled) · 27 dark mode · 30–31 project page · 35 404 · 40–57 CMS (dashboard, content, section editor, item editor, AI drawer, bot behaviour/tour/sections, notes, media, messages, backup, SEO pages/robots, AI assistant, settings, publish, locked).
The bot is hidden on tablet and phone by design. In desktop shots the bot may be mid-activity, since screenshots are captured live.
