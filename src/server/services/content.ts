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
import { alert, cmsLink } from './alerts';
import { simpleAlert } from './alert-templates';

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

const SECTION_NAME: Record<string, string> = {
  loader: 'Loading screen',
  header: 'Header',
  hero: 'Hero',
  about: 'About',
  skills: 'Skills',
  projects: 'Projects',
  creative: 'Creative',
  journey: 'Journey',
  events: 'Events',
  certificates: 'Certificates',
  press: 'Press',
  blog: 'Blog',
  resume: 'Resume',
  contact: 'Contact',
  footer: 'Footer',
};

/** Human summary of what a publish changes, e.g. "Projects: 1 added, 2 edited · Hero text". */
export function describeChanges(next: SiteContent, prev: SiteContent | null): string[] {
  if (!prev) return ['First publish'];
  const out: string[] = [];
  for (const k of Object.keys(next.sections) as Array<keyof SiteContent['sections']>) {
    const a = next.sections[k];
    const b = prev.sections[k];
    const parts: string[] = [];
    const ai = a.items as Array<{ id: string }>;
    const bi = b.items as Array<{ id: string }>;
    const before = new Map(bi.map((i) => [i.id, JSON.stringify(i)]));
    const added = ai.filter((i) => !before.has(i.id)).length;
    const removed = bi.filter((i) => !ai.some((x) => x.id === i.id)).length;
    const edited = ai.filter((i) => before.has(i.id) && before.get(i.id) !== JSON.stringify(i)).length;
    if (added) parts.push(`${added} added`);
    if (removed) parts.push(`${removed} removed`);
    if (edited) parts.push(`${edited} edited`);
    if (JSON.stringify(a.fields) !== JSON.stringify(b.fields)) parts.push('text');
    if (a.on !== b.on) parts.push(a.on ? 'shown' : 'hidden');
    if (parts.length) out.push(`${SECTION_NAME[k] ?? k}: ${parts.join(', ')}`);
  }
  if (JSON.stringify(next.order) !== JSON.stringify(prev.order)) out.push('Section order');
  if (JSON.stringify(next.bot) !== JSON.stringify(prev.bot)) out.push('Wilder (Bot studio)');
  if (JSON.stringify(next.seo) !== JSON.stringify(prev.seo)) out.push('SEO & discovery');
  if (JSON.stringify(next.settings) !== JSON.stringify(prev.settings)) out.push('Settings');
  return out.length ? out : ['No content changes'];
}

/** Snapshot → publish → refresh pages → record → alert (REQ-105). */
export async function publish(admin: AdminContext, draftVersion: number) {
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
  const summary = describeChanges(draft.data, before?.data ?? null);
  const sent = await alert(
    'cms',
    simpleAlert('✅', `Published · v${r.version}`, summary.join(' · '), cmsLink('#publish'), 'publish'),
  );
  return { ...r, telegram: sent.telegram };
}

export { SEED as seedContent };
