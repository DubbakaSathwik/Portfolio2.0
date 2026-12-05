import { expect, test } from '@playwright/test';
import { signIn, skipLoader } from './helpers';

test.beforeEach(async ({ page }) => {
  await skipLoader(page);
});

test('a visit shows up in Analytics with device, pages and the bot check, and can be tagged', async ({
  page,
}) => {
  await page.goto('/');
  await page.mouse.wheel(0, 600); // interaction
  await page.waitForTimeout(500);
  const vid = await page.evaluate(() => localStorage.getItem('ds-vid'));
  expect(vid).toMatch(/^v-[a-z0-9]{20}$/);

  const tag = `E2E tester ${Date.now().toString(36)}`; // unique: the e2e database is reused between runs
  await signIn(page, 'e2e-owner@example.com');
  await page.goto(`/cms#analytics/${vid}`);
  await expect(page.getByText(vid!)).toBeVisible();
  // Playwright drives the browser (navigator.webdriver): recorded, but never a "genuine" visitor
  await expect(page.locator('.c-pill.bad').first()).toHaveText('Automated');
  await expect(page.getByText(/automation flag \(webdriver\)/).first()).toBeVisible();
  await expect(page.locator('.c-an-pages').first()).toContainText('Home');
  await page.getByLabel('Visitor tag').fill(tag);
  await page.getByRole('button', { name: 'Save tag' }).click();
  await expect(page.getByRole('heading', { name: tag })).toBeVisible();
  await page.getByRole('button', { name: '← All visitors' }).click();
  await expect(page.getByRole('heading', { name: 'Visits per day' })).toBeVisible();
  await page.getByLabel('Which visitors').selectOption('automated');
  await page.getByLabel('Search visitors').fill(tag);
  await expect(page.locator('.c-an-v')).toHaveCount(1);
});

test('Alerts: switches save at once and a test reports the real outcome', async ({ page }) => {
  await signIn(page, 'e2e-owner@example.com');
  await page.goto('/cms#alerts');
  const sw = page.getByRole('button', { name: 'Weekly backup on the phone' });
  const before = await sw.getAttribute('aria-pressed');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Weekly backup on the phone' })).toHaveAttribute(
    'aria-pressed',
    before === 'true' ? 'false' : 'true',
  );
  await page.getByRole('button', { name: 'Weekly backup on the phone' }).click(); // put it back
  // push with the Auth emulator is never faked: the page says it is not available
  await page
    .locator('.c-al-r')
    .filter({ hasText: 'New message' })
    .getByRole('button', { name: 'Phone', exact: true })
    .click();
  await expect(page.getByText(/Not set up: Push is not available/)).toBeVisible();
});

test('the privacy notice is linked from the footer', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page.getByRole('heading', { name: 'What this site records' })).toBeVisible();
  await expect(page.getByText('deleted automatically after 180 days')).toBeVisible();
});
