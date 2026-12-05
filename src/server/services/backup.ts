import 'server-only';
import { z } from 'zod';
import { plainText } from '@/lib/content/rich';
import { fromLegacyBackup, isLegacyBackup } from '@/lib/content/legacy';
import { upgradeContent } from '@/lib/content/upgrade';
import { PAGE_SECTIONS, siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { actorName, type Actor, type AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { log } from '../log';
import * as contentRepo from '../repositories/content';
import { activity, notes, snapshots, type NoteInput } from '../repositories/records';
import { NOTE_TYPES } from '@/lib/records';
import { alert, cmsLink } from './alerts';
import { simpleAlert } from './alert-templates';
import { objectStore } from './storage';

export const BACKUP_APP = 'dubbakasathwik-portfolio-cms';

export const noteInputSchema = z
  .object({
    type: z.enum(NOTE_TYPES),
    title: z.string().trim().max(200),
    body: z.string().max(20_000),
    tags: z.array(z.string().trim().min(1).max(40)).max(20),
    pin: z.boolean(),
    done: z.boolean(),
    due: z.iso.datetime({ offset: true, local: true }).nullable(),
  })
  .strict();

const backupSchema = z
  .object({
    app: z.literal(BACKUP_APP),
    version: z.literal(2),
    exportedAt: z.string().max(40),
    content: siteContentSchema,
    notes: z.array(noteInputSchema).max(1_000).optional(),
  })
  .strip(); // ignore extra top-level keys from future versions; nested content stays strict

export type Backup = z.infer<typeof backupSchema>;

export async function buildBackup(actor: Actor, includeNotes = true): Promise<Backup> {
  const { draft } = await contentRepo.readBoth();
  if (!draft) throw new ApiError('NOT_FOUND', 'There is no content to back up yet.');
  const ns = includeNotes && 'uid' in actor ? await notes.list(actor) : [];
  return {
    app: BACKUP_APP,
    version: 2,
    exportedAt: new Date().toISOString(),
    content: draft.data,
    ...(ns.length
      ? {
          notes: ns.map((n) => ({
            type: n.type,
            title: n.title,
            body: n.body,
            tags: n.tags,
            pin: n.pin,
            done: n.done,
            due: n.due,
          })),
        }
      : {}),
  };
}

/* ---------- import (REQ-110): detect → preview → apply ---------- */
export type ImportKind = 'cms' | 'legacy';
export type ImportPreview = {
  kind: ImportKind;
  label: string;
  exportedAt: string | null;
  counts: Record<string, number>;
  notes: number;
};

function parseImport(
  raw: unknown,
  base: SiteContent,
): { kind: ImportKind; content: SiteContent; notes: NoteInput[]; exportedAt: string | null } {
  if (raw && typeof raw === 'object' && (raw as { app?: unknown }).app === BACKUP_APP) {
    const r = raw as { content?: unknown };
    const b = backupSchema.parse({ ...r, content: upgradeContent(r.content) });
    return {
      kind: 'cms',
      content: b.content,
      notes: (b.notes ?? []) as NoteInput[],
      exportedAt: b.exportedAt,
    };
  }
  if (isLegacyBackup(raw)) {
    const content = siteContentSchema.parse(fromLegacyBackup(raw, base));
    const ts = (raw as { metadata?: { timestamp?: unknown } }).metadata?.timestamp;
    return { kind: 'legacy', content, notes: [], exportedAt: typeof ts === 'string' ? ts : null };
  }
  throw new ApiError('BAD_REQUEST', "This file doesn't look like a portfolio backup.");
}

function counts(c: SiteContent) {
  return Object.fromEntries(PAGE_SECTIONS.map((k) => [k, c.sections[k].items.length]));
}

export async function previewImport(admin: AdminContext, raw: unknown): Promise<ImportPreview> {
  const draft = await contentRepo.getDraft(admin);
  if (!draft) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
  const p = parseImport(raw, draft.data);
  return {
    kind: p.kind,
    label: p.kind === 'cms' ? 'Portfolio CMS backup' : 'Old portfolio backup (converted)',
    exportedAt: p.exportedAt,
    counts: counts(p.content),
    notes: p.notes.length,
  };
}

/** Merge: imported items are appended unless an item with the same id or title already exists. */
export function mergeContent(cur: SiteContent, inc: SiteContent): SiteContent {
  const out = structuredClone(cur);
  for (const k of Object.keys(out.sections) as Array<keyof SiteContent['sections']>) {
    const have = out.sections[k].items as Array<{ id: string; title?: string; cat?: string }>;
    const ids = new Set(have.map((i) => i.id));
    const titles = new Set(
      have.map((i) =>
        plainText(i.title ?? i.cat ?? '')
          .toLowerCase()
          .trim(),
      ),
    );
    for (const it of inc.sections[k].items as Array<{ id: string; title?: string; cat?: string }>) {
      const t = plainText(it.title ?? it.cat ?? '')
        .toLowerCase()
        .trim();
      if (ids.has(it.id) || (t && titles.has(t))) continue;
      have.push(it);
      ids.add(it.id);
    }
  }
  return siteContentSchema.parse(out);
}

export async function applyImport(
  admin: AdminContext,
  raw: unknown,
  mode: 'replace' | 'merge',
  expectedVersion: number,
) {
  const draft = await contentRepo.getDraft(admin);
  if (!draft) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
  const p = parseImport(raw, draft.data);
  await snapshots.create(admin, `Before import (${mode})`, draft.data);
  const next = mode === 'replace' ? p.content : mergeContent(draft.data, p.content);
  const r = await contentRepo.saveDraft(admin, next, expectedVersion);
  if (p.notes.length) {
    if (mode === 'replace') await notes.replaceAll(admin, p.notes);
    else for (const n of p.notes) await notes.create(admin, n);
  }
  await activity.record(admin, 'content.import', `${p.kind} (${mode})`);
  await alert(
    'cms',
    simpleAlert(
      '📥',
      'Backup imported into the draft',
      `${p.kind === 'cms' ? 'CMS backup' : 'Old site backup'} · ${mode}. The live site changes when you publish.`,
      cmsLink('#publish'),
    ),
  );
  return { version: r.version, kind: p.kind };
}

/* ---------- scheduled weekly backup (REQ-207) ---------- */
export async function weeklyBackup(actor: Actor, alerts: boolean): Promise<{ key: string; bytes: number }> {
  try {
    const { draft, published } = await contentRepo.readBoth();
    if (!draft) throw new Error('no draft');
    const doc = {
      app: BACKUP_APP,
      version: 2,
      exportedAt: new Date().toISOString(),
      content: draft.data,
      published: published?.data ?? null,
    };
    const bytes = new TextEncoder().encode(JSON.stringify(doc));
    const key = `weekly/${doc.exportedAt.slice(0, 10)}.json`;
    const store = await objectStore('backups');
    await store.put(key, bytes, { contentType: 'application/json' });
    // Keep 26 weekly backups (about six months).
    const all = await store.list('weekly/');
    for (const old of all.slice(0, Math.max(0, all.length - 26))) await store.delete(old);
    await activity.record(actor, 'backup.weekly', key);
    if (alerts)
      await alert(
        'backup',
        simpleAlert(
          '🗄',
          'Weekly backup saved',
          `${key} · ${Math.round(bytes.byteLength / 1024)} KB`,
          cmsLink('#backup'),
        ),
      );
    return { key, bytes: bytes.byteLength };
  } catch (err) {
    log.error('backup.failed', err, { actor: actorName(actor) });
    if (alerts)
      await alert(
        'failure',
        simpleAlert(
          '⚠️',
          'Weekly backup failed',
          'Open the CMS → Backup & import → Back up now to make one manually.',
          cmsLink('#backup'),
        ),
      );
    throw err;
  }
}

export async function listServerBackups(_a: AdminContext) {
  return (await objectStore('backups')).list('weekly/');
}

export async function readServerBackup(_a: AdminContext, key: string): Promise<unknown> {
  if (!/^weekly\/\d{4}-\d{2}-\d{2}\.json$/.test(key)) throw new ApiError('NOT_FOUND', 'Backup not found.');
  const obj = await (await objectStore('backups')).get(key);
  if (!obj) throw new ApiError('NOT_FOUND', 'Backup not found.');
  return JSON.parse(new TextDecoder().decode(obj.data)) as unknown;
}
