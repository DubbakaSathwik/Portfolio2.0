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

test('light/dark switches behind 10 vertical blinds, without layout shift', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(2800); // entrance finished
  const r = await page.evaluate(async () => {
    const before = document.querySelector('.hero2 h1')!.getBoundingClientRect().top;
    (document.querySelector('[aria-label="Dark mode"]') as HTMLElement).click();
    await new Promise((res) => setTimeout(res, 150));
    const anims = document.documentElement
      .getAnimations({ subtree: true })
      .filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === '::view-transition-new(root)');
    const kf = (anims[0]?.effect as KeyframeEffect | undefined)?.getKeyframes() ?? [];
    const timing = anims[0]?.effect?.getTiming();
    await new Promise((res) => setTimeout(res, 1100));
    return {
      n: anims.length,
      duration: timing?.duration,
      // 4 corners per strip
      strips: (String(kf.at(-1)?.clipPath ?? '').match(/%/g)?.length ?? 0) / 8,
      dark: document.querySelector('.pg')!.classList.contains('dark'),
      shift: Math.abs(document.querySelector('.hero2 h1')!.getBoundingClientRect().top - before),
      left: document.documentElement.getAnimations({ subtree: true }).length,
    };
  });
  expect(r.n).toBe(1);
  expect(r.duration).toBe(950);
  expect(r.strips).toBe(10);
  expect(r.dark).toBe(true);
  expect(r.shift).toBe(0);
});

test('popup photos fit their frame instead of being cropped', async ({ page }) => {
  await page.goto('/#projects');
  await page.locator('#projects .card-open', { hasText: 'INTELLI-Query' }).click();
  const img = page.getByRole('dialog').locator('.md-img').first();
  await expect(img).toBeVisible();
  expect(await img.evaluate((e) => getComputedStyle(e).backgroundSize)).toBe('contain');
});
