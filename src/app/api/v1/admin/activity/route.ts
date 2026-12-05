import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { activity } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const q = z.object({ limit: z.coerce.number().int().min(1).max(100).optional() }).strict();
export const GET = adminRoute('activity.list', {}, async (req, admin) =>
  json({
    items: await activity.list(admin, q.parse(Object.fromEntries(new URL(req.url).searchParams)).limit),
  }),
);
