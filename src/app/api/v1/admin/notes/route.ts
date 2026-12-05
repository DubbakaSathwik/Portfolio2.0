import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { notes } from '@/server/repositories/records';
import { noteInputSchema } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

export const GET = adminRoute('notes.list', {}, async (_req, admin) =>
  json({ items: await notes.list(admin) }),
);
export const POST = adminRoute('notes.create', {}, async (req, admin) =>
  json(await notes.create(admin, await readJson(req, noteInputSchema)), { status: 201 }),
);
