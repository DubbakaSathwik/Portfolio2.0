import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { signIn, skipLoader, stubTelegramCode, waitUntilDraftHasNoProject } from './helpers';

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

for (const path of ['/', '/projects/intelli-query', '/blog/does-not-exist', '/privacy']) {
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

test('no WCAG A/AA violations on Analytics, a visitor and Alerts', async ({ page }) => {
  await page.goto('/');
  await page.mouse.wheel(0, 400);
  await page.waitForTimeout(500);
  const vid = await page.evaluate(() => localStorage.getItem('ds-vid'));
  await signIn(page, 'e2e-owner@example.com');
  await page.goto('/cms#analytics');
  await expect(page.getByRole('heading', { name: 'Visits per day' })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await scan(page)).toEqual([]);
  await page.goto(`/cms#analytics/${vid}`);
  await expect(page.getByRole('heading', { name: 'Erase this visitor' })).toBeVisible();
  expect(await scan(page)).toEqual([]);
  await page.goto('/cms#alerts');
  await expect(page.getByRole('heading', { name: 'What to send where' })).toBeVisible();
  expect(await scan(page)).toEqual([]);
});

test('no WCAG A/AA violations on the AI assistant (History, follow-ups) and the Bot studio timeline', async ({
  page,
}) => {
  await signIn(page, 'e2e-owner@example.com');
  await page.evaluate(() => {
    if (!localStorage.getItem('ds-cms-ai-chat-id'))
      localStorage.setItem(
        'ds-cms-ai-chat',
        JSON.stringify({
          msgs: [
            { role: 'user', content: 'Write a short bio' },
            { role: 'assistant', content: 'A short bio.' },
          ],
          secs: [],
        }),
      );
  });
  await page.goto('/cms#ai');
  await expect(page.getByText('A short bio.')).toBeVisible();
  await page.getByRole('button', { name: '↩ Follow up' }).click(); // the chosen answer and its chip
  await page.getByRole('button', { name: /^History/ }).click();
  await expect(page.getByRole('region', { name: 'Chat history' })).toBeVisible();
  expect(await scan(page)).toEqual([]);
  // leave the development database as found
  await page
    .getByRole('region', { name: 'Chat history' })
    .getByRole('button', { name: 'Delete' })
    .first()
    .click();
  await page.getByRole('button', { name: 'Tap again to delete' }).first().click();
  await expect(page.getByText('Chat deleted')).toBeVisible();
  await page.goto('/cms#bot');
  await expect(page.getByTestId('idle-timeline')).toBeVisible();
  expect(await scan(page)).toEqual([]);
});

test('no WCAG A/AA violations on the AI fill panel (found, not found, chat)', async ({ page }) => {
  await page.route('**/api/v1/admin/health', async (route) => {
    const r = await route.fetch();
    const j = (await r.json()) as { integrations: Record<string, unknown> };
    j.integrations.ai = true;
    await route.fulfill({ response: r, json: j });
  });
  await page.route('**/api/v1/admin/ai/fill', (route) =>
    route.fulfill({
      json: {
        values: { title: 'Portfolio 2.0', tech: ['Next.js', 'MongoDB'] },
        missing: ['year', 'demo'],
        notes: 'Filled two fields; no year or demo link in your text.',
      },
    }),
  );
  await signIn(page, 'e2e-owner@example.com');
  await page.goto('/cms#section/projects');
  await page.getByRole('button', { name: 'Add project' }).click();
  await page.getByRole('button', { name: 'AI fill' }).click();
  const panel = page.getByRole('region', { name: 'AI fill' });
  await panel
    .getByLabel('Everything about this project')
    .fill('Portfolio 2.0 built with Next.js and MongoDB.');
  await panel.getByRole('button', { name: 'Fill the fields' }).click();
  await expect(panel.getByRole('status')).toContainText('Found 2 of 10 fields.');
  expect(await scan(page)).toEqual([]);
  // leave the development database as found
  await page.getByRole('button', { name: 'Back to the fields' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Tap again to delete' }).click();
  // wait until the deletion is SAVED: a later test publishes the draft
  await waitUntilDraftHasNoProject('New project');
});

test('no WCAG A/AA violations on the Telegram code screen and the Security card', async ({ page }) => {
  await signIn(page, 'e2e-owner@example.com');
  await stubTelegramCode(page);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Check your Telegram' })).toBeVisible();
  expect(await scan(page)).toEqual([]);
  await page.getByLabel('6-digit code from Telegram').fill('000000');
  await page.getByRole('button', { name: 'Confirm it is me' }).click();
  await expect(page.locator('p.c-err')).toContainText('tries left');
  expect(await scan(page)).toEqual([]); // with the error showing
  await page.getByLabel('6-digit code from Telegram').fill('123456');
  await page.getByRole('button', { name: 'Confirm it is me' }).click();
  await expect(page.locator('.c-hello')).toBeVisible();
  await page.route('**/api/v1/admin/sessions', (route) =>
    route.fulfill({
      json: {
        otp: 'required',
        items: [
          {
            id: 'aaaaaaaaaaaaaaaa',
            device: 'Chrome 131 on Windows',
            place: 'Hyderabad, India',
            createdAt: new Date().toISOString(),
            lastSeenAt: new Date().toISOString(),
            current: true,
          },
          {
            id: 'bbbbbbbbbbbbbbbb',
            device: 'Safari 17 on iOS (phone)',
            place: 'Mumbai, India',
            createdAt: new Date().toISOString(),
            lastSeenAt: new Date().toISOString(),
            current: false,
          },
        ],
      },
    }),
  );
  await page.goto('/cms#settings');
  await expect(page.locator('#security').getByText('Safari 17 on iOS (phone)')).toBeVisible();
  expect(await scan(page)).toEqual([]);
});

test('no WCAG A/AA violations on the maintenance page and the lock-out card', async ({ page }) => {
  await page.goto('/maintenance');
  await expect(page.getByRole('heading', { name: /./, level: 1 })).toBeVisible();
  expect(await scan(page)).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await scan(page)).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'e2e-owner@example.com');
  await page.goto('/cms#settings');
  await expect(page.locator('#maintenance')).toContainText('Website lock-out');
  expect(await scan(page)).toEqual([]);
});
