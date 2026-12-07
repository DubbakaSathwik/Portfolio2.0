import { expect, test } from '@playwright/test';

test('shows the loading screen after every reload', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('ds-loader-seen', '1'));
  await page.goto('/');

  const loader = page.locator('.ld-overlay');
  await expect(loader).toBeVisible();
  await expect(loader).toHaveCount(0, { timeout: 10_000 });

  await page.reload();
  await expect(loader).toBeVisible();
});
