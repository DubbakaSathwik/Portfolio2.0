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
import { fakeAuthKey } from '../support/fake-secrets';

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
    expect(await ask()).toMatch(/Gemini took longer than 2\d seconds.*System check/);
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
    expect(await ask()).toMatch(/model "[^"]+" does not exist/);
    restore();
    withGemini(() => new Response('{}', { status: 403 }));
    expect(await ask()).toMatch(/Gemini refused the API key/);
    restore();
    withGemini(() => new Response('{}', { status: 500 }));
    expect(await ask()).toMatch(/Gemini answered 500/);
  });
});

describe('System check → AI providers send a real, timed request', () => {
  const run = async () => {
    const r = await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['gemini'] } });
    return (r.json as unknown as { results: Array<{ status: string; detail: string }> }).results[0]!;
  };
  it('reports how long Gemini took', async () => {
    const s = withGemini((url?: string) =>
      ok(url?.includes('/chat/completions') ? { choices: [{ message: { content: 'OK' } }] } : {}),
    );
    const r = await run();
    expect(r.status).toBe('ok');
    expect(r.detail).toMatch(/answered a test request in \d+\.\d s/);
    expect(s.calls.some((c) => c.url.endsWith('/chat/completions'))).toBe(true);
  });
  it("says why a provider refused (Google answers 400 'API key not valid') without echoing the key", async () => {
    process.env.GEMINI_API_KEY = ['AI', 'zaSy-', 'SECRET-KEY-VALUE-', '1234567890'].join('');
    resetEnvCache();
    const bad = () =>
      new Response(
        JSON.stringify([
          { error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } },
        ]),
        { status: 400, headers: { 'content-type': 'application/json' } },
      );
    restore = stubFetch([{ match: GEMINI, respond: bad }]).restore;
    const r = await run();
    expect(r.status).toBe('fail');
    expect(r.detail).toMatch(/API key not valid/);
    expect(JSON.stringify(r)).toMatch(/GEMINI_API_KEY/); // the fix steps name the variable to change
    expect(JSON.stringify(r)).not.toContain('SECRET-KEY-VALUE');
  });
  it('Gemini: shows which header style the key works with (newer AQ. keys vs Bearer)', async () => {
    process.env.GEMINI_API_KEY = fakeAuthKey();
    resetEnvCache();
    // the key check answers 400 to Bearer but 200 to x-goog-api-key, as reported for AQ. keys
    restore = stubFetch([
      {
        match: GEMINI,
        respond: (_url, init) => {
          const h = (init?.headers ?? {}) as Record<string, string>;
          return h['x-goog-api-key']
            ? ok({ data: [] })
            : new Response(
                JSON.stringify([{ error: { status: 'INVALID_ARGUMENT', message: 'API key not valid.' } }]),
                {
                  status: 400,
                },
              );
        },
      },
    ]).restore;
    const r = await run();
    expect(r.status).toBe('fail');
    expect(r.detail).toMatch(/Authorization: Bearer → HTTP 400/);
    expect(r.detail).toMatch(/x-goog-api-key → HTTP 200/);
    expect(JSON.stringify(r)).not.toContain(fakeAuthKey());
  });
  it('explains a blocked connection, a timeout and a used-up quota', async () => {
    withGemini(() => {
      throw netErr('ECONNRESET');
    });
    expect(await run()).toMatchObject({ status: 'fail', detail: expect.stringMatching(/ECONNRESET/) });
    restore();
    withGemini((url?: string) => {
      if (url?.includes('/chat/completions'))
        throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      return ok({});
    });
    expect(await run()).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(
        /longer than 14 seconds.*key check \(list models\) answered HTTP 200 in \d+ ms, so the connection and the key work/,
      ),
    });
    restore();
    withGemini((url?: string) =>
      url?.includes('/chat/completions') ? new Response('{}', { status: 429 }) : ok({}),
    );
    expect(await run()).toMatchObject({ status: 'warn', detail: expect.stringMatching(/quota/) });
    restore();
    withGemini((url?: string) =>
      url?.includes('/chat/completions') ? new Response('{}', { status: 400 }) : ok({}),
    );
    expect(await run()).toMatchObject({
      status: 'fail',
      detail: expect.stringMatching(/refused the request \(400\)/),
    });
  });
});

describe('draft read: share settings', () => {
  it('a draft saved before the Share button existed is returned with the share settings filled in', async () => {
    const d = await testDb();
    await d
      .collection('content')
      .updateOne(
        { _id: 'draft' as never },
        { $unset: { 'data.seo.share': '' } },
        { bypassDocumentValidation: true },
      );
    const r = await call(draft.GET, { headers: H });
    expect(r.status).toBe(200);
    const seo = (r.json.data as { seo: { share: { on: boolean; message: string } } }).seo;
    expect(seo.share.on).toBe(true);
    expect(seo.share.message).toContain('{url}');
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
