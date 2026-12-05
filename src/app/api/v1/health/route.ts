import { json, route } from '@/server/http/errors';
import { ping } from '@/server/repositories/health';

export const dynamic = 'force-dynamic';

/** Liveness + database reachability. Reveals no details beyond up/down. */
export const GET = route('health', async () => {
  const db = await ping();
  return json({ ok: db, db: db ? 'up' : 'down' }, { status: db ? 200 : 503 });
});
