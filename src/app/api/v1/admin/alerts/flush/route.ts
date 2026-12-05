import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { flushDigest } from '@/server/services/alerts';

export const dynamic = 'force-dynamic';

/** "Send digest now": sends every queued Telegram alert as one message. */
export const POST = adminRoute('alerts.flush', {}, async () => json(await flushDigest(true)));
