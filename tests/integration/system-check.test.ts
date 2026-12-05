import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as sc from '@/app/api/v1/admin/system-check/route';
import { resetEnvCache } from '@/server/env';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase } from '../support/db';

let H: Record<string, string>;
let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
afterEach(() => {
  restore();
  for (const k of [
    'RESEND_API_KEY',
    'MAIL_FROM',
    'MAIL_TO',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'GEMINI_API_KEY',
    'CRON_SECRET',
    'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  ])
    delete process.env[k];
  resetEnvCache();
});

type Res = {
  summary: Record<string, number>;
  results: Array<{ id: string; status: string; detail: string; fix: string[] }>;
};
const byId = (r: Res, id: string) => r.results.find((x) => x.id === id)!;
// Static files are HEAD-checked against SITE_URL; answer 200 for them in tests.
const SITE = { match: /^http:\/\/localhost:3000\//, respond: () => new Response(null, { status: 200 }) };

describe('system check', () => {
  it('requires an admin', async () => {
    expect((await call(sc.POST, { method: 'POST', body: {} })).status).toBe(401);
  });

  it('runs every check and explains unconfigured services without exposing secrets', async () => {
    const s = stubFetch([
      SITE,
      {
        match: /^https:\/\/challenges\.cloudflare\.com\//,
        respond: () => ok({ success: false, 'error-codes': ['invalid-input-response'] }),
      },
    ]);
    restore = s.restore;
    const r = await call(sc.POST, { method: 'POST', headers: H, body: {} });
    expect(r.status).toBe(200);
    const res = r.json as unknown as Res;
    expect(res.results.length).toBeGreaterThanOrEqual(15);
    expect(byId(res, 'database').status).toBe('ok');
    expect(byId(res, 'firebase-admin').status).toBe('ok'); // emulator: credentials work; test admins exist
    expect(byId(res, 'blobs').status).toBe('ok');
    expect(byId(res, 'content').status).toBe('ok');
    expect(byId(res, 'media-refs').status).toBe('ok');
    expect(byId(res, 'email').status).toBe('skip');
    expect(byId(res, 'telegram').status).toBe('skip');
    expect(byId(res, 'gemini').status).toBe('skip');
    expect(byId(res, 'cron').status).toBe('fail');
    expect(byId(res, 'cron').fix.join(' ')).toMatch(/CRON_SECRET/);
    // test secret is flagged; site key missing is reported before that
    expect(byId(res, 'turnstile').status).toBe('warn');
    expect(r.text).not.toMatch(/1x0000000000000000000000000000000AA|test-ip-hash-secret|mongodb:\/\//);
  });

  it('detects a rejected key, a wrong model and a broken Telegram chat', async () => {
    Object.assign(process.env, {
      RESEND_API_KEY: 're_bad',
      MAIL_FROM: 'P <hi@dubbakasathwik.in>',
      MAIL_TO: 'o@example.com',
      TELEGRAM_BOT_TOKEN: '1:abc',
      TELEGRAM_CHAT_ID: '42',
      GEMINI_API_KEY: 'g',
      CRON_SECRET: 'c'.repeat(40),
    });
    resetEnvCache();
    const s = stubFetch([
      SITE,
      { match: /^https:\/\/api\.resend\.com\//, respond: () => new Response('{}', { status: 401 }) },
      {
        match: /^https:\/\/api\.telegram\.org\/bot[^/]+\/getMe$/,
        respond: () => ok({ result: { username: 'wilder_bot' } }),
      },
      {
        match: /^https:\/\/api\.telegram\.org\/bot[^/]+\/getChat\b/,
        respond: () => new Response('{}', { status: 400 }),
      },
      {
        match: /^https:\/\/generativelanguage\.googleapis\.com\//,
        respond: () => new Response('{}', { status: 404 }),
      },
    ]);
    restore = s.restore;
    const res = (
      await call(sc.POST, {
        method: 'POST',
        headers: H,
        body: { checks: ['email', 'telegram', 'gemini', 'cron'] },
      })
    ).json as unknown as Res;
    expect(res.results).toHaveLength(4);
    expect(byId(res, 'email')).toMatchObject({ status: 'fail' });
    expect(byId(res, 'telegram').detail).toMatch(/@wilder_bot/);
    expect(byId(res, 'telegram').status).toBe('fail');
    expect(byId(res, 'gemini').detail).toMatch(/does not exist/);
    expect(byId(res, 'cron').status).toBe('ok');
    // keys are sent in headers only, never in a URL (Telegram's token is part of its API path by design)
    expect(
      s.calls.find((c) => /^https:\/\/generativelanguage\.googleapis\.com\//.test(c.url))!.url,
    ).not.toContain('key=');
  });

  it('accepts a Resend "Sending access" key (it cannot list domains)', async () => {
    Object.assign(process.env, {
      RESEND_API_KEY: 're_send_only',
      MAIL_FROM: 'P <hi@dubbakasathwik.in>',
      MAIL_TO: 'o@example.com',
    });
    resetEnvCache();
    const s = stubFetch([
      {
        match: /^https:\/\/api\.resend\.com\/domains$/,
        respond: () =>
          new Response(
            JSON.stringify({
              statusCode: 401,
              name: 'restricted_api_key',
              message: 'This API key is restricted to only send emails',
            }),
            {
              status: 401,
              headers: { 'content-type': 'application/json' },
            },
          ),
      },
    ]);
    restore = s.restore;
    const res = (await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['email'] } }))
      .json as unknown as Res;
    expect(byId(res, 'email').status).toBe('ok');
    expect(byId(res, 'email').detail).toMatch(/Sending-only key/);
  });

  it('flags content references to missing files', async () => {
    const s = stubFetch([
      {
        match: /^http:\/\/localhost:3000\//,
        respond: (url) => new Response(null, { status: url.includes('static_asset_projects_0') ? 404 : 200 }),
      },
    ]);
    restore = s.restore;
    const res = (await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['media-refs'] } }))
      .json as unknown as Res;
    expect(byId(res, 'media-refs').status).toBe('fail');
    expect(byId(res, 'media-refs').detail).toMatch(/INTELLI-Query/);
  });

  it('rejects unknown check ids', async () => {
    expect((await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['nope'] } })).status).toBe(
      400,
    );
  });
});
