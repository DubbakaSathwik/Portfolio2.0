import { maintenanceUpdateSchema } from '@/lib/maintenance';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { maintenanceRepo } from '@/server/repositories/maintenance';
import { otpMode } from '@/server/services/admin-otp';
import { updateMaintenance } from '@/server/services/maintenance';

export const dynamic = 'force-dynamic';

/** The maintenance switch and its text, and whether switching it on needs a Telegram code. */
export const GET = adminRoute('admin.maintenance.get', {}, async () =>
  json({ ...(await maintenanceRepo.get()), codeNeeded: otpMode() === 'required' }),
);

/** Switches the public website to the maintenance page (needs a code) or back, and/or edits the text. */
export const PUT = adminRoute('admin.maintenance.put', { checkRevoked: true }, async (req, admin) => {
  const patch = await readJson(req, maintenanceUpdateSchema);
  return json({ ...(await updateMaintenance(req, admin, patch)), codeNeeded: otpMode() === 'required' });
});
