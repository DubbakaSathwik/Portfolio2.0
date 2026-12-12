import { REMINDER_DAYS, type Reminder } from './alerts';

/** A reminder still goes out this long after its time (the checks run hourly); later than that it waits for the next day. */
export const REMINDER_GRACE_MINUTES = 180;

/** Weekday, minutes since midnight and calendar day of an instant, as seen in a time zone. */
export function localParts(at: Date, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      weekday: 'short',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  ) as Record<string, string>;
  return {
    dow: REMINDER_DAYS.indexOf(parts.weekday as (typeof REMINDER_DAYS)[number]),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    ymd: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

/**
 * True when a reminder should be sent now: it is on, today is one of its days, its time has
 * passed (but not by more than the grace window), and it has not already gone out today.
 */
export function isDue(r: Reminder, lastSent: Date | null, now: Date): boolean {
  if (!r.on) return false;
  const n = localParts(now, r.tz);
  if (!r.days.includes(n.dow)) return false;
  const [h, m] = r.time.split(':').map(Number) as [number, number];
  const late = n.minutes - (h * 60 + m);
  if (late < 0 || late > REMINDER_GRACE_MINUTES) return false;
  if (lastSent && localParts(lastSent, r.tz).ymd === n.ymd) return false;
  return true;
}
