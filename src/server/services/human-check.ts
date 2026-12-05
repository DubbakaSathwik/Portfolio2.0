import 'server-only';
import { getAppCheck } from 'firebase-admin/app-check';
import { firebaseApp } from '../auth/admin';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { log } from '../log';

/**
 * Human check for public forms (REQ-014): Firebase App Check with reCAPTCHA (Fraud Defense by
 * default, or classic v3).
 * The browser gets a LIMITED-USE token right before sending; the server verifies it with the
 * Admin SDK and consumes it, so a token can never be replayed.
 *
 * Production requires the site key (env validation). In development/test without it the check is
 * skipped with a warning so the form can be used locally.
 */
export type HumanVerifier = (token: string) => Promise<'ok' | 'invalid' | 'replayed'>;

const appCheckVerifier: HumanVerifier = async (token) => {
  try {
    const r = await getAppCheck(firebaseApp()).verifyToken(token, { consume: true });
    return r.alreadyConsumed ? 'replayed' : 'ok';
  } catch (err) {
    log.warn('humancheck.invalid', { reason: err instanceof Error ? err.message.slice(0, 120) : 'unknown' });
    return 'invalid';
  }
};
let verifier: HumanVerifier = appCheckVerifier;

/** Tests only: replace the verifier (App Check has no emulator). */
export function setHumanVerifierForTests(v: HumanVerifier | null): void {
  if (env().APP_ENV !== 'test') throw new Error('setHumanVerifierForTests is for tests only');
  verifier = v ?? appCheckVerifier;
}

export const humanCheckConfigured = () => Boolean(env().NEXT_PUBLIC_RECAPTCHA_SITE_KEY);

export async function verifyHuman(req: Request, token: string | undefined): Promise<void> {
  if (!humanCheckConfigured()) {
    log.warn('humancheck.not_configured');
    return;
  }
  if (!token) throw new ApiError('FORBIDDEN', 'The human check did not run. Please try again.');
  const r = await verifier(token);
  if (r !== 'ok') {
    const { securityEvent } = await import('./alerts');
    await securityEvent(
      req,
      'human-check',
      'Spam check failed',
      r === 'replayed'
        ? 'A contact message reused an old spam-check token'
        : 'A contact message failed the spam check',
    );
  }
  if (r === 'replayed') throw new ApiError('FORBIDDEN', 'That form was already sent. Please send it again.');
  if (r !== 'ok') throw new ApiError('FORBIDDEN', 'The human check failed. Please try again.');
}
