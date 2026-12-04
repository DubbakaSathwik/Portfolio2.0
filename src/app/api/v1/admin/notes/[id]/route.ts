import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { notes } from '@/server/repositories/records';
import { noteInputSchema } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

export const PATCH = adminRoute<{ id: string }>('notes.update', {}, async (req, admin, { id }) =>
  json(await notes.update(admin, id, await readJson(req, noteInputSchema.partial().strict()))),
);
export const DELETE = adminRoute<{ id: string }>('notes.delete', {}, async (_req, admin, { id }) => {
  await notes.remove(admin, id);
  return new Response(null, { status: 204 });
});
