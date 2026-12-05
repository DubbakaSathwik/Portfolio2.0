import { describe, expect, it } from 'vitest';
import { runMigrations, MIGRATIONS } from '@/server/migrations';
import { INDEXES, VALIDATORS } from '@/server/migrations/validators';
import { siteContentSchema } from '@/lib/content/schema';
import { testDb } from '../support/db';

describe('migrations', () => {
  it('applied every migration once and records them', async () => {
    const d = await testDb();
    const rows = await d.collection('_migrations').find({}).toArray();
    expect(rows.map((r) => r._id).sort()).toEqual(MIGRATIONS.map((m) => m.id));
  });

  it('is idempotent: a second run applies nothing and changes no content', async () => {
    const d = await testDb();
    const before = await d.collection('content').find({}).toArray();
    const r = await runMigrations(d);
    expect(r.applied).toEqual([]);
    // Force re-execution of every migration body as well (simulates a lost tracking record).
    for (const m of MIGRATIONS) await m.up(d);
    const after = await d.collection('content').find({}).toArray();
    expect(after).toEqual(before);
  });

  it('creates every collection with a strict validator', async () => {
    const d = await testDb();
    const infos = await d.listCollections().toArray();
    for (const name of Object.keys(VALIDATORS)) {
      const info = infos.find((i) => i.name === name) as { options?: Record<string, unknown> } | undefined;
      expect(info, name).toBeDefined();
      expect(info!.options?.validationLevel).toBe('strict');
      expect(info!.options?.validator).toHaveProperty('$jsonSchema');
    }
  });

  it('creates the declared indexes (unique and TTL included)', async () => {
    const d = await testDb();
    for (const [name, specs] of Object.entries(INDEXES)) {
      const idx = await d.collection(name).indexes();
      for (const s of specs) {
        const found = idx.find((i) => i.name === s.name);
        expect(found, `${name}.${s.name}`).toBeDefined();
        if (s.unique) expect(found!.unique).toBe(true);
        if (s.expireAfterSeconds !== undefined) expect(found!.expireAfterSeconds).toBe(s.expireAfterSeconds);
      }
    }
  });

  it('seeds a valid draft and published document', async () => {
    const d = await testDb();
    for (const id of ['draft', 'published']) {
      const doc = await d
        .collection<{ _id: string; data: unknown; version: number }>('content')
        .findOne({ _id: id });
      expect(doc?.version).toBe(1);
      expect(siteContentSchema.safeParse(doc?.data).success).toBe(true);
    }
  });

  it('database validators reject malformed documents', async () => {
    const d = await testDb();
    await expect(d.collection('messages').insertOne({ name: 'x' })).rejects.toThrow(/validation/i);
    await expect(
      d
        .collection<Record<string, unknown> & { _id: string }>('content')
        .insertOne({ _id: 'other', version: 1, data: {}, updatedAt: new Date(), updatedBy: 'x' }),
    ).rejects.toThrow(/validation/i);
    await expect(
      d.collection('notes').insertOne({
        type: 'Note',
        title: 't',
        body: 'b',
        tags: [],
        pin: false,
        due: null,
        done: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        extra: 'not allowed',
      }),
    ).rejects.toThrow(/validation/i);
  });
});

describe('0003 design fields', () => {
  it('upgrades an old-shape restore point and restores still validate', async () => {
    const { MIGRATIONS: M } = await import('@/server/migrations');
    const d = await testDb();
    const cur = (await d
      .collection<{ _id: string; data: Record<string, unknown> }>('content')
      .findOne({ _id: 'draft' }))!.data;
    // Simulate a restore point written before 0003: no kickers, contact.socials instead of links.
    const old = structuredClone(cur) as { sections: Record<string, { fields: Record<string, unknown> }> };
    delete old.sections.projects!.fields.kicker;
    delete old.sections.contact!.fields.links;
    old.sections.contact!.fields.socials = ['GitHub'];
    const ins = await d
      .collection('snapshots')
      .insertOne({ reason: 'old', data: old, createdAt: new Date(), createdBy: 'test' });
    await M.find((m) => m.id.startsWith('0003'))!.up(d);
    const up = (await d
      .collection<{ data: { sections: Record<string, { fields: Record<string, unknown> }> } }>('snapshots')
      .findOne({ _id: ins.insertedId }))!.data;
    expect(up.sections.projects!.fields.kicker).toBe('Engineering showcase');
    expect(up.sections.contact!.fields.socials).toBeUndefined();
    expect((up.sections.contact!.fields.links as unknown[]).length).toBe(6);
    expect(siteContentSchema.safeParse(up).success).toBe(true);
  });
  it('accepts an optional phone on messages', async () => {
    const d = await testDb();
    const base = {
      name: 'A',
      email: 'a@b.c',
      reason: 'AI tool',
      body: 'x',
      source: 'form',
      status: 'New',
      delivery: { email: 'skipped', telegram: 'skipped' },
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await expect(d.collection('messages').insertOne({ ...base, phone: '+91 98765' })).resolves.toBeTruthy();
    await expect(d.collection('messages').insertOne({ ...base, phone: 42 })).rejects.toThrow(/validation/i);
  });
});
