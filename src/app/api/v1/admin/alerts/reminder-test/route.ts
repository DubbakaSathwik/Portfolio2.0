import { z } from 'zod';
import { reminderSchema } from '@/lib/alerts';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { rateLimit } from '@/server/services/guards';
import { deliverReminder } from '@/server/services/reminders';

export const dynamic = 'force-dynamic';

const schema = z
  .object({
    reminder: reminderSchema.pick({ id: true, title: true, body: true, link: true }),
    channel: z.enum(['telegram', 'push']),
  })
  .strict();

/** Sends the reminder as written (even if not saved yet) to one channel, ignoring the switches, so the design can be checked. */
export const POST = adminRoute('alerts.reminder_test', { checkRevoked: true }, async (req, admin) => {
  await rateLimit(req, 'syscheck', admin.uid);
  const { reminder, channel } = await readJson(req, schema);
  const r = await deliverReminder(
    { ...reminder, push: channel === 'push', telegram: channel === 'telegram' },
    { pushOn: true, telegramOn: true, test: true },
  );
  const state = channel === 'push' ? r.push : r.telegram;
  return json({ channel, state, ...(r.reason ? { reason: r.reason } : {}) });
});
