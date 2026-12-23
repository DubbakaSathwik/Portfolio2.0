import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { sendCode } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

/** Sends the website lock-out code to the owner's Telegram. */
export const POST = adminRoute('admin.maintenance.code', {}, async (req, admin) =>
  json(await sendCode(req, admin, 'maintenance')),
);
