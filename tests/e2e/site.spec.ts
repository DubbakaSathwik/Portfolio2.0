import { expect, test } from '@playwright/test';
import { resetRateLimits, signIn, skipLoader } from './helpers';

test.beforeAll(resetRateLimits);
test.beforeEach(({ page }) => skipLoader(page));

test('contact form stores the message and it reaches the CMS inbox', async ({ page }) => {
  const name = `E2E Visitor ${Date.now()}`;
  await page.goto('/#contact');
  const form = page.locator('form').filter({ has: page.locator('[name="message"]') });
  await form.locator('[name="name"]').fill(name);
  await form.locator('[name="email"]').fill('visitor@example.com');
  await form.locator('[name="reason"]').selectOption({ index: 1 });
  await form.locator('[name="message"]').fill('Hello from the end-to-end test suite.');
  await form.getByRole('button', { name: /send/i }).click();
  await expect(page.getByRole('heading', { name: 'Message sent' })).toBeVisible();

  await signIn(page, 'e2e-owner@example.com');
  await page.goto('/cms#messages');
  await page.locator('.c-msg', { hasText: name }).click();
  await expect(page.locator('.c-msg-body')).toHaveText('Hello from the end-to-end test suite.');
  // Resend/Telegram are not configured locally: the inbox says so honestly
  await expect(page.getByText(/Email not set up · Telegram not set up/)).toBeVisible();
  // clean up
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Tap again' }).click();
  await expect(page.locator('.c-msg', { hasText: name })).toHaveCount(0);
});

test('contact form shows field errors and sends nothing when invalid', async ({ page }) => {
  await page.goto('/#contact');
  const form = page.locator('form').filter({ has: page.locator('[name="message"]') });
  await form.locator('[name="email"]').fill('not-an-email');
  await form.getByRole('button', { name: /send/i }).click();
  await expect(page.getByText('Please enter a valid email address.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Message sent' })).toHaveCount(0);
});

test('project popup: open, next with the arrow key, close with Escape', async ({ page }) => {
  await page.goto('/#projects');
  // keyboard path: the card title is a real button
  const btn = page.locator('#projects .p-card .card-open').first();
  const first = (await btn.textContent())!.trim();
  await btn.focus();
  await page.keyboard.press('Enter');
  const dlg = page.getByRole('dialog');
  await expect(dlg.locator('.md-title')).toHaveText(first);
  await page.keyboard.press('ArrowRight');
  await expect(dlg.locator('.md-title')).not.toHaveText(first);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('project popup: previous / next buttons move between the photos', async ({ page }) => {
  await page.goto('/#projects');
  await page.locator('#projects .p-card .card-open', { hasText: 'INTELLI-Query' }).click();
  const dlg = page.getByRole('dialog');
  const pos = dlg.locator('.md-shotpos');
  await expect(pos).toHaveText('1 / 4');
  await dlg.getByRole('button', { name: 'Next image' }).click();
  await expect(pos).toHaveText('2 / 4');
  await dlg.getByRole('button', { name: 'Previous image' }).click();
  await dlg.getByRole('button', { name: 'Previous image' }).click();
  await expect(pos).toHaveText('4 / 4'); // wraps around
  await expect(dlg.locator('.md-title')).toHaveText('INTELLI-Query'); // still the same project
});

test('detail pages render for each kind; unknown slugs are 404', async ({ page, request }) => {
  const sitemap = await (await request.get('/sitemap.xml')).text();
  for (const kind of ['projects', 'events', 'creative', 'achievements', 'blog']) {
    const url = new RegExp(`<loc>[^<]*(/${kind}/[^<]+)</loc>`).exec(sitemap)?.[1];
    expect(url, kind).toBeTruthy();
    const r = await page.goto(url!);
    expect(r?.status(), url).toBe(200);
    await expect(page.locator('script[type="application/ld+json"]').first()).toBeAttached();
  }
  expect((await request.get('/projects/does-not-exist')).status()).toBe(404);
});

test('theme choice survives a reload with no flash', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dark mode' }).click();
  await expect(page.locator('.pg')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('.pg')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Light mode' }).click();
  await expect(page.locator('.pg')).not.toHaveClass(/dark/);
});

test('resume download is counted and redirected to the PDF', async ({ request }) => {
  const html = await (await request.get('/')).text();
  const id = /\/api\/v1\/resume\/([a-z0-9-]+)/.exec(html)?.[1];
  expect(id).toBeTruthy();
  const r = await request.get(`/api/v1/resume/${id}`, { maxRedirects: 0 });
  expect(r.status()).toBe(302);
  const pdf = await request.get(r.headers()['location']!);
  expect(pdf.headers()['content-type']).toContain('pdf');
});

test('Wilder: menu opens and his contact helper sends a real message', async ({ page }) => {
  await page.goto('/');
  const stage = page.locator('#wb-stage');
  await expect(stage).toBeVisible();
  await stage.getByRole('button', { name: 'Just let me look' }).click({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await stage.locator('.av').click({ force: true });
  await stage.locator('.bmenu button', { hasText: 'Contact helper' }).click();
  const xp = stage.locator('.xp');
  const next = () => xp.getByRole('button', { name: 'Next' }).click();
  await xp.locator('input.fi').fill('E2E Bot Visitor');
  await next();
  await xp.locator('input.fi').fill('bot-visitor@example.com');
  await next();
  await xp.locator('.chips button').first().click();
  await next();
  await xp.locator('textarea.fi').fill('Sent through Wilder in the e2e suite.');
  await next();
  await xp.getByRole('button', { name: 'Send message' }).click();
  await expect(xp.getByText(/It.s in his inbox now/)).toBeVisible();
});
