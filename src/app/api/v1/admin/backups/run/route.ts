import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { weeklyBackup } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

/** "Back up now": same job as the weekly schedule. */
export const POST = adminRoute('backups.run', { checkRevoked: true }, async (_req, admin) =>
  json(await weeklyBackup(admin, false), { status: 201 }),
);
