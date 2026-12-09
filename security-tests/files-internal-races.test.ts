/** File upload/serve, internal (cron) endpoints and concurrency/race tests. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as upload from '@/app/api/v1/admin/media/route';
import * as mediaGet from '@/app/media/[...key]/route';
import * as internalAlerts from '@/app/api/v1/internal/alerts/route';
import * as internalBackup from '@/app/api/v1/internal/backup/route';
import * as contact from '@/app/api/v1/contact/route';
import { resetEnvCache } from '@/server/env';
import { setHumanVerifierForTests } from '@/server/services/human-check';
import { bearer, tokenFor } from '../tests/support/auth';
import { call } from '../tests/support/http';
import { resetDatabase } from '../tests/support/db';

let ADMIN: Record<string, string>;
beforeAll(async () => {
  await resetDatabase();
  ADMIN = bearer((await tokenFor({ admin: true })).token);
  setHumanVerifierForTests(async () => 'ok');
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const put = (mime: string, bytes: BodyInit, headers: Record<string, string> = ADMIN) =>
  call(upload.POST, {
    method: 'POST',
    path: '/api/v1/admin/media?name=x',
    headers: { ...headers, 'content-type': mime },
    raw: bytes,
  });

describe('SEC-FILE uploads', () => {
  it('SEC-FILE-01 SVG and HTML uploads are refused (stored-XSS vectors)', async () => {
    expect(
      (await put('image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')).status,
    ).toBe(415);
    expect((await put('text/html', '<script>alert(1)</script>')).status).toBe(415);
    expect((await put('application/javascript', 'alert(1)')).status).toBe(415);
  });
  it('SEC-FILE-02 content must match the declared type (HTML sent as image/png is refused)', async () => {
    const r = await put('image/png', '<html><script>alert(1)</script></html>');
    expect(r.status).toBe(415);
    expect(r.json.error?.message).toMatch(/does not match/);
  });
  it('SEC-FILE-03 files over 4 MB are refused (413) and empty files (400)', async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(PNG);
    expect((await put('image/png', big)).status).toBe(413);
    expect((await put('image/png', new Uint8Array())).status).toBe(400);
  });
  it('SEC-FILE-04 an accepted file gets a random server-made key (the client name is never a path)', async () => {
    const r = await call(upload.POST, {
      method: 'POST',
      path: '/api/v1/admin/media?name=' + encodeURIComponent('../../../etc/passwd') + '&alt=a',
      headers: { ...ADMIN, 'content-type': 'image/png' },
      raw: PNG,
    });
    expect(r.status).toBe(201);
    const key = String(r.json.key);
    expect(key).toMatch(/^img\/\d{4}\/\d{2}\/[a-f0-9]{24}\.png$/);
    expect(String(r.json.name)).not.toContain('/');
  });
  it('SEC-FILE-05 served media is nosniff + sandboxed and cannot run as a page', async () => {
    const up = await put('image/png', PNG);
    const key = String(up.json.key);
    const r = await call(mediaGet.GET, { params: { key: key.split('/') } });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(r.headers.get('content-type')).toBe('image/png');
  });
  it('SEC-FILE-06 path traversal / odd keys on the public media route are 404', async () => {
    const attempts = [
      ['..', '..', 'etc', 'passwd'],
      ['img', '2026', '01', '..%2f..%2f..%2f..%2fetc%2fpasswd'],
      ['img', '2026', '01', 'a'.repeat(24) + '.png/../../x'],
      ['img', '2026', '01', 'ABCDEF'.repeat(4) + '.png'],
      ['img', '2026', '01', '\u0000.png'],
      ['.local-blobs', 'media', 'img'],
      ['doc', '2026', '01', '../img/2026/01/' + 'a'.repeat(24) + '.png'],
    ];
    for (const key of attempts) {
      const r = await call(mediaGet.GET, { params: { key } });
      expect(r.status, key.join('/')).toBe(404);
    }
  });
});

describe('SEC-INT internal (cron) endpoints', () => {
  const secret = 's'.repeat(40);
  const post = (h: unknown, auth?: string) =>
    call(h, { method: 'POST', headers: auth === undefined ? {} : { authorization: auth } });

  it('SEC-INT-01 no / wrong / short / empty secret is refused (401), also when CRON_SECRET is unset', async () => {
    delete process.env.CRON_SECRET;
    for (const h of [internalAlerts.POST, internalBackup.POST]) {
      expect((await post(h)).status).toBe(401);
      expect((await post(h, 'Bearer ')).status).toBe(401);
      expect((await post(h, 'Bearer anything')).status).toBe(401);
    }
    process.env.CRON_SECRET = secret;
    resetEnvCache();
    for (const h of [internalAlerts.POST, internalBackup.POST]) {
      expect((await post(h, 'Bearer ' + 's'.repeat(39))).status).toBe(401);
      expect((await post(h, 'Bearer ' + 's'.repeat(41))).status).toBe(401);
      expect((await post(h, 'Bearer ' + 'x'.repeat(40))).status).toBe(401);
    }
  });
  it('SEC-INT-02 an admin user token is NOT accepted as the cron secret', async () => {
    expect((await post(internalBackup.POST, ADMIN.authorization)).status).toBe(401);
  });
  it('SEC-INT-03 a CRON_SECRET shorter than 32 chars disables the endpoint even when presented', async () => {
    process.env.CRON_SECRET = 'short';
    expect((await post(internalAlerts.POST, 'Bearer short')).status).toBe(401);
    delete process.env.CRON_SECRET;
  });
});

describe('SEC-RACE concurrency', () => {
  it('SEC-RACE-01 40 parallel contact submissions from one client: the limit holds (max 5 accepted)', async () => {
    const send = () =>
      call(contact.POST, {
        method: 'POST',
        headers: { origin: 'http://localhost:3000', 'x-nf-client-connection-ip': '192.0.2.77' },
        body: {
          name: 'Race Tester',
          email: 'race@example.test',
          reason: 'Web development',
          message: 'synthetic concurrent submission for race testing',
          humanToken: 't',
        },
      });
    const res = await Promise.all(Array.from({ length: 40 }, send));
    const accepted = res.filter((r) => r.status === 201).length;
    const limited = res.filter((r) => r.status === 429).length;
    expect(accepted).toBeLessThanOrEqual(5);
    expect(accepted + limited).toBe(40);
  });

  it('SEC-RL-01 a spoofed X-Forwarded-For cannot dodge the limit when the platform IP header is present', async () => {
    const send = (i: number) =>
      call(contact.POST, {
        method: 'POST',
        headers: {
          origin: 'http://localhost:3000',
          'x-nf-client-connection-ip': '192.0.2.99', // set by Netlify's edge, not by the client
          'x-forwarded-for': `203.0.113.${i + 1}`, // attacker-chosen, different every time
        },
        body: {
          name: 'Spoof Tester',
          email: 'spoof@example.test',
          reason: 'Web development',
          message: 'synthetic spoofed forwarded-for submission',
          humanToken: 't',
        },
      });
    const codes: number[] = [];
    for (let i = 0; i < 8; i++) codes.push((await send(i)).status);
    expect(codes.filter((c) => c === 201)).toHaveLength(5);
    expect(codes.slice(5)).toEqual([429, 429, 429]);
  });
});
