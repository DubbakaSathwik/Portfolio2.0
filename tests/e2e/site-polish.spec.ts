import { expect, test } from '@playwright/test';
import { skipLoader } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
});

test('card sections turn pages like a cube instead of growing', async ({ page }) => {
  await page.goto('/#projects');
  const sec = page.locator('#projects');
  await expect(sec.locator('.cube-status')).toHaveText('1–6 of 8 projects');
  await expect(sec.locator('.cube-face:not([aria-hidden]) .cube-cell')).toHaveCount(6);
  await sec.getByRole('button', { name: 'Next projects' }).click();
  await expect(sec.locator('.cube-status')).toHaveText('7–8 of 8 projects');
  await expect(sec.locator('.cube-face:not([aria-hidden]) .cube-cell')).toHaveCount(2);
  // a filter goes back to the first page
  await sec.getByRole('button', { name: /^Tools/ }).click();
  await expect(sec.locator('.cube-nav')).toHaveCount(0);
  // events: at most 3 big cards per page
  await page.locator('#events').scrollIntoViewIfNeeded();
  await expect(page.locator('#events .cube-status').first()).toHaveText(/^1–3 of \d+ events$/);
});

test('GitHub card: rows open their repository, "Recent commits" opens the profile', async ({ page }) => {
  await page.goto('/#projects');
  const row = page.locator('.gh-row').first();
  await expect(row).toHaveAttribute('href', /^https:\/\/github\.com\/[^/]+\/[^/]+/);
  await expect(row).toHaveAttribute('target', '_blank');
  await expect(page.getByRole('link', { name: 'Recent commits ↗' })).toHaveAttribute(
    'href',
    /^https:\/\/github\.com\/[^/]+\/?$/,
  );
});

test('journey cards stay blurred until the reading line reaches them', async ({ page }) => {
  await page.goto('/');
  await page.locator('#journey').scrollIntoViewIfNeeded();
  await expect(page.locator('.timeline[data-tl]')).toHaveCount(1);
  const last = page.locator('.timeline .t-item').last();
  await expect(last).not.toHaveAttribute('data-read', /.+/);
  expect(await last.locator('.t-card > h3').evaluate((e) => getComputedStyle(e).filter)).toContain('blur');
  await last.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await expect(last).toHaveAttribute('data-read', /.+/);
});

test('dark mode arrives in stages: a few pieces, then half, then everything', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(2800); // entrance finished
  const stages = await page.evaluate(async () => {
    const out: Array<[number, boolean]> = [];
    (document.querySelector('[aria-label="Dark mode"]') as HTMLElement).click();
    const t0 = performance.now();
    for (const t of [200, 1100, 1700]) {
      await new Promise((r) => setTimeout(r, t - (performance.now() - t0)));
      out.push([
        document.querySelectorAll('.ds-shift').length,
        document.querySelector('.pg')!.classList.contains('dark'),
      ]);
    }
    return out;
  });
  expect(stages[0]![0]).toBeGreaterThanOrEqual(1);
  expect(stages[0]![0]).toBeLessThanOrEqual(3);
  expect(stages[1]![0]).toBeGreaterThan(stages[0]![0]);
  expect(stages[2]).toEqual([0, true]);
});

test('popup photos fit their frame instead of being cropped', async ({ page }) => {
  await page.goto('/#projects');
  await page.locator('#projects .card-open', { hasText: 'INTELLI-Query' }).click();
  const img = page.getByRole('dialog').locator('.md-img').first();
  await expect(img).toBeVisible();
  expect(await img.evaluate((e) => getComputedStyle(e).backgroundSize)).toBe('contain');
});
