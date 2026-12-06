import { describe, expect, it } from 'vitest';
import seed from '@/content/seed.json';
import { siteContentSchema } from '@/lib/content/schema';
import { csvExport, mdExport } from '@/lib/content/export';
import {
  buildLlms,
  buildRobots,
  buildSitemap,
  detailEntries,
  itemJsonLd,
  ldJson,
  personJsonLd,
} from '@/lib/seo';
import { isPrivateAddress } from '@/server/services/links';
import { buildPrompt } from '@/server/services/ai';

const SEED = siteContentSchema.parse(seed);

describe('discovery files', () => {
  it('sitemap lists home + every detail page with escaped URLs and images', () => {
    const xml = buildSitemap(SEED, new Date('2026-12-05T00:00:00Z'));
    const n = detailEntries(SEED).length;
    expect(xml.match(/<url>/g)).toHaveLength(n + 1);
    expect(xml).toContain('<loc>https://dubbakasathwik.in/projects/intelli-query</loc>');
    expect(xml).toContain('<image:loc>https://dubbakasathwik.in/uploads/');
    expect(xml).not.toMatch(/&(?!amp;|lt;|gt;|quot;|apos;)/);
  });
  it('hidden sections are left out of the sitemap', () => {
    const c = structuredClone(SEED);
    c.sections.blog.on = false;
    expect(buildSitemap(c)).not.toContain('/blog/');
  });
  it('robots.txt blocks /cms and /api and honours AI-crawler toggles', () => {
    const c = structuredClone(SEED);
    c.seo.bots.GPTBot = false;
    const r = buildRobots(c);
    expect(r).toContain('Disallow: /cms');
    expect(r).toContain('Disallow: /api/');
    expect(r).toMatch(/User-agent: GPTBot\nDisallow: \//);
    expect(r).toMatch(/User-agent: CCBot\nDisallow: \//); // off by default
    expect(r).not.toMatch(/User-agent: ClaudeBot/);
    expect(r).toContain('Sitemap: https://dubbakasathwik.in/sitemap.xml');
  });
  it('robots.txt ignores unsafe extra lines', () => {
    const c = structuredClone(SEED);
    c.seo.extraRobots = 'Disallow: /private/\nUser-agent: *\nAllow: /\n<script>';
    const r = buildRobots(c);
    expect(r).toContain('Disallow: /private/');
    expect(r).not.toContain('<script>');
  });
  it('llms.txt summarises the person and links items', () => {
    const t = buildLlms(SEED);
    expect(t.startsWith('# Dubbaka Sathwik')).toBe(true);
    expect(t).toContain('## Projects');
    expect(t).toContain('(https://dubbakasathwik.in/projects/intelli-query)');
  });
  it('JSON-LD is valid JSON and cannot break out of its script tag', () => {
    const e = detailEntries(SEED)[0]!;
    const evil = structuredClone(SEED);
    evil.seo.person.name = '</script><script>alert(1)</script>';
    const s = ldJson(personJsonLd(evil));
    expect(s).not.toContain('</script>');
    expect(JSON.parse(s).name).toBe('</script><script>alert(1)</script>');
    expect(itemJsonLd(SEED, e)['@type']).toBe('SoftwareSourceCode');
  });
});

describe('exports', () => {
  it('CSV has one row per item and neutralises spreadsheet formulas', () => {
    const c = structuredClone(SEED);
    c.sections.blog.items[0]!.title = '=HYPERLINK("http://evil")';
    const csv = csvExport(c);
    const items = Object.values(c.sections).reduce((n, s) => n + s.items.length, 0);
    expect(csv.trim().split('\r\n')).toHaveLength(
      items - c.sections.hero.items.length + c.sections.hero.items.length + 1 - 0,
    );
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
  it('Markdown export contains visible sections only', () => {
    const c = structuredClone(SEED);
    c.sections.press.on = false;
    const md = mdExport(c);
    expect(md).toContain('## Technical projects');
    expect(md).not.toContain('## Features & press');
  });
});

describe('link checker SSRF guard', () => {
  it('flags private, loopback, link-local and metadata addresses', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.2.3',
      '172.16.0.1',
      '192.168.1.1',
      '169.254.169.254',
      '0.0.0.0',
      '100.64.0.1',
      '::1',
      'fd00::1',
      'fe80::1',
      '::ffff:127.0.0.1',
    ])
      expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700::1111']) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});

describe('AI prompt', () => {
  it('asks for 3 options, forbids invented facts and includes the owner instruction', () => {
    const p = buildPrompt({
      field: 'Card summary',
      section: 'Projects › X',
      current: 'Old',
      context: '',
      instruction: 'shorter',
      tone: 'Concise',
      kind: 'rich',
    });
    expect(p).toContain('exactly 3');
    expect(p).toContain('do not invent facts');
    expect(p).toContain('[RESULT]');
    expect(p).toContain('Instruction from the owner: shorter');
    expect(p).toContain('##text##'); // the site's marks (MARKS_RULE)
    expect(p).toContain('**text**');
  });
});
