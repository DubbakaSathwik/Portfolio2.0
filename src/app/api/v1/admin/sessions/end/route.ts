import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { adminSessions } from '@/server/repositories/adminsessions';
import { clearedCookie, currentSessionId } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

/** Ends this browser's session ("Lock the CMS"); also usable from the code screen. */
export const POST = adminRoute('admin.sessions.end', { otp: false }, async (req, admin) => {
  const id = await currentSessionId(req, admin);
  if (id) await adminSessions.endOne(id);
  const res = json({ ok: true });
  res.headers.append('set-cookie', clearedCookie());
  return res;
});
