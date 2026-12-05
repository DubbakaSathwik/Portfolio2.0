import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { visitors } from '@/server/repositories/visitors';

export const dynamic = 'force-dynamic';

const q = z
  .object({
    days: z.coerce.number().int().min(1).max(180).default(30),
    kind: z.enum(['genuine', 'human', 'bot', 'automated']).optional(),
    q: z.string().trim().max(60).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    before: z.iso.datetime().optional(),
  })
  .strict();

export const GET = adminRoute('visitors.list', {}, async (req, admin) =>
  json(await visitors.list(admin, q.parse(Object.fromEntries(new URL(req.url).searchParams)))),
);
