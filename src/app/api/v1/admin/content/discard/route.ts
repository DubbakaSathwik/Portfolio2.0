import { z } from 'zod';
import { upgradeContent } from '@/lib/content/upgrade';
import { siteContentSchema } from '@/lib/content/schema';
import { adminRoute } from '@/server/http/admin-route';
import { ApiError, json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import * as contentRepo from '@/server/repositories/content';
import { activity, snapshots } from '@/server/repositories/records';
import { alert, cmsLink } from '@/server/services/alerts';
import { simpleAlert } from '@/server/services/alert-templates';

export const dynamic = 'force-dynamic';

const schema = z.object({ version: z.number().int().min(1) }).strict();

/**
 * "Discard all" on the Publish page: the draft becomes the published content again. A restore
 * point of the discarded draft is saved first, so nothing is lost.
 */
export const POST = adminRoute('content.discard', { checkRevoked: true }, async (req, admin) => {
  const { version } = await readJson(req, schema);
  const [cur, pub] = await Promise.all([contentRepo.getDraft(admin), contentRepo.getPublished()]);
  if (!cur) throw new ApiError('NOT_FOUND', 'There is no draft yet.');
  if (!pub)
    throw new ApiError('NOT_FOUND', 'Nothing has been published yet, so there is nothing to go back to.');
  if (cur.version !== version)
    throw new ApiError(
      'CONFLICT',
      'The content was changed somewhere else. Reload to get the latest version.',
    );
  await snapshots.create(admin, 'Before discarding changes', cur.data);
  const r = await contentRepo.saveDraft(admin, siteContentSchema.parse(upgradeContent(pub.data)), version);
  await activity.record(admin, 'content.discard', `v${version}`);
  await alert(
    'cms',
    simpleAlert(
      '🗑',
      'Unpublished changes discarded',
      'The draft is back to the live version. A restore point keeps the discarded changes.',
      cmsLink('#backup'),
    ),
  );
  return json({ version: r.version });
});
