import { alertSettingsSchema } from '@/lib/alerts';
import { env } from '@/server/env';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { alertQueue, alertSettings, reminderState } from '@/server/repositories/alerts';
import { activity } from '@/server/repositories/records';
import { integrationStatus } from '@/server/services/notify';

export const dynamic = 'force-dynamic';

/** Alert settings (Telegram + phone push). Saved settings apply immediately: no publish. */
export const GET = adminRoute('alerts.get', {}, async (_req) =>
  json({
    settings: await alertSettings.get(),
    queued: await alertQueue.count(),
    reminderState: await reminderState.get(),
    telegramConfigured: integrationStatus().telegram,
    pushKey: Boolean(env().NEXT_PUBLIC_FIREBASE_VAPID_KEY && env().NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID),
  }),
);

export const PUT = adminRoute('alerts.put', { checkRevoked: true }, async (req, admin) => {
  const value = await readJson(req, alertSettingsSchema);
  await alertSettings.save(admin, value);
  await activity.record(admin, 'alerts.update');
  return json({ ok: true });
});
