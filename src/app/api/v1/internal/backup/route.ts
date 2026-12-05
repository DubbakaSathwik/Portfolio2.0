import { timingSafeEqual } from 'node:crypto';
import { systemContext } from '@/server/auth/admin';
import { ApiError, json, route } from '@/server/http/errors';
import { weeklyBackup } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET ?? '';
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/, '');
  if (secret.length < 32 || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

/** Called only by the weekly-backup scheduled function (CRON_SECRET, constant-time compare). */
export const POST = route('internal.backup', async (req) => {
  if (!authorized(req)) throw new ApiError('UNAUTHENTICATED', 'Not allowed.');
  return json(await weeklyBackup(systemContext('weekly-backup'), true), { status: 201 });
});
