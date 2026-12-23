import 'server-only';
import { requireAdmin, type AdminContext } from '../auth/admin';
import { requireOtpSession } from '../services/admin-otp';
import { rateLimit } from '../services/guards';
import { route } from './errors';

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps an admin route: verifies the Firebase token + admin claim (optionally checking revocation
 * for destructive actions), requires the browser's Telegram-code session (see services/admin-otp.ts),
 * applies the general admin rate limit, and converts errors to the
 * standard envelope. Every /api/v1/admin/** handler is built with this (tests/architecture.test.ts).
 */
export function adminRoute<P = Record<string, never>>(
  name: string,
  opts: {
    checkRevoked?: boolean;
    /** false only for the routes that run before the Telegram code is typed (me, otp/*, sessions/end) */
    otp?: boolean;
  },
  fn: (req: Request, admin: AdminContext, params: P) => Promise<Response>,
) {
  return route<Ctx<P>>(name, async (req, ctx) => {
    const admin = await requireAdmin(req, opts);
    if (opts.otp !== false) await requireOtpSession(req, admin);
    await rateLimit(req, 'admin', admin.uid);
    return fn(req, admin, (await ctx?.params) ?? ({} as P));
  });
}
