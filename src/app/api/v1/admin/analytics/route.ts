import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { analytics } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const q = z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }).strict();
export const GET = adminRoute('analytics.summary', {}, async (req, admin) => {
  const { days } = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  return json({ days, rows: await analytics.summary(admin, days) });
});
