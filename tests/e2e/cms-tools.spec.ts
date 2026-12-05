import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

// a 1×1 PNG
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test.beforeEach(({ page }) => signIn(page, 'e2e-owner@example.com'));

test('media: upload a screenshot to a project, then remove it', async ({ page }) => {
  await page.goto('/cms#media');
  const card = page.locator('.c-media .c-card').first();
  const before = await card.locator('.c-shot:not(.empty)').count();
  await card
    .locator('input[type=file]')
    .setInputFiles({ name: 'shot.png', mimeType: 'image/png', buffer: PNG });
  await expect(card.locator('.c-shot:not(.empty)')).toHaveCount(before + 1);
  const url = await card
    .locator('.c-shot:not(.empty)')
    .last()
    .evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(url).toContain('/media/img/');
  await card.getByRole('button', { name: `Remove screenshot ${before + 1}` }).click();
  await expect(card.locator('.c-shot:not(.empty)')).toHaveCount(before);
});

test('media: files that are not real images are refused', async ({ page }) => {
  await page.goto('/cms#media');
  const card = page.locator('.c-media .c-card').first();
  await card
    .locator('input[type=file]')
    .setInputFiles({ name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('<svg onload=alert(1)>') });
  await expect(page.locator('.c-toast')).toContainText('does not match');
});

test('backup: the old site backup is recognised and previewed; nothing changes on cancel', async ({
  page,
}) => {
  await page.goto('/cms#backup');
  const file = readFileSync('data/legacy/portfolio-backup-2026-11-09.json');
  await page
    .locator('.c-drop input[type=file]')
    .setInputFiles({ name: 'old-site.json', mimeType: 'application/json', buffer: file });
  await expect(page.locator('.c-impbox')).toContainText('Old portfolio backup (converted)');
  await expect(page.locator('.c-impbox')).toContainText('Projects (');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('.c-impbox')).toHaveCount(0);
});

test('backup: save a restore point and see it listed', async ({ page }) => {
  await page.goto('/cms#backup');
  await page.getByRole('button', { name: 'Save one now' }).click();
  await expect(page.locator('.c-toast')).toContainText('Restore point saved');
  await expect(page.locator('.c-snap').first()).toContainText('Manual restore point');
});

test('notes: create, edit (saved on the server), delete', async ({ page }) => {
  await page.goto('/cms#notes');
  await page.getByRole('button', { name: 'Note', exact: true }).click();
  const title = `E2E note ${Date.now()}`;
  await page.getByLabel('Note title').fill(title);
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await page.locator('.c-note', { hasText: title }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Tap again to delete' }).click();
  await expect(page.locator('.c-note', { hasText: title })).toHaveCount(0);
});

test('invalid content is never saved: the problem is shown on the field', async ({ page }) => {
  await page.goto('/cms#section/projects');
  await page.locator('.c-item-open').first().click();
  const demo = page.getByLabel('Live demo link');
  const original = await demo.inputValue();
  await demo.fill('javascript:alert(1)');
  await expect(page.locator('.c-banner')).toContainText('Some fields need fixing');
  await expect(page.locator('.c-fld small.c-err')).toBeVisible();
  await demo.fill(original);
  await expect(page.locator('.c-side-card small[aria-live]')).toContainText('Saved at', { timeout: 10_000 });
});

test('system check runs every check and explains problems', async ({ page }) => {
  await page.goto('/cms#system');
  await expect(page.getByRole('heading', { name: /problem|Working|Everything/ })).toBeVisible({
    timeout: 25_000,
  });
  await expect(page.getByText('Database (MongoDB Atlas)')).toBeVisible();
  // locally Gemini has no key: it must say "Not set up", never pretend
  const gemini = page.locator('.c-fld', { hasText: 'Gemini' }).first();
  await expect(gemini).toContainText(/Not set up|Problem/);
});
