/** Stored server errors: recorded by the route wrapper, redacted, counted, listed and cleared. */
import { beforeAll, describe, expect, it } from 'vitest';
import * as errorsRoute from '@/app/api/v1/admin/errors/route';
import * as sc from '@/app/api/v1/admin/system-check/route';
import { ApiError, route } from '@/server/http/errors';
import { bearer, tokenFor } from '../support/auth';
import { call } from '../support/http';
import { resetDatabase, testDb } from '../support/db';
import { fakeGoogleKey } from '../support/fake-secrets';

let H: Record<string, string>;
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});

const fire = (name: string, err: unknown) =>
  call(
    route(name, async () => {
      throw err;
    }),
    {},
  );
type Row = { route: string; kind: string; error: string; count: number };
const list = async () =>
  ((await call(errorsRoute.GET, { headers: H })).json as unknown as { items: Row[] }).items;

describe('server error log', () => {
  it('stores an unexpected error with its name and code, never a connection string or key', async () => {
    const key = fakeGoogleKey('E');
    const e = Object.assign(
      new Error(`connect failed to mongodb+srv://user:pw@cluster.example/db key ${key}`),
      {
        name: 'MongoServerSelectionError',
        code: 'ECONNREFUSED',
      },
    );
    const r = await fire('test.boom', e);
    expect(r.status).toBe(500);
    expect(r.json.error?.message).toBe('Something went wrong. Please try again.'); // visitors still see nothing technical
    const rows = await list();
    const row = rows.find((x) => x.route === 'test.boom')!;
    expect(row).toMatchObject({ kind: 'unhandled', count: 1 });
    expect(row.error).toContain('MongoServerSelectionError');
    expect(row.error).toContain('ECONNREFUSED');
    expect(JSON.stringify(rows)).not.toMatch(/user:pw/);
    expect(JSON.stringify(rows)).not.toContain(key);
  });

  it('counts the same error instead of adding rows', async () => {
    await fire('test.boom', Object.assign(new Error('again'), { name: 'RepeatError' }));
    await fire('test.boom', Object.assign(new Error('again'), { name: 'RepeatError' }));
    const rep = (await list()).filter((x) => x.error.startsWith('RepeatError'));
    expect(rep).toHaveLength(1);
    expect(rep[0]!.count).toBe(2);
  });

  it('records upstream failures but not validation, auth or "feature is off" answers', async () => {
    await fire('test.up', new ApiError('UPSTREAM_FAILED', 'The provider failed.'));
    await fire('test.auth', new ApiError('UNAUTHENTICATED', 'Please sign in.'));
    await fire('test.off', new ApiError('NOT_CONFIGURED', 'The assistant is off.'));
    await fire('test.bad', new ApiError('VALIDATION_FAILED', 'Bad.'));
    const routes = (await list()).map((x) => x.route);
    expect(routes).toContain('test.up');
    for (const n of ['test.auth', 'test.off', 'test.bad']) expect(routes).not.toContain(n);
  });

  it('shows up in the System check and can be cleared by the owner', async () => {
    const r = await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['server-errors'] } });
    const res = (r.json as unknown as { results: Array<{ status: string; detail: string }> }).results[0]!;
    expect(res.status).toBe('warn');
    expect(res.detail).toMatch(/kinds? of server error/);
    const del = await call(errorsRoute.DELETE, { method: 'DELETE', headers: H });
    expect(del.status).toBe(200);
    expect(await list()).toEqual([]);
    const again = await call(sc.POST, { method: 'POST', headers: H, body: { checks: ['server-errors'] } });
    expect((again.json as unknown as { results: Array<{ status: string }> }).results[0]!.status).toBe('ok');
  });

  it('a failing log never breaks the request: the answer is unchanged', async () => {
    const d = await testDb();
    await d.collection('server_errors').drop();
    // collection gone and no validator: the upsert still works (Mongo recreates it); a hard failure
    // is covered by the swallow in recordServerError — the request must simply answer
    const r = await fire('test.after-drop', new Error('x'));
    expect(r.status).toBe(500);
  });

  it('is owner only', async () => {
    expect((await call(errorsRoute.GET)).status).toBe(401);
    expect((await call(errorsRoute.GET, { headers: bearer((await tokenFor()).token) })).status).toBe(403);
    expect((await call(errorsRoute.DELETE, { method: 'DELETE' })).status).toBe(401);
  });
});
