import 'server-only';
import { upgradeContent } from '@/lib/content/upgrade';
import { siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { actorName, type Actor, type AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { C, col, type ContentDoc } from './collections';

/**
 * Two documents: `draft` (edited by the CMS) and `published` (served to visitors).
 * Public functions only ever read `published`.
 */

/** PUBLIC: the published content, or null if nothing has been published yet. */
export async function getPublished(): Promise<{
  data: SiteContent;
  version: number;
  publishedAt?: Date;
} | null> {
  const c = await col<ContentDoc>(C.content);
  const doc = await c.findOne({ _id: 'published' }, { projection: { data: 1, version: 1, publishedAt: 1 } });
  if (!doc) return null;
  return {
    data: doc.data,
    version: doc.version,
    ...(doc.publishedAt ? { publishedAt: doc.publishedAt } : {}),
  };
}

export async function getDraft(
  _admin: AdminContext,
): Promise<{ data: SiteContent; version: number; updatedAt: Date } | null> {
  const c = await col<ContentDoc>(C.content);
  const doc = await c.findOne({ _id: 'draft' });
  // Old fields (e.g. settings.alerts before migration 0004) are dropped here too, so the CMS
  // never receives a draft its own validation rejects.
  return doc
    ? { data: upgradeContent(doc.data) as SiteContent, version: doc.version, updatedAt: doc.updatedAt }
    : null;
}

/**
 * Saves the draft with optimistic concurrency: the write only succeeds if the stored version is
 * still `expectedVersion` (another tab or device may have saved meanwhile → 409).
 */
export async function saveDraft(
  actor: Actor,
  data: SiteContent,
  expectedVersion: number,
): Promise<{ version: number }> {
  const valid = siteContentSchema.parse(data);
  const c = await col<ContentDoc>(C.content);
  const res = await c.findOneAndUpdate(
    { _id: 'draft', version: expectedVersion },
    { $set: { data: valid, updatedAt: new Date(), updatedBy: actorName(actor) }, $inc: { version: 1 } },
    { returnDocument: 'after', projection: { version: 1 } },
  );
  if (!res) {
    const exists = await c.countDocuments({ _id: 'draft' }, { limit: 1 });
    if (!exists) throw new ApiError('NOT_FOUND', 'The draft does not exist yet. Run the migrations.');
    throw new ApiError(
      'CONFLICT',
      'The content was changed somewhere else. Reload to get the latest version.',
    );
  }
  return { version: res.version };
}

/**
 * Copies the current draft to `published`. The draft's version must still be `draftVersion`
 * (what the user reviewed) so a concurrent edit is never published unseen.
 */
export async function publishDraft(
  admin: AdminContext,
  draftVersion: number,
): Promise<{ version: number; publishedAt: Date }> {
  const c = await col<ContentDoc>(C.content);
  const draft = await c.findOne({ _id: 'draft' });
  if (!draft) throw new ApiError('NOT_FOUND', 'There is no draft to publish.');
  if (draft.version !== draftVersion)
    throw new ApiError('CONFLICT', 'The draft changed after you opened Publish. Review it and try again.');
  const data = siteContentSchema.parse(draft.data); // never publish an invalid document
  const publishedAt = new Date();
  await c.updateOne(
    { _id: 'published' },
    {
      $set: {
        data,
        version: draft.version,
        updatedAt: publishedAt,
        updatedBy: actorName(admin),
        publishedAt,
      },
    },
    { upsert: true },
  );
  return { version: draft.version, publishedAt };
}

/** Number of top-level differences between draft and published (for the Publish badge). */
export async function changeSummary(
  _admin: AdminContext,
): Promise<{ draftVersion: number; publishedVersion: number | null; changed: string[] }> {
  const c = await col<ContentDoc>(C.content);
  const [draft, pub] = await Promise.all([c.findOne({ _id: 'draft' }), c.findOne({ _id: 'published' })]);
  if (!draft) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
  const changed: string[] = [];
  const a = draft.data;
  const b = pub?.data;
  for (const k of Object.keys(a.sections) as Array<keyof SiteContent['sections']>)
    if (!b || JSON.stringify(a.sections[k]) !== JSON.stringify(b.sections[k])) changed.push(`sections.${k}`);
  for (const k of ['order', 'bot', 'seo', 'settings'] as const)
    if (!b || JSON.stringify(a[k]) !== JSON.stringify(b[k])) changed.push(k);
  return { draftVersion: draft.version, publishedVersion: pub?.version ?? null, changed };
}

/** Used by migrations and the weekly backup job. */
export async function readBoth(): Promise<{ draft: ContentDoc | null; published: ContentDoc | null }> {
  const c = await col<ContentDoc>(C.content);
  const [draft, published] = await Promise.all([
    c.findOne({ _id: 'draft' }),
    c.findOne({ _id: 'published' }),
  ]);
  return { draft, published };
}
