/**
 * Netlify Scheduled Function (REQ-207): every Monday 03:30 UTC it asks the site to run the
 * weekly backup. The work happens in the Next.js route /api/v1/internal/backup (so it shares the
 * app's code); this function only authenticates with CRON_SECRET and reports failures in the
 * Netlify function log.
 * https://docs.netlify.com/build/functions/scheduled-functions/
 */
import type { Config } from '@netlify/functions';

const weeklyBackup = async () => {
  const base = process.env.URL; // set by Netlify to the site's primary URL
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.error('weekly-backup: URL or CRON_SECRET is not set');
    return new Response('not configured', { status: 500 });
  }
  const r = await fetch(`${base}/api/v1/internal/backup`, {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(25_000),
  });
  if (!r.ok) console.error(`weekly-backup: backup endpoint answered ${r.status}`);
  return new Response(r.ok ? 'ok' : 'failed', { status: r.ok ? 200 : 502 });
};

export default weeklyBackup;

export const config: Config = { schedule: '30 3 * * 1' };
