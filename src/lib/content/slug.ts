import type { SiteContent } from './schema';

/** Same rules as the design's `slugify` (Cms.dc.html), capped at 60 characters. */
export function slugify(t: string): string {
  return (
    String(t || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60)
      .replace(/-+$/g, '') || 'page'
  );
}

/** Detail-page kinds: URL path segment → content section (handoff SEO_KINDS). */
export const DETAIL_KINDS = {
  projects: {
    section: 'projects',
    label: 'Project',
    schema: 'SoftwareSourceCode',
    desc: 'summary',
    img: true,
  },
  events: { section: 'events', label: 'Event', schema: 'Event', desc: 'desc', img: true },
  creative: { section: 'creative', label: 'Creative', schema: 'CreativeWork', desc: 'short', img: true },
  achievements: {
    section: 'certificates',
    label: 'Certificate',
    schema: 'EducationalOccupationalCredential',
    desc: 'desc',
    img: true,
  },
  blog: { section: 'blog', label: 'Article', schema: 'BlogPosting', desc: 'snippet', img: false },
} as const;
export type DetailKind = keyof typeof DETAIL_KINDS;
export type DetailSection = (typeof DETAIL_KINDS)[DetailKind]['section'];
export const isDetailKind = (k: string): k is DetailKind => Object.hasOwn(DETAIL_KINDS, k);

type AnyItem = { id: string; title: string; seo?: { slug?: string | undefined } | undefined };

/**
 * Slugs for every item of a detail section. A custom SEO slug wins; otherwise the title is
 * slugified. Collisions get a numeric suffix in list order, so every item has a unique URL.
 */
export function slugMap(content: SiteContent, section: DetailSection): Map<string, AnyItem> {
  const items = content.sections[section].items as AnyItem[];
  const out = new Map<string, AnyItem>();
  for (const it of items) {
    const base = it.seo?.slug || slugify(it.title);
    let s = base;
    for (let n = 2; out.has(s); n++) s = `${base}-${n}`;
    out.set(s, it);
  }
  return out;
}

export function slugOf(content: SiteContent, section: DetailSection, id: string): string | undefined {
  for (const [s, it] of slugMap(content, section)) if (it.id === id) return s;
  return undefined;
}
