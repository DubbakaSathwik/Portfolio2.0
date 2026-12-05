/**
 * Discovery files and structured data generated from content (REQ-016, REQ-111).
 * Pure functions: used by /sitemap.xml, /robots.txt, /llms.txt, page metadata and the CMS export.
 */
import { clip, firstSentence, plainText } from '../content/rich';
import { AI_BOTS, PAGE_SECTIONS, type SiteContent } from '../content/schema';
import { DETAIL_KINDS, slugMap, type DetailKind } from '../content/slug';

export type DetailEntry = {
  kind: DetailKind;
  slug: string;
  id: string;
  title: string;
  url: string;
  seoTitle: string;
  desc: string;
  image: string | null;
  alt: string;
};

type AnyItem = Record<string, unknown> & {
  id: string;
  title: string;
  shots?: string[];
  seo?: { title?: string; desc?: string; alt?: string };
};

export function detailEntries(c: SiteContent): DetailEntry[] {
  const origin = c.seo.domain.replace(/\/+$/, '');
  const out: DetailEntry[] = [];
  for (const kind of Object.keys(DETAIL_KINDS) as DetailKind[]) {
    const k = DETAIL_KINDS[kind];
    if (!c.sections[k.section].on) continue;
    for (const [slug, raw] of slugMap(c, k.section)) {
      const it = raw as AnyItem;
      const desc0 = plainText(String(it[k.desc] ?? ''))
        .replace(/\s+/g, ' ')
        .trim();
      const image = k.img && it.shots?.length ? it.shots[0]! : null;
      out.push({
        kind,
        slug,
        id: it.id,
        title: plainText(it.title),
        url: `${origin}/${kind}/${slug}`,
        seoTitle: it.seo?.title || `${plainText(it.title)} · ${c.seo.person.name}`,
        desc: it.seo?.desc || clip(desc0, 158),
        image,
        alt: it.seo?.alt || `${plainText(it.title)}: ${k.label.toLowerCase()} image`,
      });
    }
  }
  return out;
}

const xml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
const abs = (origin: string, p: string) => (p.startsWith('http') ? p : `${origin}${p}`);

export function buildSitemap(c: SiteContent, lastmod: Date = new Date()): string {
  const origin = c.seo.domain.replace(/\/+$/, '');
  const day = lastmod.toISOString().slice(0, 10);
  const rows = [
    `  <url><loc>${xml(origin + '/')}</loc><lastmod>${day}</lastmod><priority>1.0</priority></url>`,
  ];
  for (const e of detailEntries(c)) {
    const img = e.image
      ? `<image:image><image:loc>${xml(abs(origin, e.image))}</image:loc><image:title>${xml(e.alt)}</image:title></image:image>`
      : '';
    rows.push(`  <url><loc>${xml(e.url)}</loc><lastmod>${day}</lastmod>${img}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${rows.join('\n')}\n</urlset>\n`;
}

export function buildRobots(c: SiteContent): string {
  const origin = c.seo.domain.replace(/\/+$/, '');
  const blocked = AI_BOTS.filter(([name]) => c.seo.bots[name] === false).map(([name]) => name);
  // Only safe directive lines from the owner's extra rules are kept.
  const extra = c.seo.extraRobots
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^(Allow|Disallow|Crawl-delay):\s*\S*$/i.test(l));
  // De-duplicate only within the main block; each blocked crawler gets its own group.
  const main = [...new Set(['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /cms', ...extra])];
  const groups = [
    main.join('\n'),
    ...blocked.map((b) => `User-agent: ${b}\nDisallow: /`),
    `Sitemap: ${origin}/sitemap.xml`,
  ];
  return groups.join('\n\n') + '\n';
}

export function buildLlms(c: SiteContent): string {
  const origin = c.seo.domain.replace(/\/+$/, '');
  const s = c.sections;
  const lines = [`# ${c.seo.person.name}`, '', `> ${plainText(c.seo.aiAbout)}`, ''];
  lines.push(
    '## Sections',
    ...PAGE_SECTIONS.filter((k) => s[k].on).map(
      (k) => `- [${k[0]!.toUpperCase()}${k.slice(1)}](${origin}/#${k === 'hero' ? 'home' : k})`,
    ),
    '',
  );
  const groups: Array<[string, DetailKind]> = [
    ['Projects', 'projects'],
    ['Creative work', 'creative'],
    ['Events', 'events'],
    ['Certificates & awards', 'achievements'],
    ['Articles', 'blog'],
  ];
  const entries = detailEntries(c);
  for (const [title, kind] of groups) {
    const list = entries.filter((e) => e.kind === kind);
    if (!list.length) continue;
    lines.push(`## ${title}`, ...list.map((e) => `- [${e.title}](${e.url}): ${firstSentence(e.desc)}`), '');
  }
  if (s.contact.on)
    lines.push(
      '## Contact',
      `- Email: ${s.contact.fields.email}`,
      `- Location: ${s.contact.fields.location}`,
      '',
    );
  return lines.join('\n');
}

export function personJsonLd(c: SiteContent) {
  const P = c.seo.person;
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: P.name,
    alternateName: P.alt
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean),
    jobTitle: P.job,
    alumniOf: P.school ? { '@type': 'CollegeOrUniversity', name: P.school } : undefined,
    address: P.city ? { '@type': 'PostalAddress', addressLocality: P.city } : undefined,
    email: P.email ? `mailto:${P.email}` : undefined,
    url: c.seo.domain,
    sameAs: P.same.filter(Boolean),
    knowsAbout: P.knows,
  };
}

export function itemJsonLd(c: SiteContent, e: DetailEntry) {
  const origin = c.seo.domain.replace(/\/+$/, '');
  const author = { '@type': 'Person', name: c.seo.person.name, url: c.seo.domain };
  return {
    '@context': 'https://schema.org',
    '@type': DETAIL_KINDS[e.kind].schema,
    name: e.title,
    headline: e.kind === 'blog' ? e.title : undefined,
    description: e.desc,
    url: e.url,
    image: e.image ? abs(origin, e.image) : undefined,
    author,
    creator: author,
  };
}

/** Safe JSON for a <script type="application/ld+json"> tag (no "</script>" breakout). */
export const ldJson = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c');
