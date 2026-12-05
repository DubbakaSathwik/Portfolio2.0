'use client';
/**
 * Human check for the contact form and Wilder's contact helper (REQ-014): Firebase App Check
 * with reCAPTCHA (Fraud Defense / Enterprise by default, or classic v3). It is invisible (no checkbox). Nothing loads until a visitor actually
 * sends a message, so ordinary visits get no Google scripts or cookies. Each message gets a
 * LIMITED-USE token that the server verifies and consumes (src/server/services/human-check.ts).
 */
export const HUMAN_CHECK_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY ?? '';
const DEBUG = process.env.NEXT_PUBLIC_APPCHECK_DEBUG ?? '';
/** 'enterprise' = Fraud Defense (formerly reCAPTCHA Enterprise, the default); 'v3' = classic reCAPTCHA v3. */
const PROVIDER = process.env.NEXT_PUBLIC_RECAPTCHA_PROVIDER === 'v3' ? 'v3' : 'enterprise';

type AppCheckModule = typeof import('firebase/app-check');
let ready: Promise<{ ac: AppCheckModule; check: import('firebase/app-check').AppCheck }> | null = null;

function init() {
  ready ??= (async () => {
    const [{ getApps, initializeApp }, ac] = await Promise.all([
      import('firebase/app'),
      import('firebase/app-check'),
    ]);
    const app =
      getApps()[0] ??
      initializeApp({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
      });
    // Development only (production refuses the variable): lets localhost get tokens.
    if (DEBUG)
      (
        self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = DEBUG === '1' || DEBUG === 'true' ? true : DEBUG;
    const check = ac.initializeAppCheck(app, {
      provider:
        PROVIDER === 'v3'
          ? new ac.ReCaptchaV3Provider(HUMAN_CHECK_SITE_KEY)
          : new ac.ReCaptchaEnterpriseProvider(HUMAN_CHECK_SITE_KEY),
      isTokenAutoRefreshEnabled: false,
    });
    return { ac, check };
  })();
  return ready;
}

/** Returns a single-use token, '' when the check is not configured. Throws a friendly error if it fails. */
export async function getHumanToken(): Promise<string> {
  if (!HUMAN_CHECK_SITE_KEY) return '';
  try {
    const { ac, check } = await init();
    return (await ac.getLimitedUseToken(check)).token;
  } catch {
    ready = null; // let the next attempt start over
    throw new Error(
      'The spam check could not run. Check your connection, allow google.com in your blocker, and try again.',
    );
  }
}
