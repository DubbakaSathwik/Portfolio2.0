import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAINTENANCE,
  maintenanceMetadata,
  maintenanceSchema,
  maintenanceUpdateSchema,
} from '@/lib/maintenance';

describe('maintenance rules', () => {
  it('the default is off, with text a visitor can read', () => {
    expect(DEFAULT_MAINTENANCE.on).toBe(false);
    expect(maintenanceSchema.safeParse(DEFAULT_MAINTENANCE).success).toBe(true);
    expect(DEFAULT_MAINTENANCE.message.length).toBeGreaterThan(20);
  });
  it('a stored document must be complete and well-formed', () => {
    expect(maintenanceSchema.safeParse({ ...DEFAULT_MAINTENANCE, extra: 1 }).success).toBe(false);
    expect(maintenanceSchema.safeParse({ ...DEFAULT_MAINTENANCE, on: 'yes' }).success).toBe(false);
    expect(maintenanceSchema.safeParse({ ...DEFAULT_MAINTENANCE, title: '' }).success).toBe(false);
  });
  it('an update must change something, with text and code in range', () => {
    const ok = (v: unknown) => maintenanceUpdateSchema.safeParse(v).success;
    expect(ok({ on: true })).toBe(true);
    expect(ok({ on: true, code: '123456' })).toBe(true);
    expect(ok({ title: 'Fixing things' })).toBe(true);
    expect(ok({})).toBe(false);
    expect(ok({ code: '123456' })).toBe(false); // a code alone changes nothing
    expect(ok({ on: true, code: '12345' })).toBe(false);
    expect(ok({ on: true, code: 'abcdef' })).toBe(false);
    expect(ok({ title: '   ' })).toBe(false);
    expect(ok({ message: 'x'.repeat(401) })).toBe(false);
  });
  it('tells search engines not to index the maintenance page', () => {
    expect(maintenanceMetadata({ title: 'Back soon' })).toEqual({
      title: 'Back soon — Dubbaka Sathwik',
      robots: { index: false, follow: false },
    });
  });
});
