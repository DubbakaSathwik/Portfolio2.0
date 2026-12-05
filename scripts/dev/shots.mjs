/**
 * Dev tool: screenshots of the running site for comparison with design/handoff/screenshots.
 *   node scripts/dev/shots.mjs http://localhost:3100 <outDir> [desktop|tablet|mobile] [sections...]
 * Skips the loader, waits for reveals, and captures each section's viewport like the handoff
 * screenshot index (10 top, 11 home, 12 about, …).
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:3100', out = 'shots', size = 'desktop', ...only] = process.argv.slice(2);
const SIZES = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 834, height: 1112 },
  mobile: { width: 390, height: 844 },
};
const SECTIONS = [
  'home',
  'about',
  'skills',
  'projects',
  'creative',
  'journey',
  'events',
  'certificates',
  'press',
  'blog',
  'resume',
  'contact',
];
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZES[size], deviceScaleFactor: 1 });
await page.addInitScript(() => sessionStorage.setItem('ds-loader-seen', '1'));
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(base + '/', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const want = only.length ? only : ['top', ...SECTIONS, 'footer'];
for (const id of want) {
  if (id === 'top') await page.evaluate(() => window.scrollTo(0, 0));
  else if (id === 'footer') await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  else {
    const ok = await page.evaluate((x) => {
      const el = document.getElementById(x);
      if (!el) return false;
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 56);
      return true;
    }, id);
    if (!ok) continue;
  }
  await page.waitForTimeout(1700);
  await page.screenshot({ path: `${out}/${size}__${id}.png` });
}
console.info(JSON.stringify({ errors: errors.slice(0, 10) }));
await browser.close();
