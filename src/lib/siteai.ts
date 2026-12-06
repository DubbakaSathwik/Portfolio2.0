/** Website AI settings (CMS → Settings → Website AI). Stored in `settings` (id "siteai"); no publish. */
import { z } from 'zod';

export const siteAiSettingsSchema = z
  .object({
    enabled: z.boolean(),
    /** questions answered per day for all visitors together (protects the AI quota); 0 = none */
    dailyCap: z.number().int().min(0).max(5000),
  })
  .strict();
export type SiteAiSettings = z.infer<typeof siteAiSettingsSchema>;
export const DEFAULT_SITE_AI: SiteAiSettings = { enabled: true, dailyCap: 200 };
/** questions per visitor per hour (fixed; see guards.ts LIMITS.siteai) */
export const SITE_AI_PER_HOUR = 10;
