/**
 * SEC-SESS: after the owner revokes sessions (the response to a stolen token), the old ID token
 * must stop working on every route that can exfiltrate data, redirect alerts or change settings.
 *
 * NOTE (found while writing this): the Firebase Auth EMULATOR rejects revoked tokens even when the
 * server does not ask for the check, while production Firebase does NOT (verifyIdToken only checks
 * revocation when `checkRevoked` is true). So an "after revoke → 401" test cannot show the gap
 * locally. These tests instead record the argument each route passes to verifyIdToken.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { adminAuth } from '@/server/auth/admin';
import * as exportRoute from '@/app/api/v1/admin/export/route';
import * as pushDevices from '@/app/api/v1/admin/push-devices/route';
import * as pushDevice from '@/app/api/v1/admin/push-devices/[id]/route';
import * as backupRun from '@/app/api/v1/admin/backups/run/route';
import * as alertsRoute from '@/app/api/v1/admin/alerts/route';
import * as alertsTest from '@/app/api/v1/admin/alerts/test/route';
import * as siteAiAdmin from '@/app/api/v1/admin/site-ai/route';
import * as snapshots from '@/app/api/v1/admin/snapshots/route';
import * as messages from '@/app/api/v1/admin/messages/route';
import { bearer, tokenFor } from '../tests/support/auth';
import { call } from '../tests/support/http';
import { resetDatabase } from '../tests/support/db';

let H: Record<string, string>;
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
});

/** Calls the route and returns the `checkRevoked` flag it passed to Firebase. */
async function revokedFlag(run: () => Promise<unknown>): Promise<boolean | undefined> {
  const spy = vi.spyOn(adminAuth(), 'verifyIdToken');
  try {
    await run();
    return spy.mock.calls[0]?.[1];
  } finally {
    spy.mockRestore();
  }
}

describe('SEC-SESS sensitive admin routes verify that the session was not revoked', () => {
  const sensitive: Array<[string, () => Promise<unknown>]> = [
    [
      'SEC-SESS-01 export (full backup JSON)',
      () => call(exportRoute.GET, { path: '/x?format=json', headers: H }),
    ],
    [
      'SEC-SESS-02 register a push device (alert exfiltration)',
      () =>
        call(pushDevices.POST, {
          method: 'POST',
          headers: H,
          body: { token: 'x'.repeat(40), label: 'phone' },
        }),
    ],
    [
      'SEC-SESS-03 remove a push device',
      () =>
        call(pushDevice.DELETE, { method: 'DELETE', headers: H, params: { id: '0123456789abcdef01234567' } }),
    ],
    ['SEC-SESS-04 run a backup', () => call(backupRun.POST, { method: 'POST', headers: H })],
    [
      'SEC-SESS-05 change alert settings',
      () => call(alertsRoute.PUT, { method: 'PUT', headers: H, body: {} }),
    ],
    ['SEC-SESS-06 send test alerts', () => call(alertsTest.POST, { method: 'POST', headers: H, body: {} })],
    [
      'SEC-SESS-07 change website-AI settings',
      () => call(siteAiAdmin.PUT, { method: 'PUT', headers: H, body: {} }),
    ],
    [
      'SEC-SESS-08 create a restore point',
      () => call(snapshots.POST, { method: 'POST', headers: H, body: {} }),
    ],
  ];
  for (const [name, run] of sensitive)
    it(`${name} requests the revocation check`, async () => {
      expect(await revokedFlag(run)).toBe(true);
    });

  it('SEC-SESS-09 control: the spy works: a plain read keeps the cheap local check', async () => {
    expect(await revokedFlag(() => call(messages.GET, { headers: H }))).toBe(false);
  });
});
