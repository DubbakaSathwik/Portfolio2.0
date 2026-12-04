import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { publish } from '@/server/services/content';

export const dynamic = 'force-dynamic';

const schema = z.object({ version: z.number().int().min(1) }).strict();

/** REQ-105. Revocation is checked: publishing changes the public site. */
export const POST = adminRoute('content.publish', { checkRevoked: true }, async (req, admin) => {
  const { version } = await readJson(req, schema);
  const draft = await contentRepo.getDraft(admin);
  const a = draft?.data.settings.alerts;
  const r = await publish(admin, version, Boolean(a?.master && a.publish));
  return json({ version: r.version, publishedAt: r.publishedAt.toISOString(), telegram: r.telegram });
});
