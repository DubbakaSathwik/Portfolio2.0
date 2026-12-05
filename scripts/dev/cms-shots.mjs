/**
 * Dev tool: signs in to /cms through the Firebase Auth emulator (emulator-only sign-in form) and
 * screenshots every CMS page for comparison with design/handoff/screenshots (40–57).
 *   node scripts/dev/cms-shots.mjs http://localhost:3100 <outDir> [desktop|mobile] [email]
 * The account must hold the admin claim: sign in once, then `npm run admin:grant -- <email>`.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const [base = 'http://localhost:3100', out = 'shots', size = 'desktop', email = 'owner@example.com'] =
  process.argv.slice(2);
const SIZES = { desktop: { width: 1440, height: 1100 }, mobile: { width: 390, height: 844 } };
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: SIZES[size], deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

await page.goto(base + '/cms', { waitUntil: 'networkidle' });
await page.screenshot({ path: `${out}/${size}-57-locked.png` });
// Google's popup script cannot load in a sandbox, so sign in with the emulator-only form.
await page.getByLabel('Emulator email').fill(email);
await page.getByRole('button', { name: 'Emulator sign-in' }).click();
await page.waitForTimeout(2500);
const denied = await page.getByText('is not the owner').count();
if (denied) {
  console.info('DENIED: grant the admin claim, then run again');
  await browser.close();
  process.exit(2);
}
await page.waitForSelector('.c-hello', { timeout: 15000 });
const shots = [
  ['40-dashboard', '#dash'],
  ['41-content', '#content'],
  ['42-section-projects', '#section/projects'],
  ['43-item-editor', null],
  ['45-bot-behaviour', '#bot/overview'],
  ['46-bot-tour', '#bot/tour'],
  ['47-bot-sections', '#bot/sections'],
  ['48-notes', '#notes'],
  ['49-media', '#media'],
  ['50-messages', '#messages'],
  ['51-backup', '#backup'],
  ['52-seo-pages', '#seo/pages'],
  ['53-seo-robots', '#seo/robots'],
  ['54-ai-assistant', '#ai'],
  ['55-settings', '#settings'],
  ['56-publish', '#publish'],
  ['58-system-check', '#system'],
];
for (const [name, hash] of shots) {
  if (hash) {
    await page.evaluate((h) => (window.location.hash = h), hash);
  } else {
    await page.locator('.c-item-open').first().click();
  }
  await page.waitForTimeout(name === '58-system-check' ? 6000 : 1200);
  await page.screenshot({ path: `${out}/${size}-${name}.png`, fullPage: false });
}
console.info(JSON.stringify({ errors }, null, 1));
await browser.close();
