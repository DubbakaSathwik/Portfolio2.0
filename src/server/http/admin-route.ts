import 'server-only';
import { requireAdmin, type AdminContext } from '../auth/admin';
import { rateLimit } from '../services/guards';
import { route } from './errors';

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps an admin route: verifies the Firebase token + admin claim (optionally checking revocation
 * for destructive actions), applies the general admin rate limit, and converts errors to the
 * standard envelope. Every /api/v1/admin/** handler is built with this (tests/architecture.test.ts).
 */
export function adminRoute<P = Record<string, never>>(
  name: string,
  opts: { checkRevoked?: boolean },
  fn: (req: Request, admin: AdminContext, params: P) => Promise<Response>,
) {
  return route<Ctx<P>>(name, async (req, ctx) => {
    const admin = await requireAdmin(req, opts);
    await rateLimit(req, 'admin', admin.uid);
    return fn(req, admin, (await ctx?.params) ?? ({} as P));
  });
}
