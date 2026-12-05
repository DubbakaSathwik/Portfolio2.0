import { route } from '@/server/http/errors';
import { assertSameOrigin, readJson } from '@/server/http/request';
import { rateLimit } from '@/server/services/guards';
import { recordVisit, visitSchema } from '@/server/services/visits';
import { usage } from '@/server/repositories/usage';

export const dynamic = 'force-dynamic';

/** Visit beacon: page views and "genuine visitor" engagement (see services/visits.ts). */
export const POST = route('analytics.visit', async (req) => {
  assertSameOrigin(req);
  const body = await readJson(req, visitSchema, 2048);
  await rateLimit(req, 'analytics');
  await recordVisit(req, body);
  await usage.bump('beacon');
  return new Response(null, { status: 204 });
});
