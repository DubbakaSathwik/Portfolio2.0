import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { activity } from '@/server/repositories/records';
import { securityEvent } from '@/server/services/alerts';

export const dynamic = 'force-dynamic';

/** Confirms the signed-in account is an admin; records the sign-in. */
export const GET = adminRoute('admin.me', {}, async (req, admin) => {
  if (new URL(req.url).searchParams.get('signin') === '1') {
    await activity.record(admin, 'auth.signin');
    await securityEvent(req, 'signin', 'CMS sign-in', `${admin.email || 'The owner'} signed in to the CMS`);
  }
  return json({ uid: admin.uid, email: admin.email, admin: true });
});
