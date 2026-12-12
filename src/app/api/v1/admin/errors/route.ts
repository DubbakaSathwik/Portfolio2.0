import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { serverErrors } from '@/server/repositories/errors';
import { activity } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const q = z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }).strict();

/** System check → Diagnostics: the recent server errors (secrets already removed when stored). */
export const GET = adminRoute('errors.list', {}, async (req, admin) =>
  json({
    items: await serverErrors.list(admin, q.parse(Object.fromEntries(new URL(req.url).searchParams)).limit),
  }),
);

export const DELETE = adminRoute('errors.clear', { checkRevoked: true }, async (_req, admin) => {
  const n = await serverErrors.clear(admin);
  await activity.record(admin, 'errors.clear', `${n} error rows`);
  return json({ cleared: n });
});
