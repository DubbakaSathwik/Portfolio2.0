import { describe, expect, it } from 'vitest';
import { buildCsp } from '@/lib/security/csp';

const dir = (csp: string, name: string) => csp.split('; ').find((d) => d.startsWith(name + ' ')) ?? '';

describe('Content-Security-Policy', () => {
  const prod = buildCsp({ NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'potent-box-hs6r9.firebaseapp.com' });
  it('locks down plugins, framing, base URL and form targets', () => {
    expect(dir(prod, 'object-src')).toBe("object-src 'none'");
    expect(dir(prod, 'frame-ancestors')).toBe("frame-ancestors 'none'");
    expect(dir(prod, 'base-uri')).toBe("base-uri 'self'");
    expect(dir(prod, 'form-action')).toBe("form-action 'self'");
    expect(prod).toContain('upgrade-insecure-requests');
  });
  it('allows only reCAPTCHA (App Check) and Google sign-in as foreign scripts and frames', () => {
    expect(dir(prod, 'script-src')).toBe(
      "script-src 'self' 'unsafe-inline' https://apis.google.com https://www.google.com https://www.gstatic.com",
    );
    expect(dir(prod, 'frame-src')).toBe(
      'frame-src https://www.google.com https://potent-box-hs6r9.firebaseapp.com',
    );
    expect(dir(prod, 'connect-src')).toContain('https://content-firebaseappcheck.googleapis.com');
    expect(prod).not.toContain('cloudflare');
    expect(prod).not.toContain('unsafe-eval');
    expect(prod).not.toContain('ws:');
  });
  it('adds the emulator and dev tooling only when asked', () => {
    const dev = buildCsp({ NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' }, true);
    expect(dir(dev, 'connect-src')).toContain('http://127.0.0.1:9099');
    expect(dir(dev, 'script-src')).toContain("'unsafe-eval'");
    expect(dev).not.toContain('upgrade-insecure-requests');
  });
});
