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

/* ---------------- reminders: notifications the owner designs and schedules ---------------- */
/** Where tapping a reminder opens (CMS section). */
export const REMINDER_LINKS = [
  ['', 'Dashboard'],
  ['#content', 'Content'],
  ['#media', 'Media'],
  ['#messages', 'Messages'],
  ['#analytics', 'Analytics'],
  ['#seo', 'SEO & discovery'],
  ['#publish', 'Publish'],
  ['#system', 'System check'],
] as const;
export const REMINDER_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const MAX_REMINDERS = 6;

export const isTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const reminderSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9]{4,16}$/),
    on: z.boolean(),
    /** The owner's own label in the list. */
    name: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(80),
    body: z.string().trim().max(240),
    link: z.enum(REMINDER_LINKS.map((l) => l[0]) as [string, ...string[]]),
    /** 0 = Sunday … 6 = Saturday, in the reminder's own time zone. */
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    tz: z.string().max(60).refine(isTimeZone, 'Unknown time zone'),
    push: z.boolean(),
    telegram: z.boolean(),
  })
  .strict();
export type Reminder = z.infer<typeof reminderSchema>;

/** The reminder every site starts with: a weekly nudge to keep the portfolio fresh. */
export const DEFAULT_REMINDER: Reminder = {
  id: 'update1',
  on: true,
  name: 'Weekly portfolio update',
  title: 'Time to update your portfolio',
  body: 'Add a project, a certificate or a fresh photo, then Publish. A portfolio that keeps growing gets noticed.',
  link: '#content',
  days: [0],
  time: '10:00',
  tz: 'Asia/Kolkata',
  push: true,
  telegram: true,
};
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
    /** Scheduled reminders (checked hourly by the alert-digest function). */
    reminders: z
      .array(reminderSchema)
      .max(MAX_REMINDERS)
      .refine((a) => new Set(a.map((r) => r.id)).size === a.length, 'Duplicate reminder ids')
      .default([DEFAULT_REMINDER]),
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
  reminders: [DEFAULT_REMINDER],
};
