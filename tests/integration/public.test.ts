import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as contact from '@/app/api/v1/contact/route';
import * as visit from '@/app/api/v1/analytics/visit/route';
import * as resume from '@/app/api/v1/resume/[id]/route';
import * as health from '@/app/api/v1/health/route';
import * as messages from '@/app/api/v1/admin/messages/route';
import * as message from '@/app/api/v1/admin/messages/[id]/route';
import * as analytics from '@/app/api/v1/admin/analytics/route';
import { resetEnvCache } from '@/server/env';
import { setHumanVerifierForTests } from '@/server/services/human-check';
import { getPublishedContent } from '@/server/services/content';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const RESEND = /^https:\/\/api\.resend\.com\//;
const TELEGRAM = /^https:\/\/api\.telegram\.org\//;
let restore = () => {};
afterEach(() => {
  restore();
  restore = () => {};
  for (const k of ['RESEND_API_KEY', 'MAIL_FROM', 'MAIL_TO', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'])
    delete process.env[k];
  resetEnvCache();
});
// App Check has no emulator: a fake verifier with the same contract (tokens are single use).
const consumed = new Set<string>();
const checked: string[] = [];
beforeAll(async () => {
  await resetDatabase();
  setHumanVerifierForTests(async (t) => {
    checked.push(t);
    if (!t.startsWith('ok-')) return 'invalid';
    if (consumed.has(t)) return 'replayed';
    consumed.add(t);
    return 'ok';
  });
});
afterAll(() => setHumanVerifierForTests(null));
let n = 0;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const freshToken = () => `ok-${++n}-${Date.now()}`;

const valid = (ip: string, extra: Record<string, unknown> = {}) => ({
  body: {
    name: 'Priya R',
    email: 'priya@example.com',
    reason: 'Internship',
    message: 'Hello! Are you open to a summer internship?',
    humanToken: freshToken(),
    ...extra,
  },
  headers: { 'x-forwarded-for': ip, origin: 'http://localhost:3000' },
});

describe('contact form', () => {
  it('stores the message, sends email + Telegram and records real delivery results', async () => {
    Object.assign(process.env, {
      RESEND_API_KEY: 're_test',
      MAIL_FROM: 'Portfolio <hi@dubbakasathwik.in>',
      MAIL_TO: 'owner@example.com',
      TELEGRAM_BOT_TOKEN: '123:abc',
      TELEGRAM_CHAT_ID: '42',
    });
    resetEnvCache();
    const s = stubFetch([
      { match: RESEND, respond: () => ok({ id: 'email_1' }) },
      { match: TELEGRAM, respond: () => new Response('{"ok":false}', { status: 500 }) }, // Telegram down
    ]);
    restore = s.restore;
    const r = await call(contact.POST, { method: 'POST', ...valid('198.51.100.1') });
    expect(r.status).toBe(201);
    expect(r.json.delivered).toBe(true);
    // the human-check token was verified (and consumed) on the server
    expect(checked.at(-1)).toMatch(/^ok-/);
    // Telegram uses the HTML card design and the email goes to the owner with reply-to set.
    const email = JSON.parse(s.calls.find((c) => RESEND.test(c.url))!.body) as Record<string, unknown>;
    expect(email).toMatchObject({ to: ['owner@example.com'], reply_to: 'priya@example.com' });
    const tg = JSON.parse(s.calls.find((c) => TELEGRAM.test(c.url))!.body) as {
      parse_mode: string;
      text: string;
    };
    expect(tg.parse_mode).toBe('HTML');
    expect(tg.text).toContain('<b>New message</b>');
    expect(tg.text).toContain('http://localhost:3000/cms#messages');
    const doc = await (await testDb()).collection('messages').findOne({ email: 'priya@example.com' });
    expect(doc?.delivery).toEqual({ email: 'sent', telegram: 'failed' });
    expect(doc?.status).toBe('New');
  });

  it('when no channel is configured the message is still saved and delivered=false', async () => {
    const r = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.2', { email: 'noconf@example.com' }),
    });
    expect(r.status).toBe(201);
    expect(r.json.delivered).toBe(false);
    const doc = await (await testDb()).collection('messages').findOne({ email: 'noconf@example.com' });
    expect(doc?.delivery).toEqual({ email: 'skipped', telegram: 'skipped' });
  });

  it('fails the human check (403) and stores nothing', async () => {
    const before = await (await testDb()).collection('messages').countDocuments();
    const r = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.3', { humanToken: 'forged' }),
    });
    expect(r.status).toBe(403);
    expect(await (await testDb()).collection('messages').countDocuments()).toBe(before);
    const r2 = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.3', { humanToken: undefined }),
    });
    expect(r2.status).toBe(403);
  });

  it('refuses a replayed human-check token (tokens are single use)', async () => {
    const token = freshToken();
    const first = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.9', { humanToken: token, email: 'once@example.com' }),
    });
    expect(first.status).toBe(201);
    const again = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.9', { humanToken: token, email: 'twice@example.com' }),
    });
    expect(again.status).toBe(403);
    expect(again.json.error?.message).toMatch(/already sent/);
    expect(await (await testDb()).collection('messages').countDocuments({ email: 'twice@example.com' })).toBe(
      0,
    );
  });

  it('validates fields with friendly messages', async () => {
    const r = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.4', { email: 'nope', message: 'hi', reason: 'Spam' }),
    });
    expect(r.status).toBe(400);
    expect(r.json.error?.fields).toMatchObject({
      email: 'Please enter a valid email address.',
      message: 'Please write at least a sentence.',
    });
    const inj = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.4', { email: { $ne: null } }),
    });
    expect(inj.status).toBe(400);
  });

  it('drops honeypot submissions silently', async () => {
    const before = await (await testDb()).collection('messages').countDocuments();
    const r = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.5', { website: 'http://spam' }),
    });
    expect(r.status).toBe(202);
    expect(await (await testDb()).collection('messages').countDocuments()).toBe(before);
  });

  it('blocks cross-site browser posts', async () => {
    const r = await call(contact.POST, {
      method: 'POST',
      ...valid('198.51.100.6'),
      headers: { origin: 'https://evil.example' },
    });
    expect(r.status).toBe(403);
  });

  it('rate-limits to 5 per hour per visitor (429 with Retry-After)', async () => {
    const statuses: number[] = [];
    let last;
    for (let i = 0; i < 6; i++) {
      last = await call(contact.POST, {
        method: 'POST',
        ...valid('198.51.100.77', { email: `rl${i}@example.com` }),
      });
      statuses.push(last.status);
    }
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
    expect(Number(last!.headers.get('retry-after'))).toBeGreaterThan(0);
    // Another visitor is unaffected.
    expect((await call(contact.POST, { method: 'POST', ...valid('198.51.100.78') })).status).toBe(201);
    // The raw IP is never stored.
    const keys = (await (await testDb()).collection('rate_limits').find({}).toArray()).map((d) =>
      String(d._id),
    );
    expect(keys.join()).not.toContain('198.51.100');
  });
});

describe('admin inbox', () => {
  it('lists newest first with counts, changes status and deletes', async () => {
    const H = bearer((await tokenFor({ admin: true })).token);
    const list = await call(messages.GET, {
      headers: H,
      path: '/api/v1/admin/messages?status=Inbox&limit=2',
    });
    expect(list.status).toBe(200);
    const items = list.json.items as Array<{ id: string; createdAt: string }>;
    expect(items).toHaveLength(2);
    expect(list.json.next).toBe(items[1]!.id);
    expect(Number(list.json.unread)).toBeGreaterThan(0);
    const page2 = await call(messages.GET, {
      headers: H,
      path: `/api/v1/admin/messages?limit=2&before=${String(list.json.next)}`,
    });
    expect((page2.json.items as Array<{ id: string }>)[0]!.id).not.toBe(items[0]!.id);

    const p = await call(message.PATCH, {
      method: 'PATCH',
      headers: H,
      params: { id: items[0]!.id },
      body: { status: 'Replied' },
    });
    expect(p.json.status).toBe('Replied');
    expect(
      (
        await call(message.PATCH, {
          method: 'PATCH',
          headers: H,
          params: { id: items[0]!.id },
          body: { status: 'Spam' },
        })
      ).status,
    ).toBe(400);
    expect(
      (await call(message.DELETE, { method: 'DELETE', headers: H, params: { id: items[0]!.id } })).status,
    ).toBe(204);
    expect(
      (await call(message.DELETE, { method: 'DELETE', headers: H, params: { id: items[0]!.id } })).status,
    ).toBe(404);
    expect((await call(messages.GET, { headers: H, path: '/api/v1/admin/messages?before=$gt' })).status).toBe(
      400,
    );
  });
});

describe('analytics, resume downloads, health', () => {
  it('records known page paths only and keeps the daily counters', async () => {
    const h = { origin: 'http://localhost:3000', 'user-agent': UA };
    const v = (path: string, unique: boolean) => ({
      visitorId: 'v-publictest0001',
      sessionId: 's-public01',
      event: 'view',
      path,
      unique,
    });
    expect((await call(visit.POST, { method: 'POST', headers: h, body: v('/', true) })).status).toBe(204);
    expect(
      (await call(visit.POST, { method: 'POST', headers: h, body: v('/projects/intelli-query', false) }))
        .status,
    ).toBe(204);
    expect((await call(visit.POST, { method: 'POST', headers: h, body: v('/cms', true) })).status).toBe(400);
    expect((await call(visit.POST, { method: 'POST', headers: h, body: v('/<script>', true) })).status).toBe(
      400,
    );
    const rows = await (await testDb()).collection('analytics_daily').find({ path: '/' }).toArray();
    expect(rows[0]).toMatchObject({ views: 1, uniques: 1 });
    expect(Object.keys(rows[0]!).sort()).toEqual(['_id', 'day', 'downloads', 'path', 'uniques', 'views']);
  });

  it('resume download counts and redirects to the published PDF; unknown id is 404', async () => {
    const c = await getPublishedContent();
    const r0 = c.sections.resume.items[0]!;
    const r = await call(resume.GET, { params: { id: r0.id } });
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe(`http://localhost:3000${r0.file}`);
    expect((await call(resume.GET, { params: { id: 'nope' } })).status).toBe(404);
    const H = bearer((await tokenFor({ admin: true })).token);
    const a = await call(analytics.GET, { headers: H, path: '/api/v1/admin/analytics?days=7' });
    const rows = a.json.rows as Array<{ path: string; downloads: number }>;
    expect(rows.find((x) => x.path === `resume:${r0.id}`)?.downloads).toBe(1);
  });

  it('health reports the database as up', async () => {
    const r = await call(health.GET);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true, db: 'up' });
  });
});
