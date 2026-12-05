import 'server-only';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { clientIp, ipKey } from '../http/request';
import { log } from '../log';
import { rateLimits } from '../repositories/records';

/** Named limits (REQ-204). Keys combine the route name with an HMAC of the client IP. */
export const LIMITS = {
  contact: { max: 5, windowSec: 3600 },
  analytics: { max: 120, windowSec: 60 },
  download: { max: 30, windowSec: 600 },
  ai: { max: 30, windowSec: 3600 },
  linkcheck: { max: 10, windowSec: 3600 },
  syscheck: { max: 30, windowSec: 3600 },
  admin: { max: 600, windowSec: 600 },
  upload: { max: 60, windowSec: 3600 },
} as const;

export async function rateLimit(req: Request, name: keyof typeof LIMITS, subject?: string): Promise<void> {
  const { max, windowSec } = LIMITS[name];
  const r = await rateLimits.consume(`${name}:${subject ?? ipKey(req)}`, max, windowSec);
  if (!r.ok) {
    log.warn('ratelimit.hit', { route: name });
    throw new ApiError('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.', undefined, {
      'retry-after': String(r.retryAfter),
    });
  }
}

/**
 * Verifies a Cloudflare Turnstile token server-side (REQ-014).
 * Production requires the secret (env validation). In development without a secret the check is
 * skipped with a warning so the form can be used locally.
 */
export async function verifyTurnstile(req: Request, token: string | undefined): Promise<void> {
  const secret = env().TURNSTILE_SECRET_KEY;
  if (!secret) {
    log.warn('turnstile.not_configured');
    return;
  }
  if (!token) throw new ApiError('FORBIDDEN', 'Please complete the human check and try again.');
  const body = new URLSearchParams({ secret, response: token, remoteip: clientIp(req) });
  let ok = false;
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(6_000),
    });
    const j = (await r.json()) as { success?: boolean };
    ok = j.success === true;
  } catch (err) {
    log.error('turnstile.unreachable', err);
    throw new ApiError('UPSTREAM_FAILED', 'The human check could not be verified. Please try again.');
  }
  if (!ok) throw new ApiError('FORBIDDEN', 'The human check failed. Please try again.');
}
