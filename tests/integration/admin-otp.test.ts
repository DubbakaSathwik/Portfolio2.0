/**
 * Telegram sign-in codes and the sessions they unlock. Real MongoDB and Auth emulator; only the
 * Telegram HTTP call is stubbed. The emulator normally switches codes off (development), so these
 * tests turn them on with ADMIN_OTP=on.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as draft from '@/app/api/v1/admin/content/draft/route';
import * as me from '@/app/api/v1/admin/me/route';
import * as send from '@/app/api/v1/admin/otp/send/route';
import * as verify from '@/app/api/v1/admin/otp/verify/route';
import * as sessions from '@/app/api/v1/admin/sessions/route';
import * as revoke from '@/app/api/v1/admin/sessions/revoke/route';
import * as lock from '@/app/api/v1/admin/sessions/lock/route';
import * as end from '@/app/api/v1/admin/sessions/end/route';
import * as sc from '@/app/api/v1/admin/system-check/route';
import { resetEnvCache } from '@/server/env';
import { otpMode } from '@/server/services/admin-otp';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch, type Recorded } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const TELEGRAM = /^https:\/\/api\.telegram\.org\//;
let H: Record<string, string>;
let H2: Record<string, string>; // another admin account
let tg: { calls: Recorded[]; restore: () => void };
let failTelegram = false;

const env = (patch: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetEnvCache();
};
const codes = () =>
  tg.calls.map((c) => /<code>(\d{6})<\/code>/.exec(JSON.parse(c.body).text)?.[1]).filter(Boolean) as string[];
const cookieOf = (r: { headers: Headers }) =>
  /ds_sid=([^;]+)/.exec(r.headers.get('set-cookie') ?? '')?.[1] ?? '';
const withCookie = (h: Record<string, string>, c: string) => ({ ...h, cookie: `ds_sid=${c}` });
const forgetSend = async () =>
  (await testDb())
    .collection('admin_otp')
    .updateMany({}, { $set: { sentAt: new Date(Date.now() - 3600_000) } });

/** Asks for a code and types it: returns the session cookie. */
async function signInWithCode(h = H) {
  await forgetSend();
  await call(send.POST, { method: 'POST', headers: h });
  const code = codes().at(-1)!;
  const v = await call(verify.POST, { method: 'POST', headers: h, body: { code } });
  expect(v.status).toBe(200);
  return cookieOf(v);
}

beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
  H2 = bearer((await tokenFor({ admin: true })).token);
});
beforeEach(() => {
  env({ ADMIN_OTP: 'on', TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '42' });
  failTelegram = false;
  tg = stubFetch([
    {
      match: TELEGRAM,
      respond: () => (failTelegram ? new Response('{"ok":false}', { status: 500 }) : ok({ ok: true })),
    },
  ]);
});
afterEach(async () => {
  tg.restore();
  env({ ADMIN_OTP: undefined, TELEGRAM_BOT_TOKEN: undefined, TELEGRAM_CHAT_ID: undefined });
  const d = await testDb();
  await Promise.all(
    ['admin_otp', 'admin_sessions', 'rate_limits'].map((c) => d.collection(c).deleteMany({})),
  );
});

describe('when codes apply', () => {
  it('auto = on only when Telegram is set up; on = always (and refuses while Telegram is missing); off = never; the emulator never asks unless on', () => {
    env({ ADMIN_OTP: undefined });
    expect(otpMode()).toBe('off'); // the Auth emulator, no ADMIN_OTP
    env({ ADMIN_OTP: 'on' });
    expect(otpMode()).toBe('required');
    env({ ADMIN_OTP: 'on', TELEGRAM_BOT_TOKEN: undefined });
    expect(otpMode()).toBe('unavailable');
    env({ ADMIN_OTP: 'off', TELEGRAM_BOT_TOKEN: '123:abc' });
    expect(otpMode()).toBe('off');
    const emu = process.env.FIREBASE_AUTH_EMULATOR_HOST;
    delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    try {
      env({ ADMIN_OTP: undefined, TELEGRAM_BOT_TOKEN: '123:abc' });
      expect(otpMode()).toBe('required'); // production-like: auto + Telegram
      env({ TELEGRAM_BOT_TOKEN: undefined });
      expect(otpMode()).toBe('off'); // auto without Telegram
    } finally {
      process.env.FIREBASE_AUTH_EMULATOR_HOST = emu;
      resetEnvCache();
    }
  });
});

describe('without a verified session', () => {
  it('every admin route is refused with OTP_REQUIRED, and `me` says a code is needed', async () => {
    const r = await call(draft.GET, { headers: H });
    expect(r.status).toBe(401);
    expect(r.json.error?.code).toBe('OTP_REQUIRED');
    const m = await call(me.GET, { headers: H });
    expect(m.json).toMatchObject({ admin: true, otp: 'required', verified: false });
    expect((await call(me.GET, {})).status).toBe(401); // still needs Google sign-in
  });
  it('a made-up or malformed cookie does not count', async () => {
    for (const c of ['', 'x', 'a'.repeat(43), '../../etc', 'a'.repeat(500)])
      expect((await call(draft.GET, { headers: withCookie(H, c) })).json.error?.code).toBe('OTP_REQUIRED');
  });
  it('ADMIN_OTP=on without Telegram refuses everything (fails closed)', async () => {
    env({ TELEGRAM_BOT_TOKEN: undefined });
    const r = await call(draft.GET, { headers: H });
    expect(r.status).toBe(503);
    expect(r.json.error?.message).toMatch(/ADMIN_OTP=off/);
    expect((await call(me.GET, { headers: H })).json).toMatchObject({ otp: 'unavailable', verified: false });
  });
  it('ADMIN_OTP=off needs no code', async () => {
    env({ ADMIN_OTP: 'off' });
    expect((await call(draft.GET, { headers: H })).status).toBe(200);
    expect((await call(me.GET, { headers: H })).json).toMatchObject({ otp: 'off', verified: true });
  });
});

describe('asking for a code', () => {
  it('sends 6 digits to Telegram with where the sign-in comes from, and not again within 45 seconds', async () => {
    const r = await call(send.POST, {
      method: 'POST',
      headers: {
        ...H,
        'user-agent':
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        'x-forwarded-for': '198.51.100.9',
      },
    });
    expect(r.json).toMatchObject({ sent: true, resendIn: 45 });
    expect(codes()).toHaveLength(1);
    expect(codes()[0]).toMatch(/^\d{6}$/);
    const text = JSON.parse(tg.calls[0]!.body).text as string;
    expect(text).toContain('198.51.100.9');
    expect(text).toContain('Chrome');
    expect(text).toContain('Lock out all sessions');
    const again = await call(send.POST, { method: 'POST', headers: H });
    expect(again.json.sent).toBe(false);
    expect(codes()).toHaveLength(1); // no second message
  });
  it('is refused for an account that is not an admin', async () => {
    const stranger = bearer((await tokenFor({ admin: false })).token);
    expect((await call(send.POST, { method: 'POST', headers: stranger })).status).toBe(403);
    expect(codes()).toHaveLength(0);
  });
  it('a Telegram failure says so and leaves no code behind', async () => {
    failTelegram = true;
    const r = await call(send.POST, { method: 'POST', headers: H });
    expect(r.status).toBe(502);
    expect(r.json.error?.message).toMatch(/could not be sent to Telegram/);
    expect(await (await testDb()).collection('admin_otp').countDocuments()).toBe(0);
  });
  it('is limited to 5 codes per 15 minutes', async () => {
    for (let i = 0; i < 5; i++) {
      await forgetSend();
      expect((await call(send.POST, { method: 'POST', headers: H })).status).toBe(200);
    }
    await forgetSend();
    const r = await call(send.POST, { method: 'POST', headers: H });
    expect(r.status).toBe(429);
    expect(codes()).toHaveLength(5);
  });
});

describe('typing the code', () => {
  it('opens a session: an HttpOnly, SameSite=Strict cookie, and the admin routes work with it', async () => {
    await call(send.POST, { method: 'POST', headers: H });
    const v = await call(verify.POST, { method: 'POST', headers: H, body: { code: codes()[0] } });
    expect(v.status).toBe(200);
    const sc = v.headers.get('set-cookie')!;
    expect(sc).toMatch(/^ds_sid=[A-Za-z0-9_-]{43}; /);
    expect(sc).toContain('HttpOnly');
    expect(sc).toContain('SameSite=Strict');
    expect(sc).not.toMatch(/Max-Age|Expires/); // a session cookie: gone when the browser closes
    const c = cookieOf(v);
    expect((await call(draft.GET, { headers: withCookie(H, c) })).status).toBe(200);
    expect((await call(me.GET, { headers: withCookie(H, c) })).json).toMatchObject({ verified: true });
    // only a hash of the secret is stored
    const stored = await (await testDb()).collection('admin_sessions').find({}).toArray();
    expect(stored).toHaveLength(1);
    expect(JSON.stringify(stored)).not.toContain(c);
  });
  it('a code works once', async () => {
    await call(send.POST, { method: 'POST', headers: H });
    const code = codes()[0]!;
    expect((await call(verify.POST, { method: 'POST', headers: H, body: { code } })).status).toBe(200);
    const again = await call(verify.POST, { method: 'POST', headers: H, body: { code } });
    expect(again.status).toBe(400);
    expect(again.json.error?.message).toMatch(/expired/);
  });
  it('a wrong code counts down the tries, and the fifth wrong one cancels the code', async () => {
    await call(send.POST, { method: 'POST', headers: H });
    const real = codes()[0]!;
    const wrong = real === '000000' ? '111111' : '000000';
    const r1 = await call(verify.POST, { method: 'POST', headers: H, body: { code: wrong } });
    expect(r1.status).toBe(400);
    expect(r1.json.error?.message).toMatch(/4 tries left/);
    for (let i = 0; i < 3; i++)
      await call(verify.POST, { method: 'POST', headers: H, body: { code: wrong } });
    const r5 = await call(verify.POST, { method: 'POST', headers: H, body: { code: wrong } });
    expect(r5.json.error?.message).toMatch(/Too many wrong tries/);
    // even the right code no longer works: ask for a new one
    const late = await call(verify.POST, { method: 'POST', headers: H, body: { code: real } });
    expect(late.status).toBe(400);
    expect(JSON.stringify(tg.calls.map((c) => c.body))).toContain('Wrong CMS sign-in codes');
  });
  it('an expired code is refused', async () => {
    await call(send.POST, { method: 'POST', headers: H });
    const code = codes()[0]!;
    await (
      await testDb()
    )
      .collection('admin_otp')
      .updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const r = await call(verify.POST, { method: 'POST', headers: H, body: { code } });
    expect(r.json.error?.message).toMatch(/expired/);
  });
  it('rejects anything that is not 6 digits, and needs a code to have been asked for', async () => {
    for (const code of ['12345', '1234567', 'abcdef', '12 345', ''])
      expect((await call(verify.POST, { method: 'POST', headers: H, body: { code } })).status).toBe(400);
    expect(
      (await call(verify.POST, { method: 'POST', headers: H, body: { code: '123456' } })).json.error?.message,
    ).toMatch(/expired/);
  });
  it("another admin's code or session does not work for this one", async () => {
    await call(send.POST, { method: 'POST', headers: H });
    const code = codes()[0]!;
    // admin 2 types admin 1's code: refused (codes are bound to the account)
    expect((await call(verify.POST, { method: 'POST', headers: H2, body: { code } })).status).toBe(400);
    const mine = await signInWithCode(H);
    expect((await call(draft.GET, { headers: withCookie(H2, mine) })).json.error?.code).toBe('OTP_REQUIRED');
  });
  it('tries are limited to 10 per 15 minutes', async () => {
    let last = 0;
    for (let i = 0; i < 12; i++)
      last = (await call(verify.POST, { method: 'POST', headers: H, body: { code: '123456' } })).status;
    expect(last).toBe(429);
  });
});

describe('sessions and lock-out', () => {
  it('lists the signed-in browsers (this one marked) and signs one out', async () => {
    const a = await signInWithCode(H);
    const b = await signInWithCode(H);
    const l = await call(sessions.GET, { headers: withCookie(H, a) });
    const items = l.json.items as Array<{ id: string; current: boolean; device: string }>;
    expect(l.json.otp).toBe('required');
    expect(items).toHaveLength(2);
    expect(items.filter((i) => i.current)).toHaveLength(1);
    expect(JSON.stringify(l.json)).not.toContain(a);
    const other = items.find((i) => !i.current)!;
    expect(
      (await call(revoke.POST, { method: 'POST', headers: withCookie(H, a), body: { id: other.id } })).status,
    ).toBe(200);
    expect((await call(draft.GET, { headers: withCookie(H, b) })).json.error?.code).toBe('OTP_REQUIRED'); // b was signed out
    expect((await call(draft.GET, { headers: withCookie(H, a) })).status).toBe(200);
    expect(
      (await call(revoke.POST, { method: 'POST', headers: withCookie(H, a), body: { id: other.id } })).status,
    ).toBe(404);
    expect(
      (await call(revoke.POST, { method: 'POST', headers: withCookie(H, a), body: { id: 'not-an-id' } }))
        .status,
    ).toBe(400);
  });
  it('"others" keeps this browser and signs out the rest', async () => {
    const a = await signInWithCode(H);
    const b = await signInWithCode(H);
    const r = await call(lock.POST, { method: 'POST', headers: withCookie(H, a), body: { scope: 'others' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toBeNull(); // this browser keeps its cookie
    expect((await call(draft.GET, { headers: withCookie(H, a) })).status).toBe(200);
    expect((await call(draft.GET, { headers: withCookie(H, b) })).json.error?.code).toBe('OTP_REQUIRED');
    expect(JSON.stringify(tg.calls.map((c) => c.body))).toContain('Other CMS sessions signed out');
  });
  it('"all" signs out every browser, clears this cookie and revokes the Google sign-in', async () => {
    // its own accounts: revoking Google tokens would break the other tests' tokens
    const X = bearer((await tokenFor({ admin: true })).token);
    const Y = bearer((await tokenFor({ admin: true })).token);
    const a = await signInWithCode(X);
    const b = await signInWithCode(Y);
    const r = await call(lock.POST, { method: 'POST', headers: withCookie(X, a), body: { scope: 'all' } });
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toMatch(/ds_sid=; .*Max-Age=0/);
    // nothing opens any more: the sessions are gone and the Google tokens are revoked
    expect((await call(draft.GET, { headers: withCookie(X, a) })).status).toBe(401);
    expect((await call(draft.GET, { headers: withCookie(Y, b) })).status).toBe(401);
    expect(
      (await call(lock.POST, { method: 'POST', headers: withCookie(X, a), body: { scope: 'all' } })).status,
    ).toBe(401);
    expect(await (await testDb()).collection('admin_sessions').countDocuments()).toBe(0);
    expect(JSON.stringify(tg.calls.map((c) => c.body))).toContain('All CMS sessions locked out');
  });
  it('rejects a bad scope; lock-out needs an admin', async () => {
    const a = await signInWithCode(H2);
    expect(
      (await call(lock.POST, { method: 'POST', headers: withCookie(H2, a), body: { scope: 'everything' } }))
        .status,
    ).toBe(400);
    expect((await call(lock.POST, { method: 'POST', body: { scope: 'all' } })).status).toBe(401);
  });
  it('"Lock the CMS" ends this browser\'s session and clears its cookie', async () => {
    const a = await signInWithCode(H);
    const r = await call(end.POST, { method: 'POST', headers: withCookie(H, a) });
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toMatch(/Max-Age=0/);
    expect((await call(draft.GET, { headers: withCookie(H, a) })).json.error?.code).toBe('OTP_REQUIRED');
    expect((await call(end.POST, { method: 'POST', headers: H })).status).toBe(200); // fine without a session
  });
  it('a session older than 12 hours is no longer valid', async () => {
    const a = await signInWithCode(H);
    await (
      await testDb()
    )
      .collection('admin_sessions')
      .updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call(draft.GET, { headers: withCookie(H, a) })).json.error?.code).toBe('OTP_REQUIRED');
  });
});

describe('System check', () => {
  const row = async (h: Record<string, string>) => {
    const stub = stubFetch([
      { match: /^http:\/\/localhost:3000\//, respond: () => new Response(null, { status: 200 }) },
      { match: /^https:\/\/challenges\.cloudflare\.com\//, respond: () => ok({ success: false }) },
      { match: TELEGRAM, respond: () => ok({ ok: true, result: { username: 'bot' } }) },
    ]);
    try {
      const r = await call(sc.POST, { method: 'POST', headers: h, body: {} });
      return (r.json.results as Array<{ id: string; status: string; detail: string }>).find(
        (x) => x.id === 'admin-otp',
      )!;
    } finally {
      stub.restore();
    }
  };
  it('says whether codes are on, off, or not asked in development', async () => {
    const cookie = await signInWithCode(H);
    const on = await row(withCookie(H, cookie));
    expect(on.status).toBe('ok');
    expect(on.detail).toMatch(/every CMS sign-in needs a code.*1 signed-in browser/);
    env({ ADMIN_OTP: 'off' });
    const off = await row(H);
    expect(off.status).toBe('warn');
    expect(off.detail).toMatch(/ADMIN_OTP=off/);
    env({ ADMIN_OTP: undefined });
    expect((await row(H)).status).toBe('skip'); // the Auth emulator: not asked in development
  });
});
