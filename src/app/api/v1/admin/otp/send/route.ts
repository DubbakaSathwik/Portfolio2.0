import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { sendCode } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

/** Sends the sign-in code to the owner's Telegram (needs a Google-signed-in admin, not yet a session). */
export const POST = adminRoute('admin.otp.send', { otp: false }, async (req, admin) =>
  json(await sendCode(req, admin)),
);
