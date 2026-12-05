import { chromium } from 'playwright';
const O = '/tmp/claude-0/s/423915668165/scratchpad/shots';
const b = await chromium.launch();
const errs = [];
for (const [name, url, vp] of [
  ['pp-desktop', '/projects/intelli-query', { width: 1440, height: 900 }],
  ['nf-desktop', '/nope/here', { width: 1440, height: 900 }],
  ['pp-mobile', '/projects/intelli-query', { width: 390, height: 844 }],
]) {
  const p = await b.newPage({ viewport: vp });
  p.on('pageerror', (e) => errs.push(name + ': ' + e));
  p.on('console', (m) => m.type() === 'error' && errs.push(name + ': ' + m.text()));
  const r = await p.goto('http://localhost:3100' + url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${O}/${name}.png` });
  console.info(name, r.status());
  await p.close();
}
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.addInitScript(() => sessionStorage.setItem('ds-loader-seen', '1'));
await p.goto('http://localhost:3100/#projects', { waitUntil: 'networkidle' });
await p.waitForTimeout(800);
await p.locator('#projects article.p-card').first().click();
await p.waitForTimeout(900);
await p.screenshot({ path: `${O}/popup.png` });
console.info('dialog', await p.locator('[role=dialog]').count());
await p.keyboard.press('Escape');
await p.waitForTimeout(300);
console.info('dialog after esc', await p.locator('[role=dialog]').count());
console.info(JSON.stringify(errs));
await b.close();
