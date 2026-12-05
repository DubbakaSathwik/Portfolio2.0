import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { aiRequestSchema, suggest } from '@/server/services/ai';
import { rateLimit } from '@/server/services/guards';

export const dynamic = 'force-dynamic';

export const POST = adminRoute('ai.suggest', {}, async (req, admin) => {
  const body = await readJson(req, aiRequestSchema, 16 * 1024);
  await rateLimit(req, 'ai', admin.uid);
  return json({ options: await suggest(body) });
});
