/**
 * Converts the OLD portfolio's CMS backup (DubbakaSathwik/Dubbaka-Sathwik-Portfolio,
 * e.g. data/legacy/portfolio-backup-2026-11-09.json) into the new content model.
 *
 * The field mapping follows the design's own importer (`fromOldSite` in Cms.dc.html), and it also
 * carries over image lists (as `shots`), the profile photo and the resume files, which the
 * design's demo importer could not keep.
 *
 * Pure function: no I/O. Unknown or invalid values degrade to empty values; the caller validates
 * the result with `siteContentSchema` before anything is stored.
 */
import { z } from 'zod';
import {
  CERT_CATS,
  CREATIVE_TYPES,
  JOURNEY_KINDS,
  PROJECT_CATS,
  PROJECT_STATUS,
  type SiteContent,
} from './schema';
import { slugify } from './slug';

const str = z.preprocess((v) => (typeof v === 'string' ? v : v == null ? '' : String(v)), z.string());
const strArr = z.preprocess(
  (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []),
  z.array(z.string()),
);
const bool = z.preprocess((v) => v === true, z.boolean());
const loose = <T extends z.ZodRawShape>(shape: T) => z.looseObject(shape);

const legacySchema = loose({
  projects: z
    .array(
      loose({
        title: str,
        category: str,
        year: str,
        status: str,
        featured: bool,
        summary: str,
        description: str,
        longDescription: str,
        technologies: strArr,
        tags: strArr,
        demoUrl: str,
        githubUrl: str,
        image: str,
        thumbnail: str,
        images: strArr,
      }),
    )
    .optional(),
  creativePortfolio: z
    .array(
      loose({
        title: str,
        category: str,
        completionDate: str,
        featured: bool,
        shortDescription: str,
        detailedDescription: str,
        softwareUsed: strArr,
        platformUrl: str,
        thumbnail: str,
        images: strArr,
      }),
    )
    .optional(),
  journey: z
    .array(
      loose({
        year: str,
        title: str,
        organization: str,
        role: str,
        category: str,
        description: str,
        detailedDescription: str,
        tags: strArr,
        image: str,
        images: strArr,
      }),
    )
    .optional(),
  gallery: z
    .array(
      loose({
        title: str,
        category: str,
        date: str,
        location: str,
        description: str,
        detailedDescription: str,
        technologies: strArr,
        credentialUrl: str,
        image: str,
        images: strArr,
      }),
    )
    .optional(),
  blogs: z
    .array(
      loose({
        title: str,
        category: str,
        date: str,
        readTime: str,
        snippet: str,
        content: str,
        tags: strArr,
      }),
    )
    .optional(),
  skills: z.array(loose({ category: str, skills: strArr })).optional(),
  resumes: z
    .array(loose({ title: str, filename: str, summary: str, pdfUrl: str, skills: strArr }))
    .optional(),
  about: loose({ avatarUrl: str }).optional(),
  metadata: loose({ timestamp: str }).optional(),
});

export type LegacyBackup = z.infer<typeof legacySchema>;

/** True when the JSON looks like an old-site backup (same test as the design's importer). */
export function isLegacyBackup(j: unknown): boolean {
  if (!j || typeof j !== 'object') return false;
  const o = j as Record<string, unknown>;
  return Array.isArray(o.projects) && Boolean(o.creativePortfolio || o.gallery || o.journey);
}

const fx = (t: string) => t.replace(/Long Description:\s*/, '').trim();
const pick = <T extends readonly string[]>(opts: T, v: string): T[number] | '' =>
  (opts as readonly string[]).includes(v.trim()) ? (v.trim() as T[number]) : '';
/** Accepts only site-relative paths or https URLs (data: URLs etc. are dropped). */
const asset = (v: string) => (/^\/(?!\/)\S*$/.test(v) || /^https:\/\/\S+$/i.test(v) ? v : '');
/** Normalises a link: bare domains such as `site.netlify.app/x` get https://; other schemes are dropped. */
export function normalizeLink(raw: string): string {
  const v = raw.trim();
  if (v === '' || /^https?:\/\/\S+$/i.test(v) || /^mailto:\S+$/i.test(v)) return v;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(v)) return `https://${v}`;
  return '';
}
const link = normalizeLink;
const shotsOf = (images: string[], ...singles: string[]) => {
  const list = images.length ? images : singles;
  return [...new Set(list.map(asset).filter(Boolean))].slice(0, 8);
};

/** Generates stable, unique item ids such as `p-intelli-query`. */
export function makeIdFactory(taken: Iterable<string> = []) {
  const used = new Set(taken);
  return (prefix: string, title: string) => {
    const base = `${prefix}-${slugify(title)}`.slice(0, 56).replace(/-+$/, '');
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };
}

/** Resume PDFs in the backup are embedded data URLs; they are migrated to /resume/<file>. */
export const LEGACY_RESUME_FILES: Record<string, string> = {
  'Dubbaka Sathwik Full Stack Developer Intern Resume.pdf':
    '/resume/Dubbaka_Sathwik_Full_Stack_Developer_Intern_Resume.pdf',
  'DubbakaSathwik_CV.pdf': '/resume/DubbakaSathwik_CV.pdf',
};

/**
 * Returns a new SiteContent whose list sections are replaced by the backup's items.
 * Sections missing from the backup keep the values from `base`. Hero, header, bot,
 * SEO and settings always come from `base`, because the old site had no matching data.
 */
export function fromLegacyBackup(raw: unknown, base: SiteContent): SiteContent {
  const j = legacySchema.parse(raw);
  const c: SiteContent = structuredClone(base);
  const id = makeIdFactory();
  const s = c.sections;

  if (j.projects)
    s.projects.items = j.projects.map((p) => ({
      id: id('p', p.title),
      title: p.title.trim(),
      cat: pick(PROJECT_CATS, p.category),
      year: p.year.trim(),
      status: pick(PROJECT_STATUS, p.status) || 'Completed',
      featured: p.featured,
      summary: fx(p.summary || p.description),
      long: fx(p.longDescription),
      tech: (p.technologies.length ? p.technologies : p.tags).filter((t) => t !== p.category),
      demo: link(p.demoUrl),
      github: link(p.githubUrl),
      shots: shotsOf(p.images, p.image, p.thumbnail),
    }));
  if (j.creativePortfolio)
    s.creative.items = j.creativePortfolio.map((x) => ({
      id: id('c', x.title),
      title: x.title.trim(),
      type: pick(CREATIVE_TYPES, x.category),
      date: x.completionDate,
      featured: x.featured,
      short: fx(x.shortDescription),
      detail: fx(x.detailedDescription),
      tools: x.softwareUsed,
      link: link(x.platformUrl),
      shots: shotsOf(x.images, x.thumbnail),
    }));
  if (j.journey)
    s.journey.items = j.journey.map((x) => ({
      id: id('j', x.title),
      year: x.year,
      title: x.title.trim(),
      org: x.organization.trim(),
      role: x.role,
      kind: pick(JOURNEY_KINDS, x.category),
      short: fx(x.description),
      detail: fx(x.detailedDescription),
      tags: x.tags,
      shots: shotsOf(x.images, x.image),
    }));
  if (j.gallery)
    s.certificates.items = j.gallery.map((g) => ({
      id: id('cert', g.title),
      title: g.title.trim(),
      cat: pick(CERT_CATS, g.category),
      date: g.date,
      org: g.location.trim(),
      desc: fx(g.description),
      detail: fx(g.detailedDescription),
      skills: g.technologies,
      credential: link(g.credentialUrl),
      shots: shotsOf(g.images, g.image),
    }));
  if (j.blogs)
    s.blog.items = j.blogs.map((b) => ({
      id: id('b', b.title),
      title: b.title.trim(),
      cat: b.category,
      date: b.date,
      read: b.readTime,
      snippet: b.snippet,
      content: b.content,
      tags: b.tags,
    }));
  if (j.skills)
    s.skills.items = j.skills.map((g) => ({ id: id('s', g.category), cat: g.category, items: g.skills }));
  if (j.resumes)
    s.resume.items = j.resumes.map((r) => ({
      id: id('r', r.title),
      title: r.title.trim(),
      ...(r.skills.length ? { note: r.skills.join(' · ') } : {}),
      file: LEGACY_RESUME_FILES[r.filename] ?? asset(r.pdfUrl),
      summary: r.summary.trim(),
    }));
  const photo = j.about ? asset(j.about.avatarUrl) : '';
  if (photo) s.about.fields.photo = photo;
  return c;
}
