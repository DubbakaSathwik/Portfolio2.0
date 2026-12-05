import { route } from '@/server/http/errors';
import { read } from '@/server/services/media';

export const dynamic = 'force-dynamic';

/**
 * Serves uploaded media from Netlify Blobs. Keys are random and immutable, so responses are
 * cached for a year. nosniff + a sandbox CSP stop any uploaded file from executing as a page.
 */
export const GET = route<{ params: Promise<{ key: string[] }> }>('media.read', async (_req, ctx) => {
  const { key } = await ctx.params;
  const obj = await read(key.join('/'));
  if (!obj) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  return new Response(obj.data as BodyInit, {
    headers: {
      'content-type': obj.mime,
      'content-length': String(obj.data.byteLength),
      'cache-control': 'public, max-age=31536000, immutable',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; sandbox",
      'content-disposition': obj.mime === 'application/pdf' ? 'inline' : 'inline',
    },
  });
});
