import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { visitors } from '@/server/repositories/visitors';

export const dynamic = 'force-dynamic';

const q = z.object({ days: z.coerce.number().int().min(1).max(180).default(30) }).strict();

export const GET = adminRoute('visitors.stats', {}, async (req, admin) =>
  json(await visitors.stats(admin, q.parse(Object.fromEntries(new URL(req.url).searchParams)).days)),
);
