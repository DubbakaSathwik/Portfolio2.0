/**
 * Versioned, ordered, idempotent migrations. Applied ids are recorded in `_migrations`;
 * every migration is also written so that running it again changes nothing.
 * Run with `npm run migrate` (DATABASE.md). Never drops collections or deletes data.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Db } from 'mongodb';
import { siteContentSchema } from '@/lib/content/schema';
import { upgradeContent } from '@/lib/content/upgrade';
import { DEFAULT_ALERT_SETTINGS, type AlertSettings } from '@/lib/alerts';
import { INDEXES, INDEXES_0004, INDEXES_0007, VALIDATORS } from './validators';

export type Migration = { id: string; description: string; up: (db: Db) => Promise<string> };

async function ensureCollection(db: Db, name: string, validator: object): Promise<'created' | 'updated'> {
  const exists = (await db.listCollections({ name }, { nameOnly: true }).toArray()).length > 0;
  const opts = {
    validator: { $jsonSchema: validator },
    validationLevel: 'strict' as const,
    validationAction: 'error' as const,
  };
  if (!exists) {
    await db.createCollection(name, opts);
    return 'created';
  }
  await db.command({ collMod: name, ...opts });
  return 'updated';
}

export const MIGRATIONS: Migration[] = [
  {
    id: '0001_collections_validators_indexes',
    description: 'Create collections with $jsonSchema validators and indexes',
    async up(db) {
      const out: string[] = [];
      for (const [name, v] of Object.entries(VALIDATORS))
        out.push(`${name}:${await ensureCollection(db, name, v)}`);
      for (const [name, specs] of Object.entries(INDEXES)) {
        for (const s of specs) {
          await db.collection(name).createIndex(s.key, {
            name: s.name,
            ...(s.unique ? { unique: true } : {}),
            ...(s.expireAfterSeconds !== undefined ? { expireAfterSeconds: s.expireAfterSeconds } : {}),
          });
        }
      }
      return out.join(', ');
    },
  },
  {
    id: '0002_seed_content',
    description: 'Insert the initial draft and published content (only if missing)',
    async up(db) {
      const file = path.join(process.cwd(), 'src/content/seed.json');
      const data = siteContentSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
      const now = new Date();
      const c = db.collection<{ _id: string }>('content');
      const res: string[] = [];
      for (const id of ['draft', 'published'] as const) {
        const r = await c.updateOne(
          { _id: id },
          {
            $setOnInsert: {
              version: 1,
              data,
              updatedAt: now,
              updatedBy: 'system:migration',
              ...(id === 'published' ? { publishedAt: now } : {}),
            },
          },
          { upsert: true },
        );
        res.push(`${id}:${r.upsertedCount ? 'inserted' : 'kept'}`);
      }
      return res.join(', ');
    },
  },
  {
    id: '0003_design_fields_and_message_phone',
    description:
      'Backfill new design fields in content and restore points; allow an optional phone on messages',
    async up(db) {
      await ensureCollection(db, 'messages', VALIDATORS.messages!);
      let changed = 0;
      for (const name of ['content', 'snapshots'] as const) {
        const c = db.collection<{ _id: unknown; data: unknown }>(name);
        for await (const doc of c.find({}, { projection: { data: 1 } })) {
          const next = siteContentSchema.parse(upgradeContent(doc.data));
          if (JSON.stringify(next) !== JSON.stringify(doc.data)) {
            await c.updateOne({ _id: doc._id }, { $set: { data: next } });
            changed++;
          }
        }
      }
      return `messages:validator, ${changed} documents upgraded`;
    },
  },
  {
    id: '0004_visitors_alerts_push',
    description:
      'Visitor analytics (180-day TTL), alert settings moved out of content, Telegram digest queue, push devices',
    async up(db) {
      const out: string[] = [];
      for (const name of ['visitors', 'visits', 'settings', 'alert_queue', 'push_devices'])
        out.push(`${name}:${await ensureCollection(db, name, VALIDATORS[name]!)}`);
      for (const [name, specs] of Object.entries(INDEXES_0004))
        for (const s of specs)
          await db.collection(name).createIndex(s.key, {
            name: s.name,
            ...(s.expireAfterSeconds !== undefined ? { expireAfterSeconds: s.expireAfterSeconds } : {}),
          });
      // carry the owner's existing switches over, then remove them from content and restore points
      const pub = await db
        .collection<{ _id: string; data: { settings?: { alerts?: unknown } } }>('content')
        .findOne({ _id: 'published' });
      const seeded = await db.collection<{ _id: string }>('settings').updateOne(
        { _id: 'alerts' },
        {
          $setOnInsert: {
            value: alertsFromLegacy(pub?.data.settings?.alerts),
            updatedAt: new Date(),
            updatedBy: 'system:migration',
          },
        },
        { upsert: true },
      );
      out.push(`alerts:${seeded.upsertedCount ? 'seeded' : 'kept'}`);
      let cleaned = 0;
      for (const name of ['content', 'snapshots'] as const) {
        const r = await db
          .collection(name)
          .updateMany(
            { 'data.settings.alerts': { $exists: true } },
            { $unset: { 'data.settings.alerts': '' } },
          );
        cleaned += r.modifiedCount;
      }
      out.push(`${cleaned} documents cleaned`);
      return out.join(', ');
    },
  },
  {
    id: '0005_usage_counters',
    description:
      'Monthly usage counters for System check → Usage (emails, Telegram, push, AI, visit requests)',
    async up(db) {
      return `usage:${await ensureCollection(db, 'usage', VALIDATORS.usage!)}`;
    },
  },
  {
    id: '0006_site_ai',
    description: 'Website AI: usage counter for visitor questions (siteai) and its settings document',
    async up(db) {
      const v = await ensureCollection(db, 'usage', VALIDATORS.usage!);
      const r = await db.collection<{ _id: string }>('settings').updateOne(
        { _id: 'siteai' },
        {
          $setOnInsert: {
            value: { enabled: true, dailyCap: 200 },
            updatedAt: new Date(),
            updatedBy: 'system:migration',
          },
        },
        { upsert: true },
      );
      return `usage:${v}, siteai:${r.upsertedCount ? 'seeded' : 'kept'}`;
    },
  },
  {
    id: '0007_server_errors',
    description: 'Stored server errors for System check → Diagnostics (new collection, 14-day TTL)',
    async up(db) {
      const v = await ensureCollection(db, 'server_errors', VALIDATORS.server_errors!);
      for (const s of INDEXES_0007.server_errors!)
        await db.collection('server_errors').createIndex(s.key, {
          name: s.name,
          ...(s.expireAfterSeconds !== undefined ? { expireAfterSeconds: s.expireAfterSeconds } : {}),
        });
      return `server_errors:${v}`;
    },
  },
];

/** Old content alert switches → the new alert settings (only when the new settings don't exist yet). */
export function alertsFromLegacy(a: unknown): AlertSettings {
  const s = structuredClone(DEFAULT_ALERT_SETTINGS);
  if (!a || typeof a !== 'object') return s;
  const o = a as Record<string, unknown>;
  const b = (k: string, d: boolean) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : d);
  s.telegram = b('master', true);
  s.events.contact.telegram = b('contact', true);
  s.events.cms.telegram = b('publish', true);
  s.events.resume.telegram = b('resumeDownloads', true);
  s.events.backup.telegram = b('backups', true);
  s.events.failure.telegram = b('failures', true);
  return s;
}

export async function runMigrations(db: Db, opts: { dryRun?: boolean; log?: (m: string) => void } = {}) {
  const log = opts.log ?? (() => {});
  const ids = MIGRATIONS.map((m) => m.id);
  if (new Set(ids).size !== ids.length || [...ids].sort().join() !== ids.join())
    throw new Error('Migrations must be unique and ordered');
  // The tracking collection itself is created by 0001; reading it before is fine (empty result).
  const applied = new Set(
    (await db.collection<{ _id: string }>('_migrations').find({}).toArray()).map((d) => d._id),
  );
  const pending = MIGRATIONS.filter((m) => !applied.has(m.id));
  if (opts.dryRun) {
    for (const m of pending) log(`would apply ${m.id}: ${m.description}`);
    return { applied: [], pending: pending.map((m) => m.id) };
  }
  const done: string[] = [];
  for (const m of pending) {
    const detail = await m.up(db);
    await db
      .collection<{ _id: string; appliedAt: Date }>('_migrations')
      .updateOne({ _id: m.id }, { $setOnInsert: { appliedAt: new Date() } }, { upsert: true });
    log(`applied ${m.id} (${detail})`);
    done.push(m.id);
  }
  return { applied: done, pending: [] as string[] };
}
