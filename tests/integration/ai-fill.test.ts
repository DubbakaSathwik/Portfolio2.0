/** CMS "AI fill": extracts item fields from pasted text. The AI provider's HTTP is stubbed. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as fill from '@/app/api/v1/admin/ai/fill/route';
import { resetEnvCache } from '@/server/env';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase } from '../support/db';

const GROQ = /^https:\/\/api\.groq\.com\//;
const answer = (content: unknown) =>
  ok({
    choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }],
  });

const FIELDS = [
  { k: 'title', label: 'Project name', type: 'text' },
  { k: 'cat', label: 'Category', type: 'select', opts: ['Full-Stack', 'AI/ML'] },
  { k: 'year', label: 'Year', type: 'text', max: 20 },
  { k: 'summary', label: 'Card summary', type: 'rich', gen: true },
  { k: 'tech', label: 'Tech stack', type: 'tags', gen: true },
  { k: 'github', label: 'GitHub link', type: 'url' },
];
const SOURCE =
  'Portfolio 2.0 is my full-stack portfolio built with Next.js and MongoDB. Code: https://github.com/DubbakaSathwik/Portfolio2.0';

let H: Record<string, string>;
let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});
afterEach(() => {
  restore();
  restore = () => {};
  delete process.env.GROQ_API_KEY;
  resetEnvCache();
});
const withAi = (reply: unknown) => {
  process.env.GROQ_API_KEY = 'g';
  resetEnvCache();
  const sent: Array<{ messages: Array<{ role: string; content: string }> }> = [];
  const s = stubFetch([
    { match: GROQ, respond: (_u, init) => (sent.push(JSON.parse(String(init?.body))), answer(reply)) },
  ]);
  restore = s.restore;
  return sent;
};
const post = (body: unknown, headers = H) => call(fill.POST, { method: 'POST', headers, body });

describe('AI fill', () => {
  it('needs an admin and an AI provider', async () => {
    expect((await post({ one: 'project', fields: FIELDS, source: SOURCE }, {})).status).toBe(401);
    expect((await post({ one: 'project', fields: FIELDS, source: SOURCE })).status).toBe(503);
  });

  it('returns the fields it found, lists the rest as not found, and drops anything that does not fit', async () => {
    const sent = withAi({
      values: {
        title: 'Portfolio 2.0',
        cat: 'full-stack', // matched without caring about case
        summary: 'A **full-stack** portfolio.',
        tech: ['Next.js', 'MongoDB'],
        github: 'https://github.com/DubbakaSathwik/Portfolio2.0',
        year: 'Spring 2025 to Winter 2026 and beyond', // too long for a year → not found
        isAdmin: true, // not a field of this form → dropped
      },
      notes: 'Filled most fields; no year in your text.',
    });
    const r = await post({ one: 'project', fields: FIELDS, source: SOURCE });
    expect(r.status).toBe(200);
    expect(r.json.values).toEqual({
      title: 'Portfolio 2.0',
      cat: 'Full-Stack',
      summary: 'A **full-stack** portfolio.',
      tech: ['Next.js', 'MongoDB'],
      github: 'https://github.com/DubbakaSathwik/Portfolio2.0',
    });
    expect(r.json.missing).toEqual(['year']);
    expect(r.json.notes).toBe('Filled most fields; no year in your text.');
    // what the AI was told: the fields, the rules, and the owner's text
    const m = sent[0]!.messages;
    expect(m[0]!.content).toContain('"year" (Year)');
    expect(m[0]!.content).toContain('exactly one of: "Full-Stack", "AI/ML"');
    expect(m[0]!.content).toContain('leave that key OUT');
    expect(m[1]!.content).toContain(SOURCE);
    expect(m[1]!.content).not.toContain('Values proposed so far');
  });

  it('a chat request sends the values so far and the instruction', async () => {
    const sent = withAi({ values: { title: 'Portfolio 2.0', year: '2025' }, notes: 'Set the year.' });
    const r = await post({
      one: 'project',
      fields: FIELDS,
      source: SOURCE,
      proposal: { title: 'Portfolio 2.0' },
      instruction: 'the year is 2025',
    });
    expect(r.json.values).toEqual({ title: 'Portfolio 2.0', year: '2025' });
    const m = sent[0]!.messages;
    expect(m[0]!.content).toContain('change the values you proposed');
    expect(m[1]!.content).toContain('Values proposed so far:\n{"title":"Portfolio 2.0"}');
    expect(m[1]!.content).toContain("The owner's instruction:\nthe year is 2025");
  });

  it('survives a reply that is not the expected shape, and refuses an unreadable one', async () => {
    withAi({ values: 'nothing', notes: 5 });
    const r = await post({ one: 'project', fields: FIELDS, source: SOURCE });
    expect(r.status).toBe(200);
    expect(r.json.values).toEqual({});
    expect(r.json.missing).toHaveLength(FIELDS.length);
    expect(r.json.notes).toBe('');
    restore();
    withAi('I could not do that, sorry.');
    const bad = await post({ one: 'project', fields: FIELDS, source: SOURCE });
    expect(bad.status).not.toBe(200);
    expect(JSON.stringify(bad.json)).toContain('could not be read');
  });

  it('refuses bad requests before anything reaches the AI', async () => {
    const sent = withAi({ values: {} });
    const bad = [
      { one: 'project', fields: FIELDS, source: '' },
      { one: 'project', fields: [], source: SOURCE },
      { one: 'project', fields: FIELDS, source: SOURCE, instruction: 'x' }, // instruction without values
      { one: 'project', fields: [{ k: 'a', label: 'a', type: 'asset' }], source: SOURCE },
      { one: 'project', fields: FIELDS, source: SOURCE, extra: 1 },
      { one: 'project', fields: FIELDS, source: 'x'.repeat(12_001) },
    ];
    for (const b of bad) expect((await post(b)).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});
