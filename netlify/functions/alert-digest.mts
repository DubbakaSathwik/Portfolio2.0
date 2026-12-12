/**
 * Netlify Scheduled Function: hourly (kept rare for Netlify credits), sends scheduled reminders that are due and an overdue Telegram digest (when the owner
 * turned the digest on in CMS → Alerts). Alerts also flush the digest themselves when they arrive,
 * so this only covers quiet periods.
 */
import type { Config } from '@netlify/functions';

const alertDigest = async () => {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return new Response('not configured', { status: 500 });
  const r = await fetch(`${base}/api/v1/internal/alerts`, {
    method: 'POST',
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!r.ok) console.error(`alert-digest: endpoint answered ${r.status}`);
  return new Response(r.ok ? 'ok' : 'failed', { status: r.ok ? 200 : 502 });
};

export default alertDigest;

export const config: Config = { schedule: '7 * * * *' };
