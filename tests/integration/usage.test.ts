/** System check → Usage: counters for metered services and the usage report. */
import { rm } from 'node:fs/promises';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as usageRoute from '@/app/api/v1/admin/usage/route';
import * as visit from '@/app/api/v1/analytics/visit/route';
import * as ai from '@/app/api/v1/admin/ai/suggest/route';
import { resetEnvCache } from '@/server/env';
import { usage, usageMonth } from '@/server/repositories/usage';
import { weeklyBackup } from '@/server/services/backup';
import { sendEmailDetailed, sendTelegramHtml } from '@/server/services/notify';
import { ATLAS_FREE_BYTES } from '@/server/services/usage';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

let H: Record<string, string>;
let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  await rm('.local-blobs/backups', { recursive: true, force: true });
  H = bearer((await tokenFor({ admin: true })).token);
});
afterEach(() => {
  restore();
  restore = () => {};
  for (const k of [
    'RESEND_API_KEY',
    'MAIL_FROM',
    'MAIL_TO',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'GEMINI_API_KEY',
  ])
    delete process.env[k];
  resetEnvCache();
});

describe('usage counters', () => {
  it('count only what the provider accepted', async () => {
    Object.assign(process.env, {
      RESEND_API_KEY: 're_x',
      MAIL_FROM: 'Site <hi@example.com>',
      MAIL_TO: 'owner@example.com',
      TELEGRAM_BOT_TOKEN: '1:a',
      TELEGRAM_CHAT_ID: '1',
      GEMINI_API_KEY: 'g',
    });
    resetEnvCache();
    let tgOk = true;
    const s = stubFetch([
      { match: /^https:\/\/api\.resend\.com\//, respond: () => ok({ id: 'e1' }) },
      {
        match: /^https:\/\/api\.telegram\.org\//,
        respond: () => (tgOk ? ok({ ok: true }) : new Response('{}', { status: 500 })),
      },
      {
        match: /^https:\/\/generativelanguage\.googleapis\.com\//,
        respond: () =>
          ok({
            choices: [{ message: { content: JSON.stringify({ options: ['a', 'b', 'c'] }) } }],
          }),
      },
    ]);
    restore = s.restore;
    expect((await sendEmailDetailed({ subject: 's', text: 't' })).state).toBe('sent');
    expect((await sendTelegramHtml('<b>x</b>')).state).toBe('sent');
    tgOk = false;
    expect((await sendTelegramHtml('<b>y</b>')).state).toBe('failed'); // not counted
    const r = await call(ai.POST, {
      method: 'POST',
      headers: H,
      body: { field: 'Summary', section: 'Projects', current: 'x', kind: 'text' },
    });
    expect(r.status).toBe(200);
    expect(
      (
        await call(visit.POST, {
          method: 'POST',
          headers: { origin: 'http://localhost:3000', 'user-agent': 'Mozilla/5.0 Chrome/131.0' },
          body: { visitorId: 'v-usage0000000001', sessionId: 's-usage001', event: 'view', path: '/' },
        })
      ).status,
    ).toBe(204);
    await usage.bump('push', 0); // nothing delivered: no change
    const [m] = await usage.months(1);
    expect(m).toEqual({ month: usageMonth(), email: 1, telegram: 1, push: 0, ai: 1, beacon: 1, siteai: 0 });
  });

  it('the month is India time', () => {
    expect(usageMonth(new Date('2026-12-31T18:31:00Z'))).toBe('2027-01');
    expect(usageMonth(new Date('2026-12-31T18:29:00Z'))).toBe('2026-12');
  });
});

describe('usage report (System check → Usage)', () => {
  it('reports database size, files and this month', async () => {
    const d = await testDb();
    await d.collection('media').insertOne({
      _id: 'img/2026/12/usage.webp' as never,
      mime: 'image/webp',
      size: 2048,
      name: 'usage.webp',
      alt: '',
      createdAt: new Date(),
      createdBy: 'test',
    });
    await d.collection('usage').insertOne({ _id: '2026-01' as never, updatedAt: new Date(), telegram: 7 });
    await weeklyBackup({ system: 'test' } as never, false);

    const r = await call(usageRoute.GET, { headers: H });
    expect(r.status).toBe(200);
    const u = r.json as unknown as {
      database: {
        usedBytes: number;
        limitBytes: number;
        collections: Array<{ name: string; count: number }>;
      };
      files: { media: { files: number; bytes: number }; backups: { files: number; newestBytes: number } };
      month: { month: string; email: number; beacon: number; pageViews: number; emailLimit: number };
      history: Array<{ month: string; telegram: number; email: number }>;
    };
    expect(u.database.limitBytes).toBe(ATLAS_FREE_BYTES);
    expect(u.database.usedBytes).toBeGreaterThan(0);
    const names = u.database.collections.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(['content', 'visitors', 'usage']));
    expect(u.database.collections.find((c) => c.name === 'content')?.count).toBe(2);
    expect(u.files.media).toEqual({ files: 1, bytes: 2048 });
    expect(u.files.backups.files).toBe(1);
    expect(u.files.backups.newestBytes).toBeGreaterThan(1000);
    expect(u.month).toMatchObject({
      month: usageMonth(),
      email: 1,
      beacon: 1,
      pageViews: 1,
      emailLimit: 3000,
    });
    expect(u.history.at(-1)).toEqual({
      month: '2026-01',
      telegram: 7,
      email: 0,
      push: 0,
      ai: 0,
      beacon: 0,
      siteai: 0,
    });
    const user = bearer((await tokenFor()).token);
    expect((await call(usageRoute.GET, { headers: user })).status).toBe(403);
  });
});
