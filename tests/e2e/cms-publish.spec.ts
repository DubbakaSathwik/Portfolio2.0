import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

test('a non-owner Google account is refused', async ({ page }) => {
  await signIn(page, `visitor-${Date.now()}@example.com`, false);
  await expect(page.getByText('is not the owner of this site')).toBeVisible();
  await expect(page.locator('.c-side')).toHaveCount(0);
});

test('edit → autosave → publish → visible on the live site, without a redeploy', async ({
  page,
  request,
}) => {
  await signIn(page, 'e2e-owner@example.com');
  await page.goto('/cms#section/hero');
  const tagline = page.getByLabel('Tagline', { exact: true });
  const original = await tagline.inputValue();
  const marker = `E2E tagline ${Date.now()}`;

  await tagline.fill(marker);
  await expect(page.locator('.c-side-card small[aria-live]')).toContainText('Saved at', { timeout: 10_000 });
  // not live until published
  expect(await (await request.get('/')).text()).not.toContain(marker);

  await page.goto('/cms#publish');
  await expect(page.locator('.c-chg').first()).toContainText('Hero');
  const btn = page.getByRole('button', { name: /Publish now|Tap again to publish/ });
  await btn.click();
  await page.getByRole('button', { name: 'Tap again to publish' }).click();
  await expect(page.locator('.c-ok')).toContainText('Live now');

  await expect.poll(async () => (await request.get('/')).text(), { timeout: 10_000 }).toContain(marker);

  // put the original text back and publish again so the dev database is left as found
  await page.goto('/cms#section/hero');
  await page.getByLabel('Tagline', { exact: true }).fill(original);
  await expect(page.locator('.c-side-card small[aria-live]')).toContainText('Saved at', { timeout: 10_000 });
  await page.goto('/cms#publish');
  await page.getByRole('button', { name: /Publish now/ }).click();
  await page.getByRole('button', { name: 'Tap again to publish' }).click();
  await expect(page.locator('.c-ok')).toContainText('Live now');
});
