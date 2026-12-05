import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { activity } from '@/server/repositories/records';
import { visitors } from '@/server/repositories/visitors';

export const dynamic = 'force-dynamic';

export const GET = adminRoute<{ id: string }>('visitors.get', {}, async (_req, admin, { id }) =>
  json(await visitors.get(admin, id)),
);

const patch = z.object({ label: z.string().max(80) }).strict();
/** Tag a visitor, e.g. "Recruiter · Acme"; the tag appears in their future alerts. */
export const PATCH = adminRoute<{ id: string }>('visitors.label', {}, async (req, admin, { id }) => {
  await visitors.setLabel(admin, id, (await readJson(req, patch)).label);
  return json({ ok: true });
});

/** Erase a visitor and all of their visits. */
export const DELETE = adminRoute<{ id: string }>(
  'visitors.delete',
  { checkRevoked: true },
  async (_req, admin, { id }) => {
    await visitors.remove(admin, id);
    await activity.record(admin, 'visitor.delete', id);
    return new Response(null, { status: 204 });
  },
);
