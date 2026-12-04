import { getPublishedContent } from '@/server/services/content';

export const revalidate = 3600;

// Phase 1 shell that proves the content pipeline works end to end; Phase 2 ports the design.
export default async function Home() {
  const c = await getPublishedContent();
  return (
    <main>
      <h1>{c.sections.hero.fields.name}</h1>
      <p>{c.sections.hero.fields.tagline}</p>
    </main>
  );
}
