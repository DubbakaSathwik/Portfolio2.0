import 'server-only';
import { z } from 'zod';
import { ApiError } from '../http/errors';
import { complete, firstJson } from './llm';
import { MARKS_RULE } from '@/lib/content/marks';

/**
 * "Ask AI" writing suggestions for the CMS (REQ-112), through the provider chain in llm.ts
 * (Groq first, then NVIDIA, then Gemini). Admin-only and rate-limited by the route.
 * The model is told to keep placeholders in [BRACKETS] instead of inventing facts.
 */
/** Netlify functions stop after about 26 seconds, so the request must finish before that. */
const AI_TIMEOUT_SEC = 25;

export const aiRequestSchema = z
  .object({
    field: z.string().trim().min(1).max(80), // e.g. "Card summary"
    section: z.string().trim().max(60).default(''), // e.g. "Projects › INTELLI-Query"
    current: z.string().max(6_000).default(''),
    context: z.string().max(4_000).default(''), // other fields of the same item
    instruction: z.string().max(500).default(''),
    tone: z.enum(['Professional', 'Friendly', 'Concise', 'Playful']).default('Professional'),
    kind: z.enum(['text', 'rich', 'tags', 'area']).default('text'),
  })
  .strict();
export type AiRequest = z.infer<typeof aiRequestSchema>;

const outSchema = z.object({ options: z.array(z.string().min(1).max(8_000)).min(1).max(3) });

export function buildPrompt(r: AiRequest): string {
  const fmt =
    r.kind === 'tags'
      ? 'Each option is a comma-separated list of short tags.'
      : r.kind === 'rich'
        ? MARKS_RULE
        : r.kind === 'text'
          ? 'Plain text only: one line, no marks.'
          : MARKS_RULE;
  return [
    'You write copy for the personal portfolio website of Dubbaka Sathwik, a CSIT student, full-stack developer and creative designer from Hyderabad, India.',
    `Write exactly 3 alternative versions of the field "${r.field}"${r.section ? ` in ${r.section}` : ''}.`,
    `Tone: ${r.tone}. ${fmt}`,
    'Rules: do not invent facts, numbers, employers, awards, dates or links. Where a specific fact is needed but not given, write a placeholder in square brackets such as [RESULT] or [YEAR].',
    'Keep a similar length to the current text unless the instruction says otherwise. British/Indian English spelling.',
    r.instruction ? `Instruction from the owner: ${r.instruction}` : '',
    r.context ? `Facts you may use (other fields of this item):\n${r.context}` : '',
    `Current text:\n${r.current || '(empty)'}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function suggest(r: AiRequest): Promise<string[]> {
  const { text } = await complete(
    'cms',
    [
      {
        role: 'system',
        content:
          'You are a careful copywriter. Answer with JSON only, exactly {"options": ["…", "…", "…"]}: three alternatives, no other keys, no prose.',
      },
      { role: 'user', content: buildPrompt(r) },
    ],
    { maxTokens: 1600, temperature: 0.8, timeoutMs: AI_TIMEOUT_SEC * 1000, json: true },
  );
  try {
    return outSchema.parse(firstJson(text)).options.map((o) => o.trim());
  } catch {
    throw new ApiError('UPSTREAM_FAILED', 'The AI answer could not be read. Try again.');
  }
}
