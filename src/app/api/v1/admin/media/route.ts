import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readBytes } from '@/server/http/request';
import { media } from '@/server/repositories/records';
import { rateLimit } from '@/server/services/guards';
import { cleanName, MAX_UPLOAD, upload } from '@/server/services/media';

export const dynamic = 'force-dynamic';

export const GET = adminRoute('media.list', {}, async (_req, admin) =>
  json({ items: await media.list(admin) }),
);

/**
 * Upload: the raw file is the request body; its type comes from Content-Type and is checked
 * against the file's magic bytes. ?name= is a display name, ?alt= the alt text.
 */
export const POST = adminRoute('media.upload', {}, async (req, admin) => {
  await rateLimit(req, 'upload', admin.uid);
  const url = new URL(req.url);
  const mime = (req.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  const bytes = await readBytes(req, MAX_UPLOAD);
  const r = await upload(
    admin,
    bytes,
    mime,
    cleanName(url.searchParams.get('name')),
    url.searchParams.get('alt') ?? '',
  );
  return json(r, { status: 201 });
});
