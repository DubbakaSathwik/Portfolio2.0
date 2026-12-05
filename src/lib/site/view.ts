/**
 * View model for the public site: maps SiteContent to exactly what the design's components
 * render (cards, filters, popup details, card art). Pure and deterministic, so the server render
 * and the client hydration agree, and it can be unit-tested.
 *
 * Card "art" (colours, poster words, chart bars) reproduces the design's generated artwork.
 * The design hard-coded those values per item; here they are derived from the item's position
 * and title with the same palette. When an item has a real image (`shots[0]`), cards and popups
 * show the image instead (handoff §8: real photos replace the placeholders).
 */
import { clip, parseRich, plainText, toBlocks, type RichPart } from '../content/rich';
import { PAGE_SECTIONS, type PageSectionKey, type SiteContent } from '../content/schema';
import { slugOf, type DetailKind } from '../content/slug';

export const SECTION_DOM_ID: Record<PageSectionKey, string> = {
  hero: 'home',
  about: 'about',
  skills: 'skills',
  projects: 'projects',
  creative: 'creative',
  journey: 'journey',
  events: 'events',
  certificates: 'certificates',
  press: 'press',
  blog: 'blog',
  resume: 'resume',
  contact: 'contact',
};
export const SECTION_LABEL: Record<PageSectionKey, string> = {
  hero: 'Home',
  about: 'About',
  skills: 'Skills',
  projects: 'Projects',
  creative: 'Creative',
  journey: 'Journey',
  events: 'Events',
  certificates: 'Certificates',
  press: 'Press',
  blog: 'Blog',
  resume: 'Resume',
  contact: 'Contact',
};

export type NavItem = { key: PageSectionKey; id: string; label: string };

/** Sections shown on the page, in CMS order. Press hides itself while it has no items. */
export function visibleSections(c: SiteContent): NavItem[] {
  return c.order
    .filter((k) => c.sections[k].on && !(k === 'press' && c.sections.press.items.length === 0))
    .map((k) => ({ key: k, id: SECTION_DOM_ID[k], label: SECTION_LABEL[k] }));
}

/* ---------- deterministic card art ---------- */
const PROJ_HUES = ['#FF9B51', '#BFC9D1', '#7FB7A4', '#E9C46A', '#9CC58A', '#BFC9D1', '#FF9B51', '#E9C46A'];
const POSTER = [
  ['#1B2731', '#FF9B51'],
  ['#F3C9B4', '#25343F'],
  ['#2F4A3A', '#D9EAC9'],
  ['#25343F', '#EAEFEF'],
  ['#FF9B51', '#1B2731'],
  ['#3A4C5A', '#FFB57E'],
] as const;
const BLOG_ART = [
  ['#1B2731', '#FF9B51'],
  ['#2F4A3A', '#D9EAC9'],
  ['#25343F', '#BFC9D1'],
] as const;
const pick = <T>(arr: readonly T[], i: number): T => arr[((i % arr.length) + arr.length) % arr.length]!;

/** Short uppercase word for poster-style art: the first meaningful word of the title. */
export function artWord(title: string, max = 7): string {
  const words = plainText(title)
    .toUpperCase()
    .split(/[\s–\-:&,·]+/)
    .filter((w) => w && !['THE', 'A', 'AN', 'OF', 'AND', 'FOR'].includes(w));
  const w = words.find((x) => x.length <= max) ?? (words[0] ?? '').slice(0, max);
  return w;
}

const asList = (a: string[]) => a.filter(Boolean);
const shotOf = (it: { shots?: string[] }) => it.shots?.[0] ?? null;

/* ---------- cards ---------- */
export type ProjectCard = {
  id: string;
  title: string;
  cat: string;
  year: string;
  featured: boolean;
  sp: RichPart[];
  stack: string[];
  demo: string;
  git: string;
  hue: string;
  bars: Array<{ h: number; y: number }>;
  image: string | null;
  href: string;
};
export type CreativeCard = {
  id: string;
  title: string;
  type: string;
  date: string;
  featured: boolean;
  sp: RichPart[];
  tools: string;
  link: string;
  word: string;
  sub: string;
  bg: string;
  fg: string;
  play: number;
  size: number;
  image: string | null;
  href: string;
};
export type JourneyCard = {
  id: string;
  year: string;
  kind: string;
  title: string;
  org: string;
  sp: RichPart[];
  tags: string[];
  col: '1' | '2';
};
export type EventCard = {
  id: string;
  title: string;
  role: string;
  date: string;
  place: string;
  sp: RichPart[];
  word: string;
  bg: string;
  fg: string;
  image: string | null;
  href: string;
};
export type CertCard = {
  id: string;
  title: string;
  cat: string;
  date: string;
  org: string;
  sp: RichPart[];
  ink: string;
  image: string | null;
  href: string;
};
export type BlogCard = {
  id: string;
  title: string;
  cat: string;
  date: string;
  read: string;
  snippet: string;
  tags: string[];
  word: string;
  bg: string;
  fg: string;
  href: string;
};
export type ResumeView = {
  id: string;
  title: string;
  note: string;
  summary: string;
  file: string;
  fileName: string;
};
export type Detail = {
  kind: 'proj' | 'cre' | 'jour' | 'ev' | 'cert' | 'blog';
  id: string;
  title: string;
  kicker: string;
  meta: string;
  lead: RichPart[];
  blocks: Array<{ isH: boolean; text: string; parts: RichPart[] }>;
  facts: Array<{ k: string; v: string }>;
  chipsTitle: string;
  chips: string[];
  links: Array<{ label: string; href: string; cls: string }>;
  shots: string[];
  word: string;
  bg: string;
  fg: string;
  href: string | null;
};

const href = (c: SiteContent, kind: DetailKind, section: Parameters<typeof slugOf>[1], id: string) => {
  const s = slugOf(c, section, id);
  return s ? `/${kind}/${s}` : '#';
};

function blocksOf(text: string, heading: string): Detail['blocks'] {
  const bl = toBlocks(text).map((b) => ({ isH: b.kind === 'h', text: b.text, parts: b.parts }));
  if (!bl.length) return [];
  return bl[0]!.isH ? bl : [{ isH: true, text: heading, parts: [] }, ...bl];
}

export function buildView(c: SiteContent) {
  const S = c.sections;

  const projects: ProjectCard[] = S.projects.items.map((p, i) => ({
    id: p.id,
    title: plainText(p.title),
    cat: p.cat,
    year: p.year,
    featured: p.featured,
    sp: parseRich(p.summary),
    stack: p.tech,
    demo: p.demo,
    git: p.github,
    hue: pick(PROJ_HUES, i),
    bars: [0, 1, 2, 3, 4].map((k) => {
      const h = 100 + ((53 * i + 71 * k) % 200);
      return { h, y: 420 - h };
    }),
    image: shotOf(p),
    href: href(c, 'projects', 'projects', p.id),
  }));

  const creative: CreativeCard[] = S.creative.items.map((x, i) => {
    const [bg, fg] = pick(POSTER, i);
    const word = artWord(x.title);
    return {
      id: x.id,
      title: plainText(x.title),
      type: x.type,
      date: x.date,
      featured: x.featured,
      sp: parseRich(x.short),
      tools: x.tools.join(' · '),
      link: x.link,
      word,
      sub: (x.type || 'Creative').toUpperCase(),
      bg,
      fg,
      play: x.type === 'Video Editing' ? 1 : 0,
      size: word.length > 5 ? 66 : 80,
      image: shotOf(x),
      href: href(c, 'creative', 'creative', x.id),
    };
  });

  const journey: JourneyCard[] = S.journey.items.map((j) => ({
    id: j.id,
    year: j.year,
    kind: j.kind,
    title: plainText(j.title),
    org: [j.org, j.role].filter(Boolean).join(' · '),
    sp: parseRich(j.short),
    tags: j.tags,
    col: '1',
  }));

  const events: EventCard[] = S.events.items.map((e, i) => {
    const [bg, fg] = pick(POSTER, i);
    return {
      id: e.id,
      title: plainText(e.title),
      role: e.role,
      date: e.date,
      place: e.place,
      sp: parseRich(e.desc),
      word: e.art || artWord(e.title, 9),
      bg,
      fg,
      image: shotOf(e),
      href: href(c, 'events', 'events', e.id),
    };
  });

  const certs: CertCard[] = S.certificates.items.map((a) => ({
    id: a.id,
    title: plainText(a.title),
    cat: a.cat,
    date: a.date,
    org: a.org,
    sp: parseRich(a.desc),
    ink: '#FF9B51',
    image: shotOf(a),
    href: href(c, 'achievements', 'certificates', a.id),
  }));

  const blogs: BlogCard[] = S.blog.items.map((b, i) => {
    const [bg, fg] = pick(BLOG_ART, i);
    const words = plainText(b.cat).toUpperCase().split(/\s+/).filter(Boolean);
    const last = words.at(-1) ?? 'BLOG';
    return {
      id: b.id,
      title: plainText(b.title),
      cat: b.cat,
      date: b.date,
      read: b.read,
      snippet: plainText(b.snippet),
      tags: b.tags,
      word: last.length <= 7 ? last : (words[0] ?? 'BLOG').slice(0, 7),
      bg,
      fg,
      href: href(c, 'blog', 'blog', b.id),
    };
  });

  const resumes: ResumeView[] = S.resume.items.map((r) => ({
    id: r.id,
    title: r.title,
    note: r.note ?? '',
    summary: r.summary,
    file: r.file,
    fileName: r.file.split('/').pop() ?? '',
  }));

  /* ---------- popup / detail-page data ---------- */
  const details: Detail[] = [
    ...S.projects.items.map((p, i): Detail => ({
      kind: 'proj',
      id: p.id,
      title: plainText(p.title),
      kicker: `Project · ${p.cat || 'Project'}`,
      meta: asList([p.year, p.status]).join(' · '),
      lead: parseRich(p.summary),
      blocks: blocksOf(p.long, 'Overview'),
      facts: asList([p.cat && 'Category', p.year && 'Year', p.status && 'Status']).map((k) => ({
        k,
        v: k === 'Category' ? p.cat : k === 'Year' ? p.year : p.status,
      })),
      chipsTitle: 'Tech stack',
      chips: p.tech,
      links: [
        ...(p.demo ? [{ label: 'Live demo', href: p.demo, cls: 'md-btn pri' }] : []),
        ...(p.github
          ? [{ label: 'View on GitHub', href: p.github, cls: p.demo ? 'md-btn' : 'md-btn pri' }]
          : []),
      ],
      shots: p.shots,
      word: artWord(p.title, 12),
      bg: '#1B2731',
      fg: pick(PROJ_HUES, i),
      href: href(c, 'projects', 'projects', p.id),
    })),
    ...S.creative.items.map((x, i): Detail => {
      const [bg, fg] = pick(POSTER, i);
      return {
        kind: 'cre',
        id: x.id,
        title: plainText(x.title),
        kicker: `Creative · ${x.type || 'Creative'}`,
        meta: x.date,
        lead: parseRich(x.short),
        blocks: blocksOf(x.detail, 'The story behind it'),
        facts: [
          ...(x.type ? [{ k: 'Type', v: x.type }] : []),
          ...(x.tools.length ? [{ k: 'Tools', v: x.tools.join(' · ') }] : []),
          ...(x.date ? [{ k: 'Released', v: x.date }] : []),
        ],
        chipsTitle: 'Tools used',
        chips: x.tools,
        links: x.link ? [{ label: 'View posted work', href: x.link, cls: 'md-btn pri' }] : [],
        shots: x.shots,
        word: artWord(x.title, 12),
        bg,
        fg,
        href: href(c, 'creative', 'creative', x.id),
      };
    }),
    ...S.journey.items.map((j): Detail => ({
      kind: 'jour',
      id: j.id,
      title: plainText(j.title),
      kicker: `Journey · ${j.kind || 'Milestone'}`,
      meta: asList([j.year, j.org, j.role]).join(' · '),
      lead: parseRich(j.short),
      blocks: blocksOf(j.detail, 'What happened'),
      facts: [
        ...(j.year ? [{ k: 'Year', v: j.year }] : []),
        ...(j.org ? [{ k: 'Organisation', v: j.org }] : []),
        ...(j.role ? [{ k: 'Role', v: j.role }] : []),
      ],
      chipsTitle: 'Tags',
      chips: j.tags,
      links: [],
      shots: j.shots,
      word: (j.year || 'JOURNEY').toUpperCase(),
      bg: '#25343F',
      fg: '#FF9B51',
      href: null,
    })),
    ...S.events.items.map((e, i): Detail => {
      const [bg, fg] = pick(POSTER, i);
      return {
        kind: 'ev',
        id: e.id,
        title: plainText(e.title),
        kicker: `Event · ${e.role}`,
        meta: asList([e.date, e.place]).join(' · '),
        lead: parseRich(e.desc),
        blocks: [],
        facts: [
          ...(e.date ? [{ k: 'Date', v: e.date }] : []),
          ...(e.place ? [{ k: 'Venue', v: e.place }] : []),
          ...(e.role ? [{ k: 'Role', v: e.role }] : []),
        ],
        chipsTitle: 'Tags',
        chips: [],
        links: [],
        shots: e.shots,
        word: e.art || artWord(e.title, 9),
        bg,
        fg,
        href: href(c, 'events', 'events', e.id),
      };
    }),
    ...S.certificates.items.map((a): Detail => ({
      kind: 'cert',
      id: a.id,
      title: plainText(a.title),
      kicker: a.cat || 'Certificate',
      meta: asList([a.date, a.org]).join(' · '),
      lead: parseRich(a.desc),
      blocks: blocksOf(a.detail, 'Details'),
      facts: [
        ...(a.date ? [{ k: 'Date', v: a.date }] : []),
        ...(a.org ? [{ k: 'Organised by', v: a.org }] : []),
        ...(a.cat ? [{ k: 'Category', v: a.cat }] : []),
      ],
      chipsTitle: 'Skills demonstrated',
      chips: a.skills,
      links: a.credential ? [{ label: 'View credential', href: a.credential, cls: 'md-btn pri' }] : [],
      shots: a.shots,
      word: artWord(a.title, 12),
      bg: '#25343F',
      fg: '#FF9B51',
      href: href(c, 'achievements', 'certificates', a.id),
    })),
    ...S.blog.items.map((b): Detail => ({
      kind: 'blog',
      id: b.id,
      title: plainText(b.title),
      kicker: `Blog · ${b.cat || 'Article'}`,
      meta: asList([b.date, b.read]).join(' · '),
      lead: parseRich(b.snippet),
      blocks: toBlocks(b.content).map((x) => ({ isH: x.kind === 'h', text: x.text, parts: x.parts })),
      facts: [],
      chipsTitle: 'Tags',
      chips: b.tags,
      links: [],
      shots: [],
      word: 'BLOG',
      bg: '#1B2731',
      fg: '#FF9B51',
      href: href(c, 'blog', 'blog', b.id),
    })),
  ];

  const about = S.about.fields;
  const stats = [
    { n: S.projects.items.length, label: 'Projects built', id: 'projects' },
    { n: S.creative.items.length, label: 'Creative works', id: 'creative' },
    { n: S.certificates.items.length, label: 'Hackathons & certificates', id: 'certificates' },
    { n: S.journey.items.length, label: 'Journey milestones', id: 'journey' },
  ];
  const links = S.contact.fields.links;
  const linkTo = (label: string) =>
    links.find((l) => l.label.toLowerCase().startsWith(label.toLowerCase()))?.url ?? '';
  const github = linkTo('GitHub');
  const ghUser = github.match(/github\.com\/([\w.-]+)/i)?.[1] ?? 'github';
  const ghRepos = S.projects.items.map((p, i) => ({
    name: p.github.match(/github\.com\/[\w.-]+\/([\w.-]+?)(?:\.git)?\/?$/i)?.[1] ?? plainText(p.title),
    desc: clip(plainText(p.summary), 64),
    lang: p.tech[0] ?? '',
    color: pick(PROJ_HUES, i),
    cat: p.cat,
    url: /^https:\/\/github\.com\//i.test(p.github) ? p.github : '',
  }));

  return {
    nav: visibleSections(c),
    projects,
    creative,
    journey,
    events,
    certs,
    blogs,
    resumes,
    details,
    about: { ...about, stats },
    github: { url: github, user: ghUser, repos: ghRepos },
    linkedin: linkTo('LinkedIn'),
    filters: {
      projects: ['All', 'Full-Stack', 'Web Apps', 'Tools', 'Personal', 'College Projects'],
      creative: ['All', 'Video Editing', 'Instagram Creatives', 'NSS Works', 'Poster Design'],
      journey: ['All', 'College', 'NSS', 'Event', 'Hackathon', 'IEEE', 'Achievement'],
      events: ['All', 'Organised', 'Competed', 'Attended'],
      certificates: ['All', 'Certificates', 'Hackathons', 'NSS and IEEE'],
    },
  };
}

export type SiteView = ReturnType<typeof buildView>;
export const ALL_PAGE_SECTIONS = PAGE_SECTIONS;
