import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { pushDevices } from '@/server/repositories/alerts';
import { activity } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

export const GET = adminRoute('push.list', {}, async (_req, admin) =>
  json({ items: await pushDevices.list(admin) }),
);

const schema = z
  .object({
    token: z
      .string()
      .min(20)
      .max(4096)
      .regex(/^[A-Za-z0-9_:\-.]+$/),
    label: z.string().trim().min(1).max(80),
  })
  .strict();

/** Registers this browser/phone for push notifications (FCM token from the CMS). */
export const POST = adminRoute('push.add', { checkRevoked: true }, async (req, admin) => {
  const { token, label } = await readJson(req, schema);
  const id = await pushDevices.add(admin, token, label);
  await activity.record(admin, 'push.device_added', label);
  return json({ id }, { status: 201 });
});
