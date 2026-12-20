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
  await card.getByRole('button', { name: new RegExp(`^Remove photo ${before + 1} of`) }).click();
  await expect(card.locator('.c-shot:not(.empty)')).toHaveCount(before);
});

test('media: choose the cover and the order of the photos', async ({ page }) => {
  await page.goto('/cms#media');
  const card = page.locator('.c-media .c-card', { hasText: 'INTELLI-Query' });
  const shots = card.locator('.c-shot:not(.empty)');
  const bg = (i: number) => shots.nth(i).evaluate((el) => getComputedStyle(el).backgroundImage);
  const [a, b, c] = [await bg(0), await bg(1), await bg(2)];
  await expect(shots.first().locator('.c-shot-n')).toHaveText('★ Cover');

  // the third photo becomes the cover
  await card.getByRole('button', { name: 'Make photo 3 of INTELLI-Query the cover' }).click();
  expect([await bg(0), await bg(1), await bg(2)]).toEqual([c, a, b]);
  // arrows move one step; the first can't move earlier
  await expect(card.getByRole('button', { name: 'Move photo 1 of INTELLI-Query earlier' })).toBeDisabled();
  await card.getByRole('button', { name: 'Move photo 1 of INTELLI-Query later' }).click();
  expect([await bg(0), await bg(1)]).toEqual([a, c]);
  // drag and drop (computer)
  await shots.nth(1).dragTo(shots.nth(0));
  expect([await bg(0), await bg(1), await bg(2)]).toEqual([c, a, b]);
  // back to the original order, and the draft is saved
  await shots.nth(0).dragTo(shots.nth(2));
  expect([await bg(0), await bg(1), await bg(2)]).toEqual([a, b, c]);
  await expect(page.getByText(/Saved at/).first()).toBeVisible();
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

test('SEO: uploading the share image fills in its address, shows a preview, and can be removed', async ({
  page,
}) => {
  await page.goto('/cms#seo');
  await page.getByRole('button', { name: 'Google setup' }).click();
  const field = page.getByLabel('Share image', { exact: true });
  await page
    .getByLabel('Upload share image')
    .setInputFiles({ name: 'share.png', mimeType: 'image/png', buffer: PNG });
  // stored like every CMS upload; the address is filled in for you
  await expect(field).toHaveValue(/^\/media\/img\/\d{4}\/\d{2}\/[a-f0-9]{24}\.png$/);
  await expect(page.getByAltText('Share image preview')).toBeVisible();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(field).toHaveValue('');
  await expect(page.getByAltText('Share image preview')).toHaveCount(0);
});

test('SEO › Share: edit the WhatsApp message, see the preview, switch the button off and on', async ({
  page,
}) => {
  await page.goto('/cms#seo');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const msg = page.getByLabel('Share message');
  await msg.fill('Hello from a test: {url}');
  // the preview shows exactly what people receive, with the link filled in
  await expect(page.getByText('Hello from a test: https://dubbakasathwik.in')).toBeVisible();
  await msg.fill('No placeholder here');
  await expect(page.getByText(/No placeholder here\s*https:\/\/dubbakasathwik\.in/)).toBeVisible(); // link added at the end
  const sw = page.getByRole('button', { name: 'Show the share button' });
  const before = await sw.getAttribute('aria-pressed');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-pressed', before ?? 'true');
  await page.getByRole('button', { name: 'Use the standard message' }).click();
  await expect(msg).toHaveValue(/Have a look at \*Dubbaka Sathwik's\* portfolio/);
  await expect(msg).toHaveValue(/Open for freelance work[\s\S]*\{url\}/); // several lines, link last
  await expect(page.getByRole('button', { name: 'Ask AI' }).first()).toBeVisible();
});

test('Alerts › Reminders: design a notification, pick days and time, save, and it survives a reload', async ({
  page,
}) => {
  await page.goto('/cms#alerts');
  const title = page.getByLabel('Reminder 1 title');
  await expect(title).toBeVisible();
  const original = await title.inputValue();
  const time = page.getByLabel('Reminder 1 time', { exact: true });
  const originalTime = await time.inputValue();
  const mon = page.getByRole('group', { name: 'Reminder 1 days' }).getByRole('button', { name: 'Mon' });
  const wasMon = await mon.getAttribute('aria-pressed');
  const save = page.getByRole('button', { name: 'Save reminders' });
  await expect(save).toBeDisabled(); // nothing changed yet

  await title.fill('Add this week’s project');
  await page.getByLabel('Reminder 1 message').fill('One new project makes the portfolio feel alive.');
  await time.fill('08:30');
  await mon.click();
  // the preview shows the notification as designed
  const preview = page.getByLabel('Notification preview').first();
  await expect(preview).toContainText('Add this week’s project');
  await expect(preview).toContainText('One new project makes the portfolio feel alive.');
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByText('Reminders saved')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Reminder 1 title')).toHaveValue('Add this week’s project');
  await expect(page.getByLabel('Reminder 1 time', { exact: true })).toHaveValue('08:30');
  await expect(mon).toHaveAttribute('aria-pressed', wasMon === 'true' ? 'false' : 'true');

  // a test explains itself even when the channel is not set up here
  await page.getByRole('button', { name: 'Test on Telegram' }).first().click();
  await expect(page.getByText(/^Telegram: /).first()).toBeVisible();

  // a reminder without days cannot be saved
  await page.getByLabel('Reminder 1 title').fill('');
  await expect(page.getByText(/needs a name, a title and at least one day/)).toBeVisible();
  await expect(save).toBeDisabled();

  // put everything back, so the development database is left as found
  await page.getByLabel('Reminder 1 title').fill(original);
  await page
    .getByLabel('Reminder 1 message')
    .fill(
      'Add a project, a certificate or a fresh photo, then Publish. A portfolio that keeps growing gets noticed.',
    );
  await page.getByLabel('Reminder 1 time', { exact: true }).fill(originalTime);
  await mon.click();
  await save.click();
  await expect(page.getByText('Reminders saved')).toBeVisible();
});

test('AI assistant: History keeps chats to resume, and "Follow up" attaches at most 3 answers', async ({
  page,
}) => {
  // a chat made before History existed (kept in this browser) is imported once
  const pairs = ['One', 'Two', 'Three', 'Four'].flatMap((n) => [
    { role: 'user', content: `Question ${n.toLowerCase()}` },
    { role: 'assistant', content: `Answer ${n.toLowerCase()}` },
  ]);
  // (the CMS switches pages without reloading, so the browser storage is prepared first)
  await page.evaluate((msgs) => {
    if (!localStorage.getItem('ds-cms-ai-chat-id'))
      localStorage.setItem('ds-cms-ai-chat', JSON.stringify({ msgs, secs: ['about'] }));
  }, pairs);
  await page.goto('/cms#ai');
  await expect(page.getByText('Answer four')).toBeVisible();

  // every answer can be followed up; the choice is limited to 3
  const follow = page.getByRole('button', { name: '↩ Follow up' });
  await expect(follow).toHaveCount(4);
  await expect(page.getByText(/Each question is sent on its own/)).toBeVisible();
  await follow.nth(0).click();
  await follow.nth(0).click(); // the first one is now "✓ Following up": the list shrinks, so the next is index 0 again
  await follow.nth(0).click();
  await expect(page.getByText('Following up on 3 of 3:')).toBeVisible();
  await expect(page.getByRole('button', { name: '↩ Follow up' })).toHaveCount(1); // the 4th, still unchosen
  await page.getByRole('button', { name: '↩ Follow up' }).click();
  await expect(page.getByText(/at most 3 answers at once/)).toBeVisible();
  await expect(page.getByText('Following up on 3 of 3:')).toBeVisible();
  // removing one chip frees a place
  await page.getByRole('group', { name: 'Follow-up context' }).getByRole('button').first().click();
  await expect(page.getByText('Following up on 2 of 3:')).toBeVisible();

  // History lists the chat and survives a reload (resume)
  await page.getByRole('button', { name: /^History/ }).click();
  const hist = page.getByRole('region', { name: 'Chat history' });
  await expect(hist.getByText('Question one').first()).toBeVisible();
  await expect(hist.getByText(/4 questions/).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText('Answer four')).toBeVisible();

  // a new chat starts empty; the old one is still in History and opens again
  await page.getByRole('button', { name: 'New chat' }).click();
  await expect(page.getByText('Answer four')).toHaveCount(0);
  await page.getByRole('button', { name: /^History/ }).click();
  await page.getByRole('region', { name: 'Chat history' }).getByText('Question one').first().click();
  await expect(page.getByText('Answer four')).toBeVisible();

  // deleting asks twice, then removes it (and leaves the development database as found)
  await page.getByRole('button', { name: /^History/ }).click();
  const del = page
    .getByRole('region', { name: 'Chat history' })
    .getByRole('button', { name: 'Delete' })
    .first();
  await del.click();
  await page.getByRole('button', { name: 'Tap again to delete' }).first().click();
  await expect(page.getByText('Chat deleted')).toBeVisible();
  await expect(page.getByText('Answer four')).toHaveCount(0);
});

test('Bot studio: set when Wilder doodles, starts the VR party and falls asleep', async ({ page }) => {
  await page.goto('/cms#bot');
  const doodle = page.getByLabel('Plays with the doodles after (seconds idle)');
  const party = page.getByLabel('VR party starts this many seconds after the doodles start');
  const sleep = page.getByLabel('Falls asleep this many seconds after the VR party starts');
  const summary = page.getByTestId('idle-timeline');
  await expect(summary).toContainText('doodles at 1:00 → VR party at 2:00 → asleep at 4:00'); // the shipped timeline
  await doodle.fill('20');
  await party.fill('40');
  await sleep.fill('90');
  await expect(summary).toContainText('doodles at 0:20 → VR party at 1:00 → asleep at 2:30');
  // put the shipped values back, so the development database is left as found
  await doodle.fill('60');
  await party.fill('60');
  await sleep.fill('120');
  await expect(summary).toContainText('doodles at 1:00 → VR party at 2:00 → asleep at 4:00');
});
