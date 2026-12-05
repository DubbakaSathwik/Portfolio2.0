import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import * as contentRepo from '@/server/repositories/content';

export const dynamic = 'force-dynamic';

/** What differs between the draft and the live site (Publish badge + confirmation list). */
export const GET = adminRoute('content.changes', {}, async (_req, admin) =>
  json(await contentRepo.changeSummary(admin)),
);
