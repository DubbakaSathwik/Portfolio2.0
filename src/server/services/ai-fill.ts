import 'server-only';
import { cleanValues, type FillField, type FillRequest } from '@/lib/ai-fill';
import { MARKS_RULE } from '@/lib/content/marks';
import { ApiError } from '../http/errors';
import { complete, firstJson, type ChatMsg } from './llm';

/** Netlify functions stop after about 26 seconds. */
const TIMEOUT_MS = 25_000;

const typeRule = (f: FillField): string => {
  switch (f.type) {
    case 'text':
      return `one line of plain text${f.max ? `, at most ${f.max} characters` : ''}`;
    case 'url':
      return 'a full http(s) link exactly as written in the text';
    case 'num':
      return 'a number';
    case 'select':
      return `exactly one of: ${(f.opts ?? []).map((o) => JSON.stringify(o)).join(', ')}`;
    case 'area':
      return 'plain text, may use line breaks';
    case 'rich':
      return `text with marks (${f.long ? 'a fuller overview, several short paragraphs' : 'one or two sentences'})`;
    case 'tags':
      return 'an array of short strings';
    case 'bool':
      return 'true or false';
  }
};

export function buildFillMessages(r: FillRequest, tone: string): ChatMsg[] {
  const fieldList = r.fields
    .map(
      (f) =>
        `- "${f.k}" (${f.label}): ${typeRule(f)}${f.gen ? '. May be written from the text.' : '. Copy it, do not rewrite.'}`,
    )
    .join('\n');
  const refine = Boolean(r.proposal);
  const system = [
    `You fill in the form for one ${r.one} of a developer's portfolio website from the text the owner pastes.`,
    'Answer with JSON only, exactly {"values": {"<key>": <value>, …}, "notes": "<one or two short sentences to the owner>"}. No other keys, no prose, no code fences.',
    'Use ONLY facts in the owner\'s text. If the text does not say a field, leave that key OUT of "values" (never guess, never invent numbers, dates, links, employers or results). Placeholders such as "[YEAR]" are not allowed: leave the key out.',
    `Tone for written fields: ${tone}. ${MARKS_RULE}`,
    'In "notes", say in plain words what you filled and which fields you could not find in the text.',
    refine
      ? 'The owner is now asking you to change the values you proposed. Apply the instruction, keep everything else as it is, and return ALL the values (changed and unchanged). The instruction may also contain new facts.'
      : '',
    'Fields:\n' + fieldList,
  ]
    .filter(Boolean)
    .join('\n\n');
  const user = [
    `The owner's text about this ${r.one}:\n"""\n${r.source}\n"""`,
    refine ? `Values proposed so far:\n${JSON.stringify(r.proposal)}` : '',
    r.instruction ? `The owner's instruction:\n${r.instruction}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  return [
    { role: 'system', content: system },
    { role: 'user', content: user },
  ];
}

export type FillResult = { values: Record<string, unknown>; missing: string[]; notes: string };

/** Asks the AI, then keeps only what fits each field: the rest is reported as not found. */
export async function fillFields(r: FillRequest, tone: string): Promise<FillResult> {
  const { text } = await complete('cms', buildFillMessages(r, tone), {
    maxTokens: 2600,
    temperature: 0.2,
    timeoutMs: TIMEOUT_MS,
    json: true,
  });
  let raw: unknown;
  try {
    raw = firstJson(text);
  } catch {
    throw new ApiError('UPSTREAM_FAILED', 'The AI answer could not be read. Try again.');
  }
  const obj = raw && typeof raw === 'object' ? (raw as { values?: unknown; notes?: unknown }) : {};
  const { values, missing } = cleanValues(r.fields, obj.values);
  const notes = typeof obj.notes === 'string' ? obj.notes.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
  return { values, missing, notes };
}
