import { describe, expect, it } from 'vitest';
import { buildEvidence, buildWilderConfig, skillKey } from '@/bot/config';
import { siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { buildView } from '@/lib/site/view';
import seed from '@/content/seed.json';

const base = () => siteContentSchema.parse(structuredClone(seed)) as SiteContent;

describe('Wilder config from content', () => {
  it('maps skill synonyms onto the matcher keys', () => {
    expect(skillKey('Node.js')).toBe('node');
    expect(skillKey(' React.js ')).toBe('react');
    expect(skillKey('Firebase')).toBe('firebase');
  });

  it('derives role-matcher evidence from skills and project tech, so new projects count', () => {
    const c = base();
    const p = structuredClone(c.sections.projects.items[0]!);
    c.sections.projects.items.push({ ...p, id: 'new-proj', title: 'Brand New App', tech: ['Rust'] });
    const ev = buildEvidence(c);
    expect(ev.rust).toContain('Brand New App');
    expect(ev['full-stack']).toMatch(/project/);
  });

  it('builds sections, tour, FAQ, lines and resume links from the CMS', () => {
    const c = base();
    c.bot.tour = [
      { sec: 'projects', msg: 'Look at these', action: 'Open first popup' },
      { sec: 'press', msg: 'Hidden while Press is empty', action: 'Wave' },
    ];
    c.bot.faq = [
      { q: 'Q?', a: 'A.' },
      { q: ' ', a: 'blank question is dropped' },
    ];
    c.bot.sections = c.bot.sections.map((s) =>
      s.id === 'skills' ? { ...s, on: false, arrival: 'Bike', line: 'Skills time!' } : s,
    );
    const view = buildView(c);
    const cfg = buildWilderConfig({ bot: c.bot, nav: view.nav, content: c, resumes: view.resumes });
    expect(cfg.secs[0]).toEqual({ id: 'home', label: 'Home' });
    expect(cfg.tour).toEqual([{ sec: 'projects', text: 'Look at these', pose: 'point', focus: true }]);
    expect(cfg.qa).toEqual([{ label: 'Q?', a: 'A.', go: null }]);
    expect(cfg.cfg?.off.skills).toBe(true);
    expect(cfg.cfg?.arrival.skills).toBe('Bike');
    expect(cfg.cfg?.secLines.skills).toBe('Skills time!');
    for (const r of cfg.resumes ?? []) expect(r.href).toMatch(/^\/api\/v1\/resume\/|^$/);
  });
});
