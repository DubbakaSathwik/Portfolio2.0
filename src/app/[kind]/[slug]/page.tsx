import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DETAIL_KINDS, isDetailKind, slugMap, type DetailKind } from '@/lib/content/slug';
import { detailEntries, itemJsonLd, ldJson } from '@/lib/seo';
import { buildView, type Detail } from '@/lib/site/view';
import { DetailPage } from '@/components/detail/DetailPage';
import { MaintenancePage } from '@/components/site/MaintenancePage';
import { maintenanceMetadata } from '@/lib/maintenance';
import { getMaintenance } from '@/server/services/maintenance';
import { getPublishedContent } from '@/server/services/content';
import '@/styles/design/project.css';
import '@/styles/overrides/project.css';

export const revalidate = 3600;
export const dynamicParams = true;

type Params = { kind: string; slug: string };
const KIND_TO_DETAIL: Record<DetailKind, Detail['kind']> = {
  projects: 'proj',
  events: 'ev',
  creative: 'cre',
  achievements: 'cert',
  blog: 'blog',
};

async function resolve(p: Params) {
  if (!isDetailKind(p.kind)) return null;
  const content = await getPublishedContent();
  const section = DETAIL_KINDS[p.kind].section;
  if (!content.sections[section].on) return null;
  const map = slugMap(content, section);
  const item = map.get(p.slug);
  if (!item) return null;
  const view = buildView(content);
  const list = view.details.filter((d) => d.kind === KIND_TO_DETAIL[p.kind as DetailKind]);
  const i = list.findIndex((d) => d.id === item.id);
  const entry = detailEntries(content).find((e) => e.kind === p.kind && e.id === item.id)!;
  return { content, kind: p.kind as DetailKind, list, i, entry };
}

export async function generateStaticParams(): Promise<Params[]> {
  const c = await getPublishedContent();
  return detailEntries(c).map((e) => ({ kind: e.kind, slug: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const mt = await getMaintenance();
  if (mt.on) return maintenanceMetadata(mt);
  const r = await resolve(await params);
  if (!r) return { title: 'Page not found', robots: { index: false } };
  const e = r.entry;
  const path = `/${e.kind}/${e.slug}`;
  return {
    title: e.seoTitle,
    description: e.desc,
    alternates: { canonical: path },
    openGraph: {
      type: r.kind === 'blog' ? 'article' : 'website',
      title: e.seoTitle,
      description: e.desc,
      url: path,
      ...(e.image ? { images: [{ url: e.image, alt: e.alt }] } : {}),
    },
    twitter: { card: e.image ? 'summary_large_image' : 'summary', title: e.seoTitle, description: e.desc },
  };
}

export default async function Page({ params }: { params: Promise<Params> }) {
  const mt = await getMaintenance();
  if (mt.on) return <MaintenancePage m={mt} />;
  const p = await params;
  const r = await resolve(p);
  if (!r) notFound();
  const { content, list, i, entry } = r;
  const d = list[i]!;
  const nb = (x: Detail | undefined) =>
    x && x.href && x.id !== d.id
      ? {
          title: x.title,
          href: x.href,
          meta: x.meta,
          kicker: x.kicker,
          lead: x.lead,
          image: x.shots[0] ?? '',
        }
      : null;
  const n = list.length;
  const more = [1, 2, 3]
    .map((k) => nb(list[(i + k) % n]))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: ldJson(itemJsonLd(content, entry)) }}
      />
      <DetailPage
        d={d}
        path={`/${entry.kind}/${entry.slug}`}
        prev={n > 1 ? nb(list[(i - 1 + n) % n]) : null}
        next={n > 1 ? nb(list[(i + 1) % n]) : null}
        more={more}
        name={content.sections.header.fields.name}
        copy={content.sections.footer.fields.copy}
        defaultDark={content.settings.theme === 'Dark'}
      />
    </>
  );
}
