import 'server-only';
import { createHmac } from 'node:crypto';
import type { z } from 'zod';
import { env } from '../env';
import { ApiError } from './errors';

export const JSON_LIMIT = 64 * 1024; // 64 KB for ordinary JSON requests
export const CONTENT_LIMIT = 1024 * 1024; // 1 MB for a full content document (draft save / import)

/**
 * Reads a JSON body with a hard size limit (checked while streaming, so a missing or false
 * Content-Length cannot bypass it), then validates it with a strict Zod schema. Validated
 * values are plain primitives/objects, so they can never smuggle MongoDB operators: every
 * schema is `.strict()`, and no repository spreads request data into a query.
 */
export async function readJson<S extends z.ZodType>(
  req: Request,
  schema: S,
  limit = JSON_LIMIT,
): Promise<z.infer<S>> {
  const type = req.headers.get('content-type') ?? '';
  if (!type.toLowerCase().startsWith('application/json'))
    throw new ApiError('UNSUPPORTED_MEDIA_TYPE', 'Send the request as JSON.');
  const text = await readText(req, limit);
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError('BAD_REQUEST', 'The request body is not valid JSON.');
  }
  return schema.parse(data);
}

export async function readBytes(req: Request, limit: number): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length') ?? 'NaN');
  if (Number.isFinite(declared) && declared > limit) throw tooLarge(limit);
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw tooLarge(limit);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.byteLength;
  }
  return out;
}

async function readText(req: Request, limit: number): Promise<string> {
  return new TextDecoder().decode(await readBytes(req, limit));
}

function tooLarge(limit: number) {
  return new ApiError('PAYLOAD_TOO_LARGE', `The request is too large (max ${Math.round(limit / 1024)} KB).`);
}

/**
 * Client IP as reported by Netlify's edge (x-nf-client-connection-ip), falling back to the first
 * x-forwarded-for hop locally. Used only to derive an HMAC key for rate limiting.
 */
export function clientIp(req: Request): string {
  const nf = req.headers.get('x-nf-client-connection-ip');
  if (nf) return nf.trim();
  const xff = req.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]?.trim() || 'unknown';
  return 'unknown';
}

/** Keyed hash of the client IP: stable for rate limiting, not reversible, never stored raw. */
export function ipKey(req: Request): string {
  return createHmac('sha256', env().IP_HASH_SECRET).update(clientIp(req)).digest('base64url').slice(0, 32);
}

/** Rejects cross-site browser requests for state-changing public endpoints (same-origin app). */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get('origin');
  if (!origin) return; // non-browser clients; still rate-limited and validated
  const allowed = new URL(env().SITE_URL).origin;
  const self = new URL(req.url).origin;
  if (origin !== allowed && origin !== self)
    throw new ApiError('FORBIDDEN', 'Cross-site requests are not allowed.');
}
