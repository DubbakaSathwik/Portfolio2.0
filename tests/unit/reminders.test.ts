import { describe, expect, it } from 'vitest';
import {
  alertSettingsSchema,
  DEFAULT_ALERT_SETTINGS,
  DEFAULT_REMINDER,
  MAX_REMINDERS,
  reminderSchema,
  type Reminder,
} from '@/lib/alerts';
import { isDue, localParts, REMINDER_GRACE_MINUTES } from '@/lib/reminders';

// Sunday 13 Dec 2026, 10:00 in India = 04:30 UTC
const SUN_10_IST = Date.UTC(2026, 11, 13, 4, 30);
const at = (minutesAfter: number) => new Date(SUN_10_IST + minutesAfter * 60_000);
const R = (patch: Partial<Reminder> = {}): Reminder => ({ ...DEFAULT_REMINDER, ...patch });

describe('localParts', () => {
  it('reads the weekday, minutes and day in the reminder’s own time zone', () => {
    expect(localParts(at(0), 'Asia/Kolkata')).toEqual({ dow: 0, minutes: 600, ymd: '2026-12-13' });
    // the same instant is still Saturday in New York
    expect(localParts(at(0), 'America/New_York').ymd).toBe('2026-12-12');
    expect(localParts(at(0), 'America/New_York').dow).toBe(6);
  });
  it('treats midnight as 0 minutes (not 24:00)', () => {
    const midnightIst = new Date(Date.UTC(2026, 11, 12, 18, 30)); // 00:00 on Sunday in India
    expect(localParts(midnightIst, 'Asia/Kolkata')).toEqual({ dow: 0, minutes: 0, ymd: '2026-12-13' });
  });
});

describe('isDue', () => {
  it('is due once its time has come on one of its days', () => {
    expect(isDue(R(), null, at(0))).toBe(true);
    expect(isDue(R(), null, at(7))).toBe(true); // the hourly check runs a few minutes later
  });
  it('is not due before its time, or on other days', () => {
    expect(isDue(R(), null, at(-1))).toBe(false);
    expect(isDue(R({ days: [1, 2] }), null, at(0))).toBe(false);
    expect(isDue(R({ days: [0] }), null, new Date(at(0).getTime() + 86_400_000))).toBe(false); // Monday
  });
  it('is not due when switched off', () => {
    expect(isDue(R({ on: false }), null, at(0))).toBe(false);
  });
  it('waits for the next day once the grace window has passed', () => {
    expect(isDue(R(), null, at(REMINDER_GRACE_MINUTES))).toBe(true);
    expect(isDue(R(), null, at(REMINDER_GRACE_MINUTES + 1))).toBe(false);
  });
  it('goes out once a day: not again after it was sent, but again next week', () => {
    expect(isDue(R(), at(7), at(60))).toBe(false);
    expect(isDue(R(), new Date(at(0).getTime() - 7 * 86_400_000), at(0))).toBe(true);
  });
  it('counts the day in the reminder’s time zone, not UTC', () => {
    // sent late on Saturday evening in New York: still the same local day as the Sunday-in-India instant
    const ny = R({ tz: 'America/New_York', days: [6], time: '23:00' });
    const nowNy = new Date(Date.UTC(2026, 11, 13, 4, 30)); // 23:30 Saturday in New York
    expect(isDue(ny, null, nowNy)).toBe(true);
    expect(isDue(ny, new Date(Date.UTC(2026, 11, 13, 4, 10)), nowNy)).toBe(false);
  });
});

describe('reminder schema', () => {
  it('accepts the default reminder', () => {
    expect(reminderSchema.safeParse(DEFAULT_REMINDER).success).toBe(true);
  });
  it('rejects bad times, empty days, unknown zones, odd ids, long text and extra keys', () => {
    const bad = (p: Record<string, unknown>) =>
      reminderSchema.safeParse({ ...DEFAULT_REMINDER, ...p }).success;
    expect(bad({ time: '24:00' })).toBe(false);
    expect(bad({ time: '9:00' })).toBe(false);
    expect(bad({ days: [] })).toBe(false);
    expect(bad({ days: [7] })).toBe(false);
    expect(bad({ tz: 'Mars/Olympus' })).toBe(false);
    expect(bad({ id: 'A B' })).toBe(false);
    expect(bad({ title: '' })).toBe(false);
    expect(bad({ body: 'x'.repeat(241) })).toBe(false);
    expect(bad({ link: '#nowhere' })).toBe(false);
    expect(bad({ extra: 1 })).toBe(false);
  });
  it('settings: old documents get the default reminder; ids must be unique; at most six', () => {
    const { reminders, ...old } = structuredClone(DEFAULT_ALERT_SETTINGS);
    void reminders;
    expect(alertSettingsSchema.parse(old).reminders).toEqual([DEFAULT_REMINDER]);
    const dup = { ...DEFAULT_ALERT_SETTINGS, reminders: [DEFAULT_REMINDER, DEFAULT_REMINDER] };
    expect(alertSettingsSchema.safeParse(dup).success).toBe(false);
    const many = Array.from({ length: MAX_REMINDERS + 1 }, (_, i) => ({
      ...DEFAULT_REMINDER,
      id: `rem${i}abc`,
    }));
    expect(alertSettingsSchema.safeParse({ ...DEFAULT_ALERT_SETTINGS, reminders: many }).success).toBe(false);
  });
});
