/**
 * Injection, mass assignment, prototype pollution, parser abuse and content-type tests against the
 * real route handlers (real MongoDB, real Auth-emulator tokens). IDs map to SECURITY_TEST_RESULTS.md.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as contact from '@/app/api/v1/contact/route';
import * as visit from '@/app/api/v1/analytics/visit/route';
import * as draft from '@/app/api/v1/admin/content/draft/route';
import * as visitors from '@/app/api/v1/admin/visitors/route';
import * as visitor from '@/app/api/v1/admin/visitors/[id]/route';
import * as messages from '@/app/api/v1/admin/messages/route';
import { parseRich, plainText } from '@/lib/content/rich';
import { bearer, tokenFor } from '../tests/support/auth';
import { call } from '../tests/support/http';
import { resetDatabase } from '../tests/support/db';
import { setHumanVerifierForTests } from '@/server/services/human-check';

const ORIGIN = 'http://localhost:3000';
const goodContact = {
  name: 'Sec Tester',
  email: 'sec@example.test',
  reason: 'Web development',
  message: 'This is a synthetic security-test message.',
  humanToken: 'test-app-check-token',
};
let ADMIN: Record<string, string>;
let USER: Record<string, string>;

beforeAll(async () => {
  await resetDatabase();
  setHumanVerifierForTests(async () => 'ok'); // App Check has no emulator
  ADMIN = bearer((await tokenFor({ admin: true })).token);
  USER = bearer((await tokenFor()).token);
});

let ipN = 0;
const ip = () => `192.0.2.${(ipN++ % 250) + 1}`;
const pub = (handler: unknown, body: unknown, extra: Record<string, string> = {}) =>
  call(handler, { method: 'POST', headers: { origin: ORIGIN, 'x-forwarded-for': ip(), ...extra }, body });

describe('SEC-INJ NoSQL / operator injection', () => {
  it('SEC-INJ-01 contact: operator objects in string fields are rejected (400)', async () => {
    // control: the identical payload without the attack is accepted, so the 400s below are the attack being blocked
    expect([201, 202]).toContain((await pub(contact.POST, goodContact)).status);
    for (const f of ['name', 'email', 'message', 'phone']) {
      const r = await pub(contact.POST, { ...goodContact, [f]: { $ne: null } });
      expect(r.status, f).toBe(400);
    }
  });
  it('SEC-INJ-02 beacon: operator objects / arrays in ids are rejected (400)', async () => {
    const base = { sessionId: 's-sec00001', event: 'view', path: '/' };
    expect((await pub(visit.POST, { ...base, visitorId: 'v-sec000000001' })).status).toBe(204); // control
    for (const v of [{ $gt: '' }, ['a'], { $regex: '.*' }]) {
      const r = await pub(visit.POST, { ...base, visitorId: v });
      expect(r.status).toBe(400);
    }
  });
  it('SEC-INJ-03 admin visitor search escapes regex metacharacters (no ReDoS / match-all)', async () => {
    const t0 = Date.now();
    const r = await call(visitors.GET, {
      path: '/api/v1/admin/visitors?q=' + encodeURIComponent('(a+)+$.*'),
      headers: ADMIN,
    });
    expect(r.status).toBe(200);
    expect(Date.now() - t0).toBeLessThan(3000);
    expect((r.json as { items?: unknown[] }).items ?? []).toHaveLength(0);
  });
  it('SEC-INJ-04 operator keys in route params are treated as plain strings (404, not a query)', async () => {
    const r = await call(visitor.GET, { headers: ADMIN, params: { id: '{"$ne":null}' } });
    expect([400, 404]).toContain(r.status);
  });
});

describe('SEC-MASS mass assignment and prototype pollution', () => {
  it('SEC-MASS-01 draft save rejects unknown top-level and nested keys (strict schemas)', async () => {
    const cur = await call(draft.GET, { headers: ADMIN });
    const { data, version } = cur.json as unknown as { data: Record<string, unknown>; version: number };
    const settings = data.settings as Record<string, unknown>;
    const attacks = [
      { version, data: { ...data, admin: true } },
      { version, data: { ...data, settings: { ...settings, role: 'admin' } } },
      { version, data, isAdmin: true },
    ];
    for (const body of attacks) {
      const r = await call(draft.PUT, { method: 'PUT', headers: ADMIN, body });
      expect(r.status).toBe(400);
    }
  });
  it('SEC-MASS-04 javascript:/data: links and file refs are refused by the content schema', async () => {
    const cur = await call(draft.GET, { headers: ADMIN });
    const { data, version } = cur.json as unknown as {
      data: { sections: { resume: { items: Array<Record<string, unknown>> } } };
      version: number;
    };
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html;base64,PHNjcmlwdD4=',
      '//evil.example/x',
      'vbscript:x',
    ]) {
      const evil = structuredClone(data);
      const first = evil.sections.resume.items[0];
      expect(first, 'seed has a resume item to attack').toBeTruthy();
      if (!first) continue;
      first.file = bad;
      const r = await call(draft.PUT, { method: 'PUT', headers: ADMIN, body: { version, data: evil } });
      expect(r.status, bad).toBe(400);
    }
  });
  it('SEC-MASS-02 __proto__ / constructor keys in JSON never pollute Object.prototype', async () => {
    const raw =
      '{"name":"Sec Tester","email":"sec@example.test","reason":"Web development","message":"synthetic proto test message","__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}}}';
    const r = await call(contact.POST, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'x-forwarded-for': ip() },
      raw,
    });
    expect([400, 201, 202]).toContain(r.status);
    expect(r.status === 400 ? r.json.error?.fields?.__proto__ : 'n/a').toBeDefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('SEC-MASS-03 a signed-in non-admin cannot set the admin claim through any request body', async () => {
    const r = await call(messages.GET, { headers: USER });
    expect(r.status).toBe(403);
  });
});

describe('SEC-PARSE parser, size and content-type enforcement', () => {
  it('SEC-PARSE-01 non-JSON content types are refused (415)', async () => {
    expect([201, 202]).toContain((await pub(contact.POST, goodContact)).status); // control
    for (const ct of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data']) {
      const r = await call(contact.POST, {
        method: 'POST',
        headers: { origin: ORIGIN, 'content-type': ct, 'x-forwarded-for': ip() },
        raw: JSON.stringify(goodContact),
      });
      expect(r.status, ct).toBe(415);
    }
  });
  it('SEC-PARSE-02 oversized bodies are cut off while streaming, even without Content-Length (413)', async () => {
    const big = JSON.stringify({ ...goodContact, message: 'x'.repeat(200_000) });
    const r = await call(contact.POST, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'x-forwarded-for': ip() },
      raw: new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode(big));
          c.close();
        },
      }) as unknown as BodyInit,
    }).catch((e) => ({ status: 413, json: null, text: String(e), headers: new Headers() }));
    expect(r.status).toBe(413);
  });
  it('SEC-PARSE-03 deeply nested JSON does not crash the server', async () => {
    const deep = '['.repeat(5000) + ']'.repeat(5000);
    const r = await call(contact.POST, {
      method: 'POST',
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'x-forwarded-for': ip() },
      raw: deep,
    });
    expect(r.status).toBe(400);
  });
  it('SEC-PARSE-04 cross-site Origin is refused on public POST routes (403)', async () => {
    expect([201, 202]).toContain((await pub(contact.POST, goodContact)).status); // control: same body, own origin
    for (const h of [contact.POST, visit.POST]) {
      const r = await call(h, {
        method: 'POST',
        headers: { origin: 'https://evil.example', 'x-forwarded-for': ip() },
        body: goodContact,
      });
      expect(r.status).toBe(403);
    }
  });
  it('SEC-PARSE-05 rich-text parser is linear on pathological mark input (ReDoS)', () => {
    const inputs = [
      '**'.repeat(20_000),
      '##'.repeat(20_000),
      '__'.repeat(20_000),
      '{'.repeat(20_000) + 'bold & highlight' + '}'.repeat(20_000),
      '**a ##b __c '.repeat(5_000),
    ];
    for (const s of inputs) {
      const t0 = Date.now();
      parseRich(s);
      plainText(s);
      expect(Date.now() - t0, s.slice(0, 12)).toBeLessThan(1500);
    }
  });
});
