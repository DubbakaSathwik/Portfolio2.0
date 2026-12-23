import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { signIn, stubTelegramCode, waitUntilDraftHasNoProject } from './helpers';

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

test('backup: importing right after an edit sends the NEW draft version, not the one from before the save', async ({
  page,
}) => {
  await page.goto('/cms#section/hero');
  const tagline = page.getByLabel('Tagline', { exact: true });
  await expect(tagline).toBeVisible();
  const original = await tagline.inputValue();
  let sent: { mode?: string; version?: number } | null = null;
  // the import itself is answered by the test (it must not change the shared draft); the preview passes through
  await page.route('**/api/v1/admin/import', async (route) => {
    const body = route.request().postDataJSON() as { mode: string; version?: number };
    if (body.mode === 'preview') return route.continue();
    sent = body;
    await route.fulfill({ json: { ok: true } });
  });
  try {
    // an edit that has not been autosaved yet when Import is pressed: Import saves it first, which raises
    // the draft's version, and the import must then be sent with that new version (it used to send the
    // old one and fail with "The content was changed somewhere else")
    await tagline.fill(`Edited right before import ${Date.now()}`);
    const saved = page.waitForResponse(
      (r) => r.url().includes('/api/v1/admin/content/draft') && r.request().method() === 'PUT',
    );
    await page.getByText('Backup & import', { exact: true }).first().click();
    const file = readFileSync('data/legacy/portfolio-backup-2026-11-09.json');
    await page
      .locator('.c-drop input[type=file]')
      .setInputFiles({ name: 'old-site.json', mimeType: 'application/json', buffer: file });
    await expect(page.locator('.c-impbox')).toContainText('Old portfolio backup (converted)');
    await page.locator('.c-impbox').getByRole('button', { name: 'Merge' }).click();
    await page.locator('.c-impbox').getByRole('button', { name: 'Import' }).click();
    const newVersion = ((await (await saved).json()) as { version: number }).version;
    await expect.poll(() => sent?.version).toBe(newVersion);
    await expect(page.getByText('changed somewhere else')).toHaveCount(0);
  } finally {
    await page.unroute('**/api/v1/admin/import');
    await page.goto('/cms#section/hero');
    const t = page.getByLabel('Tagline', { exact: true });
    await expect(t).toBeVisible();
    await t.fill(original);
    await expect(page.locator('.c-side-card small[aria-live]')).toContainText('Saved at', {
      timeout: 10_000,
    });
  }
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

test('AI fill: paste a description, see what was found and what was not, chat to change it, apply', async ({
  page,
}) => {
  // the e2e server has no AI key, so the "AI is connected" check and the AI answers are stubbed
  await page.route('**/api/v1/admin/health', async (route) => {
    const r = await route.fetch();
    const j = (await r.json()) as { integrations: Record<string, unknown> };
    j.integrations.ai = true;
    await route.fulfill({ response: r, json: j });
  });
  const bodies: Array<Record<string, unknown>> = [];
  await page.route('**/api/v1/admin/ai/fill', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    bodies.push(body);
    const base = {
      title: 'Portfolio 2.0',
      cat: 'Full-Stack',
      summary: 'A **full-stack** portfolio with its own CMS.',
      tech: ['Next.js', 'MongoDB'],
      github: 'https://github.com/DubbakaSathwik/Portfolio2.0',
    };
    await route.fulfill({
      json: body.instruction
        ? {
            values: { ...base, summary: 'A short portfolio.', year: '2025' },
            missing: ['status', 'featured', 'long', 'demo'],
            notes: 'Shortened the summary and set the year to 2025.',
          }
        : {
            values: base,
            missing: ['year', 'status', 'featured', 'long', 'demo'],
            notes: 'Filled five fields; your text has no year, status, overview or demo link.',
          },
    });
  });

  await page.goto('/cms#section/projects');
  await page.getByRole('button', { name: 'Add project' }).click();
  await page.getByRole('button', { name: 'AI fill' }).click();
  const panel = page.getByRole('region', { name: 'AI fill' });
  await panel
    .getByLabel('Everything about this project')
    .fill('Portfolio 2.0 is my full-stack portfolio with its own CMS, built with Next.js and MongoDB.');
  await panel.getByRole('button', { name: 'Fill the fields' }).click();

  // what was found, and what was left alone
  await expect(panel.getByRole('status')).toContainText('Found 5 of 10 fields.');
  await expect(panel.getByRole('status')).toContainText(
    'Year, Status, Featured on the site, Full overview (popup), Live demo link',
  );
  const list = panel.getByRole('list', { name: 'What I found' });
  await expect(list.getByText('Portfolio 2.0')).toBeVisible();
  await expect(list.getByText('Next.js, MongoDB')).toBeVisible();
  await expect(list.getByText(/Not found, left as it is/).first()).toBeVisible();
  expect(bodies[0]).toMatchObject({ one: 'project' });
  expect(bodies[0]).not.toHaveProperty('proposal');

  // chat: change the values
  await panel.getByLabel('Tell the AI what to change').fill('make the summary shorter and the year is 2025');
  await panel.getByRole('button', { name: 'Change it' }).click();
  await expect(panel.getByRole('status')).toContainText('Found 6 of 10 fields.');
  await expect(list.getByText('A short portfolio.')).toBeVisible();
  await expect(panel.getByRole('log')).toContainText('Shortened the summary and set the year to 2025.');
  expect(bodies[1]).toMatchObject({ instruction: 'make the summary shorter and the year is 2025' });
  expect((bodies[1]!.proposal as Record<string, unknown>).summary).toContain('full-stack');

  // untick one found field: it is left alone too
  await list.getByRole('checkbox', { name: 'Tech stack' }).uncheck();
  await panel.getByRole('button', { name: /^Apply 5 fields/ }).click();
  await expect(page.getByText(/Filled 5 fields\. Left alone: .*Year/)).toHaveCount(0); // year was found this time
  await expect(page.getByText(/Filled 5 fields\./)).toBeVisible();

  // the form now holds the values; the unticked field stayed empty
  await expect(page.getByLabel('Project name')).toHaveValue('Portfolio 2.0');
  await expect(page.getByLabel('Year')).toHaveValue('2025');
  await expect(page.getByLabel('GitHub link')).toHaveValue('https://github.com/DubbakaSathwik/Portfolio2.0');
  await expect(page.getByLabel('Live demo link')).toHaveValue('');

  // leave the development database as found: delete the project again
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Tap again to delete' }).click();
  // wait until the deletion is SAVED: a later test publishes the draft
  await waitUntilDraftHasNoProject('Portfolio 2.0');
});

test('Telegram code: after Google sign-in the CMS asks for the code, refuses a wrong one and opens with the right one', async ({
  page,
}) => {
  const seen = await stubTelegramCode(page);
  await page.reload(); // the server now "asks for a code"
  await expect(page.getByRole('heading', { name: 'Check your Telegram' })).toBeVisible();
  await expect(page.getByText(/6-digit code was sent to your Telegram/)).toBeVisible();
  expect(seen.sends).toBe(1); // asked once on arrival, not again
  const input = page.getByLabel('6-digit code from Telegram');
  const confirm = page.getByRole('button', { name: 'Confirm it is me' });
  await expect(confirm).toBeDisabled(); // needs all 6 digits
  await input.fill('12ab34'); // letters are dropped
  await expect(input).toHaveValue('1234');
  await input.fill('000000');
  await confirm.click();
  await expect(page.locator('p.c-err')).toContainText('4 tries left');
  expect(seen.wrong).toBe(1);
  await expect(page.getByRole('button', { name: 'Send a new code in' })).toBeDisabled(); // 45 s cool-down
  await input.fill('123456');
  await confirm.click();
  await expect(page.locator('.c-hello')).toBeVisible(); // the CMS opens
});

test('Security: signed-in browsers are listed, one can be signed out, and everything can be locked out', async ({
  page,
}) => {
  let items = [
    {
      id: 'aaaaaaaaaaaaaaaa',
      device: 'Chrome 131 on Windows',
      place: 'Hyderabad, Telangana, India',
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
  ];
  const posts: Array<{ path: string; body: unknown }> = [];
  await page.route('**/api/v1/admin/sessions', (route) =>
    route.fulfill({ json: { otp: 'required', items } }),
  );
  await page.route('**/api/v1/admin/sessions/**', async (route) => {
    const path = new URL(route.request().url()).pathname.split('/').pop()!;
    const body = route.request().postDataJSON() as { id?: string; scope?: string };
    posts.push({ path, body });
    if (path === 'revoke') items = items.filter((i) => i.id !== body.id);
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto('/cms#settings');
  const card = page.locator('#security');
  await expect(card).toContainText('every time you sign in, a 6-digit code is sent to your Telegram');
  await expect(card.getByText('Chrome 131 on Windows')).toBeVisible();
  await expect(card.getByText('this browser')).toBeVisible();
  await expect(card.getByText('Safari 17 on iOS (phone)')).toBeVisible();

  // sign one browser out: needs a second tap
  const out = card.getByRole('button', { name: 'Sign it out' }).nth(1);
  await out.click();
  await expect(posts).toHaveLength(0);
  await card.getByRole('button', { name: 'Tap again to sign it out' }).click();
  await expect(page.getByText('That browser was signed out.')).toBeVisible();
  expect(posts[0]).toEqual({ path: 'revoke', body: { id: 'bbbbbbbbbbbbbbbb' } });
  await expect(card.getByText('Safari 17 on iOS (phone)')).toHaveCount(0);

  // lock out everything: needs a second tap, signs this browser out too
  await card.getByRole('button', { name: 'Lock out all sessions' }).click();
  expect(posts).toHaveLength(1);
  await card.getByRole('button', { name: 'Tap again: lock everything' }).click();
  await expect(page.getByText('Sign in to edit your portfolio')).toBeVisible();
  expect(posts.find((p) => p.path === 'lock')).toEqual({ path: 'lock', body: { scope: 'all' } });
  expect(posts.at(-1)?.path).toBe('end'); // and this browser's own session is ended too
});
