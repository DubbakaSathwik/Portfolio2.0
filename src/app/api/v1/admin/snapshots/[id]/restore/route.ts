import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { ApiError, json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { activity, snapshots } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

const schema = z.object({ version: z.number().int().min(1) }).strict();

/** Restores a snapshot INTO THE DRAFT (the live site changes only after Publish). */
export const POST = adminRoute<{ id: string }>(
  'snapshots.restore',
  { checkRevoked: true },
  async (req, admin, { id }) => {
    const { version } = await readJson(req, schema);
    const data = await snapshots.get(admin, id);
    const cur = await contentRepo.getDraft(admin);
    if (!cur) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
    await snapshots.create(admin, 'Before restore', cur.data);
    const r = await contentRepo.saveDraft(admin, data, version);
    await activity.record(admin, 'snapshot.restore', id);
    return json({ version: r.version });
  },
);
