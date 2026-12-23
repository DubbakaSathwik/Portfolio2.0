import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { activity } from '@/server/repositories/records';
import { securityEvent } from '@/server/services/alerts';
import { currentSessionId, otpMode } from '@/server/services/admin-otp';

export const dynamic = 'force-dynamic';

/**
 * Confirms the signed-in account is an admin and says whether the Telegram sign-in code is needed
 * (otp) and whether this browser already typed it (verified). Runs before the code is typed.
 * The sign-in is recorded only once the browser is verified.
 */
export const GET = adminRoute('admin.me', { otp: false }, async (req, admin) => {
  const otp = otpMode();
  const verified = otp === 'off' ? true : otp === 'required' && Boolean(await currentSessionId(req, admin));
  if (verified && new URL(req.url).searchParams.get('signin') === '1') {
    await activity.record(admin, 'auth.signin');
    await securityEvent(req, 'signin', 'CMS sign-in', `${admin.email || 'The owner'} signed in to the CMS`);
  }
  return json({ uid: admin.uid, email: admin.email, admin: true, otp, verified });
});
