import { NextResponse } from 'next/server';
import { ApiError, route } from '@/server/http/errors';
import { log } from '@/server/log';
import { analytics } from '@/server/repositories/records';
import { getPublishedContent } from '@/server/services/content';
import { rateLimit } from '@/server/services/guards';
import { alert, cmsLink, requestPlace } from '@/server/services/alerts';
import { simpleAlert } from '@/server/services/alert-templates';

export const dynamic = 'force-dynamic';

/** REQ-013: counts a resume download and redirects to the published file. */
export const GET = route<{ params: Promise<{ id: string }> }>('resume.download', async (req, ctx) => {
  const { id } = await ctx.params;
  const c = await getPublishedContent();
  const r = c.sections.resume.items.find((x) => x.id === id);
  if (!r || !r.file || !c.sections.resume.on)
    throw new ApiError('NOT_FOUND', 'That resume is not available.');
  try {
    await rateLimit(req, 'download');
    await analytics.download(new Date().toISOString().slice(0, 10), id);
    const { place } = requestPlace(req);
    await alert(
      'resume',
      simpleAlert(
        '📄',
        'Resume downloaded',
        `${r.title}${place ? ` · from ${place}` : ''}`,
        cmsLink('#analytics'),
        'resume',
      ),
    );
  } catch (err) {
    // Counting must never block the download itself.
    if (!(err instanceof ApiError)) log.error('resume.count_failed', err);
  }
  return NextResponse.redirect(new URL(r.file, req.url), {
    status: 302,
    headers: { 'cache-control': 'no-store' },
  });
});
