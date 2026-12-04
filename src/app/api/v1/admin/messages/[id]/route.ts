import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { MESSAGE_STATUS } from '@/server/repositories/collections';
import { activity, messages } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const patch = z.object({ status: z.enum(MESSAGE_STATUS) }).strict();

export const PATCH = adminRoute<{ id: string }>('messages.update', {}, async (req, admin, { id }) =>
  json(await messages.setStatus(admin, id, (await readJson(req, patch)).status)),
);
export const DELETE = adminRoute<{ id: string }>('messages.delete', { checkRevoked: true }, async (_req, admin, { id }) => {
  await messages.remove(admin, id);
  await activity.record(admin, 'message.delete', id);
  return new Response(null, { status: 204 });
});
