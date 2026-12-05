/**
 * Real Firebase ID tokens from the Auth EMULATOR (no fake verifier): users are created through
 * the emulator's REST API and claims are set with the Admin SDK, exactly as in production.
 */
import { adminAuth } from '@/server/auth/admin';

const HOST = () => `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}`;

async function call<T>(path: string, body: object): Promise<T> {
  const r = await fetch(`${HOST()}/identitytoolkit.googleapis.com/v1/${path}?key=fake-api-key`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`emulator ${path} failed: ${r.status} ${await r.text()}`);
  return (await r.json()) as T;
}

let n = 0;
/** Creates a user and returns a fresh ID token, optionally with the admin claim. */
export async function tokenFor(opts: { admin?: boolean; claims?: Record<string, unknown> } = {}) {
  const email = `user${Date.now()}-${n++}@example.test`;
  const password = 'Test-password-123';
  const { localId } = await call<{ localId: string }>('accounts:signUp', {
    email,
    password,
    returnSecureToken: true,
  });
  const claims = { ...(opts.claims ?? {}), ...(opts.admin ? { admin: true } : {}) };
  if (Object.keys(claims).length) await adminAuth().setCustomUserClaims(localId, claims);
  const { idToken } = await call<{ idToken: string }>('accounts:signInWithPassword', {
    email,
    password,
    returnSecureToken: true,
  });
  return { token: idToken, uid: localId, email };
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
