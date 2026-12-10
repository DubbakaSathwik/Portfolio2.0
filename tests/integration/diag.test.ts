/** System check → Diagnostics: owner-only module load check. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as diag from '@/app/api/v1/admin/diag/route';
import { bearer, tokenFor } from '../support/auth';
import { call } from '../support/http';
import { resetDatabase } from '../support/db';

beforeAll(resetDatabase);

describe('GET /api/v1/admin/diag', () => {
  it('is refused without the admin claim', async () => {
    expect((await call(diag.GET)).status).toBe(401);
    expect((await call(diag.GET, { headers: bearer((await tokenFor()).token) })).status).toBe(403);
  });
  it('lists every Firebase Admin entry point as loaded, without secrets', async () => {
    const r = await call(diag.GET, { headers: bearer((await tokenFor({ admin: true })).token) });
    expect(r.status).toBe(200);
    const body = r.json as unknown as { node: string; results: Array<{ module: string; ok: boolean }> };
    expect(body.results.map((p) => p.module)).toEqual(
      expect.arrayContaining(['firebase-admin/auth', 'firebase-admin/app-check']),
    );
    expect(body.results.every((p) => p.ok)).toBe(true);
    expect(r.text).not.toMatch(/private_key|MONGODB_URI|IP_HASH_SECRET/);
  });
});
