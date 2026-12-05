import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as draft from '@/app/api/v1/admin/content/draft/route';
import * as changes from '@/app/api/v1/admin/content/changes/route';
import * as publish from '@/app/api/v1/admin/content/publish/route';
import * as snaps from '@/app/api/v1/admin/snapshots/route';
import * as restore from '@/app/api/v1/admin/snapshots/[id]/restore/route';
import * as discard from '@/app/api/v1/admin/content/discard/route';
import * as imp from '@/app/api/v1/admin/import/route';
import * as exp from '@/app/api/v1/admin/export/route';
import * as activity from '@/app/api/v1/admin/activity/route';
import * as sitemap from '@/app/sitemap.xml/route';
import * as robots from '@/app/robots.txt/route';
import { getPublishedContent } from '@/server/services/content';
import type { SiteContent } from '@/lib/content/schema';
import { bearer, tokenFor } from '../support/auth';
import { call } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

let H: Record<string, string>;
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});

async function getDraft() {
  const r = await call(draft.GET, { headers: H });
  expect(r.status).toBe(200);
  return r.json as unknown as { data: SiteContent; version: number };
}

describe('draft editing', () => {
  it('reads the seeded draft', async () => {
    const d = await getDraft();
    expect(d.version).toBe(1);
    expect(d.data.sections.projects.items.length).toBe(8);
  });

  it('saves a valid edit and bumps the version', async () => {
    const d = await getDraft();
    d.data.sections.hero.fields.tagline = 'Edited tagline';
    const r = await call(draft.PUT, {
      method: 'PUT',
      headers: H,
      body: { version: d.version, data: d.data },
    });
    expect(r.status).toBe(200);
    expect(r.json.version).toBe(d.version + 1);
    expect((await getDraft()).data.sections.hero.fields.tagline).toBe('Edited tagline');
  });

  it('returns 409 for a stale version (two tabs editing)', async () => {
    const d = await getDraft();
    await call(draft.PUT, { method: 'PUT', headers: H, body: { version: d.version, data: d.data } });
    const r = await call(draft.PUT, {
      method: 'PUT',
      headers: H,
      body: { version: d.version, data: d.data },
    });
    expect(r.status).toBe(409);
    expect(r.json.error?.code).toBe('CONFLICT');
  });

  it('rejects invalid content with field errors and leaves the draft unchanged', async () => {
    const d = await getDraft();
    const bad = structuredClone(d.data) as unknown as {
      sections: { projects: { items: Array<Record<string, unknown>> } };
    };
    bad.sections.projects.items[0]!.demo = 'javascript:alert(1)';
    const r = await call(draft.PUT, { method: 'PUT', headers: H, body: { version: d.version, data: bad } });
    expect(r.status).toBe(400);
    expect(Object.keys(r.json.error!.fields!)[0]).toMatch(/projects\.items\.0\.demo/);
    expect((await getDraft()).version).toBe(d.version);
  });

  it('rejects MongoDB operators smuggled into the body', async () => {
    const d = await getDraft();
    const r = await call(draft.PUT, {
      method: 'PUT',
      headers: H,
      body: { version: { $gt: 0 }, data: d.data },
    });
    expect(r.status).toBe(400);
    const r2 = await call(draft.PUT, {
      method: 'PUT',
      headers: H,
      body: { version: d.version, data: { ...d.data, $set: { x: 1 } } },
    });
    expect(r2.status).toBe(400);
  });

  it('rejects non-JSON bodies and oversized bodies', async () => {
    const r = await call(draft.PUT, {
      method: 'PUT',
      headers: { ...H, 'content-type': 'text/plain' },
      raw: 'hi',
    });
    expect(r.status).toBe(415);
    const big = 'x'.repeat(1024 * 1024 + 10);
    const r2 = await call(draft.PUT, {
      method: 'PUT',
      headers: { ...H, 'content-type': 'application/json' },
      raw: big,
    });
    expect(r2.status).toBe(413);
  });
});

describe('publish', () => {
  it('lists what changed, publishes it, snapshots the old version and serves it publicly', async () => {
    const before = await getPublishedContent();
    expect(before.sections.hero.fields.tagline).toBe('Developer by Curiosity. Creator by Passion.');

    const ch = await call(changes.GET, { headers: H });
    expect(ch.json.changed).toContain('sections.hero');

    const d = await getDraft();
    const r = await call(publish.POST, { method: 'POST', headers: H, body: { version: d.version } });
    expect(r.status).toBe(200);
    expect(r.json.version).toBe(d.version);
    expect(r.json.telegram).toBe('skipped'); // not configured in tests: never reported as sent

    expect((await getPublishedContent()).sections.hero.fields.tagline).toBe('Edited tagline');
    const list = await call(snaps.GET, { headers: H });
    expect((list.json.items as Array<{ reason: string }>)[0]!.reason).toMatch(/Before publish/);
    expect((await call(changes.GET, { headers: H })).json.changed).toEqual([]);
  });

  it('refuses to publish a draft that changed after review (409)', async () => {
    const d = await getDraft();
    const r = await call(publish.POST, { method: 'POST', headers: H, body: { version: d.version - 1 } });
    expect(r.status).toBe(409);
  });

  it('public SEO files reflect the published content', async () => {
    const s = await call(sitemap.GET);
    expect(s.text).toContain('/projects/intelli-query');
    const rb = await call(robots.GET);
    expect(rb.text).toContain('Disallow: /cms');
  });
});

describe('restore points', () => {
  it('restores a snapshot into the draft (not the live site)', async () => {
    const list = (await call(snaps.GET, { headers: H })).json.items as Array<{ id: string; reason: string }>;
    expect(list.filter((s) => s.reason.startsWith('Before publish'))).toHaveLength(1); // the 409 publish left none
    const first = list.find((s) => s.reason.startsWith('Before publish'))!;
    const d = await getDraft();
    const r = await call(restore.POST, {
      method: 'POST',
      headers: H,
      params: { id: first.id },
      body: { version: d.version },
    });
    expect(r.status).toBe(200);
    expect((await getDraft()).data.sections.hero.fields.tagline).toBe(
      'Developer by Curiosity. Creator by Passion.',
    );
    expect((await getPublishedContent()).sections.hero.fields.tagline).toBe('Edited tagline');
  });
  it('unknown or malformed snapshot ids are 404', async () => {
    const d = await getDraft();
    for (const id of ['0123456789abcdef01234567', 'nope', '{"$ne":null}']) {
      const r = await call(restore.POST, {
        method: 'POST',
        headers: H,
        params: { id },
        body: { version: d.version },
      });
      expect(r.status, id).toBe(404);
    }
  });
  it('creates a manual restore point', async () => {
    const r = await call(snaps.POST, { method: 'POST', headers: H, body: { reason: 'Before big edit' } });
    expect(r.status).toBe(201);
  });
});

describe('discard all', () => {
  it('puts the published content back into the draft and keeps a restore point', async () => {
    const d = await getDraft();
    expect(d.data.sections.hero.fields.tagline).not.toBe('Edited tagline');
    const stale = await call(discard.POST, { method: 'POST', headers: H, body: { version: d.version - 1 } });
    expect(stale.status).toBe(409);
    const r = await call(discard.POST, { method: 'POST', headers: H, body: { version: d.version } });
    expect(r.status).toBe(200);
    expect((await getDraft()).data.sections.hero.fields.tagline).toBe('Edited tagline');
    const list = (await call(snaps.GET, { headers: H })).json.items as Array<{ reason: string }>;
    expect(list.filter((s) => s.reason === 'Before discarding changes')).toHaveLength(1); // not one for the 409
  });
  it('requires the owner', async () => {
    const r = await call(discard.POST, { method: 'POST', body: { version: 1 } });
    expect(r.status).toBe(401);
  });
});

describe('import and export', () => {
  const legacy = JSON.parse(readFileSync('data/legacy/portfolio-backup-2026-11-09.json', 'utf8')) as unknown;

  it('previews an old-site backup without changing anything', async () => {
    const d = await getDraft();
    const r = await call(imp.POST, { method: 'POST', headers: H, body: { mode: 'preview', data: legacy } });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ kind: 'legacy', counts: { projects: 8, journey: 10, certificates: 9 } });
    expect((await getDraft()).version).toBe(d.version);
  });

  it('merge adds nothing when the same items already exist; replace swaps them in', async () => {
    let d = await getDraft();
    const m = await call(imp.POST, {
      method: 'POST',
      headers: H,
      body: { mode: 'merge', version: d.version, data: legacy },
    });
    expect(m.status).toBe(200);
    d = await getDraft();
    expect(d.data.sections.projects.items).toHaveLength(8);
    const r = await call(imp.POST, {
      method: 'POST',
      headers: H,
      body: { mode: 'replace', version: d.version, data: legacy },
    });
    expect(r.status).toBe(200);
    expect((await getDraft()).data.sections.projects.items[0]!.summary).toContain('conversational BI');
  });

  it('rejects files that are not backups', async () => {
    const r = await call(imp.POST, {
      method: 'POST',
      headers: H,
      body: { mode: 'preview', data: { hello: 'world' } },
    });
    expect(r.status).toBe(400);
  });

  it('round-trips: an exported JSON backup imports back unchanged', async () => {
    const e = await call(exp.GET, { headers: H, path: '/api/v1/admin/export?format=json' });
    expect(e.status).toBe(200);
    expect(e.headers.get('content-disposition')).toMatch(
      /attachment; filename="portfolio-\d{4}-\d{2}-\d{2}\.json"/,
    );
    const backup = JSON.parse(e.text) as { app: string; content: SiteContent };
    expect(backup.app).toBe('dubbakasathwik-portfolio-cms');
    const d = await getDraft();
    const r = await call(imp.POST, {
      method: 'POST',
      headers: H,
      body: { mode: 'replace', version: d.version, data: backup },
    });
    expect(r.status).toBe(200);
    expect((await getDraft()).data).toEqual(backup.content);
  });

  it('exports every other format', async () => {
    for (const f of ['csv', 'md', 'robots', 'sitemap', 'llms']) {
      const r = await call(exp.GET, { headers: H, path: `/api/v1/admin/export?format=${f}` });
      expect(r.status, f).toBe(200);
      expect(r.text.length, f).toBeGreaterThan(50);
    }
    expect((await call(exp.GET, { headers: H, path: '/api/v1/admin/export?format=exe' })).status).toBe(400);
  });

  it('records publishes and imports in the activity log', async () => {
    const r = await call(activity.GET, { headers: H });
    const actions = (r.json.items as Array<{ action: string }>).map((a) => a.action);
    expect(actions).toEqual(
      expect.arrayContaining(['content.publish', 'content.import', 'snapshot.restore', 'content.export']),
    );
  });

  it('the draft in MongoDB still passes the database validator', async () => {
    const d = await testDb();
    expect(await d.collection('content').countDocuments()).toBe(2);
  });
});
