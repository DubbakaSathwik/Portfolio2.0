/**
 * Content-Security-Policy for every response (REQ-205), built at build time from the env.
 *
 * Trade-off (DECISIONS.md, 2026-12-05): public pages are static/ISR so visits cost no Netlify
 * function time. Next.js inlines per-page bootstrap scripts that a hash cannot cover, and a nonce
 * would force every page view to render on demand. So inline scripts are allowed, and everything
 * else is locked down: no plugins, no foreign scripts except Turnstile and Google sign-in, no
 * framing, form posts and base URLs to this site only. Content is never rendered as raw HTML
 * (REQ-005), which is the main XSS defence.
 */
export function buildCsp(e: Record<string, string | undefined>, dev = false): string {
  const authDomain = e.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim();
  const emulator = e.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST?.trim();
  const turnstile = 'https://challenges.cloudflare.com';
  const google = ['https://apis.google.com', 'https://www.gstatic.com'];
  const firebaseApi = [
    'https://identitytoolkit.googleapis.com',
    'https://securetoken.googleapis.com',
    'https://www.googleapis.com',
  ];
  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", turnstile, ...google, ...(dev ? ["'unsafe-eval'"] : [])],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': [
      "'self'",
      turnstile,
      ...firebaseApi,
      ...(emulator ? [`http://${emulator}`] : []),
      ...(dev ? ['ws:'] : []),
    ],
    'frame-src': [
      turnstile,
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
