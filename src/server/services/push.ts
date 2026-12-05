import 'server-only';
import { getMessaging } from 'firebase-admin/messaging';
import type { DeliveryState } from '@/lib/records';
import { firebaseApp } from '../auth/admin';
import { env } from '../env';
import { log } from '../log';
import { pushDevices } from '../repositories/alerts';
import { usage } from '../repositories/usage';

export type PushPayload = { title: string; body: string; url: string; tag?: string };

/**
 * Phone notifications to the installed CMS via Firebase Cloud Messaging (web push).
 * Data-only messages: the CMS service worker (public/cms-sw.js) draws the notification, so it
 * looks the same everywhere. Tokens that FCM reports as dead are removed.
 */
export async function sendPush(
  p: PushPayload,
): Promise<{ state: DeliveryState; reason?: string; sent: number }> {
  if (env().FIREBASE_AUTH_EMULATOR_HOST)
    return { state: 'skipped', reason: 'Push is not available with the Auth emulator.', sent: 0 };
  const devices = await pushDevices.tokens();
  if (!devices.length)
    return {
      state: 'skipped',
      reason: 'No phone is registered yet (CMS → Alerts → Enable on this device).',
      sent: 0,
    };
  try {
    const r = await getMessaging(firebaseApp()).sendEachForMulticast({
      tokens: devices.map((d) => d.token),
      data: { title: p.title.slice(0, 120), body: p.body.slice(0, 240), url: p.url, tag: p.tag ?? '' },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    });
    const ok: string[] = [];
    const dead: string[] = [];
    r.responses.forEach((res, i) => {
      const id = devices[i]!.id;
      if (res.success) ok.push(id);
      else if (
        [
          'messaging/registration-token-not-registered',
          'messaging/invalid-registration-token',
          'messaging/invalid-argument',
        ].includes(res.error?.code ?? '')
      )
        dead.push(id);
    });
    await Promise.all([pushDevices.markOk(ok), pushDevices.drop(dead), usage.bump('push', ok.length)]);
    if (ok.length) return { state: 'sent', sent: ok.length };
    const reason = r.responses.find((x) => !x.success)?.error?.message ?? 'FCM refused every device.';
    return { state: 'failed', reason: reason.slice(0, 200), sent: 0 };
  } catch (err) {
    log.error('push.failed', err);
    return { state: 'failed', reason: 'Firebase Cloud Messaging could not be reached.', sent: 0 };
  }
}
