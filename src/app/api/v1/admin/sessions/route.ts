import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { adminSessions } from '@/server/repositories/adminsessions';
import { currentSessionId, otpMode } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

/** The signed-in browsers of this admin (CMS → Settings → Security), the current one marked. */
export const GET = adminRoute('admin.sessions.list', {}, async (req, admin) =>
  json({ otp: otpMode(), items: await adminSessions.list(admin.uid, await currentSessionId(req, admin)) }),
);
