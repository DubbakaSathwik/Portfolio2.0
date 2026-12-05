import { buildRobots } from '@/lib/seo';
import { getPublishedContent } from '@/server/services/content';

// Rendered per request from the cached published content, so a publish (or a new item) shows up
// immediately; the content read itself is cached until the next publish.
export const dynamic = 'force-dynamic';

export async function GET() {
  return new Response(buildRobots(await getPublishedContent()), {
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=0, s-maxage=3600',
    },
  });
}
