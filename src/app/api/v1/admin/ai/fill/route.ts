import { fillRequestSchema } from '@/lib/ai-fill';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { fillFields } from '@/server/services/ai-fill';
import { rateLimit } from '@/server/services/guards';

export const dynamic = 'force-dynamic';

/**
 * "AI fill" for the CMS item editors: extracts the form fields from text the owner pasted, or
 * changes the proposed values when the owner chats about them. Only known fields with usable values
 * come back; the others are listed as not found. Admin-only, rate-limited like the other AI calls.
 */
export const POST = adminRoute('ai.fill', {}, async (req, admin) => {
  const body = await readJson(req, fillRequestSchema, 128 * 1024);
  await rateLimit(req, 'ai', admin.uid);
  const draft = await contentRepo.getDraft(admin);
  return json(await fillFields(body, draft?.data.settings.aiTone ?? 'Professional'));
});
