import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { ApiError, json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { activity, snapshots } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

export const GET = adminRoute('snapshots.list', {}, async (_req, admin) =>
  json({ items: await snapshots.list(admin) }),
);

const schema = z.object({ reason: z.string().trim().min(1).max(120) }).strict();

/** Manual restore point of the current draft. */
export const POST = adminRoute('snapshots.create', { checkRevoked: true }, async (req, admin) => {
  const { reason } = await readJson(req, schema);
  const d = await contentRepo.getDraft(admin);
  if (!d) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
  const id = await snapshots.create(admin, reason, d.data);
  await activity.record(admin, 'snapshot.create', reason);
  return json({ id }, { status: 201 });
});
