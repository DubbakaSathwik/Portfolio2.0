import 'server-only';
import { DIGESTIBLE, type AlertEvent } from '@/lib/alerts';
import type { DeliveryState } from '@/lib/records';
import { parseNetlifyGeo } from '@/lib/visitor';
import { env } from '../env';
import { clientIp, ipKey } from '../http/request';
import { log } from '../log';
import { recordServerError } from './error-log';
import { alertQueue, alertSettings } from '../repositories/alerts';
import { rateLimits } from '../repositories/records';
import { digest, securityAlert, type Rich } from './alert-templates';
import { sendTelegramHtml } from './notify';
import { sendPush } from './push';

export type AlertResult = { telegram: DeliveryState | 'queued'; push: DeliveryState };

/** Absolute link into the CMS for alert buttons, e.g. cmsLink('#messages'). */
export const cmsLink = (hash: string) => `${new URL(env().SITE_URL).origin}/cms${hash}`;

/**
 * Sends one alert according to the owner's settings (CMS → Alerts):
 * - Telegram: immediately, or queued for the digest when it's on and the event is digestible;
 * - phone push: immediately to every registered device.
 * Never throws: alerting must not break the request that triggered it.
 */
export async function alert(event: AlertEvent, rich: Rich): Promise<AlertResult> {
  const out: AlertResult = { telegram: 'skipped', push: 'skipped' };
  try {
    const s = await alertSettings.get();
    const ev = s.events[event];
    const jobs: Array<Promise<void>> = [];
    if (s.telegram && ev.telegram) {
      if (s.digestMinutes > 0 && DIGESTIBLE.includes(event)) {
        jobs.push(alertQueue.add(event, rich.telegram).then(() => void (out.telegram = 'queued')));
      } else {
        jobs.push(sendTelegramHtml(rich.telegram).then((r) => void (out.telegram = r.state)));
      }
    }
    if (s.push && ev.push) jobs.push(sendPush(rich.push).then((r) => void (out.push = r.state)));
    await Promise.all(jobs);
    // Serverless: no background timer, so every alert also flushes an overdue digest.
    if (s.digestMinutes > 0) await flushDigest(false);
  } catch (err) {
    log.error('alert.failed', err);
    await recordServerError('alerts.send', 'upstream', err);
  }
  return out;
}

/** Sends the queued alerts as one Telegram message: when overdue, or now when forced. */
export async function flushDigest(force: boolean): Promise<{ sent: number; state: DeliveryState | 'none' }> {
  const s = await alertSettings.get();
  const oldest = await alertQueue.oldest();
  if (!oldest) return { sent: 0, state: 'none' };
  const due = force || s.digestMinutes === 0 || Date.now() - oldest.getTime() >= s.digestMinutes * 60_000;
  if (!due) return { sent: 0, state: 'none' };
  const items = await alertQueue.take();
  if (!items.length) return { sent: 0, state: 'none' };
  const r = await sendTelegramHtml(digest(items, Math.max(1, s.digestMinutes)));
  return { sent: items.length, state: r.state };
}

/** Request facts for alerts: IP and approximate place (Netlify geolocation). */
export function requestPlace(req: Request) {
  const g = parseNetlifyGeo(req.headers.get('x-nf-geo'));
  return { ip: clientIp(req), place: [g.city, g.region, g.country].filter(Boolean).join(', ') };
}

/**
 * Security alert, throttled per kind and source (one per 30 minutes) so an attacker cannot use
 * the site to flood the owner's phone.
 */
export async function securityEvent(req: Request, kind: string, title: string, detail: string, extra = '') {
  try {
    const t = await rateLimits.consume(`alert:${kind}:${ipKey(req)}`, 1, 1800);
    if (!t.ok) return;
    // Many source addresses must not add up to a flood either (SEC-001): 20 security alerts an hour.
    if (!(await rateLimits.consume('alert:security-all', 20, 3600)).ok) return;
    const { ip, place } = requestPlace(req);
    await alert('security', securityAlert({ title, detail, ip, place, extra }, cmsLink('#system')));
  } catch (err) {
    log.error('alert.security_failed', err);
  }
}
