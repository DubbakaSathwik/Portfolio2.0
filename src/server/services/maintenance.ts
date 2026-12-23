import 'server-only';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';
import { DEFAULT_MAINTENANCE, type Maintenance, type MaintenanceUpdate } from '@/lib/maintenance';
import type { AdminContext } from '../auth/admin';
import { ApiError } from '../http/errors';
import { log } from '../log';
import { maintenanceRepo } from '../repositories/maintenance';
import { activity } from '../repositories/records';
import { checkCode, otpMode } from './admin-otp';

export const MAINTENANCE_TAG = 'maintenance';
const cached = unstable_cache(() => maintenanceRepo.get(), ['maintenance-v1'], {
  tags: [MAINTENANCE_TAG],
  revalidate: 3600,
});

/**
 * PUBLIC: is the website in maintenance? Read by the public pages. Cached until the switch changes;
 * if the database cannot be read the site stays open (a database problem must not hide the site).
 */
export async function getMaintenance(): Promise<Maintenance> {
  try {
    return process.env.APP_ENV === 'test' ? await maintenanceRepo.get() : await cached();
  } catch (err) {
    log.error('maintenance.db_unavailable', err);
    return DEFAULT_MAINTENANCE;
  }
}

/** Expires the cached switch and the built pages so visitors see the change at once. */
function refresh(): void {
  try {
    revalidateTag(MAINTENANCE_TAG, { expire: 0 });
    revalidatePath('/', 'layout');
  } catch (err) {
    if (process.env.APP_ENV !== 'test') log.error('maintenance.revalidate_failed', err);
  }
}

/** Refuses an action while the website is in maintenance (contact form, website AI). */
export async function assertOpen(): Promise<void> {
  if ((await getMaintenance()).on)
    throw new ApiError('SERVICE_UNAVAILABLE', 'The website is in maintenance. Please try again later.');
}

/**
 * Changes the maintenance text and/or the switch. Switching ON needs a fresh Telegram code when sign-in
 * codes are active; switching OFF and editing the text do not (the owner is already signed in with a code).
 */
export async function updateMaintenance(req: Request, admin: AdminContext, patch: MaintenanceUpdate) {
  const cur = await maintenanceRepo.get();
  const turningOn = patch.on === true && !cur.on;
  if (turningOn && otpMode() === 'required') {
    if (!patch.code)
      throw new ApiError(
        'BAD_REQUEST',
        'A code from Telegram is needed to put the website in maintenance. Ask for one first.',
      );
    await checkCode(req, admin, patch.code, 'maintenance');
  }
  const next: Maintenance = {
    ...cur,
    title: patch.title ?? cur.title,
    message: patch.message ?? cur.message,
  };
  const switched = patch.on !== undefined && patch.on !== cur.on;
  if (switched) {
    next.on = patch.on!;
    next.since = patch.on ? new Date().toISOString() : null;
    next.by = patch.on ? admin.email || 'the owner' : '';
  }
  await maintenanceRepo.save(admin, next);
  refresh();
  if (switched) {
    await activity.record(admin, patch.on ? 'maintenance.on' : 'maintenance.off');
    const { securityEvent } = await import('./alerts');
    await securityEvent(
      req,
      patch.on ? 'maintenance-on' : 'maintenance-off',
      patch.on ? 'Website put in maintenance' : 'Website is back online',
      patch.on
        ? `${admin.email || 'The owner'} switched the public website to the maintenance page; the CMS still works`
        : `${admin.email || 'The owner'} brought the public website back`,
    );
  } else if (patch.title !== undefined || patch.message !== undefined) {
    await activity.record(admin, 'maintenance.text');
  }
  return next;
}
