/**
 * "AI fill" in the CMS item editors (owner request 2026-12-20): the owner pastes everything about a
 * project (or piece, milestone…); the AI extracts the form fields from it, leaves alone what the text
 * does not say, and the owner can chat to change the result before applying it. Shared by the server
 * (which cleans whatever the AI answers) and the CMS (which cleans it again before it touches a field).
 * The AI's answer is treated as untrusted: only known keys, only values that fit the field's type.
 */
import { z } from 'zod';

export const FILL_TYPES = ['text', 'url', 'num', 'select', 'area', 'rich', 'tags', 'bool'] as const;
export type FillType = (typeof FILL_TYPES)[number];

export const MAX_FILL_FIELDS = 24;
export const MAX_SOURCE = 12_000;
export const MAX_INSTRUCTION = 800;
export const LIMITS = {
  text: 200,
  area: 6_000,
  rich: 6_000,
  long: 40_000,
  url: 500,
  tag: 80,
  tags: 40,
} as const;

export const fillFieldSchema = z
  .object({
    k: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,30}$/),
    label: z.string().trim().min(1).max(80),
    type: z.enum(FILL_TYPES),
    /** may be written or rewritten from the text (summaries); other fields must be copied exactly */
    gen: z.boolean().optional(),
    /** a long free-text field (the full overview) */
    long: z.boolean().optional(),
    /** shorter than the usual limit (a year) */
    max: z.number().int().min(1).max(LIMITS.text).optional(),
    opts: z.array(z.string().min(1).max(60)).max(30).optional(),
  })
  .strict();
export type FillField = z.infer<typeof fillFieldSchema>;

export const fillRequestSchema = z
  .object({
    one: z.string().trim().min(1).max(40), // "project"
    fields: z.array(fillFieldSchema).min(1).max(MAX_FILL_FIELDS),
    /** everything the owner pasted */
    source: z.string().trim().min(1).max(MAX_SOURCE),
    /** values proposed so far in this session (when the owner is chatting to change them) */
    proposal: z.record(z.string(), z.unknown()).optional(),
    instruction: z.string().trim().max(MAX_INSTRUCTION).optional(),
  })
  .strict()
  .refine((r) => new Set(r.fields.map((f) => f.k)).size === r.fields.length, 'Duplicate field keys')
  .refine((r) => !r.instruction || r.proposal, 'An instruction needs the values it should change');
export type FillRequest = z.infer<typeof fillRequestSchema>;

const isHttp = (s: string) => {
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
};

/** The value if the AI's answer fits the field, or undefined (= "not found": the field is left alone). */
export function cleanValue(f: FillField, raw: unknown): unknown {
  if (raw === null || raw === undefined) return undefined;
  switch (f.type) {
    case 'text': {
      if (typeof raw !== 'string') return undefined;
      const s = raw.replace(/\s+/g, ' ').trim();
      return s && s.length <= (f.max ?? LIMITS.text) ? s : undefined;
    }
    case 'url': {
      if (typeof raw !== 'string') return undefined;
      const s = raw.trim();
      return s.length <= LIMITS.url && isHttp(s) ? s : undefined;
    }
    case 'num': {
      const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
      return Number.isFinite(n) ? n : undefined;
    }
    case 'select': {
      if (typeof raw !== 'string') return undefined;
      const want = raw.trim().toLowerCase();
      return f.opts?.find((o) => o.toLowerCase() === want);
    }
    case 'area':
    case 'rich': {
      if (typeof raw !== 'string') return undefined;
      const s = raw.trim();
      return s && s.length <= (f.long ? LIMITS.long : LIMITS.rich) ? s : undefined;
    }
    case 'tags': {
      const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : null;
      if (!list) return undefined;
      const out: string[] = [];
      for (const t of list) {
        if (typeof t !== 'string') continue;
        const s = t.trim();
        if (s && s.length <= LIMITS.tag && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
      }
      return out.length ? out.slice(0, LIMITS.tags) : undefined;
    }
    case 'bool':
      return typeof raw === 'boolean' ? raw : undefined;
  }
}

/** Keeps only known fields with usable values; everything else is reported as not found. */
export function cleanValues(fields: FillField[], raw: unknown) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const values: Record<string, unknown> = {};
  const missing: string[] = [];
  for (const f of fields) {
    const v = Object.prototype.hasOwnProperty.call(src, f.k) ? cleanValue(f, src[f.k]) : undefined;
    if (v === undefined) missing.push(f.k);
    else values[f.k] = v;
  }
  return { values, missing };
}

/** A one-line preview of a value for the review list. */
export function previewValue(v: unknown, max = 140): string {
  const s = Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v ?? '');
  const flat = s.replace(/\s+/g, ' ').trim();
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
}
