/**
 * Reminders: the owner designs and schedules notifications. Real MongoDB and Auth emulator;
 * only Telegram HTTP and the FCM client are stubbed.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as alertsRoute from '@/app/api/v1/admin/alerts/route';
import * as reminderTest from '@/app/api/v1/admin/alerts/reminder-test/route';
import * as devices from '@/app/api/v1/admin/push-devices/route';
import * as internal from '@/app/api/v1/internal/alerts/route';
import * as sc from '@/app/api/v1/admin/system-check/route';
import { DEFAULT_ALERT_SETTINGS, DEFAULT_REMINDER, type Reminder } from '@/lib/alerts';
import { resetEnvCache } from '@/server/env';
import { runDueReminders } from '@/server/services/reminders';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch, type Recorded } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const fcm = vi.hoisted(() => ({ send: vi.fn<(m: { tokens: string[] }) => Promise<unknown>>() }));
vi.mock('firebase-admin/messaging', () => ({ getMessaging: () => ({ sendEachForMulticast: fcm.send }) }));

const TELEGRAM = /^https:\/\/api\.telegram\.org\//;
const SUNDAY_1010_IST = new Date(Date.UTC(2026, 11, 13, 4, 40));
const rem = (p: Partial<Reminder> = {}): Reminder => ({ ...DEFAULT_REMINDER, push: false, ...p });

let H: Record<string, string>;
let tg: { calls: Recorded[]; restore: () => void };
const texts = () => tg.calls.map((c) => (JSON.parse(c.body) as { text: string }).text);
const save = async (reminders: Reminder[], patch: Record<string, unknown> = {}) =>
  call(alertsRoute.PUT, {
    method: 'PUT',
    headers: H,
    body: { ...structuredClone(DEFAULT_ALERT_SETTINGS), reminders, ...patch },
  });
const clearState = async () =>
  void (await (await testDb()).collection('settings').deleteOne({ _id: 'reminder-state' as never }));

beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
beforeEach(async () => {
  Object.assign(process.env, { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '42' });
  resetEnvCache();
  tg = stubFetch([{ match: TELEGRAM, respond: () => ok({ ok: true }) }]);
  await clearState();
});
afterEach(() => {
  tg.restore();
  for (const k of ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'CRON_SECRET']) delete process.env[k];
  resetEnvCache();
});

describe('saving reminders', () => {
  it('needs the owner, validates every field, and returns what was last sent', async () => {
    expect((await call(alertsRoute.PUT, { method: 'PUT', body: {} })).status).toBe(401);
    expect((await save([rem({ time: '25:61' })])).status).toBe(400);
    expect((await save([rem({ tz: 'Mars/Olympus' })])).status).toBe(400);
    expect((await save([rem({ days: [] })])).status).toBe(400);
    expect((await save([rem(), rem()])).status).toBe(400); // same id twice
    expect((await save([rem({ name: 'Mine', title: 'Hello', days: [1, 3], time: '08:15' })])).status).toBe(
      200,
    );
    const g = await call(alertsRoute.GET, { headers: H });
    const s = g.json.settings as { reminders: Reminder[] };
    expect(s.reminders[0]).toMatchObject({ name: 'Mine', title: 'Hello', days: [1, 3], time: '08:15' });
    expect(g.json.reminderState).toEqual({});
  });
});

describe('sending what is due', () => {
  it('sends a due reminder once a day, with the owner’s words escaped, and remembers it', async () => {
    await save([rem({ title: 'Update <b>now</b>', body: 'Add a project & publish' })]);
    expect(await runDueReminders(SUNDAY_1010_IST)).toEqual({ due: 1, sent: 1 });
    expect(texts()).toHaveLength(1);
    expect(texts()[0]).toContain('Update &lt;b&gt;now&lt;/b&gt;');
    expect(texts()[0]).toContain('Add a project &amp; publish');
    expect(texts()[0]).toContain('/cms#content');
    // later the same day: already sent
    expect(await runDueReminders(new Date(SUNDAY_1010_IST.getTime() + 60 * 60_000))).toEqual({
      due: 0,
      sent: 0,
    });
    // the CMS shows when it went out
    const st = (await call(alertsRoute.GET, { headers: H })).json.reminderState as Record<
      string,
      { at: string; result: string }
    >;
    expect(st.update1!.result).toBe('Sent: Telegram');
    // next Sunday it goes again
    expect((await runDueReminders(new Date(SUNDAY_1010_IST.getTime() + 7 * 86_400_000))).sent).toBe(1);
  });

  it('waits for its time and its days, skips switched-off ones, and respects the master switch', async () => {
    await save([rem()]);
    expect((await runDueReminders(new Date(SUNDAY_1010_IST.getTime() - 60 * 60_000))).due).toBe(0); // 09:10
    expect((await runDueReminders(new Date(SUNDAY_1010_IST.getTime() + 86_400_000))).due).toBe(0); // Monday
    await save([rem({ on: false })]);
    expect((await runDueReminders(SUNDAY_1010_IST)).due).toBe(0);
    await save([rem()], { telegram: false });
    expect(await runDueReminders(SUNDAY_1010_IST)).toEqual({ due: 1, sent: 0 }); // nothing could deliver it
    expect(texts()).toHaveLength(0);
  });

  it('a failed delivery is not counted as sent, so the next check tries again', async () => {
    await save([rem()]);
    tg.restore();
    tg = stubFetch([{ match: TELEGRAM, respond: () => new Response('{"ok":false}', { status: 500 }) }]);
    expect(await runDueReminders(SUNDAY_1010_IST)).toEqual({ due: 1, sent: 0 });
    tg.restore();
    tg = stubFetch([{ match: TELEGRAM, respond: () => ok({ ok: true }) }]);
    expect(await runDueReminders(new Date(SUNDAY_1010_IST.getTime() + 60 * 60_000))).toEqual({
      due: 1,
      sent: 1,
    });
  });

  it('the hourly scheduled call sends due reminders too (and is still closed to everyone else)', async () => {
    await save([rem({ time: '00:00', days: [0, 1, 2, 3, 4, 5, 6], tz: 'UTC' })]);
    process.env.CRON_SECRET = 's'.repeat(40);
    expect(
      (await call(internal.POST, { method: 'POST', headers: { authorization: 'Bearer nope' } })).status,
    ).toBe(401);
    const r = await call(internal.POST, {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(40)}` },
    });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ sent: 0, state: 'none' });
    expect(r.json.reminders).toBeDefined();
  });
});

describe('testing a reminder', () => {
  const body = (channel: string, extra: Record<string, unknown> = {}) => ({
    reminder: { id: 'update1', title: 'Draft title', body: 'Draft body', link: '#publish', ...extra },
    channel,
  });
  it('sends the unsaved design to Telegram, marked as a test', async () => {
    expect((await call(reminderTest.POST, { method: 'POST', body: body('telegram') })).status).toBe(401);
    const r = await call(reminderTest.POST, { method: 'POST', headers: H, body: body('telegram') });
    expect(r.json).toMatchObject({ channel: 'telegram', state: 'sent' });
    expect(texts().at(-1)).toContain('Test of a reminder');
    expect(texts().at(-1)).toContain('Draft title');
    expect(texts().at(-1)).toContain('/cms#publish');
  });
  it('rejects an odd link, extra keys or an unknown channel', async () => {
    for (const b of [
      body('telegram', { link: 'https://evil.example' }),
      { ...body('telegram'), x: 1 },
      body('sms'),
    ])
      expect((await call(reminderTest.POST, { method: 'POST', headers: H, body: b })).status).toBe(400);
  });
  it('sends to the phone when one is registered, with a [Test] title', async () => {
    const emu = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.ADMIN_OTP = 'off'; // these tests are about push, not the Telegram sign-in code
    resetEnvCache();
    try {
      fcm.send.mockResolvedValue({ responses: [{ success: true }] });
      await call(devices.POST, {
        method: 'POST',
        headers: H,
        body: { token: 'fcm-token_' + 'r'.repeat(40), label: 'Pixel' },
      });
      const r = await call(reminderTest.POST, { method: 'POST', headers: H, body: body('push') });
      expect(r.json).toMatchObject({ channel: 'push', state: 'sent' });
      const m = fcm.send.mock.calls.at(-1)![0] as unknown as {
        data: { title: string; url: string; tag: string };
      };
      expect(m.data.title).toBe('[Test] Draft title');
      expect(m.data.tag).toBe('reminder-update1');
      expect(m.data.url).toContain('/cms#publish');
    } finally {
      if (emu) process.env.FIREBASE_AUTH_EMULATOR_HOST = emu;
      delete process.env.ADMIN_OTP;
      resetEnvCache();
    }
  });
});

describe('system check explains phone notifications and reminders', () => {
  type Res = { results: Array<{ id: string; status: string; detail: string; fix: string[] }> };
  const run = async () => {
    const s = stubFetch([
      { match: /^http:\/\/localhost:3000\//, respond: () => new Response(null, { status: 200 }) },
      { match: /^https:\/\/challenges\.cloudflare\.com\//, respond: () => ok({ success: false }) },
      { match: TELEGRAM, respond: () => ok({ ok: true, result: { username: 'bot' } }) },
    ]);
    try {
      return (await call(sc.POST, { method: 'POST', headers: H, body: {} })).json as unknown as Res;
    } finally {
      s.restore();
    }
  };
  const get = (r: Res, id: string) => r.results.find((x) => x.id === id)!;

  it('names the missing keys, then the missing phone, then reports the working setup', async () => {
    await save([rem()], { push: true });
    delete process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
    delete process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
    resetEnvCache();
    let r = await run();
    expect(get(r, 'phone-push').status).toBe('warn');
    expect(get(r, 'phone-push').detail).toMatch(
      /NEXT_PUBLIC_FIREBASE_VAPID_KEY and NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID/,
    );
    expect(get(r, 'phone-push').fix.join(' ')).toMatch(/Web Push certificates/);
    expect(get(r, 'reminders').status).toBe('ok'); // Telegram can deliver them

    Object.assign(process.env, {
      NEXT_PUBLIC_FIREBASE_VAPID_KEY: 'k'.repeat(20),
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '123456',
    });
    resetEnvCache();
    try {
      await (await testDb()).collection('push_devices').deleteMany({});
      r = await run();
      expect(get(r, 'phone-push').detail).toMatch(/no phone is registered/);
      await (await testDb()).collection('push_devices').insertOne({
        _id: 'a'.repeat(64) as never,
        token: 't'.repeat(30),
        label: 'Pixel',
        createdAt: new Date(),
        lastOkAt: new Date(),
        createdBy: 'x',
      });
      r = await run();
      expect(get(r, 'phone-push').status).toBe('ok');
      expect(get(r, 'phone-push').detail).toMatch(/1 phone registered/);
      await save([rem()], { push: false });
      expect(get(await run(), 'phone-push').status).toBe('warn'); // registered but switched off
    } finally {
      delete process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
      delete process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID;
      resetEnvCache();
    }
  });
  it('says so when no reminder is on, or when nothing can deliver them', async () => {
    await save([rem({ on: false })]);
    expect(get(await run(), 'reminders').status).toBe('skip');
    await save([rem()], { telegram: false, push: false });
    const x = get(await run(), 'reminders');
    expect(x.status).toBe('warn');
    expect(x.detail).toMatch(/nothing can deliver/);
  });
});
