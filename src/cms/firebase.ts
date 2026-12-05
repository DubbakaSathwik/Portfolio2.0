'use client';
/** Firebase web client for the CMS sign-in (Google only). Config comes from NEXT_PUBLIC_FIREBASE_*. */
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
};
/** Development only: the Auth emulator (npm run emulators). The production build refuses it in env.ts. */
const EMULATOR = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST ?? '';
/** True only in development/test builds wired to the Auth emulator (production refuses the variable). */
export const usingEmulator = Boolean(EMULATOR);

/** Why sign-in cannot work, or '' when the web config is complete. Shown on the lock screen. */
export function configProblem(): string {
  if (!config.projectId) return 'NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set.';
  if (EMULATOR) return '';
  const missing = (['apiKey', 'authDomain', 'appId'] as const).filter((k) => !config[k]);
  return missing.length
    ? `The Firebase web config is incomplete (${missing.map((k) => 'NEXT_PUBLIC_FIREBASE_' + k.replace(/[A-Z]/g, (c) => '_' + c).toUpperCase()).join(', ')}).`
    : '';
}

/** The shared Firebase app (sign-in and phone notifications). */
export function cmsApp(): FirebaseApp {
  return (
    getApps()[0] ?? initializeApp({ ...config, apiKey: config.apiKey || (EMULATOR ? 'emulator-key' : '') })
  );
}

let auth: Auth | null = null;
export function cmsAuth(): Auth {
  if (auth) return auth;
  auth = getAuth(cmsApp());
  if (EMULATOR) connectAuthEmulator(auth, `http://${EMULATOR}`, { disableWarnings: true });
  return auth;
}
