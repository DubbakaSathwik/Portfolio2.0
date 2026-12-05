import 'server-only';
import { randomBytes } from 'node:crypto';
import type { AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { activity, media } from '../repositories/records';
import { objectStore } from './storage';

/**
 * Upload rules (REQ-104). Netlify Functions accept request bodies up to about 6 MB, so files are
 * capped at 4 MB; the CMS downsizes large photos in the browser before uploading.
 * The declared type must match the file's magic bytes. SVG and HTML are never accepted (XSS).
 */
export const MAX_UPLOAD = 4 * 1024 * 1024;
const TYPES = {
  'image/jpeg': {
    ext: 'jpg',
    dir: 'img',
    sig: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  },
  'image/png': {
    ext: 'png',
    dir: 'img',
    sig: (b: Uint8Array) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v),
  },
  'image/webp': {
    ext: 'webp',
    dir: 'img',
    sig: (b: Uint8Array) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  },
  'image/gif': {
    ext: 'gif',
    dir: 'img',
    sig: (b: Uint8Array) => ascii(b, 0, 6) === 'GIF87a' || ascii(b, 0, 6) === 'GIF89a',
  },
  'application/pdf': { ext: 'pdf', dir: 'doc', sig: (b: Uint8Array) => ascii(b, 0, 5) === '%PDF-' },
} as const;
export type AllowedMime = keyof typeof TYPES;
const ascii = (b: Uint8Array, s: number, e: number) => String.fromCharCode(...b.subarray(s, e));
export const isAllowedMime = (m: string): m is AllowedMime => Object.hasOwn(TYPES, m);

/** Display name only (never used as a storage key). */
export function cleanName(raw: string | null): string {
  const n = (raw ?? 'upload')
    .normalize('NFKC')
    .replace(/[^\w .()-]+/g, '_')
    .trim()
    .slice(0, 120);
  return n || 'upload';
}

export async function upload(
  admin: AdminContext,
  bytes: Uint8Array,
  mime: string,
  name: string,
  alt: string,
) {
  if (!isAllowedMime(mime))
    throw new ApiError(
      'UNSUPPORTED_MEDIA_TYPE',
      'Only JPG, PNG, WebP, GIF images and PDF files can be uploaded.',
    );
  if (bytes.byteLength === 0) throw new ApiError('BAD_REQUEST', 'The file is empty.');
  if (bytes.byteLength > MAX_UPLOAD) throw new ApiError('PAYLOAD_TOO_LARGE', 'Files can be at most 4 MB.');
  const t = TYPES[mime];
  if (!t.sig(bytes))
    throw new ApiError('UNSUPPORTED_MEDIA_TYPE', 'The file content does not match its type.');
  const d = new Date();
  const key = `${t.dir}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${randomBytes(12).toString('hex')}.${t.ext}`;
  const store = await objectStore('media');
  await store.put(key, bytes, { contentType: mime });
  try {
    await media.create(admin, { _id: key, mime, size: bytes.byteLength, name, alt: alt.slice(0, 240) });
  } catch (err) {
    await store.delete(key).catch(() => {}); // no orphaned object if the metadata insert fails
    throw err;
  }
  await activity.record(admin, 'media.upload', name);
  return { key, url: `/media/${key}`, mime, size: bytes.byteLength, name };
}

export async function remove(admin: AdminContext, key: string) {
  await media.remove(admin, key); // 404 if unknown; metadata first so the URL stops resolving
  await (await objectStore('media')).delete(key);
  await activity.record(admin, 'media.delete', key);
}

/** PUBLIC: streams a known object. Unknown keys → null (404). */
export async function read(key: string): Promise<{ data: Uint8Array; mime: string } | null> {
  if (!/^(img|doc)\/\d{4}\/\d{2}\/[a-f0-9]{24}\.(jpg|png|webp|gif|pdf)$/.test(key)) return null;
  const meta = await media.publicMeta(key);
  if (!meta) return null;
  const obj = await (await objectStore('media')).get(key);
  return obj ? { data: obj.data, mime: meta.mime } : null;
}
