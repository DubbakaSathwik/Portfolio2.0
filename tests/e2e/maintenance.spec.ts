import { expect, test } from '@playwright/test';
import { signIn } from './helpers';

/** The public pages are rebuilt when the switch changes: give the visitor's browser time. */
const SLOW = { timeout: 25_000 };

/** The CMS lock-out: visitors get the maintenance page, the CMS keeps working, and the site comes back. */
test('maintenance: lock the website from the CMS, visitors see the press page, bring it back', async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, 'e2e-owner@example.com');
  const visitor = await browser.newContext({ baseURL });
  const v = await visitor.newPage();
  // fresh words every run (the saved text stays after a run, and an unchanged text cannot be saved)
  const stamp = Date.now();
  const title = `Upgrading the press ${stamp}`;
  const message = `Adding new work (${stamp}). Back shortly.`;
  let original = { title: '', message: '' };
  try {
    await page.goto('/cms#settings');
    const card = page.locator('#maintenance');
    await expect(card).toContainText('Website lock-out');
    await expect(card.getByLabel('Maintenance page title')).toHaveValue(/\S/); // the card has loaded
    original = {
      title: await card.getByLabel('Maintenance page title').inputValue(),
      message: await card.getByLabel('Maintenance page message').inputValue(),
    };
    await card.getByLabel('Maintenance page title').fill(title);
    await card.getByLabel('Maintenance page message').fill(message);
    await card.getByRole('button', { name: 'Save the text' }).click();
    await expect(page.getByText('The maintenance text is saved.')).toBeVisible();

    // (the e2e server has no Telegram, so the lock-out is a plain confirmation here)
    await card.getByRole('button', { name: 'Lock the website' }).click();
    await card.getByRole('button', { name: 'Yes, put the website in maintenance' }).click();
    await expect(card.getByText('The website is locked.')).toBeVisible();

    // visitors: every public page shows the maintenance page, with the owner's words and the press
    await v.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(v.getByRole('heading', { name: title })).toBeVisible(SLOW);
    await expect(v.getByText(message)).toBeVisible(SLOW);
    await expect(v.locator('.mt-press .sheet')).toHaveCount(8, SLOW);
    await expect(v.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await expect(v.locator('#projects')).toHaveCount(0, SLOW); // none of the site is rendered
    await v.goto('/projects/intelli-query', { waitUntil: 'domcontentloaded' });
    await expect(v.getByRole('heading', { name: title })).toBeVisible(SLOW);
    await v.goto('/privacy', { waitUntil: 'domcontentloaded' }); // the privacy notice stays readable
    await expect(v.getByRole('heading', { name: 'What this site records' })).toBeVisible(SLOW);
    const contact = await v.request.post('/api/v1/contact', {
      data: { name: 'A', email: 'a@b.co', message: 'Hello there', reason: 'Other' },
      headers: { origin: baseURL! },
    });
    expect(contact.status()).toBe(503); // the contact form is closed too

    // the CMS keeps working, and the website comes back with one tap
    await page.reload();
    await expect(page.locator('#maintenance')).toContainText('The website is locked.');
    await page.locator('#maintenance').getByRole('button', { name: 'Bring the website back' }).click();
    await expect(page.getByText('The website is back online.')).toBeVisible();
    await v.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(v.locator('#projects')).toBeVisible(SLOW);
    await expect(v.locator('.mt-press')).toHaveCount(0, SLOW);
  } finally {
    // never leave the development website locked, whatever failed above
    await page.goto('/cms#settings');
    const box = page.locator('#maintenance');
    const back = box.getByRole('button', { name: 'Bring the website back' });
    if (await back.isVisible().catch(() => false)) await back.click();
    if (original.title) {
      // put the saved text back as it was (wait until the card has loaded its own values)
      await expect(box.getByLabel('Maintenance page title')).toHaveValue(/\S/);
      await box.getByLabel('Maintenance page title').fill(original.title);
      await box.getByLabel('Maintenance page message').fill(original.message);
      const save = box.getByRole('button', { name: 'Save the text' });
      if (await save.isEnabled().catch(() => false)) await save.click();
      await expect(page.getByText('The maintenance text is saved.')).toBeVisible();
    }
    await visitor.close();
  }
});

test('maintenance: with Telegram codes the lock-out asks for the code first (server answers stubbed)', async ({
  page,
}) => {
  await signIn(page, 'e2e-owner@example.com');
  let on = false;
  let sent = 0;
  const state = () => ({
    on,
    title: 'Back soon',
    message: 'The website is down for a short maintenance. Please check back in a little while.',
    since: on ? new Date().toISOString() : null,
    by: on ? 'e2e-owner@example.com' : '',
    codeNeeded: true,
  });
  await page.route('**/api/v1/admin/maintenance', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: state() });
    const body = route.request().postDataJSON() as { on?: boolean; code?: string };
    if (body.on === true && body.code !== '123456')
      return route.fulfill({
        status: 400,
        json: { error: { code: 'BAD_REQUEST', message: 'That code is not right. 4 tries left.' } },
      });
    if (body.on !== undefined) on = body.on;
    await route.fulfill({ json: state() });
  });
  await page.route('**/api/v1/admin/maintenance/code', async (route) => {
    sent++;
    await route.fulfill({ json: { sent: true, resendIn: 45, expiresIn: 300 } });
  });
  await page.goto('/cms#settings');
  const card = page.locator('#maintenance');
  await expect(card).toContainText('confirm with a code sent to your Telegram');
  await card.getByRole('button', { name: 'Send me a code to lock the website' }).click();
  expect(sent).toBe(1);
  await expect(card.getByText('A code was sent to your Telegram')).toBeVisible();
  const input = card.getByLabel('6-digit lock-out code from Telegram');
  const confirm = card.getByRole('button', { name: 'Confirm and lock the website' });
  await expect(confirm).toBeDisabled();
  await input.fill('000000');
  await confirm.click();
  await expect(card.getByRole('alert')).toContainText('4 tries left');
  await expect(card.getByText('The website is locked.')).toHaveCount(0);
  await input.fill('123456');
  await confirm.click();
  await expect(card.getByText('The website is locked.')).toBeVisible();
  await card.getByRole('button', { name: 'Bring the website back' }).click();
  await expect(page.getByText('The website is back online.')).toBeVisible();
});
