/**
 * "Ask AI" failures say what went wrong (timeout, network code, retired model, refused key),
 * System check → Ask AI sends a real timed request, and the draft never carries old fields.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as ai from '@/app/api/v1/admin/ai/suggest/route';
import * as draft from '@/app/api/v1/admin/content/draft/route';
import * as sc from '@/app/api/v1/admin/system-check/route';
import { resetEnvCache } from '@/server/env';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const GEMINI = /^https:\/\/generativelanguage\.googleapis\.com\//;
const req = { field: 'Bio', section: 'About', current: 'x', kind: 'text' };
let H: Record<string, string>;
let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
afterEach(() => {
  restore();
  restore = () => {};
  delete process.env.GEMINI_API_KEY;
  resetEnvCache();
});
const withGemini = (respond: () => Response | Promise<Response>) => {
  process.env.GEMINI_API_KEY = 'g';
  resetEnvCache();
  const s = stubFetch([{ match: GEMINI, respond }]);
  restore = s.restore;
  return s;
};
const netErr = (code: string) => Object.assign(new TypeError('fetch failed'), { cause: { code } });
const ask = async () => (await call(ai.POST, { method: 'POST', headers: H, body: req })).json.error?.message;

describe('Ask AI failure messages', () => {
  it('a timeout says so', async () => {
    withGemini(() => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    });
    expect(await ask()).toMatch(/Gemini took longer than 25 seconds.*faster model/);
  });
  it('a network failure names its cause and code', async () => {
    withGemini(() => {
      throw netErr('ENOTFOUND');
    });
    expect(await ask()).toMatch(/could not be reached \(ENOTFOUND\): the server name could not be found/);
    restore();
    withGemini(() => {
      throw netErr('ECONNRESET');
    });
    expect(await ask()).toMatch(
      /\(ECONNRESET\): the connection was cut \(often a firewall, VPN, proxy or antivirus\)/,
    );
    restore();
    withGemini(() => {
      throw new TypeError('fetch failed');
    });
    expect(await ask()).toMatch(/\(NETWORK\): a network error/);
  });
  it('a retired model, a refused key and other errors are told apart', async () => {
    withGemini(() => new Response('{}', { status: 404 }));
    expect(await ask()).toMatch(/does not exist any more/);
    restore();
    withGemini(() => new Response('{}', { status: 403 }));
    expect(await ask()).toMatch(/check GEMINI_API_KEY/);
    restore();
    withGemini(() => new Response('{}', { status: 500 }));
    expect(await ask()).toMatch(/returned an error \(500\)/);
  });
});

describe('System check → Ask AI sends a real, timed request', () => {
  const run = async () => {
    const r = await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['gemini'] } });
    return (r.json as unknown as { results: Array<{ status: string; detail: string }> }).results[0]!;
  };
  it('reports how long Gemini took', async () => {
    const s = withGemini((url?: string) =>
      ok(url?.includes(':generateContent') ? { candidates: [{ content: { parts: [{ text: 'OK' }] } }] } : {}),
    );
    const r = await run();
    expect(r.status).toBe('ok');
    expect(r.detail).toMatch(/answered a test request in \d+\.\d s/);
    expect(s.calls.some((c) => c.url.endsWith(':generateContent'))).toBe(true);
  });
  it('explains a blocked connection, a timeout and a used-up quota', async () => {
    withGemini(() => {
      throw netErr('ECONNRESET');
    });
    expect(await run()).toMatchObject({ status: 'fail', detail: expect.stringMatching(/ECONNRESET/) });
    restore();
    withGemini((url?: string) => {
      if (url?.includes(':generateContent'))
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      return ok({});
    });
    expect(await run()).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(/longer than 25 seconds/),
    });
    restore();
    withGemini((url?: string) =>
      url?.includes(':generateContent') ? new Response('{}', { status: 429 }) : ok({}),
    );
    expect(await run()).toMatchObject({ status: 'warn', detail: expect.stringMatching(/quota/) });
    restore();
    withGemini((url?: string) =>
      url?.includes(':generateContent') ? new Response('{}', { status: 400 }) : ok({}),
    );
    expect(await run()).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(/refused a test request \(400\)/),
    });
  });
});

describe('draft read', () => {
  it('drops fields from older versions so the CMS can always save (e.g. settings.alerts)', async () => {
    const d = await testDb();
    await d
      .collection('content')
      .updateOne(
        { _id: 'draft' as never },
        { $set: { 'data.settings.alerts': { master: true } } },
        { bypassDocumentValidation: true },
      );
    const r = await call(draft.GET, { headers: H });
    expect(r.status).toBe(200);
    expect((r.json.data as { settings: Record<string, unknown> }).settings).not.toHaveProperty('alerts');
  });
});
