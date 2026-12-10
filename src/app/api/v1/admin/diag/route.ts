import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';

export const dynamic = 'force-dynamic';

/**
 * System check → Diagnostics: tries to load the server modules that need Firebase Admin and
 * reports the exact load error (name, code, first line; never keys or values). Added after a
 * Netlify-only ERR_REQUIRE_ESM crash made every Firebase Admin route answer a bare 500.
 * Owner only (it sits behind the same admin wrapper as every other admin route).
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

export const GET = adminRoute('diag', {}, async () => {
  const results = [
    await probe('firebase-admin/app', () => import('firebase-admin/app')),
    await probe('firebase-admin/auth', () => import('firebase-admin/auth')),
    await probe('firebase-admin/app-check', () => import('firebase-admin/app-check')),
    await probe('firebase-admin/messaging', () => import('firebase-admin/messaging')),
    await probe('@/server/services/guards', () => import('@/server/services/guards')),
    await probe('@/server/services/alerts', () => import('@/server/services/alerts')),
  ];
  return json({ node: process.version, results });
});
