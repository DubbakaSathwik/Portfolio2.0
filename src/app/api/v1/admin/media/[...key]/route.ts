import { adminRoute } from '@/server/http/admin-route';
import { remove } from '@/server/services/media';

export const dynamic = 'force-dynamic';

export const DELETE = adminRoute<{ key: string[] }>(
  'media.delete',
  { checkRevoked: true },
  async (_req, admin, { key }) => {
    await remove(admin, key.join('/'));
    return new Response(null, { status: 204 });
  },
);
