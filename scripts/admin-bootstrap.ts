/**
 * Grants (or revokes) the `admin` custom claim for a Firebase user. Run locally by the owner
 * with the service account in FIREBASE_SERVICE_ACCOUNT; never exposed over HTTP.
 *   npm run admin:grant -- you@gmail.com            grant
 *   npm run admin:grant -- you@gmail.com --revoke   revoke (also revokes refresh tokens)
 * The user must have signed in to /cms once so the account exists.
 */
import nextEnv from '@next/env';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

nextEnv.loadEnvConfig(process.cwd());
const email = process.argv.slice(2).find((a) => !a.startsWith('--'));
const revoke = process.argv.includes('--revoke');
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Usage: npm run admin:grant -- <email> [--revoke]');
  process.exit(1);
}
const projectId = process.env.FIREBASE_PROJECT_ID;
const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  initializeApp({ projectId: projectId ?? 'demo-portfolio' });
} else if (raw) {
  const json = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const sa = JSON.parse(json) as { project_id: string; client_email: string; private_key: string };
  initializeApp({
    credential: cert({ projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key }),
  });
} else {
  console.error('Set FIREBASE_SERVICE_ACCOUNT (or FIREBASE_AUTH_EMULATOR_HOST for local testing).');
  process.exit(1);
}
const auth = getAuth();
const user = await auth.getUserByEmail(email).catch(() => null);
if (!user) {
  console.error('No Firebase user with that email yet. Sign in to /cms once, then run this again.');
  process.exit(1);
}
const claims = { ...(user.customClaims ?? {}) };
if (revoke) delete claims.admin;
else claims.admin = true;
await auth.setCustomUserClaims(user.uid, claims);
if (revoke) await auth.revokeRefreshTokens(user.uid);
console.info(
  `${revoke ? 'Revoked' : 'Granted'} admin for uid ${user.uid}. Sign out and in again to refresh the token.`,
);
