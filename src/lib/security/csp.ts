/**
 * Content-Security-Policy for every response (REQ-205), built at build time from the env.
 *
 * Trade-off (DECISIONS.md, 2026-12-05): public pages are static/ISR so visits cost no Netlify
 * function time. Next.js inlines per-page bootstrap scripts that a hash cannot cover, and a nonce
 * would force every page view to render on demand. So inline scripts are allowed, and everything
 * else is locked down: no plugins, no foreign scripts except reCAPTCHA (App Check) and Google sign-in, no
 * framing, form posts and base URLs to this site only. Content is never rendered as raw HTML
 * (REQ-005), which is the main XSS defence.
 */
export function buildCsp(e: Record<string, string | undefined>, dev = false): string {
  const authDomain = e.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const emulator = e.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?.trim();
  // reCAPTCHA v3 behind Firebase App Check (loaded only when a visitor sends a message)
  const recaptcha = ['https://www.google.com', 'https://www.gstatic.com'];
  const google = ['https://apis.google.com', ...recaptcha];
  const appCheck = [
    'https://firebaseappcheck.googleapis.com',
    'https://content-firebaseappcheck.googleapis.com',
  ];
  // phone notifications for the installed CMS (Firebase Cloud Messaging web push)
  const fcm = [
    'https://fcmregistrations.googleapis.com',
    'https://firebaseinstallations.googleapis.com',
    'https://fcm.googleapis.com',
  ];
  const firebaseApi = [
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
  ];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...google, ...(dev ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': [
      "'self'",
      ...firebaseApi,
      ...appCheck,
      ...fcm,
      'https://www.google.com',
      ...(emulator ? [`http://${emulator}`] : []),
      ...(dev ? ['ws:'] : []),
    ],
    'frame-src': [
      'https://www.google.com',
      ...(authDomain ? [`https://${authDomain}`] : []),
      ...(emulator ? [`http://${emulator}`] : []),
    ],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  };
  const out = Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`);
  if (!dev && !emulator) out.push('upgrade-insecure-requests');
  return out.join('; ');
}
