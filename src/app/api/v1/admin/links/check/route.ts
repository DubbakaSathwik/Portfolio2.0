import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { ApiError, json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { rateLimit } from '@/server/services/guards';
import { checkLinks } from '@/server/services/links';

export const dynamic = 'force-dynamic';

const schema = z
  .object({
    urls: z
      .array(z.url({ protocol: /^https?$/ }).max(2_000))
      .max(60)
      .optional(),
  })
  .strict();
const LINK_KEYS = ['demo', 'github', 'link', 'credential'];

/** REQ-117: checks the given URLs, or every external link in the draft. */
export const POST = adminRoute('links.check', {}, async (req, admin) => {
  await rateLimit(req, 'linkcheck', admin.uid);
  const body = await readJson(req, schema);
  let urls = body.urls;
  if (!urls) {
    const d = await contentRepo.getDraft(admin);
    if (!d) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
    urls = Object.values(d.data.sections).flatMap((s) =>
      (s.items as Array<Record<string, unknown>>).flatMap((it) =>
        LINK_KEYS.map((k) => it[k]).filter(
          (v): v is string => typeof v === 'string' && /^https?:\/\//.test(v),
        ),
      ),
    );
  }
  return json({ results: await checkLinks(urls) });
});
