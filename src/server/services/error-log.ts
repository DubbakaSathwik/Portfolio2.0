import 'server-only';
import { log } from '../log';
import { serverErrors } from '../repositories/errors';
import { describeError } from './check-errors';

/**
 * Remembers a server error for System check → Diagnostics. It must never make things worse: it
 * has its own short timeout and swallows its own failures (for example when the database is the
 * thing that is down).
 */
export async function recordServerError(
  route: string,
  kind: 'unhandled' | 'config' | 'upstream',
  err: unknown,
): Promise<void> {
  try {
    await Promise.race([
      serverErrors.record({ route, kind, error: describeError(err) }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 1_500)),
    ]);
  } catch {
    log.warn('errorlog.failed', { route });
  }
}
