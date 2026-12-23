import 'server-only';
import { DEFAULT_MAINTENANCE, maintenanceSchema, type Maintenance } from '@/lib/maintenance';
import { actorName, type Actor } from '../auth/admin';
import { C, col, type SettingsDoc } from './collections';

/** The maintenance switch and its text: one document in `settings` (id "maintenance"). */
export const maintenanceRepo = {
  /** Missing or unreadable → off with the default text (a broken document never takes the site down). */
  async get(): Promise<Maintenance> {
    const d = await (await col<SettingsDoc>(C.settings)).findOne({ _id: 'maintenance' });
    const p = maintenanceSchema.safeParse(d?.value);
    return p.success ? p.data : DEFAULT_MAINTENANCE;
  },
  async save(actor: Actor, value: Maintenance): Promise<void> {
    await (
      await col<SettingsDoc>(C.settings)
    ).updateOne(
      { _id: 'maintenance' },
      { $set: { value: maintenanceSchema.parse(value), updatedAt: new Date(), updatedBy: actorName(actor) } },
      { upsert: true },
    );
  },
};
