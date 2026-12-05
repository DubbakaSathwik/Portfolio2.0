import { z } from 'zod';
import { json, route } from '@/server/http/errors';
import { assertSameOrigin, readJson } from '@/server/http/request';
import { analytics } from '@/server/repositories/records';
import { rateLimit } from '@/server/services/guards';

export const dynamic = 'force-dynamic';

/** Only known page shapes are counted, so the collection cannot be flooded with junk paths. */
const PATH = /^\/(?:(?:projects|events|creative|achievements|blog)\/[a-z0-9-]{1,80})?$/;
const hitSchema = z.object({ path: z.string().max(120).regex(PATH), unique: z.boolean() }).strict();

/** REQ-017: cookie-less, no IP stored. `unique` is the browser's once-per-day flag. */
export const POST = route('analytics.hit', async (req) => {
  assertSameOrigin(req);
  const body = await readJson(req, hitSchema, 1024);
  await rateLimit(req, 'analytics');
  await analytics.hit(new Date().toISOString().slice(0, 10), body.path, body.unique);
  return new Response(null, { status: 204 });
});

export const GET = route('analytics.hit', async () =>
  json({ error: { code: 'BAD_REQUEST', message: 'Use POST.' } }, { status: 405 }),
);
