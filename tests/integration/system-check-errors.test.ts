/** System check: every failure explains itself (new checks, crashed checks, secrets never shown). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as sc from '@/app/api/v1/admin/system-check/route';
import { resetEnvCache } from '@/server/env';
import { bearer, tokenFor } from '../support/auth';
import { call } from '../support/http';
import { resetDatabase } from '../support/db';
import { fakeGoogleKey } from '../support/fake-secrets';

let H: Record<string, string>;
const original = new Map<string, string | undefined>();
const setEnv = (k: string, v: string) => {
  if (!original.has(k)) original.set(k, process.env[k]);
  process.env[k] = v;
  resetEnvCache();
};
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
afterEach(() => {
  for (const [k, v] of original) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  original.clear();
  resetEnvCache();
});

type R = { id: string; status: string; detail: string; fix: string[] };
const run = async (...checks: string[]) =>
  (await call(sc.POST, { method: 'POST', headers: H, body: { checks } })).json as unknown as { results: R[] };
const one = async (id: string) => (await run(id)).results[0]!;

describe('new system checks', () => {
  it('env-hygiene names a quoted key and a spaced model without printing the values', async () => {
    const bad = fakeGoogleKey('S');
    setEnv('GEMINI_API_KEY', `"${bad}"`);
    setEnv('GROQ_MODEL', ' padded-test-model ');
    const r = await one('env-hygiene');
    expect(r.status).toBe('fail');
    expect(r.detail).toMatch(/GEMINI_API_KEY is wrapped in quotes/);
    expect(r.detail).toMatch(/GROQ_MODEL has a space/);
    expect(JSON.stringify(r)).not.toContain(bad);
  });
  it('env-hygiene is quiet when values are clean', async () => {
    expect((await one('env-hygiene')).status).toBe('ok');
  });
  it('runtime says which deploy this is and warns on a preview', async () => {
    setEnv('CONTEXT', 'deploy-preview');
    const p = await one('runtime');
    expect(p.status).toBe('warn');
    expect(p.detail).toMatch(/kind: deploy-preview/);
    expect(p.fix.join(' ')).toMatch(/new deploy/);
    delete process.env.CONTEXT; // restored to unset by afterEach too
    expect((await one('runtime')).detail).toMatch(/Node v\d+/);
  });
  it('runtime recognises a preview from the address (Netlify reports no context to the code)', async () => {
    const r = await call(sc.POST, {
      method: 'POST',
      headers: { ...H, 'x-forwarded-host': 'deploy-preview-29--example.netlify.app' },
      body: { checks: ['runtime'] },
    });
    const res = (r.json as unknown as { results: R[] }).results[0]!;
    expect(res.status).toBe('warn');
    expect(res.detail).toMatch(/address: deploy-preview-29--example\.netlify\.app · kind: deploy-preview/);
    expect(res.fix.join(' ')).toMatch(/does not run database migrations/);
  });
  it('modules and db-write pass on a healthy host', async () => {
    expect(await one('modules')).toMatchObject({ status: 'ok' });
    expect(await one('db-write')).toMatchObject({
      status: 'ok',
      detail: expect.stringMatching(/write succeeded/),
    });
  });
});

describe('a check that crashes shows the real error, redacted', () => {
  it('reports the error name/code and hides secret values the message contains', async () => {
    // The Blobs driver needs Netlify's environment: off Netlify, the backups check throws.
    setEnv('STORAGE_DRIVER', 'blobs');
    setEnv('CRON_SECRET', 'x'.repeat(40));
    const r = await one('backups');
    expect(r.status).toBe('fail');
    expect(r.detail).toMatch(/^The check crashed: /);
    expect(r.detail.length).toBeGreaterThan(30);
    expect(r.detail).not.toContain('x'.repeat(40));
    expect(r.fix.join(' ')).toMatch(/Copy report/);
  });
});

describe('a broken server setting is named, not hidden', () => {
  it('answers 503 with the variable name (never its value) instead of "Something went wrong"', async () => {
    setEnv('IP_HASH_SECRET', 'too-short-secret');
    const r = await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['runtime'] } });
    expect(r.status).toBe(503);
    expect(r.json.error?.code).toBe('NOT_CONFIGURED');
    expect(r.json.error?.message).toMatch(/IP_HASH_SECRET/);
    expect(r.text).not.toContain('too-short-secret');
  });
  it('a malformed optional model name falls back to its default instead of breaking the site', async () => {
    setEnv('GROQ_MODEL', 'bad model name!');
    const r = await one('env-hygiene');
    expect(r.detail).toMatch(/GROQ_MODEL/);
    const { env } = await import('@/server/env');
    expect(env().GROQ_MODEL).toBe('llama-3.3-70b-versatile');
  });
});
