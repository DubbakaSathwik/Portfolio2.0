import 'server-only';
import { usage } from '../repositories/usage';
import { z } from 'zod';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { fetchFailure } from '../http/fetch-error';
import { log } from '../log';

/**
 * "Ask AI" writing suggestions for the CMS (REQ-112), via the Gemini REST API
 * (generateContent, structured JSON output). Admin-only and rate-limited by the route.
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
        ? 'You may wrap the 1–3 most important phrases as {bold & highlight}phrase{bold & highlight}. No other markup.'
        : 'Plain text only, no markdown.';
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
  const e = env();
  if (!e.GEMINI_API_KEY)
    throw new ApiError(
      'NOT_CONFIGURED',
      'AI is not connected yet. Add a Gemini API key in the site settings.',
    );
  let res: Response;
  try {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${e.GEMINI_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': e.GEMINI_API_KEY },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: buildPrompt(r) }] }],
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 2_048,
            responseMimeType: 'application/json',
            responseSchema: {
              type: 'OBJECT',
              properties: { options: { type: 'ARRAY', items: { type: 'STRING' } } },
              required: ['options'],
            },
          },
        }),
        signal: AbortSignal.timeout(AI_TIMEOUT_SEC * 1000),
      },
    );
  } catch (err) {
    const f = fetchFailure(err, 'Gemini', AI_TIMEOUT_SEC);
    log.error('ai.unreachable', err, { code: f.code });
    throw new ApiError(
      'UPSTREAM_FAILED',
      `${f.message} ${
        f.code === 'TIMEOUT'
          ? 'Try again; if it keeps happening, run System check → Ask AI, or set GEMINI_MODEL to a faster model.'
          : 'Check your connection and run System check → Ask AI.'
      }`,
    );
  }
  await usage.bump('ai'); // every request Gemini answered counts toward its quota

  if (!res.ok) {
    log.warn('ai.rejected', { status: res.status });
    throw new ApiError(
      'UPSTREAM_FAILED',
      res.status === 429
        ? 'The AI quota is used up for now. Try again later.'
        : res.status === 404
          ? `The model "${e.GEMINI_MODEL}" does not exist any more. Set GEMINI_MODEL to a current model (System check → Ask AI).`
          : res.status === 400 || res.status === 401 || res.status === 403
            ? 'Google refused the request: check GEMINI_API_KEY (System check → Ask AI).'
            : `The AI service returned an error (${res.status}). Try again in a moment.`,
    );
  }
  const body = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  try {
    return outSchema.parse(JSON.parse(text)).options.map((o) => o.trim());
  } catch {
    throw new ApiError('UPSTREAM_FAILED', 'The AI answer could not be read. Try again.');
  }
}
