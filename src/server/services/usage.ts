import 'server-only';
import { log } from '../log';
import { usage, usageMonth } from '../repositories/usage';
import { objectStore } from './storage';

/** MongoDB Atlas free cluster (M0) storage limit. */
export const ATLAS_FREE_BYTES = 512 * 1024 * 1024;
/** Resend free plan (checked 2026-12): 3,000 emails a month, 100 a day. */
export const RESEND_FREE_MONTH = 3000;

export type UsageReport = Awaited<ReturnType<typeof usageReport>>;

/**
 * System check → Usage: how much of each service the site is using.
 * - database size from MongoDB itself (exact);
 * - file storage from the media records (exact) and the backup files (newest one measured);
 * - this month's emails, Telegram messages, phone pushes, AI requests and visit requests from
 *   our own counters (counted when the provider accepted the request);
 * - Netlify credits are only visible in Netlify's dashboard (no API for them), so the CMS links there.
 */
export async function usageReport() {
  const month = usageMonth();
  let backups = { files: 0, newestKey: null as string | null, newestBytes: 0, estimatedBytes: 0 };
  try {
    const store = await objectStore('backups');
    const keys = await store.list('weekly/');
    const newest = keys.at(-1) ?? null;
    const bytes = newest ? ((await store.get(newest))?.data.byteLength ?? 0) : 0;
    backups = {
      files: keys.length,
      newestKey: newest,
      newestBytes: bytes,
      estimatedBytes: bytes * keys.length,
    };
  } catch (err) {
    log.warn('usage.backups_failed', { err: String(err) });
  }
  const [database, media, months, totals] = await Promise.all([
    usage.database(),
    usage.media(),
    usage.months(6),
    usage.monthTotals(month),
  ]);
  const current = months.find((m) => m.month === month) ?? {
    month,
    email: 0,
    telegram: 0,
    push: 0,
    ai: 0,
    beacon: 0,
  };
  return {
    generatedAt: new Date().toISOString(),
    database: {
      ...database,
      /** what counts toward the Atlas free limit: data + indexes */
      usedBytes: database.dataBytes + database.indexBytes,
      limitBytes: ATLAS_FREE_BYTES,
    },
    files: { media, backups },
    month: { ...current, ...totals, emailLimit: RESEND_FREE_MONTH },
    history: months,
  };
}
