import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { sessionCookie, verifyCode } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

const schema = z.object({ code: z.string().regex(/^\d{6}$/, 'The code is 6 digits.') }).strict();

/** Checks the code; if right, opens the session by setting its HttpOnly cookie. */
export const POST = adminRoute('admin.otp.verify', { otp: false, checkRevoked: true }, async (req, admin) => {
  const { code } = await readJson(req, schema);
  const token = await verifyCode(req, admin, code);
  const res = json({ ok: true });
  res.headers.append('set-cookie', sessionCookie(token));
  return res;
});
