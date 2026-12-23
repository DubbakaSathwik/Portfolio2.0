import { istDay } from '@/lib/visitor';
import { ApiError, route } from '@/server/http/errors';
import { assertSameOrigin, ipKey, readJson } from '@/server/http/request';
import { rateLimits } from '@/server/repositories/records';
import { siteAiSettings } from '@/server/repositories/siteai';
import { rateLimit } from '@/server/services/guards';
import { assertOpen } from '@/server/services/maintenance';
import { verifyHuman } from '@/server/services/human-check';
import { answer, siteAiQuestionSchema, siteAiReady } from '@/server/services/site-ai';

export const dynamic = 'force-dynamic';

/**
 * Website AI chat. Response: one JSON line {"sections":[…]} then the answer as streamed text.
 * Protected like the contact form: same origin, a spam-check token per question, 10 questions
 * per visitor per hour, and a daily cap for everyone together (CMS → Settings → Website AI).
 */
export const POST = route('siteai.ask', async (req) => {
  assertSameOrigin(req);
  await assertOpen();
  const body = await readJson(req, siteAiQuestionSchema, 16 * 1024);
  const s = await siteAiSettings.get();
  if (!s.enabled || !siteAiReady())
    throw new ApiError('NOT_CONFIGURED', 'The assistant is off right now. Please use the contact form.');
  await rateLimit(req, 'siteai');
  await verifyHuman(req, body.token);
  const perIpDay = await rateLimits.consume(`siteai-ip-day:${ipKey(req)}`, 20, 86_400);
  if (!perIpDay.ok)
    throw new ApiError(
      'RATE_LIMITED',
      'The assistant has reached its daily limit for this network. Please use the contact form.',
    );
  const day = await rateLimits.consume(`siteai-day:${istDay()}`, s.dailyCap, 86_400);
  if (!day.ok)
    throw new ApiError(
      'RATE_LIMITED',
      'The assistant has answered all the questions it can for today. Please use the contact form.',
    );

  const a = await answer(body);
  const enc = new TextEncoder();
  const meta = enc.encode(JSON.stringify({ sections: a.sections }) + '\n');
  if (!a.stream) {
    const text =
      'I can only answer questions about Sathwik, his work and this website. Try asking about his projects, skills or experience.';
    return new Response(new Blob([meta, enc.encode(text)]), { headers: HEADERS });
  }
  const it = a.stream;
  const first = await it.next(); // provider errors surface here, as a normal JSON error
  const stream = new ReadableStream<Uint8Array>({
    start(ctl) {
      ctl.enqueue(meta);
      if (!first.done && first.value) ctl.enqueue(enc.encode(first.value));
      if (first.done) ctl.close();
    },
    async pull(ctl) {
      try {
        const n = await it.next();
        if (n.done) ctl.close();
        else ctl.enqueue(enc.encode(n.value));
      } catch {
        ctl.enqueue(enc.encode('\n\n(The answer was cut short. Please ask again.)'));
        ctl.close();
      }
    },
    async cancel() {
      await it.return(undefined);
    },
  });
  return new Response(stream, { headers: HEADERS });
});

const HEADERS = {
  'content-type': 'text/plain; charset=utf-8',
  'cache-control': 'no-store',
  'x-accel-buffering': 'no',
};
