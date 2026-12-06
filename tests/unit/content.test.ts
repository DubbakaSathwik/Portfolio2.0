import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { clip, parseRich, plainText, toBlocks } from '@/lib/content/rich';
import { isDetailKind, slugify, slugMap } from '@/lib/content/slug';
import { fromLegacyBackup, isLegacyBackup, normalizeLink } from '@/lib/content/legacy';
import { buildSeed, fromHandoff } from '@/lib/content/seed-build';
import { linkSchema, siteContentSchema, type SiteContent } from '@/lib/content/schema';
import seed from '@/content/seed.json';

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as unknown;
const HANDOFF = read('design/handoff/data/site-content.json') as Parameters<typeof fromHandoff>[0];
const LEGACY = read('data/legacy/portfolio-backup-2026-11-09.json');
const SEED = siteContentSchema.parse(seed);

describe('rich text', () => {
  it('parses bold+highlight and bold markers into parts', () => {
    expect(parseRich('A {bold & highlight}B{bold & highlight} C {bold}D{bold}')).toEqual([
      { t: 'A ', c: 'tx' },
      { t: 'B', c: 'hl' },
      { t: ' C ', c: 'tx' },
      { t: 'D', c: 'bd' },
    ]);
  });
  it('understands **bold**, ##highlight## and __underline__ (owner request)', () => {
    expect(parseRich('I build **fast** ##AI apps## with __care__.')).toEqual([
      { t: 'I build ', c: 'tx' },
      { t: 'fast', c: 'bd' },
      { t: ' ', c: 'tx' },
      { t: 'AI apps', c: 'hl' },
      { t: ' with ', c: 'tx' },
      { t: 'care', c: 'ul' },
      { t: '.', c: 'tx' },
    ]);
    expect(plainText('**a** ##b## __c__ {bold}d{bold}')).toBe('a b c d');
    // a blog "### heading" is not a highlight
    expect(toBlocks('### Title\nText').map((b) => b.kind)).toEqual(['h', 'p']);
    expect(plainText('### Title')).toBe('### Title');
  });
  it('accepts the typo variants found in the legacy backup', () => {
    expect(parseRich('{bold &highlight}x{bold &highlight}')).toEqual([{ t: 'x', c: 'hl' }]);
    expect(parseRich('{highlight}y{highlight}')).toEqual([{ t: 'y', c: 'hl' }]);
    expect(parseRich('{ BOLD }z{bold}')).toEqual([{ t: 'z', c: 'bd' }]);
  });
  it('keeps HTML as literal text (rendered as text nodes, never markup)', () => {
    expect(parseRich('<img src=x onerror=alert(1)>')).toEqual([
      { t: '<img src=x onerror=alert(1)>', c: 'tx' },
    ]);
  });
  it('strips markers for plain text and clips at a word boundary', () => {
    expect(plainText('{bold}Hi{bold} there')).toBe('Hi there');
    expect(clip('one two three four five', 14)).toBe('one two three…');
    expect(clip('short', 14)).toBe('short');
  });
  it('turns ### lines into headings and blank lines into paragraphs', () => {
    const b = toBlocks('Intro text\n\n### Part two\nMore {bold}text{bold}');
    expect(b.map((x) => x.kind)).toEqual(['p', 'h', 'p']);
    expect(b[1]!.text).toBe('Part two');
  });
});

describe('slugs', () => {
  it('slugifies like the design (ampersands, accents, length)', () => {
    expect(slugify('Cobra Core & Tech')).toBe('cobra-core-and-tech');
    expect(slugify('Café – Déjà vu!')).toBe('cafe-deja-vu');
    expect(slugify('')).toBe('page');
    expect(slugify('x'.repeat(100)).length).toBeLessThanOrEqual(60);
  });
  it('gives every item a unique slug and honours custom SEO slugs', () => {
    const c = structuredClone(SEED);
    const items = c.sections.projects.items;
    items[1] = { ...items[1]!, title: items[0]!.title };
    items[2] = { ...items[2]!, seo: { slug: 'custom-one' } };
    const keys = [...slugMap(c, 'projects').keys()];
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('intelli-query-2');
    expect(keys).toContain('custom-one');
  });
  it('only knows the five detail kinds', () => {
    expect(['projects', 'events', 'creative', 'achievements', 'blog'].every(isDetailKind)).toBe(true);
    expect(isDetailKind('constructor')).toBe(false);
    expect(isDetailKind('cms')).toBe(false);
  });
});

describe('links', () => {
  it('accepts https, mailto and site paths; rejects other schemes', () => {
    for (const ok of ['', 'https://a.dev/x', 'http://a.dev', 'mailto:a@b.c', '/resume/cv.pdf'])
      expect(linkSchema.safeParse(ok).success, ok).toBe(true);
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', 'ftp://a', 'https://a b'])
      expect(linkSchema.safeParse(bad).success, bad).toBe(false);
  });
  it('normalises bare domains and drops unsafe links', () => {
    expect(normalizeLink('cobracore.netlify.app')).toBe('https://cobracore.netlify.app');
    expect(normalizeLink(' https://x.dev ')).toBe('https://x.dev');
    expect(normalizeLink('javascript:alert(1)')).toBe('');
  });
});

describe('legacy backup converter', () => {
  const base = fromHandoff(HANDOFF);
  it('recognises the old backup format', () => {
    expect(isLegacyBackup(LEGACY)).toBe(true);
    expect(isLegacyBackup({ projects: [] })).toBe(false);
    expect(isLegacyBackup(null)).toBe(false);
  });
  it('converts every list section into valid new content', () => {
    const c = fromLegacyBackup(LEGACY, base);
    expect(siteContentSchema.safeParse(c).success).toBe(true);
    expect(c.sections.projects.items).toHaveLength(8);
    expect(c.sections.creative.items).toHaveLength(6);
    expect(c.sections.journey.items).toHaveLength(10);
    expect(c.sections.certificates.items).toHaveLength(9);
    expect(c.sections.blog.items).toHaveLength(3);
    expect(c.sections.skills.items).toHaveLength(7);
  });
  it('keeps images as shots and maps embedded resume PDFs to migrated files', () => {
    const c = fromLegacyBackup(LEGACY, base);
    const intelli = c.sections.projects.items.find((p) => p.title === 'INTELLI-Query')!;
    expect(intelli.shots.length).toBeGreaterThan(0);
    expect(intelli.shots.every((s) => s.startsWith('/uploads/'))).toBe(true);
    expect(c.sections.resume.items.map((r) => r.file)).toEqual([
      '/resume/Dubbaka_Sathwik_Full_Stack_Developer_Intern_Resume.pdf',
      '/resume/DubbakaSathwik_CV.pdf',
    ]);
    // data: URLs never survive conversion
    expect(JSON.stringify(c)).not.toContain('data:application/pdf');
  });
  it('drops unknown select values instead of failing', () => {
    const raw = structuredClone(LEGACY) as { projects: Array<Record<string, unknown>> };
    raw.projects[0]!.category = 'Not a category';
    raw.projects[0]!.githubUrl = 'javascript:alert(1)';
    const c = fromLegacyBackup(raw, base);
    expect(c.sections.projects.items[0]!.cat).toBe('');
    expect(c.sections.projects.items[0]!.github).toBe('');
  });
});

describe('seed', () => {
  it('builds valid content with text from the handoff and images from the legacy backup', () => {
    const { content, report } = buildSeed(HANDOFF, LEGACY);
    expect(report.unmatched).toEqual([]);
    expect(report.matchedShots).toBeGreaterThan(40);
    expect(content.sections.hero.fields.tagline).toBe('Developer by Curiosity. Creator by Passion.');
  });
  it('committed seed.json is valid and has unique item ids', () => {
    const ids = Object.values(SEED.sections).flatMap((s) =>
      (s.items as Array<{ id: string }>).map((i) => i.id),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('rejects duplicate ids, bad order and unknown keys', () => {
    const dup: SiteContent = structuredClone(SEED);
    dup.sections.blog.items[1]!.id = dup.sections.blog.items[0]!.id;
    expect(siteContentSchema.safeParse(dup).success).toBe(false);
    const order = structuredClone(SEED);
    order.order[1] = order.order[0]!;
    expect(siteContentSchema.safeParse(order).success).toBe(false);
    const extra = structuredClone(SEED) as unknown as Record<string, unknown>;
    extra.$where = 'x';
    expect(siteContentSchema.safeParse(extra).success).toBe(false);
  });
});
