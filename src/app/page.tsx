import type { Metadata } from 'next';
import { plainText } from '@/lib/content/rich';
import { ldJson, personJsonLd } from '@/lib/seo';
import { buildView } from '@/lib/site/view';
import { MainPage } from '@/components/site/MainPage';
import { getPublishedContent } from '@/server/services/content';
import '@/styles/design/main.css';
import '@/styles/overrides/site.css';
import '@/styles/overrides/cube.css';
import '@/styles/overrides/fx.css';
import '@/styles/overrides/party.css';

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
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
      ...(og ? { images: [og] } : {}),
    },
    twitter: { card: og ? 'summary_large_image' : 'summary', title: st.siteTitle, description: st.seoDesc },
    ...(c.seo.verify ? { verification: { google: c.seo.verify } } : {}),
  };
}

export default async function Home() {
  const content = await getPublishedContent();
  const view = buildView(content);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ldJson(personJsonLd(content)) }}
      />
      <MainPage content={content} view={view} />
    </>
  );
}
