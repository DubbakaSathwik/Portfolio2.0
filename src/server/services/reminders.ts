import 'server-only';
import type { Reminder } from '@/lib/alerts';
import { isDue } from '@/lib/reminders';
import type { DeliveryState } from '@/lib/records';
import { log } from '../log';
import { alertSettings, reminderState } from '../repositories/alerts';
import { esc, simpleAlert } from './alert-templates';
import { cmsLink } from './alerts';
import { sendTelegramHtml } from './notify';
import { sendPush } from './push';

export type ReminderResult = { push: DeliveryState; telegram: DeliveryState; reason?: string };

type Content = Pick<Reminder, 'id' | 'title' | 'body' | 'link' | 'push' | 'telegram'>;

/** Sends one reminder to the chosen channels (the caller decides whether the master switches apply). */
export async function deliverReminder(
  r: Content,
  opts: { pushOn: boolean; telegramOn: boolean; test?: boolean },
) {
  const url = cmsLink(r.link);
  const rich = simpleAlert('⏰', r.title, r.body, url, `reminder-${r.id}`);
  const telegram = `${rich.telegram}\n<a href="${esc(url)}">Open in the CMS</a>`;
  if (opts.test) rich.push.title = `[Test] ${rich.push.title}`;
  const out: ReminderResult = { push: 'skipped', telegram: 'skipped' };
  const reasons: string[] = [];
  const jobs: Array<Promise<void>> = [];
  if (r.push && opts.pushOn)
    jobs.push(
      sendPush(rich.push).then((x) => {
        out.push = x.state;
        if (x.state !== 'sent' && x.reason) reasons.push(`Phone: ${x.reason}`);
      }),
    );
  if (r.telegram && opts.telegramOn)
    jobs.push(
      sendTelegramHtml(opts.test ? `🧪 <i>Test of a reminder</i>\n\n${telegram}` : telegram).then((x) => {
        out.telegram = x.state;
        if (x.state !== 'sent' && 'reason' in x && x.reason) reasons.push(`Telegram: ${x.reason}`);
      }),
    );
  await Promise.all(jobs);
  if (reasons.length) out.reason = reasons.join(' ');
  return out;
}

const describe = (x: ReminderResult) =>
  [x.push === 'sent' && 'phone', x.telegram === 'sent' && 'Telegram'].filter(Boolean).join(' + ') ||
  'not delivered';

/**
 * Sends every reminder that is due now. A reminder counts as sent for the day only when at
 * least one channel delivered it, so a failed attempt is retried by the next hourly check
 * (until the grace window ends).
 */
export async function runDueReminders(now = new Date()): Promise<{ due: number; sent: number }> {
  const s = await alertSettings.get();
  const state = await reminderState.get();
  let due = 0;
  let sent = 0;
  for (const r of s.reminders) {
    const last = state[r.id] ? new Date(state[r.id]!.at) : null;
    if (!isDue(r, last, now)) continue;
    due++;
    try {
      const x = await deliverReminder(r, { pushOn: s.push, telegramOn: s.telegram });
      if (x.push === 'sent' || x.telegram === 'sent') {
        await reminderState.mark(r.id, now, `Sent: ${describe(x)}`);
        sent++;
      } else log.warn('reminder.not_delivered', { id: r.id, reason: x.reason ?? 'no channel is set up' });
    } catch (err) {
      log.error('reminder.failed', err);
    }
  }
  return { due, sent };
}
