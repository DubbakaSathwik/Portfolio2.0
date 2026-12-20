import { z } from 'zod';
import { MAX_FOLLOWUPS, validFollowUpShape } from '@/lib/ai-chat';
import { MARKS_RULE } from '@/lib/content/marks';
import { PAGE_SECTIONS } from '@/lib/content/schema';
import { siteSections } from '@/lib/site/ai-context';
import { adminRoute } from '@/server/http/admin-route';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { rateLimit } from '@/server/services/guards';
import { streamChat, type ChatMsg } from '@/server/services/llm';

export const dynamic = 'force-dynamic';

const schema = z
  .object({
    messages: z
      .array(
        z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(6_000) }).strict(),
      )
      .min(1)
      .max(MAX_FOLLOWUPS * 2 + 1)
      // 0–3 question/answer pairs the owner chose to follow up on, then the new question
      .refine(validFollowUpShape, 'Send the new question after at most 3 question/answer pairs.'),
    /** sections to give the AI; empty = the whole site */
    sections: z.array(z.enum(PAGE_SECTIONS)).max(PAGE_SECTIONS.length).default([]),
    tone: z.enum(['Professional', 'Friendly', 'Concise', 'Playful']).default('Professional'),
  })
  .strict();

/**
 * CMS AI assistant (owner request 2026-12-05): a question about the owner's draft content, with the
 * chosen sections as context. The AI keeps no history: a new question goes alone, plus (since
 * 2026-12-20) at most 3 earlier question/answer pairs the owner pressed "Follow up" on.
 * Streams the answer as plain text (Groq → NVIDIA → Gemini).
 */
export const POST = adminRoute('ai.chat', {}, async (req, admin) => {
  const body = await readJson(req, schema, 128 * 1024);
  await rateLimit(req, 'ai', admin.uid);
  const draft = await contentRepo.getDraft(admin);
  const all = draft ? siteSections(draft.data, { includeHidden: true }) : [];
  const chosen = body.sections.length ? all.filter((s) => body.sections.includes(s.key)) : all;
  const budget = body.sections.length ? 6_000 : 2_500; // whole site: a shorter extract per section
  const msgs: ChatMsg[] = [
    {
      role: 'system',
      content: [
        "You are the writing assistant inside the owner's portfolio CMS (Dubbaka Sathwik: CSIT student, full-stack developer and creative designer).",
        `Tone: ${body.tone}. Short lists with "- " are fine. When asked to write copy, give it ready to paste, without preamble.`,
        MARKS_RULE,
        'Use the content below as the facts. Never invent employers, numbers, dates, awards or links: write placeholders like [RESULT] instead.',
        '',
        ...chosen.map((s) => `### ${s.label}\n${s.text.slice(0, budget)}`),
      ].join('\n'),
    },
    ...body.messages,
  ];
  const it = streamChat('cms', msgs, { maxTokens: 1200, temperature: 0.7, timeoutMs: 24_000 });
  const first = await it.next(); // provider errors become a normal JSON error
  const enc = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(ctl) {
      if (first.done) ctl.close();
      else ctl.enqueue(enc.encode(first.value));
    },
    async pull(ctl) {
      try {
        const n = await it.next();
        if (n.done) ctl.close();
        else ctl.enqueue(enc.encode(n.value));
      } catch {
        ctl.enqueue(enc.encode('\n\n(The answer was cut short. Ask again.)'));
        ctl.close();
      }
    },
    async cancel() {
      await it.return(undefined);
    },
  });
  return new Response(stream, {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-accel-buffering': 'no',
    },
  });
});
