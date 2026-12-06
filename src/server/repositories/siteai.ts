import 'server-only';
import { DEFAULT_SITE_AI, siteAiSettingsSchema, type SiteAiSettings } from '@/lib/siteai';
import { actorName, type Actor } from '../auth/admin';
import { C, col, type SettingsDoc } from './collections';

export const siteAiSettings = {
  /** PUBLIC/SYSTEM: missing or invalid → defaults. */
  async get(): Promise<SiteAiSettings> {
    const d = await (await col<SettingsDoc>(C.settings)).findOne({ _id: 'siteai' });
    const p = siteAiSettingsSchema.safeParse(d?.value);
    return p.success ? p.data : DEFAULT_SITE_AI;
  },
  async save(actor: Actor, value: SiteAiSettings): Promise<void> {
    await (
      await col<SettingsDoc>(C.settings)
    ).updateOne(
      { _id: 'siteai' },
      {
        $set: {
          value: siteAiSettingsSchema.parse(value),
          updatedAt: new Date(),
          updatedBy: actorName(actor),
        },
      },
      { upsert: true },
    );
  },
};
