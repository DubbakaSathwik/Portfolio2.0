import { z } from 'zod';
import { csvExport, mdExport } from '@/lib/content/export';
import { buildLlms, buildRobots, buildSitemap } from '@/lib/seo';
import { adminRoute } from '@/server/http/admin-route';
import { activity } from '@/server/repositories/records';
import { buildBackup } from '@/server/services/backup';

export const dynamic = 'force-dynamic';

const q = z.object({ format: z.enum(['json', 'csv', 'md', 'robots', 'sitemap', 'llms']) }).strict();
const TYPES = {
  json: ['application/json', 'json'],
  csv: ['text/csv', 'csv'],
  md: ['text/markdown', 'md'],
  robots: ['text/plain', 'txt'],
  sitemap: ['application/xml', 'xml'],
  llms: ['text/plain', 'txt'],
} as const;

/** Downloads of the DRAFT content (what the site will look like after the next publish). */
export const GET = adminRoute('content.export', { checkRevoked: true }, async (req, admin) => {
  const { format } = q.parse(Object.fromEntries(new URL(req.url).searchParams));
  const backup = await buildBackup(admin, format === 'json');
  const c = backup.content;
  const body =
    format === 'json'
      ? JSON.stringify(backup, null, 2)
      : format === 'csv'
        ? csvExport(c)
        : format === 'md'
          ? mdExport(c)
          : format === 'robots'
            ? buildRobots(c)
            : format === 'sitemap'
              ? buildSitemap(c)
              : buildLlms(c);
  const [type, ext] = TYPES[format];
  const name =
    format === 'robots'
      ? 'robots.txt'
      : format === 'sitemap'
        ? 'sitemap.xml'
        : format === 'llms'
          ? 'llms.txt'
          : `portfolio-${new Date().toISOString().slice(0, 10)}.${ext}`;
  await activity.record(admin, 'content.export', format);
  return new Response(body, {
    headers: {
      'content-type': `${type}; charset=utf-8`,
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    },
  });
});
