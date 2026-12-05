import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn, skipLoader } from './helpers';

/** WCAG 2.1 A/AA rules from axe-core. Decorative doodles and the bot stage are excluded (aria-hidden art). */
async function scan(page: Page) {
  const r = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('#wb-stage')
    .analyze();
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length}× ${v.nodes[0]?.target.join(' ')}`);
}

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
  // reveal animations would be scanned mid-fade; the site shows final content under reduced motion
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

for (const path of ['/', '/projects/intelli-query', '/blog/does-not-exist']) {
  test(`no WCAG A/AA violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForTimeout(800);
    expect(await scan(page)).toEqual([]);
  });
}

test('no WCAG A/AA violations on the home page in dark mode', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ds-theme', 'dark'));
  await page.goto('/');
  await page.waitForTimeout(800);
  expect(await scan(page)).toEqual([]);
});

test('no WCAG A/AA violations on the CMS lock screen and dashboard', async ({ page }) => {
  await page.goto('/cms');
  expect(await scan(page)).toEqual([]);
  await signIn(page, 'e2e-owner@example.com');
  await page.waitForTimeout(800);
  expect(await scan(page)).toEqual([]);
});
