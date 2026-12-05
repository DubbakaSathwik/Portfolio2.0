import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import * as contentRepo from '@/server/repositories/content';
import { ping } from '@/server/repositories/health';
import { messages } from '@/server/repositories/records';
import { listServerBackups } from '@/server/services/backup';
import { integrationStatus } from '@/server/services/notify';

export const dynamic = 'force-dynamic';

/** REQ-115: which services are configured/reachable. Never returns secret values. */
export const GET = adminRoute('admin.health', {}, async (_req, admin) => {
  const [db, backups, counts, both] = await Promise.all([
    ping(),
    listServerBackups(admin).catch(() => null),
    messages.counts(admin).catch(() => null),
    contentRepo.readBoth().catch(() => null),
  ]);
  return json({
    database: db ? 'up' : 'down',
    storage: backups === null ? 'error' : 'ok',
    lastBackup: backups?.at(-1) ?? null,
    integrations: integrationStatus(),
    messages: counts,
    content: both
      ? {
          draftVersion: both.draft?.version ?? null,
          publishedVersion: both.published?.version ?? null,
          publishedAt: both.published?.publishedAt?.toISOString() ?? null,
        }
      : null,
  });
});
