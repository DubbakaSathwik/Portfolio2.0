import { timingSafeEqual } from 'node:crypto';
import { DEFAULT_SETTINGS } from '@/lib/content/defaults';
import { systemContext } from '@/server/auth/admin';
import { ApiError, json, route } from '@/server/http/errors';
import * as contentRepo from '@/server/repositories/content';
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
  const published = await contentRepo.getPublished().catch(() => null);
  const a = published?.data.settings.alerts ?? DEFAULT_SETTINGS.alerts;
  return json(await weeklyBackup(systemContext('weekly-backup'), a.master && a.backups), { status: 201 });
});
