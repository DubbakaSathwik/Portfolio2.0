import { timingSafeEqual } from 'node:crypto';
import { ApiError, json, route } from '@/server/http/errors';
import { flushDigest } from '@/server/services/alerts';
import { runDueReminders } from '@/server/services/reminders';

export const dynamic = 'force-dynamic';

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET ?? '';
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/, '');
  if (secret.length < 32 || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

/** Called hourly by the alert-digest scheduled function: sends an overdue Telegram digest and any reminder that is due. */
export const POST = route('internal.alerts', async (req) => {
  if (!authorized(req)) throw new ApiError('UNAUTHENTICATED', 'Not allowed.');
  const digest = await flushDigest(false);
  const reminders = await runDueReminders();
  return json({ ...digest, reminders });
});
