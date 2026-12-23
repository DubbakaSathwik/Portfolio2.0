import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { ApiError, json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { adminSessions } from '@/server/repositories/adminsessions';
import { activity } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const schema = z.object({ id: z.string().regex(/^[a-f0-9]{16}$/) }).strict();

/** Signs one browser out. */
export const POST = adminRoute('admin.sessions.revoke', { checkRevoked: true }, async (req, admin) => {
  const { id } = await readJson(req, schema);
  if (!(await adminSessions.revoke(admin.uid, id)))
    throw new ApiError('NOT_FOUND', 'That session is already gone.');
  await activity.record(admin, 'auth.session-revoked');
  return json({ ok: true });
});
