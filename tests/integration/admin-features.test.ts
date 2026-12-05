import { rm } from 'node:fs/promises';
import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as media from '@/app/api/v1/admin/media/route';
import * as mediaKey from '@/app/api/v1/admin/media/[...key]/route';
import * as serve from '@/app/media/[...key]/route';
import * as notes from '@/app/api/v1/admin/notes/route';
import * as note from '@/app/api/v1/admin/notes/[id]/route';
import * as ai from '@/app/api/v1/admin/ai/suggest/route';
import * as backups from '@/app/api/v1/admin/backups/route';
import * as backupRun from '@/app/api/v1/admin/backups/run/route';
import * as internal from '@/app/api/v1/internal/backup/route';
import * as adminHealth from '@/app/api/v1/admin/health/route';
import * as links from '@/app/api/v1/admin/links/check/route';
import { resetEnvCache } from '@/server/env';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

let H: Record<string, string>;
let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  await rm('.local-blobs', { recursive: true, force: true });
  H = bearer((await tokenFor({ admin: true })).token);
});
afterEach(() => {
  restore();
  restore = () => {};
  delete process.env.GEMINI_API_KEY;
  delete process.env.CRON_SECRET;
  resetEnvCache();
});

const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
]);
const PDF = new TextEncoder().encode('%PDF-1.5\n%test\n');

describe('media (Netlify Blobs; local folder driver in tests)', () => {
  let key = '';
  it('uploads a PNG, stores metadata and serves it with safe headers', async () => {
    const r = await call(media.POST, {
      method: 'POST',
      headers: { ...H, 'content-type': 'image/png' },
      raw: PNG,
      path: '/api/v1/admin/media?name=../../evil name.png&alt=Screenshot',
    });
    expect(r.status).toBe(201);
    key = String(r.json.key);
    expect(key).toMatch(/^img\/\d{4}\/\d{2}\/[a-f0-9]{24}\.png$/); // server-generated key, user name not used
    expect(r.json.name).toBe('.._.._evil name.png'.replace(/\//g, '_'));
    const s = await call(serve.GET, { params: { key: key.split('/') } });
    expect(s.status).toBe(200);
    expect(s.headers.get('content-type')).toBe('image/png');
    expect(s.headers.get('x-content-type-options')).toBe('nosniff');
    expect(s.headers.get('content-security-policy')).toContain('sandbox');
    expect(s.headers.get('cache-control')).toContain('immutable');
  });
  it('accepts a PDF', async () => {
    const r = await call(media.POST, {
      method: 'POST',
      headers: { ...H, 'content-type': 'application/pdf' },
      raw: PDF,
    });
    expect(r.status).toBe(201);
    expect(String(r.json.key)).toMatch(/^doc\/.+\.pdf$/);
  });
  it('rejects SVG/HTML, mismatched magic bytes, empty and oversized files', async () => {
    const up = (type: string, raw: BodyInit) =>
      call(media.POST, { method: 'POST', headers: { ...H, 'content-type': type }, raw });
    expect((await up('image/svg+xml', '<svg onload=alert(1)>')).status).toBe(415);
    expect((await up('text/html', '<script>')).status).toBe(415);
    expect((await up('image/png', PDF)).status).toBe(415); // PDF bytes labelled as PNG
    expect((await up('image/jpeg', new Uint8Array())).status).toBe(400);
    expect((await up('image/png', new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413);
  });
  it('lists uploads; unknown or traversal keys are 404; delete removes object and metadata', async () => {
    const l = await call(media.GET, { headers: H });
    expect((l.json.items as unknown[]).length).toBe(2);
    for (const k of [['..', '..', 'package.json'], ['img', '2026', '01', 'nope.png'], ['img']])
      expect((await call(serve.GET, { params: { key: k } })).status, k.join('/')).toBe(404);
    expect(
      (await call(mediaKey.DELETE, { method: 'DELETE', headers: H, params: { key: key.split('/') } })).status,
    ).toBe(204);
    expect((await call(serve.GET, { params: { key: key.split('/') } })).status).toBe(404);
    expect(
      (await call(mediaKey.DELETE, { method: 'DELETE', headers: H, params: { key: key.split('/') } })).status,
    ).toBe(404);
  });
});

describe('notes', () => {
  it('creates, updates, lists (pinned first) and deletes notes', async () => {
    const base = {
      type: 'Reminder',
      title: 'Submit sitemap',
      body: 'In Search Console',
      tags: ['SEO'],
      pin: false,
      done: false,
      due: '2026-12-08T18:00:00Z',
    };
    const a = await call(notes.POST, { method: 'POST', headers: H, body: base });
    expect(a.status).toBe(201);
    const b = await call(notes.POST, {
      method: 'POST',
      headers: H,
      body: { ...base, type: 'Note', title: 'Pinned', pin: true, due: null },
    });
    const list = await call(notes.GET, { headers: H });
    expect((list.json.items as Array<{ title: string }>)[0]!.title).toBe('Pinned');
    const u = await call(note.PATCH, {
      method: 'PATCH',
      headers: H,
      params: { id: a.json.id },
      body: { done: true },
    });
    expect(u.json).toMatchObject({ done: true, title: 'Submit sitemap', due: '2026-12-08T18:00:00.000Z' });
    expect(
      (
        await call(note.PATCH, {
          method: 'PATCH',
          headers: H,
          params: { id: a.json.id },
          body: { owner: 'x' },
        })
      ).status,
    ).toBe(400);
    expect(
      (await call(notes.POST, { method: 'POST', headers: H, body: { ...base, type: 'Task' } })).status,
    ).toBe(400);
    expect(
      (await call(note.DELETE, { method: 'DELETE', headers: H, params: { id: b.json.id } })).status,
    ).toBe(204);
    expect(
      (await call(note.DELETE, { method: 'DELETE', headers: H, params: { id: b.json.id } })).status,
    ).toBe(404);
  });
});

describe('AI suggestions (Gemini stubbed at the HTTP boundary)', () => {
  const req = {
    field: 'Card summary',
    section: 'Projects › INTELLI-Query',
    current: 'A BI tool',
    kind: 'rich',
  };
  it('is honest when no key is configured (503 NOT_CONFIGURED)', async () => {
    const r = await call(ai.POST, { method: 'POST', headers: H, body: req });
    expect(r.status).toBe(503);
    expect(r.json.error?.code).toBe('NOT_CONFIGURED');
  });
  it('returns 3 options and sends the key only in a header', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    resetEnvCache();
    const s = stubFetch([
      {
        match: /^https:\/\/generativelanguage\.googleapis\.com\//,
        respond: () =>
          ok({
            candidates: [
              { content: { parts: [{ text: JSON.stringify({ options: ['One', 'Two', 'Three'] }) }] } },
            ],
          }),
      },
    ]);
    restore = s.restore;
    const r = await call(ai.POST, { method: 'POST', headers: H, body: req });
    expect(r.status).toBe(200);
    expect(r.json.options).toEqual(['One', 'Two', 'Three']);
    expect(s.calls[0]!.url).not.toContain('test-gemini-key');
  });
  it('maps provider errors and unreadable answers to safe 502s', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-key';
    resetEnvCache();
    const s = stubFetch([
      {
        match: /^https:\/\/generativelanguage\.googleapis\.com\//,
        respond: () => new Response('quota', { status: 429 }),
      },
    ]);
    restore = s.restore;
    const r = await call(ai.POST, { method: 'POST', headers: H, body: req });
    expect(r.status).toBe(502);
    expect(r.json.error?.message).toMatch(/quota/i);
    s.restore();
    const s2 = stubFetch([
      {
        match: /^https:\/\/generativelanguage\.googleapis\.com\//,
        respond: () => ok({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }),
      },
    ]);
    restore = s2.restore;
    expect((await call(ai.POST, { method: 'POST', headers: H, body: req })).status).toBe(502);
  });
});

describe('backups', () => {
  it('"Back up now" writes a weekly backup that can be listed and downloaded', async () => {
    const r = await call(backupRun.POST, { method: 'POST', headers: H });
    expect(r.status).toBe(201);
    const l = await call(backups.GET, { headers: H });
    const items = l.json.items as string[];
    expect(items.at(-1)).toMatch(/^weekly\/\d{4}-\d{2}-\d{2}\.json$/);
    const d = await call(backups.GET, { headers: H, path: `/api/v1/admin/backups?key=${items.at(-1)}` });
    expect(JSON.parse(d.text)).toMatchObject({ app: 'dubbakasathwik-portfolio-cms', version: 2 });
    expect(
      (await call(backups.GET, { headers: H, path: '/api/v1/admin/backups?key=../../.env' })).status,
    ).toBe(404);
  });
  it('the scheduled endpoint requires CRON_SECRET (constant-time compare)', async () => {
    expect((await call(internal.POST, { method: 'POST' })).status).toBe(401);
    process.env.CRON_SECRET = 'c'.repeat(40);
    expect(
      (await call(internal.POST, { method: 'POST', headers: { authorization: `Bearer ${'d'.repeat(40)}` } }))
        .status,
    ).toBe(401);
    expect(
      (await call(internal.POST, { method: 'POST', headers: { authorization: `Bearer ${'c'.repeat(40)}` } }))
        .status,
    ).toBe(201);
    const acts = await (
      await testDb()
    )
      .collection('activity')
      .find({ action: 'backup.weekly', actor: 'system:weekly-backup' })
      .toArray();
    expect(acts.length).toBe(1);
  });
});

describe('maintenance', () => {
  it('health reports services without exposing secret values', async () => {
    const r = await call(adminHealth.GET, { headers: H });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({
      database: 'up',
      storage: 'ok',
      integrations: { email: false, telegram: false, ai: false, humanCheck: true, storage: 'fs' },
    });
    expect(r.text).not.toMatch(/mongodb:\/\/|1x0000|test-ip-hash/);
  });
  it('link checker refuses private and local addresses without fetching them', async () => {
    const r = await call(links.POST, {
      method: 'POST',
      headers: H,
      body: {
        urls: ['http://127.0.0.1:9099/', 'http://169.254.169.254/latest/meta-data', 'http://localhost/'],
      },
    });
    expect(r.status).toBe(200);
    for (const x of r.json.results as Array<{ ok: boolean; note: string }>) {
      expect(x.ok).toBe(false);
      expect(x.note).toMatch(/not allowed/);
    }
    expect(
      (await call(links.POST, { method: 'POST', headers: H, body: { urls: ['javascript:alert(1)'] } }))
        .status,
    ).toBe(400);
  });
});

describe('architecture rule: only repositories touch MongoDB', () => {
  it('no route, service or page imports the database client or collections directly', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = `${d}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk('src');
    const offenders = files.filter((f) => {
      if (
        f.startsWith('src/server/repositories/') ||
        f.startsWith('src/server/migrations/') ||
        f === 'src/server/db/mongo.ts'
      )
        return false;
      const s = readFileSync(f, 'utf8');
      return (
        /from ['"](mongodb|@\/server\/db\/mongo|\.\.?\/(\.\.\/)*db\/mongo|@\/server\/repositories\/collections|\.\.?\/repositories\/collections)['"]/.test(
          s,
        ) && !/import type/.test(s.match(/.*(mongodb|collections).*/)?.[0] ?? '')
      );
    });
    expect(offenders).toEqual([]);
  });
  it('every admin route is built with adminRoute()', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = `${d}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (e.name === 'route.ts') files.push(p);
      }
    };
    walk('src/app/api/v1/admin');
    for (const f of files) {
      const s = readFileSync(f, 'utf8');
      const handlers = s.match(/export const (GET|POST|PUT|PATCH|DELETE) =/g) ?? [];
      const wrapped = s.match(/export const (GET|POST|PUT|PATCH|DELETE) = adminRoute\b/g) ?? [];
      expect(wrapped.length, f).toBe(handlers.length);
    }
  });
});
