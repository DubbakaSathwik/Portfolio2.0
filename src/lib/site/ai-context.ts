/**
 * What the website AI may read (owner request 2026-12-05): the published content of each visible
 * section as plain text, plus a short directory used by the first step to decide which sections a
 * question needs. Links, images, ids and design settings are left out.
 */
import { plainText } from '@/lib/content/rich';
import type { PageSectionKey, SiteContent } from '@/lib/content/schema';
import { SECTION_LABEL, visibleSections } from './view';

const SKIP_KEYS =
  /^(id|image|images|photo|shots|file|link|url|demo|github|href|icon|bg|fg|hue|color|slug|seo|on|featured|word|size|play|sub|order|kicker)$/i;
const TITLE_KEYS = ['title', 'name', 'cat', 'role', 'outlet'];
const MAX_SECTION = 6_000;

function flatten(v: unknown, out: string[], depth = 0): void {
  if (depth > 4 || v == null) return;
  if (typeof v === 'string') {
    const t = plainText(v).trim();
    if (t && !/^(https?:|mailto:|tel:|\/)/i.test(t)) out.push(t);
  } else if (Array.isArray(v)) {
    for (const x of v) flatten(x, out, depth + 1);
  } else if (typeof v === 'object') {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (SKIP_KEYS.test(k)) continue;
      flatten(x, out, depth + 1);
    }
  } else if (typeof v === 'number' || typeof v === 'boolean') {
    if (depth > 0 && typeof v === 'number') out.push(String(v));
  }
}

export type SectionText = { key: PageSectionKey; label: string; text: string; titles: string[] };

/** Sections as text, in page order: visible ones (website), or all of them (CMS assistant). */
export function siteSections(c: SiteContent, o: { includeHidden?: boolean } = {}): SectionText[] {
  const keys: PageSectionKey[] = o.includeHidden ? [...c.order] : visibleSections(c).map((n) => n.key);
  return keys.map((key) => {
    const sec = c.sections[key] as { fields: Record<string, unknown>; items: Array<Record<string, unknown>> };
    const lines: string[] = [];
    flatten(sec.fields, lines);
    const titles: string[] = [];
    for (const it of sec.items) {
      const one: string[] = [];
      flatten(it, one);
      if (one.length) lines.push('• ' + one.join(' · '));
      const t = TITLE_KEYS.map((k) => it[k]).find((x) => typeof x === 'string' && x.trim());
      if (typeof t === 'string') titles.push(plainText(t).slice(0, 60));
    }
    const text = [...new Set(lines)].join('\n');
    return {
      key,
      label: SECTION_LABEL[key],
      text: text.length > MAX_SECTION ? text.slice(0, MAX_SECTION) + '…' : text,
      titles: titles.slice(0, 14),
    };
  });
}

/** One line per section for the router: "projects — Projects: INTELLI-Query, Nexora-AI, …". */
export function directory(secs: SectionText[]): string {
  return secs
    .map((s) => `${s.key} — ${s.label}${s.titles.length ? ': ' + s.titles.join(', ') : ''}`)
    .join('\n');
}

/**
 * Fallback when the router cannot answer: sections whose label or item titles share words with
 * the question; with no match, About and Projects (the most asked about).
 */
export function guessSections(question: string, secs: SectionText[], max = 3): PageSectionKey[] {
  const words = new Set(
    question
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter((w) => w.length > 2),
  );
  const score = (s: SectionText) =>
    [s.label, s.key, ...s.titles]
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9+#.]+/)
      .filter((w) => words.has(w)).length;
  const ranked = secs
    .map((s) => ({ k: s.key, n: score(s) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.k);
  const out = ranked.slice(0, max);
  if (out.length) return out;
  return secs.filter((s) => s.key === 'about' || s.key === 'projects').map((s) => s.key);
}
