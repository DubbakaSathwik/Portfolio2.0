import { z } from 'zod';
import { siteContentSchema } from '@/lib/content/schema';
import { adminRoute } from '@/server/http/admin-route';
import { ApiError, json } from '@/server/http/errors';
import { CONTENT_LIMIT, readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';

export const dynamic = 'force-dynamic';

export const GET = adminRoute('content.draft.get', {}, async (_req, admin) => {
  const d = await contentRepo.getDraft(admin);
  if (!d) throw new ApiError('NOT_FOUND', 'There is no draft yet. Run the migrations.');
  return json({ data: d.data, version: d.version, updatedAt: d.updatedAt.toISOString() });
});

const putSchema = z.object({ version: z.number().int().min(1), data: siteContentSchema }).strict();

/** Saves the whole draft (autosave). 409 when another device saved a newer version. */
export const PUT = adminRoute('content.draft.put', {}, async (req, admin) => {
  const body = await readJson(req, putSchema, CONTENT_LIMIT);
  const r = await contentRepo.saveDraft(admin, body.data, body.version);
  return json({ version: r.version });
});
