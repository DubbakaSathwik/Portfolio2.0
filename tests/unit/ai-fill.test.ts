import { describe, expect, it } from 'vitest';
import { cleanValue, cleanValues, fillRequestSchema, previewValue, type FillField } from '@/lib/ai-fill';

const F = (type: FillField['type'], extra: Partial<FillField> = {}): FillField => ({
  k: 'f',
  label: 'F',
  type,
  ...extra,
});

describe('cleanValue: only values that fit the field are used', () => {
  it('text: one tidy line, within its limit', () => {
    expect(cleanValue(F('text'), '  Portfolio   2.0 \n')).toBe('Portfolio 2.0');
    expect(cleanValue(F('text'), '')).toBeUndefined();
    expect(cleanValue(F('text'), 42)).toBeUndefined();
    expect(cleanValue(F('text'), 'x'.repeat(201))).toBeUndefined();
    expect(cleanValue(F('text', { max: 20 }), '2025')).toBe('2025');
    expect(cleanValue(F('text', { max: 20 }), 'Spring 2025 to Winter 2026')).toBeUndefined(); // too long for a year
  });
  it('url: a real http(s) link only', () => {
    expect(cleanValue(F('url'), ' https://github.com/a/b ')).toBe('https://github.com/a/b');
    for (const bad of [
      'javascript:alert(1)',
      'data:text/html,x',
      'github.com/a/b',
      'ftp://x.y',
      '',
      '[LINK]',
    ])
      expect(cleanValue(F('url'), bad)).toBeUndefined();
    expect(cleanValue(F('url'), 'https://a.b/' + 'x'.repeat(500))).toBeUndefined();
  });
  it('select: one of the options, matched without caring about case', () => {
    const sel = F('select', { opts: ['Full-Stack', 'AI/ML'] });
    expect(cleanValue(sel, 'full-stack')).toBe('Full-Stack');
    expect(cleanValue(sel, 'Robotics')).toBeUndefined();
    expect(cleanValue(F('select'), 'x')).toBeUndefined();
  });
  it('tags: a list of short unique strings (a comma string is split)', () => {
    expect(cleanValue(F('tags'), ['React', ' react ', 'Node', '', 5, null])).toEqual(['React', 'Node']);
    expect(cleanValue(F('tags'), 'Next.js, MongoDB')).toEqual(['Next.js', 'MongoDB']);
    expect(cleanValue(F('tags'), [])).toBeUndefined();
    expect(cleanValue(F('tags'), ['x'.repeat(81)])).toEqual(undefined);
    expect(
      cleanValue(
        F('tags'),
        Array.from({ length: 60 }, (_, i) => `t${i}`),
      ),
    ).toHaveLength(40);
  });
  it('num, bool, rich and area', () => {
    expect(cleanValue(F('num'), '7')).toBe(7);
    expect(cleanValue(F('num'), 'seven')).toBeUndefined();
    expect(cleanValue(F('bool'), true)).toBe(true);
    expect(cleanValue(F('bool'), 'true')).toBeUndefined();
    expect(cleanValue(F('rich'), ' A **bold** claim ')).toBe('A **bold** claim');
    expect(cleanValue(F('rich'), 'x'.repeat(6001))).toBeUndefined();
    expect(cleanValue(F('rich', { long: true }), 'x'.repeat(6001))).toHaveLength(6001);
    expect(cleanValue(F('area'), 'line 1\nline 2')).toBe('line 1\nline 2');
    expect(cleanValue(F('area'), undefined)).toBeUndefined();
  });
});

describe('cleanValues: unknown keys are dropped and the rest is reported as not found', () => {
  const fields: FillField[] = [
    { k: 'title', label: 'Project name', type: 'text' },
    { k: 'year', label: 'Year', type: 'text', max: 20 },
    { k: 'demo', label: 'Live demo link', type: 'url' },
  ];
  it('keeps usable values, lists the others as missing, and ignores extra keys', () => {
    const r = cleanValues(fields, { title: 'My app', demo: 'not a link', admin: true, __proto__: { x: 1 } });
    expect(r.values).toEqual({ title: 'My app' });
    expect(r.missing).toEqual(['year', 'demo']);
  });
  it('copes with an answer that is not an object', () => {
    for (const raw of [null, 'text', 5, [], undefined])
      expect(cleanValues(fields, raw)).toEqual({ values: {}, missing: ['title', 'year', 'demo'] });
  });
});

describe('request shape', () => {
  const base = {
    one: 'project',
    fields: [{ k: 'title', label: 'Project name', type: 'text' }],
    source: 'It is an app.',
  };
  const ok = (p: Record<string, unknown>) => fillRequestSchema.safeParse({ ...base, ...p }).success;
  it('accepts a first request and a chat request with its proposal', () => {
    expect(ok({})).toBe(true);
    expect(ok({ proposal: { title: 'A' }, instruction: 'Shorter' })).toBe(true);
  });
  it('rejects odd keys, other field types, an instruction without values, duplicates and oversized input', () => {
    expect(ok({ fields: [{ k: 'a b', label: 'x', type: 'text' }] })).toBe(false);
    expect(ok({ fields: [{ k: 'img', label: 'x', type: 'asset' }] })).toBe(false);
    expect(ok({ instruction: 'Shorter' })).toBe(false);
    expect(ok({ fields: [base.fields[0], base.fields[0]] })).toBe(false);
    expect(ok({ source: '' })).toBe(false);
    expect(ok({ source: 'x'.repeat(12_001) })).toBe(false);
    expect(ok({ extra: 1 })).toBe(false);
    expect(
      ok({ fields: Array.from({ length: 25 }, (_, i) => ({ k: `k${i}`, label: 'x', type: 'text' })) }),
    ).toBe(false);
  });
});

it('previewValue shows one short line', () => {
  expect(previewValue(['React', 'Node'])).toBe('React, Node');
  expect(previewValue(true)).toBe('Yes');
  expect(previewValue('a\n\n b')).toBe('a b');
  expect(previewValue('x'.repeat(300), 50)).toHaveLength(50);
});
