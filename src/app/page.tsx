import type { Metadata } from 'next';
import { plainText } from '@/lib/content/rich';
import { ldJson, personJsonLd } from '@/lib/seo';
import { buildView } from '@/lib/site/view';
import { MainPage } from '@/components/site/MainPage';
import { MaintenancePage } from '@/components/site/MaintenancePage';
import { maintenanceMetadata } from '@/lib/maintenance';
import { getMaintenance } from '@/server/services/maintenance';
import { getPublishedContent } from '@/server/services/content';
import { siteAiSettings } from '@/server/repositories/siteai';
import { siteAiReady } from '@/server/services/site-ai';
import '@/styles/design/main.css';
import '@/styles/overrides/site.css';
import '@/styles/overrides/cube.css';
import '@/styles/overrides/fx.css';
import '@/styles/overrides/party.css';
import '@/styles/overrides/sitechat.css';
import { ogImageEntry } from '@/components/site/share';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const mt = await getMaintenance();
  if (mt.on) return maintenanceMetadata(mt);
  const c = await getPublishedContent();
  const st = c.settings;
  const og = c.seo.ogImage || undefined;
  return {
    title: st.siteTitle,
    description: st.seoDesc,
    keywords: st.keywords,
    alternates: { canonical: '/' },
    openGraph: {
      type: 'profile',
      title: st.siteTitle,
      description: st.seoDesc,
      url: '/',
      siteName: plainText(c.sections.header.fields.name),
      ...(og ? { images: [ogImageEntry(og, st.siteTitle)] } : {}),
    },
    twitter: { card: og ? 'summary_large_image' : 'summary', title: st.siteTitle, description: st.seoDesc },
    ...(c.seo.verify ? { verification: { google: c.seo.verify } } : {}),
  };
}

export default async function Home() {
  const mt = await getMaintenance();
  if (mt.on) return <MaintenancePage m={mt} />;
  const content = await getPublishedContent();
  const view = buildView(content);
  // the AI chat button shows only when it is switched on and a provider key is set
  const siteAi = siteAiReady() && (await siteAiSettings.get().catch(() => ({ enabled: false }))).enabled;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ldJson(personJsonLd(content)) }}
      />
      <MainPage content={content} view={view} siteAi={siteAi} />
    </>
  );
}
