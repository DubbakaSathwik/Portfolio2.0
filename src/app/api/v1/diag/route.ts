import { json, route } from '@/server/http/errors';

export const dynamic = 'force-dynamic';

/**
 * TEMPORARY diagnostic (remove before merging): reports which server modules fail to load on the
 * host, with the error name, code and first line only. Returns no environment values or secrets.
 */
type Probe = { module: string; ok: boolean; name?: string; code?: string; message?: string };
const first = (e: unknown) =>
  String((e as Error)?.message ?? e)
    .split('\n')[0]!
    .slice(0, 300);

async function probe(module: string, load: () => Promise<unknown>): Promise<Probe> {
  try {
    await load();
    return { module, ok: true };
  } catch (e) {
    const err = e as { name?: string; code?: string };
    return { module, ok: false, name: err?.name, code: err?.code, message: first(e) };
  }
}

export const GET = route('diag', async () => {
  const results = [
    await probe('firebase-admin/app', () => import('firebase-admin/app')),
    await probe('firebase-admin/auth', () => import('firebase-admin/auth')),
    await probe('firebase-admin/app-check', () => import('firebase-admin/app-check')),
    await probe('firebase-admin/messaging', () => import('firebase-admin/messaging')),
    await probe('@/server/auth/admin', () => import('@/server/auth/admin')),
    await probe('@/server/services/guards', () => import('@/server/services/guards')),
    await probe('@/server/http/admin-route', () => import('@/server/http/admin-route')),
  ];
  return json({ node: process.version, results });
});
