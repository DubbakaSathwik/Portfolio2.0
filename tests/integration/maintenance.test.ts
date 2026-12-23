/**
 * Maintenance mode: the switch, its Telegram code, and what it closes. Real MongoDB and Auth emulator;
 * only the Telegram HTTP call is stubbed. The code step only applies with ADMIN_OTP=on (the emulator
 * normally switches codes off), so the code tests turn it on.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as contact from '@/app/api/v1/contact/route';
import * as code from '@/app/api/v1/admin/maintenance/code/route';
import * as maint from '@/app/api/v1/admin/maintenance/route';
import * as send from '@/app/api/v1/admin/otp/send/route';
import * as sc from '@/app/api/v1/admin/system-check/route';
import * as verify from '@/app/api/v1/admin/otp/verify/route';
import { DEFAULT_MAINTENANCE } from '@/lib/maintenance';
import { resetEnvCache } from '@/server/env';
import { assertOpen, getMaintenance } from '@/server/services/maintenance';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch, type Recorded } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const TELEGRAM = /^https:\/\/api\.telegram\.org\//;
let H: Record<string, string>;
let tg: { calls: Recorded[]; restore: () => void };

const env = (patch: Record<string, string | undefined>) => {
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetEnvCache();
};
const texts = () => tg.calls.map((c) => JSON.parse(c.body).text as string);
const codeFrom = (kind: string) =>
  /<code>(\d{6})<\/code>/.exec(
    texts()
      .filter((t) => t.includes(kind))
      .at(-1) ?? '',
  )?.[1];
const forgetSend = async () =>
  (await testDb())
    .collection('admin_otp')
    .updateMany({}, { $set: { sentAt: new Date(Date.now() - 3600_000) } });
const put = (headers: Record<string, string>, body: unknown) =>
  call(maint.PUT, { method: 'PUT', headers, body });

beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
beforeEach(() => {
  env({ TELEGRAM_BOT_TOKEN: undefined, TELEGRAM_CHAT_ID: undefined, ADMIN_OTP: undefined });
  tg = stubFetch([{ match: TELEGRAM, respond: () => ok({ ok: true }) }]);
});
afterEach(async () => {
  tg.restore();
  env({ ADMIN_OTP: undefined, TELEGRAM_BOT_TOKEN: undefined, TELEGRAM_CHAT_ID: undefined });
  const d = await testDb();
  await Promise.all(
    ['admin_otp', 'admin_sessions', 'rate_limits'].map((c) => d.collection(c).deleteMany({})),
  );
  await d.collection('settings').deleteOne({ _id: 'maintenance' as never });
});

describe('the switch (development: no Telegram code)', () => {
  it('needs an admin, starts off with the default text, and reports that no code is needed', async () => {
    expect((await call(maint.GET)).status).toBe(401);
    expect((await call(maint.PUT, { method: 'PUT', body: { on: true } })).status).toBe(401);
    const g = await call(maint.GET, { headers: H });
    expect(g.json).toMatchObject({
      on: false,
      title: DEFAULT_MAINTENANCE.title,
      since: null,
      codeNeeded: false,
    });
  });
  it('switches on and off, remembers who and when, and the public check follows', async () => {
    expect((await getMaintenance()).on).toBe(false);
    const on = await put(H, { on: true });
    expect(on.status).toBe(200);
    expect(on.json).toMatchObject({ on: true });
    expect(typeof on.json.since).toBe('string');
    expect(on.json.by).toBeTruthy();
    expect((await getMaintenance()).on).toBe(true);
    await expect(assertOpen()).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    const off = await put(H, { on: false });
    expect(off.json).toMatchObject({ on: false, since: null, by: '' });
    expect((await getMaintenance()).on).toBe(false);
    await expect(assertOpen()).resolves.toBeUndefined();
  });
  it('edits the text without switching anything, and keeps it', async () => {
    const r = await put(H, { title: 'Quick fix', message: 'Updating the projects. Back in ten minutes.' });
    expect(r.json).toMatchObject({
      on: false,
      title: 'Quick fix',
      message: 'Updating the projects. Back in ten minutes.',
    });
    await put(H, { on: true });
    expect(await getMaintenance()).toMatchObject({ on: true, title: 'Quick fix' });
  });
  it('refuses bad input: empty or oversized text, odd keys, nothing to change, a malformed code', async () => {
    for (const b of [
      {},
      { title: '' },
      { title: 'x'.repeat(81) },
      { message: 'x'.repeat(401) },
      { on: 'yes' },
      { on: true, extra: 1 },
      { on: true, code: '12' },
    ])
      expect((await put(H, b)).status).toBe(400);
  });
  it('closes the contact form while on', async () => {
    await put(H, { on: true });
    const r = await call(contact.POST, {
      method: 'POST',
      body: { name: 'A', email: 'a@b.co', message: 'Hello there', reason: 'Other' },
    });
    expect(r.status).toBe(503);
    expect(r.json.error?.message).toMatch(/maintenance/);
  });
  it('shows in System check as a warning only while on', async () => {
    const row = async () => {
      const stub = stubFetch([
        { match: /^http:\/\/localhost:3000\//, respond: () => new Response(null, { status: 200 }) },
        { match: /^https:\/\/challenges\.cloudflare\.com\//, respond: () => ok({ success: false }) },
      ]);
      try {
        const r = await call(sc.POST, { method: 'POST', headers: H, body: {} });
        return (r.json.results as Array<{ id: string; status: string }>).find((x) => x.id === 'maintenance')!;
      } finally {
        stub.restore();
      }
    };
    expect((await row()).status).toBe('ok');
    await put(H, { on: true });
    expect((await row()).status).toBe('warn');
  });
});

describe('the Telegram code (ADMIN_OTP=on)', () => {
  const on = () => env({ ADMIN_OTP: 'on', TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '42' });
  /** signs the browser in with a code, returns headers carrying its session cookie */
  async function session() {
    on();
    await call(send.POST, { method: 'POST', headers: H });
    const v = await call(verify.POST, {
      method: 'POST',
      headers: H,
      body: { code: codeFrom('sign-in code') },
    });
    expect(v.status).toBe(200);
    return { ...H, cookie: `ds_sid=${/ds_sid=([^;]+)/.exec(v.headers.get('set-cookie')!)![1]}` };
  }

  it('switching on needs a code; the code arrives on Telegram and works once', async () => {
    const S = await session();
    expect((await call(maint.GET, { headers: S })).json.codeNeeded).toBe(true);
    const noCode = await put(S, { on: true });
    expect(noCode.status).toBe(400);
    expect(noCode.json.error?.message).toMatch(/code from Telegram/);
    expect((await getMaintenance()).on).toBe(false);

    await forgetSend();
    const s = await call(code.POST, { method: 'POST', headers: S });
    expect(s.json).toMatchObject({ sent: true });
    const m = texts().at(-1)!;
    expect(m).toContain('Website lock-out code');
    expect(m).toContain('maintenance page');
    const c = codeFrom('lock-out code')!;
    expect(c).toMatch(/^\d{6}$/);

    const wrong = await put(S, { on: true, code: c === '000000' ? '111111' : '000000' });
    expect(wrong.status).toBe(400);
    expect(wrong.json.error?.message).toMatch(/4 tries left/);
    expect((await getMaintenance()).on).toBe(false);

    const good = await put(S, { on: true, code: c, title: 'Down for a bit' });
    expect(good.status).toBe(200);
    expect(good.json).toMatchObject({ on: true, title: 'Down for a bit' });
    expect(texts().some((t) => t.includes('Website put in maintenance'))).toBe(true);

    // switching back needs no code, and the used code cannot lock the website again
    expect((await put(S, { on: false })).status).toBe(200);
    const reuse = await put(S, { on: true, code: c });
    expect(reuse.status).toBe(400);
    expect(reuse.json.error?.message).toMatch(/expired/);
  });
  it('the sign-in code cannot be used for the lock-out (they are separate codes)', async () => {
    const S = await session();
    await forgetSend();
    await call(send.POST, { method: 'POST', headers: S }); // a fresh sign-in code
    const loginCode = codeFrom('sign-in code')!;
    await call(code.POST, { method: 'POST', headers: S });
    const lockCode = codeFrom('lock-out code')!;
    if (loginCode !== lockCode) {
      expect((await put(S, { on: true, code: loginCode })).status).toBe(400);
    }
    expect((await put(S, { on: true, code: lockCode })).status).toBe(200);
  });
  it('editing the text and switching off need no code, but every call still needs the signed-in session', async () => {
    const S = await session();
    expect((await put(S, { title: 'New title' })).status).toBe(200);
    expect((await put(S, { on: false })).status).toBe(200);
    expect((await put(H, { title: 'No session' })).json.error?.code).toBe('OTP_REQUIRED');
    expect((await call(code.POST, { method: 'POST', headers: H })).json.error?.code).toBe('OTP_REQUIRED');
  });
  it('a failed Telegram send says so', async () => {
    const S = await session();
    tg.restore();
    tg = stubFetch([{ match: TELEGRAM, respond: () => new Response('{"ok":false}', { status: 500 }) }]);
    await forgetSend();
    const r = await call(code.POST, { method: 'POST', headers: S });
    expect(r.status).toBe(502);
    expect(r.json.error?.message).toMatch(/could not be sent to Telegram/);
  });
});
