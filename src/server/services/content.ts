import 'server-only';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import seed from '@/content/seed.json';
import { siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { upgradeContent } from '@/lib/content/upgrade';
import type { AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { log } from '../log';
import * as contentRepo from '../repositories/content';
import { activity, snapshots } from '../repositories/records';
import { sendTelegram } from './notify';

export const CONTENT_TAG = 'content';
const SEED = siteContentSchema.parse(seed);

/** Throws when the database is unreachable, so a failure is never cached. */
async function loadPublished(): Promise<SiteContent | null> {
  const p = await contentRepo.getPublished();
  // Defensive: stored content always passes the upgrader + validator before rendering.
  return p ? siteContentSchema.parse(upgradeContent(p.data)) : null;
}
const cached = unstable_cache(loadPublished, ['published-content-v2'], {
  tags: [CONTENT_TAG],
  revalidate: 3600,
});

/**
 * PUBLIC: published content for rendering, cached until the next publish (tag `content`).
 * REQ-019: if the database is unreachable (or nothing is published yet) the bundled seed is
 * served; that fallback is not cached, so the next request tries the database again.
 */
export async function getPublishedContent(): Promise<SiteContent> {
  try {
    const data = process.env.APP_ENV === 'test' ? await loadPublished() : await cached();
    if (data) return data;
    log.warn('content.no_published_doc');
  } catch (err) {
    log.error('content.db_unavailable', err);
  }
  return SEED;
}

/** Expires the cached content so the next visitor gets the new version (no redeploy). */
export function refreshPublicPages(): void {
  try {
    revalidateTag(CONTENT_TAG, { expire: 0 });
    revalidatePath('/', 'layout');
  } catch (err) {
    // Outside a Next.js request (tests, scripts) there is no cache to expire.
    if (process.env.APP_ENV !== 'test') log.error('content.revalidate_failed', err);
  }
}

/** Snapshot → publish → refresh pages → record → Telegram (REQ-105). */
export async function publish(admin: AdminContext, draftVersion: number, alerts: boolean) {
  // Check the version first so a rejected publish leaves no stray restore point.
  const draft = await contentRepo.getDraft(admin);
  if (!draft) throw new ApiError('NOT_FOUND', 'There is no draft to publish.');
  if (draft.version !== draftVersion)
    throw new ApiError('CONFLICT', 'The draft changed after you opened Publish. Review it and try again.');
  const before = await contentRepo.getPublished();
  if (before) await snapshots.create(admin, `Before publish v${draftVersion}`, before.data);
  const r = await contentRepo.publishDraft(admin, draftVersion);
  refreshPublicPages();
  await activity.record(admin, 'content.publish', `v${r.version}`);
  const telegram = alerts ? await sendTelegram(`✅ Portfolio published (v${r.version}).`) : 'skipped';
  return { ...r, telegram };
}

export { SEED as seedContent };
