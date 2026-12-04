/**
 * Builds the initial site content from:
 * - the design handoff (design/handoff/data/site-content.json), the source for all TEXT
 *   (newer and curated);
 * - the old site's backup (data/legacy/…), the source for IMAGES, the profile photo and resume files.
 * Items are matched by normalised title. Pure function; scripts/build-seed.ts does the I/O.
 */
import { DEFAULT_BOT, DEFAULT_SEO, DEFAULT_SETTINGS, withDesignFields } from './defaults';
import { fromLegacyBackup, makeIdFactory, normalizeLink } from './legacy';
import { PAGE_SECTIONS, siteContentSchema, type SiteContent } from './schema';

type HandoffSection = { fields: Record<string, unknown>; items: Array<Record<string, unknown>> };
type Handoff = Record<string, HandoffSection>;

const ID_PREFIX: Record<string, string> = {
  hero: 'stat',
  skills: 's',
  projects: 'p',
  creative: 'c',
  journey: 'j',
  events: 'e',
  certificates: 'cert',
  press: 'press',
  blog: 'b',
  resume: 'r',
};
const TITLE_KEY: Record<string, string> = { hero: 'label', skills: 'cat' };
const LINK_KEYS = new Set(['demo', 'github', 'link', 'credential']);
const WITH_SHOTS = new Set(['projects', 'creative', 'journey', 'events', 'certificates']);
const norm = (t: unknown) =>
  String(t ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function fromHandoff(h: Handoff): SiteContent {
  const id = makeIdFactory();
  const sections = {} as Record<string, unknown>;
  for (const [key, sec] of Object.entries(h)) {
    const fields: Record<string, unknown> = { ...sec.fields };
    if (key === 'about') fields.photo = '';
    const items = sec.items.map((it) => {
      const out: Record<string, unknown> = { id: id(ID_PREFIX[key] ?? key, String(it[TITLE_KEY[key] ?? 'title'] ?? key)) };
      for (const [k, v] of Object.entries(it)) {
        if (k === 'shots') continue;
        out[k] = LINK_KEYS.has(k) && typeof v === 'string' ? normalizeLink(v) : v;
      }
      if (WITH_SHOTS.has(key)) out.shots = [];
      return out;
    });
    sections[key] = { on: true, fields, items };
  }
  withDesignFields(sections as Record<string, { fields: Record<string, unknown> }>);
  return {
    sections: sections as SiteContent['sections'],
    order: [...PAGE_SECTIONS],
    bot: structuredClone(DEFAULT_BOT),
    seo: structuredClone(DEFAULT_SEO),
    settings: structuredClone(DEFAULT_SETTINGS),
  };
}

export type SeedReport = { matchedShots: number; unmatched: string[]; itemsWithoutShots: string[] };

export function buildSeed(handoff: Handoff, legacy: unknown): { content: SiteContent; report: SeedReport } {
  const base = fromHandoff(handoff);
  const old = fromLegacyBackup(legacy, base);
  const report: SeedReport = { matchedShots: 0, unmatched: [], itemsWithoutShots: [] };

  for (const key of ['projects', 'creative', 'journey', 'certificates'] as const) {
    const byTitle = new Map(old.sections[key].items.map((it) => [norm(it.title), it.shots] as const));
    for (const it of base.sections[key].items) {
      const shots = byTitle.get(norm(it.title));
      if (shots === undefined) report.unmatched.push(`${key}: ${it.title}`);
      else if (shots.length) {
        it.shots = [...shots];
        report.matchedShots += shots.length;
      }
      if (!it.shots.length) report.itemsWithoutShots.push(`${key}: ${it.title}`);
    }
  }
  base.sections.about.fields.photo = old.sections.about.fields.photo;
  // Resume text comes from the handoff; the file path comes from the migrated PDFs.
  const files = new Map(old.sections.resume.items.map((r) => [norm(r.title), r.file] as const));
  for (const r of base.sections.resume.items) {
    const f = files.get(norm(r.title));
    r.file = f ?? '';
  }
  return { content: siteContentSchema.parse(base), report };
}
