import { adminRoute } from '@/server/http/admin-route';
import { pushDevices } from '@/server/repositories/alerts';
import { activity } from '@/server/repositories/records';

export const dynamic = 'force-dynamic';

export const DELETE = adminRoute<{ id: string }>(
  'push.remove',
  { checkRevoked: true },
  async (_req, admin, { id }) => {
    await pushDevices.remove(admin, id);
    await activity.record(admin, 'push.device_removed', id.slice(0, 12));
    return new Response(null, { status: 204 });
  },
);
