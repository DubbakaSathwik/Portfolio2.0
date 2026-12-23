/**
 * Phase 5: visit beacon, genuine-visitor alerts, alert settings + digest, phone push devices,
 * the Analytics API and migration 0004. Real MongoDB and real emulator tokens; only third-party
 * HTTP (Telegram) and the FCM client are stubbed.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as visit from '@/app/api/v1/analytics/visit/route';
import * as alertsRoute from '@/app/api/v1/admin/alerts/route';
import * as alertsTest from '@/app/api/v1/admin/alerts/test/route';
import * as alertsFlush from '@/app/api/v1/admin/alerts/flush/route';
import * as devices from '@/app/api/v1/admin/push-devices/route';
import * as device from '@/app/api/v1/admin/push-devices/[id]/route';
import * as list from '@/app/api/v1/admin/visitors/route';
import * as stats from '@/app/api/v1/admin/visitors/stats/route';
import * as one from '@/app/api/v1/admin/visitors/[id]/route';
import * as internal from '@/app/api/v1/internal/alerts/route';
import * as me from '@/app/api/v1/admin/me/route';
import * as publishRoute from '@/app/api/v1/admin/content/publish/route';
import { DEFAULT_ALERT_SETTINGS, type AlertSettings } from '@/lib/alerts';
import { resetEnvCache } from '@/server/env';
import { runMigrations } from '@/server/migrations';
import { alert, flushDigest } from '@/server/services/alerts';
import { simpleAlert } from '@/server/services/alert-templates';
import { cleanReferrer } from '@/server/services/visits';
import { describeChanges, getPublishedContent } from '@/server/services/content';
import { sendPush } from '@/server/services/push';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch, type Recorded } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

// FCM client: the only part of push that needs Google's servers.
const fcm = vi.hoisted(() => ({
  send: vi.fn<(m: { tokens: string[] }) => Promise<unknown>>(),
}));
vi.mock('firebase-admin/messaging', () => ({
  getMessaging: () => ({ sendEachForMulticast: fcm.send }),
}));

const TELEGRAM = /^https:\/\/api\.telegram\.org\//;
const ORIGIN = 'http://localhost:3000';
const CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const geo = Buffer.from(
  JSON.stringify({
    city: 'Hyderabad',
    country: { code: 'IN', name: 'India' },
    subdivision: { name: 'Telangana' },
    latitude: 17.385,
    longitude: 78.4867,
    timezone: 'Asia/Kolkata',
  }),
).toString('base64');

let H: Record<string, string>;
let tg: { calls: Recorded[]; restore: () => void };
let ipN = 1;
const ip = () => `198.51.100.${ipN++ % 250}`;

const beacon = (
  b: Record<string, unknown>,
  h: Record<string, string> = {},
): Promise<Awaited<ReturnType<typeof call>>> =>
  call(visit.POST, {
    method: 'POST',
    headers: { origin: ORIGIN, 'user-agent': CHROME, 'x-nf-geo': geo, 'x-forwarded-for': ip(), ...h },
    body: { screen: '412x915', viewport: '412x800', lang: 'en-IN', tz: 'Asia/Kolkata', languages: 2, ...b },
  });
const telegramTexts = () => tg.calls.map((c) => (JSON.parse(c.body) as { text: string }).text);
const saveSettings = async (patch: Partial<AlertSettings>) => {
  const r = await call(alertsRoute.PUT, {
    method: 'PUT',
    headers: H,
    body: { ...structuredClone(DEFAULT_ALERT_SETTINGS), ...patch },
  });
  expect(r.status).toBe(200);
};

beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
beforeEach(() => {
  Object.assign(process.env, { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '42' });
  resetEnvCache();
  tg = stubFetch([{ match: TELEGRAM, respond: () => ok({ ok: true }) }]);
});
afterEach(() => {
  tg.restore();
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
  resetEnvCache();
});
afterAll(() => vi.restoreAllMocks());

describe('visit beacon', () => {
  it('records the visitor, session, device and approximate location', async () => {
    expect(
      (
        await beacon({
          visitorId: 'v-aaaaaaaaaaaa01',
          sessionId: 's-aaaa0001',
          event: 'view',
          path: '/',
          unique: true,
          referrer: 'https://www.linkedin.com/in/x?trk=secret',
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await beacon({
          visitorId: 'v-aaaaaaaaaaaa01',
          sessionId: 's-aaaa0001',
          event: 'view',
          path: '/projects/intelli-query',
        })
      ).status,
    ).toBe(204);
    const d = await testDb();
    const v = await d.collection('visitors').findOne({ _id: 'v-aaaaaaaaaaaa01' as never });
    expect(v).toMatchObject({
      visits: 1,
      pageViews: 2,
      kind: 'human',
      engaged: false,
      firstReferrer: 'www.linkedin.com/in/x',
      geo: { city: 'Hyderabad', countryCode: 'IN', lat: 17.39 },
      device: { type: 'mobile', browser: 'Chrome', os: 'Android', screen: '412x915', lang: 'en-IN' },
    });
    const s = await d.collection('visits').findOne({ _id: 'v-aaaaaaaaaaaa01:s-aaaa0001' as never });
    expect(s?.pages.map((p: { path: string }) => p.path)).toEqual(['/', '/projects/intelli-query']);
    // a new session is a new visit
    await beacon({ visitorId: 'v-aaaaaaaaaaaa01', sessionId: 's-aaaa0002', event: 'view', path: '/' });
    expect((await d.collection('visitors').findOne({ _id: 'v-aaaaaaaaaaaa01' as never }))?.visits).toBe(2);
    expect(tg.calls).toHaveLength(0); // views alone never alert
  });

  it('rejects bad input and other origins', async () => {
    expect(
      (await beacon({ visitorId: 'nope', sessionId: 's-aaaa0001', event: 'view', path: '/' })).status,
    ).toBe(400);
    expect(
      (await beacon({ visitorId: 'v-aaaaaaaaaaaa01', sessionId: 's-aaaa0001', event: 'boom', path: '/' }))
        .status,
    ).toBe(400);
    expect(
      (
        await beacon({
          visitorId: 'v-aaaaaaaaaaaa01',
          sessionId: 's-aaaa0001',
          event: 'view',
          path: '/',
          extra: 1,
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await beacon(
          { visitorId: 'v-aaaaaaaaaaaa01', sessionId: 's-aaaa0001', event: 'view', path: '/' },
          { origin: 'https://evil.example' },
        )
      ).status,
    ).toBe(403);
  });

  it('cleans referrers: no query strings, no own-site links, http(s) only', () => {
    expect(cleanReferrer('https://google.com/')).toBe('google.com');
    expect(cleanReferrer('https://t.co/abc?x=1')).toBe('t.co/abc');
    expect(cleanReferrer('http://localhost:3000/projects/x')).toBe('');
    expect(cleanReferrer('javascript:alert(1)')).toBe('');
    expect(cleanReferrer('not a url')).toBe('');
    expect(cleanReferrer('')).toBe('');
  });

  it('a genuine visitor alerts once per day (default rule) with the visit card', async () => {
    const id = 'v-bbbbbbbbbbbb01';
    await beacon({ visitorId: id, sessionId: 's-bbbb0001', event: 'view', path: '/' });
    expect(
      (await beacon({ visitorId: id, sessionId: 's-bbbb0001', event: 'engaged', path: '/' })).status,
    ).toBe(204);
    expect(tg.calls).toHaveLength(1);
    const text = telegramTexts()[0]!;
    expect(text).toContain('New visitor');
    expect(text).toContain('Hyderabad, Telangana, India');
    expect(text).toContain(`/cms#analytics/${id}`);
    // the same session engaging again, and a second session the same day: no more alerts
    await beacon({ visitorId: id, sessionId: 's-bbbb0001', event: 'engaged', path: '/' });
    await beacon({ visitorId: id, sessionId: 's-bbbb0002', event: 'view', path: '/' });
    await beacon({ visitorId: id, sessionId: 's-bbbb0002', event: 'engaged', path: '/' });
    expect(tg.calls).toHaveLength(1);
  });

  it('bots and automated browsers never alert', async () => {
    await beacon(
      { visitorId: 'v-cccccccccccc01', sessionId: 's-cccc0001', event: 'view', path: '/' },
      { 'user-agent': 'Googlebot/2.1' },
    );
    await beacon(
      { visitorId: 'v-cccccccccccc01', sessionId: 's-cccc0001', event: 'engaged', path: '/' },
      { 'user-agent': 'Googlebot/2.1' },
    );
    await beacon({
      visitorId: 'v-cccccccccccc02',
      sessionId: 's-cccc0002',
      event: 'view',
      path: '/',
      webdriver: true,
    });
    await beacon({
      visitorId: 'v-cccccccccccc02',
      sessionId: 's-cccc0002',
      event: 'engaged',
      path: '/',
      webdriver: true,
    });
    expect(tg.calls).toHaveLength(0);
    const s = await (
      await testDb()
    )
      .collection('visits')
      .findOne({ _id: 'v-cccccccccccc02:s-cccc0002' as never });
    expect(s).toMatchObject({ kind: 'automated', engaged: true });
    expect(s?.reasons).toContain('automation flag (webdriver)');
  });

  it('"every visit" and "first visit only" rules', async () => {
    await saveSettings({ visitRule: 'every' });
    const id = 'v-dddddddddddd01';
    for (const sid of ['s-dddd0001', 's-dddd0002']) {
      await beacon({ visitorId: id, sessionId: sid, event: 'view', path: '/' });
      await beacon({ visitorId: id, sessionId: sid, event: 'engaged', path: '/' });
    }
    expect(tg.calls).toHaveLength(2);
    expect(telegramTexts()[1]).toContain('visit #2');
    await saveSettings({ visitRule: 'first' });
    await beacon({ visitorId: id, sessionId: 's-dddd0003', event: 'view', path: '/' });
    await beacon({ visitorId: id, sessionId: 's-dddd0003', event: 'engaged', path: '/' });
    expect(tg.calls).toHaveLength(2);
    await saveSettings({});
  });
});

describe('alert settings, tests and the digest', () => {
  it('GET returns settings; PUT validates and needs the owner', async () => {
    const g = await call(alertsRoute.GET, { headers: H });
    expect(g.json).toMatchObject({
      settings: DEFAULT_ALERT_SETTINGS,
      queued: 0,
      telegramConfigured: true,
      pushKey: false,
    });
    expect(
      (await call(alertsRoute.PUT, { method: 'PUT', headers: H, body: { telegram: true } })).status,
    ).toBe(400);
    const user = bearer((await tokenFor()).token);
    expect((await call(alertsRoute.GET, { headers: user })).status).toBe(403);
  });

  it('switches are respected: master off, event off', async () => {
    await saveSettings({ telegram: false });
    expect((await alert('contact', simpleAlert('📩', 'x', 'y', 'u'))).telegram).toBe('skipped');
    const ev = structuredClone(DEFAULT_ALERT_SETTINGS.events);
    ev.contact.telegram = false;
    await saveSettings({ events: ev });
    expect((await alert('contact', simpleAlert('📩', 'x', 'y', 'u'))).telegram).toBe('skipped');
    expect((await alert('security', simpleAlert('🛡️', 'x', 'y', 'u'))).telegram).toBe('sent');
    expect(tg.calls).toHaveLength(1);
    await saveSettings({});
  });

  it('test sends a sample of each design to Telegram, marked as a test', async () => {
    for (const event of ['visit', 'contact', 'security', 'resume', 'cms', 'backup', 'failure']) {
      const r = await call(alertsTest.POST, {
        method: 'POST',
        headers: H,
        body: { event, channel: 'telegram' },
      });
      expect(r.json.state).toBe('sent');
    }
    expect(telegramTexts().every((t) => t.includes('Test of the'))).toBe(true);
    expect(
      (await call(alertsTest.POST, { method: 'POST', headers: H, body: { event: 'x', channel: 'telegram' } }))
        .status,
    ).toBe(400);
    // push with the Auth emulator: reported as not available, never faked
    const p = await call(alertsTest.POST, {
      method: 'POST',
      headers: H,
      body: { event: 'visit', channel: 'push' },
    });
    expect(p.json).toMatchObject({ state: 'skipped' });
  });

  it('quiet events wait for the digest; urgent ones never do; flush sends one message', async () => {
    await saveSettings({ digestMinutes: 15 });
    expect((await alert('resume', simpleAlert('📄', 'Resume downloaded', 'from Pune', 'u'))).telegram).toBe(
      'queued',
    );
    expect(
      (await alert('cms', simpleAlert('✅', 'Published · v9', 'Projects: 1 edited', 'u'))).telegram,
    ).toBe('queued');
    expect((await alert('contact', simpleAlert('📩', 'New message', 'hi', 'u'))).telegram).toBe('sent');
    expect(tg.calls).toHaveLength(1); // not yet due
    expect((await call(alertsRoute.GET, { headers: H })).json.queued).toBe(2);
    const f = await call(alertsFlush.POST, { method: 'POST', headers: H, body: {} });
    expect(f.json).toEqual({ sent: 2, state: 'sent' });
    expect(telegramTexts().at(-1)).toMatch(/Digest.*2 alerts/);
    expect((await call(alertsFlush.POST, { method: 'POST', headers: H, body: {} })).json).toEqual({
      sent: 0,
      state: 'none',
    });
  });

  it('an overdue digest goes out with the next alert or the scheduled call', async () => {
    const d = await testDb();
    await d
      .collection('alert_queue')
      .insertOne({ event: 'visit', text: 'old one', at: new Date(Date.now() - 20 * 60_000) });
    await alert('backup', simpleAlert('🗄', 'Backup', 'ok', 'u')); // queued, then flushes the overdue queue
    expect(telegramTexts().at(-1)).toContain('old one');
    expect(await d.collection('alert_queue').countDocuments()).toBe(0);

    await d
      .collection('alert_queue')
      .insertOne({ event: 'visit', text: 'scheduled', at: new Date(Date.now() - 20 * 60_000) });
    process.env.CRON_SECRET = 's'.repeat(40);
    expect((await call(internal.POST, { method: 'POST' })).status).toBe(401);
    expect(
      (await call(internal.POST, { method: 'POST', headers: { authorization: 'Bearer ' + 'x'.repeat(40) } }))
        .status,
    ).toBe(401);
    const r = await call(internal.POST, {
      method: 'POST',
      headers: { authorization: `Bearer ${'s'.repeat(40)}` },
    });
    expect(r.json).toMatchObject({ sent: 1, state: 'sent' });
    expect(r.json.reminders).toBeDefined(); // the same hourly call also sends due reminders
    delete process.env.CRON_SECRET;
    // digest off: nothing waits
    await saveSettings({ digestMinutes: 0 });
    expect(await flushDigest(false)).toEqual({ sent: 0, state: 'none' });
  });
});

describe('security alerts', () => {
  it('a blocked CMS sign-in alerts once per 30 minutes per source', async () => {
    const user = bearer((await tokenFor()).token);
    const h = { ...user, 'x-forwarded-for': '192.0.2.77', 'x-nf-geo': geo };
    expect((await call(me.GET, { headers: h })).status).toBe(403);
    expect((await call(me.GET, { headers: h })).status).toBe(403);
    const texts = telegramTexts().filter((t) => t.includes('Blocked CMS access'));
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain('192.0.2.77');
    expect(texts[0]).toContain('Hyderabad');
  });
  it('an owner sign-in is recorded and alerted', async () => {
    const r = await call(me.GET, { headers: H, path: '/api/v1/admin/me?signin=1' });
    expect(r.status).toBe(200);
    expect(telegramTexts().at(-1)).toContain('CMS sign-in');
    const act = await (await testDb()).collection('activity').findOne({ action: 'auth.signin' });
    expect(act).not.toBeNull();
  });
});

describe('phone push devices', () => {
  const TOKEN = 'fcm-token_' + 'a'.repeat(40);
  it('register, list, send (dead tokens removed) and remove', async () => {
    expect(
      (await call(devices.POST, { method: 'POST', headers: H, body: { token: 'bad token!', label: 'x' } }))
        .status,
    ).toBe(400);
    expect(
      (
        await call(devices.POST, {
          method: 'POST',
          headers: H,
          body: { token: TOKEN, label: 'Pixel · Chrome' },
        })
      ).status,
    ).toBe(201);
    await call(devices.POST, {
      method: 'POST',
      headers: H,
      body: { token: TOKEN, label: 'Pixel · Chrome (installed)' },
    }); // same token: updated
    await call(devices.POST, {
      method: 'POST',
      headers: H,
      body: { token: 'dead-token_' + 'b'.repeat(40), label: 'Old phone' },
    });
    const l = await call(devices.GET, { headers: H });
    const items = l.json.items as Array<{ id: string; label: string; lastOkAt: string | null }>;
    expect(items.map((i) => i.label).sort()).toEqual(['Old phone', 'Pixel · Chrome (installed)']);
    expect(JSON.stringify(l.json)).not.toContain(TOKEN); // tokens never leave the server

    // real sending path (outside the emulator) with the FCM client stubbed
    const emu = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.ADMIN_OTP = 'off'; // these tests are about push, not the Telegram sign-in code
    resetEnvCache();
    try {
      fcm.send.mockImplementation(async (m) => ({
        responses: m.tokens.map((t) =>
          t === TOKEN
            ? { success: true }
            : {
                success: false,
                error: { code: 'messaging/registration-token-not-registered', message: 'gone' },
              },
        ),
      }));
      const r = await sendPush({ title: 'New visitor', body: 'Pune', url: 'https://x/cms', tag: 't' });
      expect(r).toEqual({ state: 'sent', sent: 1 });
      const sent = fcm.send.mock.calls[0]![0] as unknown as { data: Record<string, string> };
      expect(sent.data).toEqual({ title: 'New visitor', body: 'Pune', url: 'https://x/cms', tag: 't' });
      const after = (await call(devices.GET, { headers: H })).json.items as typeof items;
      expect(after).toHaveLength(1);
      expect(after[0]!.lastOkAt).not.toBeNull();

      fcm.send.mockResolvedValueOnce({
        responses: [{ success: false, error: { code: 'messaging/internal', message: 'busy' } }],
      });
      expect(await sendPush({ title: 'a', body: 'b', url: 'u' })).toMatchObject({
        state: 'failed',
        reason: 'busy',
      });
      fcm.send.mockRejectedValueOnce(new Error('network'));
      expect(await sendPush({ title: 'a', body: 'b', url: 'u' })).toMatchObject({ state: 'failed' });
    } finally {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = emu;
      delete process.env.ADMIN_OTP;
      resetEnvCache();
    }

    const devId = ((await call(devices.GET, { headers: H })).json.items as typeof items)[0]!.id;
    expect((await call(device.DELETE, { method: 'DELETE', headers: H, params: { id: devId } })).status).toBe(
      204,
    );
    expect((await call(device.DELETE, { method: 'DELETE', headers: H, params: { id: devId } })).status).toBe(
      404,
    );
    expect((await call(device.DELETE, { method: 'DELETE', headers: H, params: { id: 'x' } })).status).toBe(
      404,
    );
    // nobody registered: skipped with a reason
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    process.env.ADMIN_OTP = 'off'; // these tests are about push, not the Telegram sign-in code
    resetEnvCache();
    try {
      expect(await sendPush({ title: 'a', body: 'b', url: 'u' })).toMatchObject({ state: 'skipped' });
    } finally {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = emu;
      delete process.env.ADMIN_OTP;
      resetEnvCache();
    }
  });
});

describe('Analytics API', () => {
  it('lists visitors with filters, search and paging', async () => {
    const all = await call(list.GET, { headers: H, path: '/api/v1/admin/visitors?days=30&limit=100' });
    const ids = (all.json.items as Array<{ id: string }>).map((v) => v.id);
    expect(ids).toEqual(expect.arrayContaining(['v-aaaaaaaaaaaa01', 'v-bbbbbbbbbbbb01', 'v-cccccccccccc01']));
    const genuine = await call(list.GET, { headers: H, path: '/api/v1/admin/visitors?kind=genuine' });
    const g = genuine.json.items as Array<{ id: string; kind: string; engaged: boolean }>;
    expect(g.length).toBeGreaterThan(0);
    expect(g.every((v) => v.kind === 'human' && v.engaged)).toBe(true);
    const bots = await call(list.GET, { headers: H, path: '/api/v1/admin/visitors?kind=bot' });
    expect((bots.json.items as Array<{ id: string }>).map((v) => v.id)).toEqual(['v-cccccccccccc01']);
    const q = await call(list.GET, { headers: H, path: '/api/v1/admin/visitors?q=linkedin' });
    expect((q.json.items as Array<{ id: string }>).map((v) => v.id)).toEqual(['v-aaaaaaaaaaaa01']);
    const p1 = await call(list.GET, { headers: H, path: '/api/v1/admin/visitors?limit=1' });
    expect(p1.json.next).toBeTruthy();
    const p2 = await call(list.GET, {
      headers: H,
      path: `/api/v1/admin/visitors?limit=1&before=${encodeURIComponent(String(p1.json.next))}`,
    });
    expect((p2.json.items as Array<{ id: string }>)[0]!.id).not.toBe(
      (p1.json.items as Array<{ id: string }>)[0]!.id,
    );
    expect((await call(list.GET, { headers: H, path: '/api/v1/admin/visitors?kind=nope' })).status).toBe(400);
  });

  it('stats: totals, days, places, devices and map points', async () => {
    const r = await call(stats.GET, { headers: H, path: '/api/v1/admin/visitors/stats?days=7' });
    expect(r.status).toBe(200);
    const s = r.json as unknown as {
      totals: Record<string, number>;
      daily: Array<{ sessions: number }>;
      countries: Array<{ key: string; n: number }>;
      devices: Array<{ key: string }>;
      kinds: Array<{ key: string }>;
      pages: Array<{ key: string }>;
      points: Array<{ city: string; lat: number }>;
    };
    expect(s.totals.genuine).toBeGreaterThan(0);
    expect(s.totals.bots).toBe(1);
    expect(s.totals.automated).toBe(1);
    expect(s.daily.reduce((a, d) => a + d.sessions, 0)).toBe(s.totals.sessions);
    expect(s.countries[0]).toMatchObject({ key: 'India' });
    expect(s.devices.map((d) => d.key)).toContain('mobile');
    expect(s.kinds.map((k) => k.key).sort()).toEqual(['automated', 'bot', 'human']);
    expect(s.pages.map((p) => p.key)).toContain('/projects/intelli-query');
    expect(s.points[0]).toMatchObject({ city: 'Hyderabad', lat: 17.39 });
    expect(
      (await call(stats.GET, { headers: H, path: '/api/v1/admin/visitors/stats?days=999' })).status,
    ).toBe(400);
  });

  it('visitor detail, tag and erase', async () => {
    const id = 'v-aaaaaaaaaaaa01';
    const d = await call(one.GET, { headers: H, params: { id } });
    expect(d.json).toMatchObject({ id, ip: expect.any(String), visits: expect.any(Array) });
    expect((d.json.visits as unknown[]).length).toBe(2);
    expect(
      (
        await call(one.PATCH, {
          method: 'PATCH',
          headers: H,
          params: { id },
          body: { label: 'Recruiter · Acme' },
        })
      ).status,
    ).toBe(200);
    expect((await call(one.GET, { headers: H, params: { id } })).json.label).toBe('Recruiter · Acme');
    expect(
      (await call(one.PATCH, { method: 'PATCH', headers: H, params: { id }, body: { label: 1 } })).status,
    ).toBe(400);
    expect((await call(one.DELETE, { method: 'DELETE', headers: H, params: { id } })).status).toBe(204);
    expect(await (await testDb()).collection('visits').countDocuments({ visitorId: id })).toBe(0);
    for (const h of [one.GET, one.DELETE])
      expect(
        (await call(h, { method: h === one.GET ? 'GET' : 'DELETE', headers: H, params: { id } })).status,
      ).toBe(404);
    expect((await call(one.GET, { headers: H, params: { id: 'bad' } })).status).toBe(404);
    expect(
      (await call(one.PATCH, { method: 'PATCH', headers: H, params: { id }, body: { label: 'x' } })).status,
    ).toBe(404);
    expect(
      (await call(one.PATCH, { method: 'PATCH', headers: H, params: { id: 'bad' }, body: { label: 'x' } }))
        .status,
    ).toBe(404);
  });
});

describe('publish alert', () => {
  it('describes what changed', async () => {
    const pub = await getPublishedContent();
    const next = structuredClone(pub);
    next.sections.projects.items.pop();
    next.sections.hero.fields = {
      ...next.sections.hero.fields,
      name: 'Changed',
    } as typeof next.sections.hero.fields;
    next.sections.blog.on = !next.sections.blog.on;
    next.settings.siteTitle = 'New title';
    next.order = [...next.order].reverse();
    const lines = describeChanges(next, pub);
    expect(lines.some((l) => /Projects: 1 removed/.test(l))).toBe(true);
    expect(lines).toEqual(expect.arrayContaining(['Settings', 'Section order']));
    expect(describeChanges(pub, null)).toEqual(['First publish']);
    expect(describeChanges(pub, pub)).toEqual(['No content changes']);
  });
  it('publishing sends a CMS alert with the summary', async () => {
    const draft = (await (
      await testDb()
    )
      .collection('content')
      .findOne({ _id: 'draft' as never })) as unknown as { version: number };
    const r = await call(publishRoute.POST, {
      method: 'POST',
      headers: H,
      body: { version: draft.version },
    });
    expect(r.status).toBe(200);
    expect(telegramTexts().at(-1)).toMatch(/Published · v\d+/);
  });
});

describe('migration 0004', () => {
  it('moves old content alert switches into settings and removes them from content', async () => {
    const d = await testDb();
    await d.collection('settings').deleteOne({ _id: 'alerts' as never });
    await d.collection('_migrations').deleteOne({ _id: '0004_visitors_alerts_push' as never });
    await d
      .collection('content')
      .updateOne(
        { _id: 'published' as never },
        { $set: { 'data.settings.alerts': { master: true, contact: false, publish: false } } },
        { bypassDocumentValidation: true },
      );
    const r = await runMigrations(d);
    expect(r.applied).toEqual(['0004_visitors_alerts_push']);
    const s = (await d.collection('settings').findOne({ _id: 'alerts' as never })) as unknown as {
      value: AlertSettings;
    };
    expect(s.value.events.contact.telegram).toBe(false);
    expect(s.value.events.cms.telegram).toBe(false);
    expect(s.value.telegram).toBe(true);
    expect(await d.collection('content').countDocuments({ 'data.settings.alerts': { $exists: true } })).toBe(
      0,
    );
    // running again keeps the owner's settings
    await d.collection('_migrations').deleteOne({ _id: '0004_visitors_alerts_push' as never });
    await runMigrations(d);
    const again = (await d.collection('settings').findOne({ _id: 'alerts' as never })) as unknown as {
      value: AlertSettings;
    };
    expect(again.value.events.contact.telegram).toBe(false);
  });
});
