import 'server-only';
import { ApiError } from '../http/errors';
import { ipKey } from '../http/request';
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
  siteai: { max: 10, windowSec: 3600 }, // website AI: 10 questions per visitor per hour
} as const;

export async function rateLimit(req: Request, name: keyof typeof LIMITS, subject?: string): Promise<void> {
  const { max, windowSec } = LIMITS[name];
  const r = await rateLimits.consume(`${name}:${subject ?? ipKey(req)}`, max, windowSec);
  if (!r.ok) {
    log.warn('ratelimit.hit', { route: name });
    if (name === 'contact' || name === 'analytics') {
      const { securityEvent } = await import('./alerts');
      await securityEvent(
        req,
        `ratelimit-${name}`,
        name === 'contact' ? 'Contact form flooding' : 'Visit beacon flooding',
        `More than ${max} requests in ${Math.round(windowSec / 60)} min from one address; extra requests are refused`,
      );
    }
    throw new ApiError('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.', undefined, {
      'retry-after': String(r.retryAfter),
    });
  }
}
