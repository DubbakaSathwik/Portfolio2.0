/**
 * Alert events and the owner's alert settings (Telegram + phone push), shared by the server and
 * the CMS. Stored in the `settings` collection (id "alerts"), so changes apply immediately:
 * no publish needed.
 */
import { z } from 'zod';

export const ALERT_EVENTS = [
  {
    id: 'visit',
    label: 'Genuine visitor',
    hint: 'A real person opened and used the site',
    telegram: true,
    push: true,
  },
  {
    id: 'contact',
    label: 'New message',
    hint: 'Contact form or Wilder’s contact helper',
    telegram: true,
    push: true,
  },
  {
    id: 'security',
    label: 'Security',
    hint: 'Blocked CMS access, failed spam checks, rate limits',
    telegram: true,
    push: true,
  },
  {
    id: 'resume',
    label: 'Resume downloaded',
    hint: 'A visitor downloaded a resume',
    telegram: true,
    push: true,
  },
  { id: 'cms', label: 'CMS changes', hint: 'Publish, import, restore, discard', telegram: true, push: false },
  { id: 'backup', label: 'Weekly backup', hint: 'Result of the Monday backup', telegram: true, push: false },
  {
    id: 'failure',
    label: 'Delivery failures',
    hint: 'An email copy or a job failed',
    telegram: true,
    push: true,
  },
] as const;
export type AlertEvent = (typeof ALERT_EVENTS)[number]['id'];
export const ALERT_IDS = ALERT_EVENTS.map((e) => e.id) as [AlertEvent, ...AlertEvent[]];

/** Events that may wait for the Telegram digest. Messages, security and failures never wait. */
export const DIGESTIBLE: readonly AlertEvent[] = ['visit', 'resume', 'cms', 'backup'];

const channels = z.object({ telegram: z.boolean(), push: z.boolean() }).strict();
export const alertSettingsSchema = z
  .object({
    telegram: z.boolean(), // master switch for Telegram
    push: z.boolean(), // master switch for phone pushes
    events: z
      .object(
        Object.fromEntries(ALERT_IDS.map((id) => [id, channels])) as Record<AlertEvent, typeof channels>,
      )
      .strict(),
    /** 0 = send each Telegram alert at once; otherwise group digestible alerts every N minutes. */
    digestMinutes: z.number().int().min(0).max(120),
    /** When a genuine visitor triggers an alert. */
    visitRule: z.enum(['daily', 'first', 'every']),
  })
  .strict();
export type AlertSettings = z.infer<typeof alertSettingsSchema>;

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  telegram: true,
  push: true,
  events: Object.fromEntries(
    ALERT_EVENTS.map((e) => [e.id, { telegram: e.telegram, push: e.push }]),
  ) as AlertSettings['events'],
  digestMinutes: 0,
  visitRule: 'daily',
};
