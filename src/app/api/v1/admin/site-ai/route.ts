import { siteAiSettingsSchema } from '@/lib/siteai';
import { istDay } from '@/lib/visitor';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { activity, rateLimits } from '@/server/repositories/records';
import { siteAiSettings } from '@/server/repositories/siteai';
import { refreshPublicPages } from '@/server/services/content';
import { configured, PROVIDER_LABEL } from '@/server/services/llm';

export const dynamic = 'force-dynamic';

/** Website AI settings + status. Saving refreshes the public pages (the chat button). */
export const GET = adminRoute('siteai.get', {}, async () =>
  json({
    settings: await siteAiSettings.get(),
    providers: configured('site-answer').map((p) => ({
      id: p.id,
      label: PROVIDER_LABEL[p.id],
      model: p.model,
    })),
    answeredToday: await rateLimits.count(`siteai-day:${istDay()}`),
  }),
);

export const PUT = adminRoute('siteai.put', { checkRevoked: true }, async (req, admin) => {
  const value = await readJson(req, siteAiSettingsSchema);
  await siteAiSettings.save(admin, value);
  await activity.record(admin, 'siteai.update', value.enabled ? `on · ${value.dailyCap}/day` : 'off');
  refreshPublicPages();
  return json({ ok: true });
});
