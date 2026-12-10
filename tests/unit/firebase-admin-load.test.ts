/**
 * Netlify's function runtime cannot `require()` ES-module-only packages, while local Node can.
 * firebase-admin 14 → jwks-rsa 4 → jose 6 (ESM-only) therefore crashed every route that loads
 * Firebase Admin with a bare HTTP 500 on Netlify (ERR_REQUIRE_ESM, found 2026-12-10 with the
 * Diagnostics card). package.json pins jose 5 (dual CJS/ESM) under jwks-rsa.
 *
 * These tests fail again if anything brings an ESM-only package back into that chain.
 */
import { execFileSync } from 'node:child_process';
import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';

describe('Firebase Admin loads without require(esm)', () => {
  for (const m of ['app', 'auth', 'app-check', 'messaging']) {
    it(`firebase-admin/${m}`, () => {
      // --no-experimental-require-module reproduces the Netlify runtime
      const out = execFileSync(
        process.execPath,
        ['--no-experimental-require-module', '-e', `require('firebase-admin/${m}'); console.log('loaded')`],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
      );
      expect(out.trim()).toBe('loaded');
    });
  }
});

describe('jwks-rsa still resolves signing keys with the pinned jose', () => {
  it('fetches a JWKS and returns a usable public key', async () => {
    const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-kid', alg: 'RS256', use: 'sig' };
    const server = createServer((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ keys: [jwk] }));
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const { JwksClient } = await import('jwks-rsa');
      const client = new JwksClient({
        jwksUri: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`,
      });
      const key = await client.getSigningKey('test-kid');
      const pem = key.getPublicKey();
      expect(pem).toContain('BEGIN PUBLIC KEY');
      // the same public key we generated
      expect(createPublicKey(pem).export({ format: 'jwk' }).n).toBe(jwk.n);
    } finally {
      server.close();
    }
  });
});
