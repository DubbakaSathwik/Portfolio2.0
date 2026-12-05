import 'server-only';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { log } from '../log';

/**
 * Admin authorization. The ONLY way to obtain an AdminContext is requireAdmin(): repositories
 * take an AdminContext for every admin operation, so a route cannot reach admin data without
 * passing through token verification and the `admin` custom-claim check.
 */
declare const adminBrand: unique symbol;
export type AdminContext = { readonly uid: string; readonly email: string; readonly [adminBrand]: true };

/** Non-user actors (scheduled jobs). Created only by trusted server code, never from a request. */
declare const systemBrand: unique symbol;
export type SystemContext = { readonly actor: 'system'; readonly job: string; readonly [systemBrand]: true };
export const systemContext = (job: string) => ({ actor: 'system', job }) as SystemContext;

export type Actor = AdminContext | SystemContext;
export const actorName = (a: Actor) => ('uid' in a ? `admin:${a.uid}` : `system:${a.job}`);

/** The server's Firebase Admin app (also used for App Check verification). */
export function firebaseApp(): App {
  const existing = getApps().find((a) => a.name === 'portfolio-admin');
  if (existing) return existing;
  const e = env();
  if (e.FIREBASE_AUTH_EMULATOR_HOST) {
    // Emulator (dev/test only; forbidden in production by env validation).
    process.env.FIREBASE_AUTH_EMULATOR_HOST = e.FIREBASE_AUTH_EMULATOR_HOST;
    return initializeApp({ projectId: e.FIREBASE_PROJECT_ID }, 'portfolio-admin');
  }
  if (!e.FIREBASE_SERVICE_ACCOUNT)
    throw new ApiError('NOT_CONFIGURED', 'Sign-in is not configured on the server.');
  const raw = e.FIREBASE_SERVICE_ACCOUNT.trim().startsWith('{')
    ? e.FIREBASE_SERVICE_ACCOUNT
    : Buffer.from(e.FIREBASE_SERVICE_ACCOUNT, 'base64').toString('utf8');
  const sa = JSON.parse(raw) as { project_id: string; client_email: string; private_key: string };
  return initializeApp(
    {
      credential: cert({
        projectId: sa.project_id,
        clientEmail: sa.client_email,
        privateKey: sa.private_key,
      }),
    },
    'portfolio-admin',
  );
}

export const adminAuth = () => getAuth(firebaseApp());

function bearer(req: Request): string {
  const h = req.headers.get('authorization') ?? '';
  const m = h.match(/^Bearer\s+([A-Za-z0-9._-]{20,4096})$/);
  if (!m?.[1]) throw new ApiError('UNAUTHENTICATED', 'Please sign in.');
  return m[1];
}

/**
 * Verifies the Firebase ID token and the `admin` claim.
 * @param opts.checkRevoked also confirms the token was not revoked (publish, delete, import, restore).
 */
export async function requireAdmin(
  req: Request,
  opts: { checkRevoked?: boolean } = {},
): Promise<AdminContext> {
  const token = bearer(req);
  let decoded: DecodedIdToken;
  try {
    decoded = await adminAuth().verifyIdToken(token, opts.checkRevoked === true);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    log.warn('auth.rejected', { reason: (err as { code?: string }).code ?? 'invalid' });
    throw new ApiError('UNAUTHENTICATED', 'Your session has expired. Please sign in again.');
  }
  if (decoded.admin !== true) {
    log.warn('auth.forbidden', { uidPrefix: decoded.uid.slice(0, 6) });
    // dynamic import: the alert service depends on this module (Firebase Admin app)
    const { securityEvent } = await import('../services/alerts');
    await securityEvent(
      req,
      'cms-denied',
      'Blocked CMS access',
      `${decoded.email ?? 'A Google account'} tried to open the CMS`,
    );
    throw new ApiError('FORBIDDEN', 'This account is not allowed to manage the site.');
  }
  return { uid: decoded.uid, email: decoded.email ?? '' } as AdminContext;
}
