import { describe, expect, it } from 'vitest';
import seed from '@/content/seed.json';
import { siteContentSchema } from '@/lib/content/schema';
import { directory, guessSections, siteSections } from '@/lib/site/ai-context';

const c = siteContentSchema.parse(seed);

describe('website AI context', () => {
  it('turns visible sections into plain text without links, images or ids', () => {
    const secs = siteSections(c);
    const projects = secs.find((s) => s.key === 'projects')!;
    expect(projects.label).toBe('Projects');
    expect(projects.text).toMatch(/INTELLI-Query/);
    expect(projects.text).not.toMatch(/https?:\/\//);
    expect(projects.text).not.toMatch(/p-intelli-query/); // ids are left out
    expect(projects.text).not.toMatch(/\{bold/); // rich-text markers become plain text
    expect(projects.titles).toContain('INTELLI-Query');
    for (const s of secs) expect(s.text.length).toBeLessThanOrEqual(6001);
  });
  it('hidden sections are left out for visitors, included for the CMS', () => {
    const hidden = structuredClone(c);
    hidden.sections.blog.on = false;
    expect(siteSections(hidden).some((s) => s.key === 'blog')).toBe(false);
    expect(siteSections(hidden, { includeHidden: true }).some((s) => s.key === 'blog')).toBe(true);
  });
  it('the directory lists each section with its item titles', () => {
    const d = directory(siteSections(c));
    expect(d).toMatch(/^hero — Home/m);
    expect(d).toMatch(/^projects — Projects: .*INTELLI-Query/m);
  });
  it('guesses sections from the question when the router cannot', () => {
    const secs = siteSections(c);
    expect(guessSections('Tell me about INTELLI-Query', secs)).toContain('projects');
    expect(guessSections('which certificates?', secs)).toContain('certificates');
    expect(guessSections('hmm', secs)).toEqual(['about', 'projects']);
  });
});
