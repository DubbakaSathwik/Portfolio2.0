import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { clearedCookie, lockOut } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

const schema = z.object({ scope: z.enum(['all', 'others']) }).strict();

/** Lock-out: sign out every other browser, or every browser (this one too) and revoke the Firebase tokens. */
export const POST = adminRoute('admin.sessions.lock', { checkRevoked: true }, async (req, admin) => {
  const { scope } = await readJson(req, schema);
  await lockOut(req, admin, scope);
  const res = json({ ok: true, scope });
  if (scope === 'all') res.headers.append('set-cookie', clearedCookie());
  return res;
});
