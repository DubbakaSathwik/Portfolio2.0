import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { usageReport } from '@/server/services/usage';

export const dynamic = 'force-dynamic';

/** System check → Usage: database size, stored files and this month's metered sends. */
export const GET = adminRoute('usage.get', {}, async () => json(await usageReport()));
