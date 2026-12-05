import { afterEach, describe, expect, it } from 'vitest';
import { resetEnvCache } from '@/server/env';
import { setHumanVerifierForTests, verifyHuman } from '@/server/services/human-check';
import { sendEmailDetailed, sendTelegramDetailed } from '@/server/services/notify';
import { stubFetch } from '../support/http';

const REQ = new Request('http://localhost:3000/api/v1/contact', { method: 'POST' });
let restore = () => {};
afterEach(() => {
  restore();
  restore = () => {};
  setHumanVerifierForTests(null);
  process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY = 'test-recaptcha-site-key';
  for (const k of ['RESEND_API_KEY', 'MAIL_FROM', 'MAIL_TO', 'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'])
    delete process.env[k];
  resetEnvCache();
});

describe('human check (Firebase App Check)', () => {
  it('the REAL verifier refuses a forged token (no network needed: it fails decoding)', async () => {
    await expect(verifyHuman(REQ, 'not.a.real-app-check-token')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('a missing token is refused while the check is on', async () => {
    await expect(verifyHuman(REQ, undefined)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
  it('is skipped (with a warning) only when no site key is configured outside production', async () => {
    delete process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    resetEnvCache();
    await expect(verifyHuman(REQ, undefined)).resolves.toBeUndefined();
  });
  it('the test hook cannot be used outside tests', () => {
    process.env.APP_ENV = 'development';
    resetEnvCache();
    try {
      expect(() => setHumanVerifierForTests(async () => 'ok')).toThrow(/tests only/);
    } finally {
      process.env.APP_ENV = 'test';
      resetEnvCache();
    }
  });
});

describe('notification delivery reasons', () => {
  it('reports the provider reason when Resend refuses, and network failures plainly', async () => {
    Object.assign(process.env, {
      RESEND_API_KEY: 're_x',
      MAIL_FROM: 'P <hi@dubbakasathwik.in>',
      MAIL_TO: 'o@example.com',
    });
    resetEnvCache();
    let fail = true;
    const s = stubFetch([
      {
        match: /^https:\/\/api\.resend\.com\/emails$/,
        respond: () => {
          if (fail)
            return new Response(
              JSON.stringify({ message: 'The dubbakasathwik.in domain is not verified.' }),
              { status: 403 },
            );
          throw new Error('network down');
        },
      },
    ]);
    restore = s.restore;
    expect(await sendEmailDetailed({ subject: 's', text: 't' })).toEqual({
      state: 'failed',
      reason: 'The dubbakasathwik.in domain is not verified. (HTTP 403)',
    });
    fail = false;
    expect(await sendEmailDetailed({ subject: 's', text: 't' })).toMatchObject({
      state: 'failed',
      reason: /could not be reached/,
    });
  });
  it('Telegram: network failure and not set up', async () => {
    expect(await sendTelegramDetailed('x')).toMatchObject({ state: 'skipped' });
    Object.assign(process.env, { TELEGRAM_BOT_TOKEN: '1:abc', TELEGRAM_CHAT_ID: '42' });
    resetEnvCache();
    const s = stubFetch([
      {
        match: /^https:\/\/api\.telegram\.org\//,
        respond: () => {
          throw new Error('timeout');
        },
      },
    ]);
    restore = s.restore;
    expect(await sendTelegramDetailed('x')).toMatchObject({
      state: 'failed',
      reason: /could not be reached/,
    });
  });
});
