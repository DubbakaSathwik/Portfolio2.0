import { expect, test } from '@playwright/test';
import { signIn, skipLoader } from './helpers';

test('phone: the CMS uses the bottom tab bar and the More sheet', async ({ page }) => {
  await signIn(page, 'e2e-owner@example.com');
  await expect(page.locator('.c-side')).toBeHidden();
  const bar = page.getByRole('navigation', { name: 'CMS sections' });
  await expect(bar).toBeVisible();
  await bar.getByRole('button', { name: 'More' }).click();
  await page.locator('.c-sheet').getByRole('button', { name: 'System check' }).click();
  await expect(page.locator('.c-top h1')).toHaveText('System check');
});

test('phone: popups open as a sheet and Wilder stays off', async ({ page }) => {
  await skipLoader(page);
  await page.goto('/#projects');
  await expect(page.locator('#wb-stage')).toHaveCount(0);
  await page.locator('#projects .p-card').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
