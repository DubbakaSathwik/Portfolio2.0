/**
 * Maintenance mode (owner request 2026-12-23): the public website can be switched to a maintenance
 * page from the CMS. Turning it ON needs a fresh Telegram code; the CMS and its API keep working.
 */
import type { Metadata } from 'next';
import { z } from 'zod';

export const MAINTENANCE_LIMITS = { title: 80, message: 400 } as const;

export type Maintenance = {
  on: boolean;
  title: string;
  message: string;
  /** ISO time it was switched on, or null */
  since: string | null;
  /** who switched it on */
  by: string;
};

export const DEFAULT_MAINTENANCE: Maintenance = {
  on: false,
  title: 'Back soon',
  message: 'The website is down for a short maintenance. Please check back in a little while.',
  since: null,
  by: '',
};

const title = z.string().trim().min(1).max(MAINTENANCE_LIMITS.title);
const message = z.string().trim().min(1).max(MAINTENANCE_LIMITS.message);

/** What is stored (anything unreadable falls back to "off" with the default text). */
export const maintenanceSchema = z
  .object({
    on: z.boolean(),
    title,
    message,
    since: z.string().nullable(),
    by: z.string().max(200),
  })
  .strict();

/** What the CMS sends: the switch and/or the text, and the Telegram code when switching ON. */
export const maintenanceUpdateSchema = z
  .object({
    on: z.boolean().optional(),
    title: title.optional(),
    message: message.optional(),
    code: z
      .string()
      .regex(/^\d{6}$/, 'The code is 6 digits.')
      .optional(),
  })
  .strict()
  .refine(
    (v) => v.on !== undefined || v.title !== undefined || v.message !== undefined,
    'Nothing to change.',
  );
export type MaintenanceUpdate = z.infer<typeof maintenanceUpdateSchema>;

/** While the website is in maintenance search engines are told not to index the page. */
export const maintenanceMetadata = (m: Pick<Maintenance, 'title'>): Metadata => ({
  title: `${m.title} — Dubbaka Sathwik`,
  robots: { index: false, follow: false },
});
