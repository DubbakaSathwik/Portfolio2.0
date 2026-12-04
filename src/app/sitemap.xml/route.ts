import { buildSitemap } from '@/lib/seo';
import { getPublishedContent } from '@/server/services/content';

export async function GET() {
  return new Response(buildSitemap(await getPublishedContent()), {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' },
  });
}
