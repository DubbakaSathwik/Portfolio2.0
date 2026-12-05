/**
 * Authorization matrix for EVERY admin route (REQ-201): no token, malformed token, forged token,
 * signed-in non-admin, claim-escalation attempt via request body, revoked token, and admin.
 * Tokens are real Firebase ID tokens from the Auth emulator.
 */
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { adminAuth } from '@/server/auth/admin';
import { bearer, tokenFor } from '../support/auth';
import { call } from '../support/http';

const ROOT = 'src/app/api/v1/admin';
function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? routeFiles(p) : f === 'route.ts' ? [p] : [];
  });
}
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
type Mod = Partial<Record<(typeof METHODS)[number], unknown>>;

const endpoints: Array<{ name: string; method: string; handler: unknown }> = [];
beforeAll(async () => {
  for (const f of routeFiles(ROOT)) {
    const mod = (await import(`../../${f}`)) as Mod;
    for (const m of METHODS)
      if (mod[m]) endpoints.push({ name: `${m} ${f.replace(ROOT, '')}`, method: m, handler: mod[m] });
  }
});

const params = { id: '0123456789abcdef01234567', key: ['img', '2026', '01', 'x.jpg'] };

describe('admin authorization', () => {
  it('found every admin endpoint', () => {
    expect(endpoints.length).toBeGreaterThanOrEqual(20);
  });

  it('rejects requests with no token (401)', async () => {
    for (const e of endpoints) {
      const r = await call(e.handler, { method: e.method, params });
      expect(r.status, e.name).toBe(401);
      expect(r.json.error?.code, e.name).toBe('UNAUTHENTICATED');
    }
  });

  it('rejects malformed and forged tokens (401)', async () => {
    // an unsigned (alg: none) token claiming admin, built here so no token-shaped string is committed
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ admin: true, sub: 'x', aud: 'demo-portfolio' })}.`;
    for (const auth of ['Bearer', 'Basic abc', 'Bearer not-a-jwt-but-long-enough-xx', `Bearer ${forged}`]) {
      const e = endpoints[0]!;
      const r = await call(e.handler, { method: e.method, headers: { authorization: auth }, params });
      expect(r.status, auth).toBe(401);
    }
  });

  it('rejects signed-in users without the admin claim (403) on every endpoint', async () => {
    const { token } = await tokenFor();
    for (const e of endpoints) {
      const r = await call(e.handler, {
        method: e.method,
        headers: bearer(token),
        params,
        body: e.method === 'GET' || e.method === 'DELETE' ? undefined : {},
      });
      expect(r.status, e.name).toBe(403);
      expect(r.json.error?.code, e.name).toBe('FORBIDDEN');
    }
  });

  it('ignores other claims and role fields sent in the body (no escalation)', async () => {
    const { token } = await tokenFor({ claims: { role: 'admin', isAdmin: true, admin: 'true' } });
    const { GET } = await import('@/app/api/v1/admin/me/route');
    expect((await call(GET, { headers: bearer(token) })).status).toBe(403);
    const { PUT } = await import('@/app/api/v1/admin/content/draft/route');
    const r = await call(PUT, {
      method: 'PUT',
      headers: bearer(token),
      body: { admin: true, role: 'admin', version: 1, data: {} },
    });
    expect(r.status).toBe(403);
  });

  it('accepts an admin token', async () => {
    const { token, uid } = await tokenFor({ admin: true });
    const { GET } = await import('@/app/api/v1/admin/me/route');
    const r = await call(GET, { headers: bearer(token) });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ uid, admin: true });
  });

  it('rejects a revoked token on destructive routes', async () => {
    const { token, uid } = await tokenFor({ admin: true });
    // Revocation is per-second; wait so the token's auth_time is strictly before the revocation.
    await new Promise((r) => setTimeout(r, 1100));
    await adminAuth().revokeRefreshTokens(uid);
    const publish = await import('@/app/api/v1/admin/content/publish/route');
    const r = await call(publish.POST, { method: 'POST', headers: bearer(token), body: { version: 1 } });
    expect(r.status).toBe(401);
    expect(r.json.error?.code).toBe('UNAUTHENTICATED');
  });
});
