import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { CONTENT_LIMIT, readJson } from '@/server/http/request';
import { applyImport, previewImport } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

const schema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('preview'), data: z.unknown() }).strict(),
  z
    .object({ mode: z.enum(['replace', 'merge']), version: z.number().int().min(1), data: z.unknown() })
    .strict(),
]);

/** REQ-110: preview first, then apply into the draft (a restore point is taken automatically). */
export const POST = adminRoute('content.import', { checkRevoked: true }, async (req, admin) => {
  const body = await readJson(req, schema, CONTENT_LIMIT);
  if (body.mode === 'preview') return json(await previewImport(admin, body.data));
  return json(await applyImport(admin, body.data, body.mode, body.version));
});
