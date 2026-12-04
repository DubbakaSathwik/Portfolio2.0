import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { listServerBackups, readServerBackup } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

const q = z.object({ key: z.string().max(60).optional() }).strict();

/** Lists weekly server backups, or downloads one with ?key=weekly/YYYY-MM-DD.json. */
export const GET = adminRoute('backups.list', {}, async (req, admin) => {
  const { key } = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  if (!key) return json({ items: await listServerBackups(admin) });
  const data = await readServerBackup(admin, key);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="portfolio-${key.slice(7)}"`,
      'cache-control': 'no-store',
    },
  });
});
