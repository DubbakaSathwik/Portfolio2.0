/**
 * The site content model, one shared definition for:
 * - API request validation (CMS draft saves, imports)
 * - stored documents (the `content` collection; DATABASE.md)
 * - the public renderer and the CMS editor
 *
 * Derived from the design handoff's CMS `SCHEMA`, `BOT0`, `SET0` and `SEO0`
 * (design/handoff/design-source/Cms.dc.html). Items get a stable `id`, a `shots` list
 * (screenshot / image URLs) and per-item SEO overrides keyed by that id, so links survive
 * reordering.
 */
import { z } from 'zod';

const LIMITS = { short: 200, line: 400, rich: 6_000, long: 40_000, tags: 40, items: 200 } as const;

/** Plain text field. Trimmed on save; never rendered as HTML. */
const text = (max: number = LIMITS.line) => z.string().max(max);
const tags = z.array(z.string().trim().min(1).max(80)).max(LIMITS.tags);

/** A link: empty, an http(s) URL, a mailto: link or a site-relative path. No javascript:, data: or other schemes. */
export const linkSchema = z
  .string()
  .max(2_000)
  .refine(
    (v) =>
      v === '' || /^https?:\/\/[^\s]+$/i.test(v) || /^mailto:[^\s]+$/i.test(v) || /^\/(?!\/)[^\s]*$/.test(v),
    {
      message: 'Use a full https:// link, a mailto: link or a path starting with /',
    },
  );

/** An image or file reference: a site path (e.g. /uploads/…, /media/…) or an https URL. */
export const assetSchema = z
  .string()
  .max(1_000)
  .refine((v) => /^\/(?!\/)[^\s]*$/.test(v) || /^https:\/\/[^\s]+$/i.test(v), {
    message: 'Use a path starting with / or an https:// link',
  });

export const itemIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{1,63}$/);
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);

const itemSeo = z
  .object({
    slug: slugSchema.optional(),
    title: text(120).optional(),
    desc: text(320).optional(),
    alt: text(240).optional(),
  })
  .strict();

const itemBase = { id: itemIdSchema, seo: itemSeo.optional() };
const shots = z.array(assetSchema).max(8);

export const PROJECT_CATS = ['Full-Stack', 'Web Apps', 'Tools', 'Personal', 'College Projects'] as const;
export const PROJECT_STATUS = ['Completed', 'In progress', 'Planned'] as const;
export const CREATIVE_TYPES = ['Video Editing', 'Instagram Creatives', 'NSS Works', 'Poster Design'] as const;
export const JOURNEY_KINDS = ['College', 'NSS', 'Event', 'Hackathon', 'IEEE', 'Achievement'] as const;
export const EVENT_ROLES = ['Organised', 'Competed', 'Attended'] as const;
export const CERT_CATS = ['Certificates', 'Hackathons', 'NSS and IEEE'] as const;
export const PRESS_KINDS = ['Feature', 'Interview', 'Mention'] as const;

// Selects accept the listed options; an empty string is allowed so a legacy import can leave a value unset.
const oneOf = <T extends readonly [string, ...string[]]>(opts: T) => z.union([z.enum(opts), z.literal('')]);

const stat = z.object({ ...itemBase, value: text(40), label: text(120) }).strict();
const skillGroup = z.object({ ...itemBase, cat: text(80), items: tags }).strict();
export const projectSchema = z
  .object({
    ...itemBase,
    title: text(LIMITS.short),
    cat: oneOf(PROJECT_CATS),
    year: text(20),
    status: oneOf(PROJECT_STATUS),
    featured: z.boolean(),
    summary: text(LIMITS.rich),
    long: text(LIMITS.long),
    tech: tags,
    demo: linkSchema,
    github: linkSchema,
    shots,
  })
  .strict();
export const creativeSchema = z
  .object({
    ...itemBase,
    title: text(LIMITS.short),
    type: oneOf(CREATIVE_TYPES),
    date: text(60),
    featured: z.boolean(),
    short: text(LIMITS.rich),
    detail: text(LIMITS.long),
    tools: tags,
    link: linkSchema,
    shots,
  })
  .strict();
export const journeySchema = z
  .object({
    ...itemBase,
    year: text(20),
    title: text(LIMITS.short),
    org: text(LIMITS.short),
    role: text(LIMITS.short),
    kind: oneOf(JOURNEY_KINDS),
    short: text(LIMITS.rich),
    detail: text(LIMITS.long),
    tags,
    shots,
  })
  .strict();
export const eventSchema = z
  .object({
    ...itemBase,
    title: text(LIMITS.short),
    role: oneOf(EVENT_ROLES),
    date: text(60),
    place: text(LIMITS.short),
    desc: text(LIMITS.rich),
    /** Short poster word shown on the event card when there is no photo (e.g. "1ST", "CTF"). */
    art: text(12).optional(),
    shots,
  })
  .strict();
export const certificateSchema = z
  .object({
    ...itemBase,
    title: text(LIMITS.short),
    cat: oneOf(CERT_CATS),
    date: text(60),
    org: text(LIMITS.short),
    desc: text(LIMITS.rich),
    detail: text(LIMITS.long),
    skills: tags,
    credential: linkSchema,
    shots,
  })
  .strict();
const pressSchema = z
  .object({
    ...itemBase,
    outlet: text(LIMITS.short),
    title: text(LIMITS.short),
    kind: oneOf(PRESS_KINDS),
    date: text(60),
    link: linkSchema,
  })
  .strict();
export const blogSchema = z
  .object({
    ...itemBase,
    title: text(LIMITS.short),
    cat: text(80),
    date: text(60),
    read: text(40),
    snippet: text(LIMITS.rich),
    content: text(LIMITS.long),
    tags,
  })
  .strict();
const resumeSchema = z
  .object({
    ...itemBase,
    title: text(LIMITS.short),
    /** One line under the title in the resume picker (e.g. "Full Stack Developer Intern · Internship"). */
    note: text(LIMITS.short).optional(),
    file: z.union([assetSchema, z.literal('')]),
    summary: text(LIMITS.rich),
  })
  .strict();

const heading = { kicker: text(120), title: text(LIMITS.short), lead: text(LIMITS.line) };
/** Small editable tables inside a section's fields (CMS field type "rows"). */
const rows = <F extends z.ZodRawShape>(shape: F, max = 12) => z.array(z.object(shape).strict()).max(max);

const section = <F extends z.ZodRawShape, I extends z.ZodType>(fields: F, item: I) =>
  z
    .object({ on: z.boolean(), fields: z.object(fields).strict(), items: z.array(item).max(LIMITS.items) })
    .strict();
const noItems = z.array(z.never()).max(0);
const shell = <F extends z.ZodRawShape>(fields: F) =>
  z.object({ on: z.boolean(), fields: z.object(fields).strict(), items: noItems }).strict();

export const sectionsSchema = z
  .object({
    loader: shell({
      seconds: z.number().min(3).max(8),
      sub: text(LIMITS.short),
      steps: z.array(text(60)).min(1).max(6),
      welcome: text(80),
    }),
    header: shell({ name: text(80), avail: text(80), showAvail: z.boolean(), hire: text(40) }),
    hero: section(
      {
        hi: text(60),
        name: text(80),
        roles: tags,
        tagline: text(LIMITS.short),
        intro: text(LIMITS.rich),
        cta1: text(40),
        cta2: text(40),
      },
      stat,
    ),
    about: shell({
      kicker: text(LIMITS.short),
      title: text(LIMITS.short),
      lead: text(LIMITS.line),
      status: text(120),
      role: text(LIMITS.short),
      sub: text(LIMITS.line),
      facts: rows({ label: text(60), value: text(LIMITS.line) }, 8),
      tags,
      quote: text(LIMITS.rich),
      journey: text(LIMITS.long),
      philosophy: text(LIMITS.long),
      internships: z.number().int().min(0).max(99),
      learning: text(LIMITS.short),
      learningSub: text(LIMITS.short),
      stack: tags,
      photo: z.union([assetSchema, z.literal('')]),
    }),
    skills: section({ ...heading, nextTitle: text(80), next: text(LIMITS.line) }, skillGroup),
    projects: section(
      { ...heading, ghKicker: text(80), ghTitle: text(LIMITS.short), ghLead: text(LIMITS.line) },
      projectSchema,
    ),
    creative: section(heading, creativeSchema),
    journey: section(heading, journeySchema),
    events: section(
      {
        ...heading,
        leadTitle: text(80),
        leadership: rows({ title: text(LIMITS.short), org: text(LIMITS.short), desc: text(LIMITS.rich) }, 12),
      },
      eventSchema,
    ),
    certificates: section(heading, certificateSchema),
    press: section(heading, pressSchema),
    blog: section(heading, blogSchema),
    resume: section(heading, resumeSchema),
    contact: shell({
      kicker: text(120),
      title: text(LIMITS.short),
      lead: text(LIMITS.line),
      email: z.union([z.email().max(200), z.literal('')]),
      phone: text(40),
      location: text(LIMITS.short),
      avail: text(LIMITS.short),
      links: rows({ label: text(40), url: linkSchema }, 12),
    }),
    footer: shell({ tagline: text(LIMITS.short), copy: text(LIMITS.short), credit: text(LIMITS.short) }),
  })
  .strict();

export const SECTION_KEYS = [
  'loader',
  'header',
  'hero',
  'about',
  'skills',
  'projects',
  'creative',
  'journey',
  'events',
  'certificates',
  'press',
  'blog',
  'resume',
  'contact',
  'footer',
] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];
/** The 12 page sections, in their default order (the shell sections are fixed). */
export const PAGE_SECTIONS = [
  'hero',
  'about',
  'skills',
  'projects',
  'creative',
  'journey',
  'events',
  'certificates',
  'press',
  'blog',
  'resume',
  'contact',
] as const;
export type PageSectionKey = (typeof PAGE_SECTIONS)[number];

export const VEHICLES = [
  'Random',
  'Lift',
  'Rope swing',
  'Fireman pole',
  'Bike',
  'Parachute',
  'Skateboard',
  'Balloons',
] as const;
export const BOT_ACTS = ['code', 'game', 'coffee', 'peek', 'stroll', 'tap', 'vr', 'sleep'] as const;
export const ACT_FREQ = ['Often', 'Sometimes', 'Rarely'] as const;

const lineList = z.array(text(160)).max(20);
export const botSchema = z
  .object({
    enabled: z.boolean(),
    desktop: z.boolean(),
    mobile: z.boolean(),
    travelDown: z.boolean(),
    travelUp: z.boolean(),
    recall: z.boolean(),
    themeAsk: z.boolean(),
    sound: z.boolean(),
    playAfter: z.number().int().min(3).max(120),
    /**
     * Wilder's idle timeline (owner request 2026-12-20), in seconds since a visitor last did something:
     * he plays with the doodles at `doodleAfter`, the dark-mode VR party starts `partyAfter` seconds
     * after the doodles start, and he falls asleep `sleepAfterParty` seconds after the party starts.
     */
    doodleAfter: z.number().int().min(10).max(1800).default(60),
    partyAfter: z.number().int().min(10).max(1800).default(60),
    sleepAfterParty: z.number().int().min(10).max(3600).default(120),
    /** retired (it set one total and the rest were fractions of it); read only to upgrade older documents */
    sleepAfter: z.number().int().min(30).max(3600).optional(),
    sections: z
      .array(
        z
          .object({
            id: z.enum(PAGE_SECTIONS),
            on: z.boolean(),
            arrival: z.enum(VEHICLES),
            acts: z.array(z.enum(BOT_ACTS)).max(BOT_ACTS.length),
            line: text(160),
          })
          .strict(),
      )
      .max(PAGE_SECTIONS.length),
    acts: z
      .array(z.object({ id: z.enum(BOT_ACTS), on: z.boolean(), freq: z.enum(ACT_FREQ) }).strict())
      .max(BOT_ACTS.length),
    tour: z
      .array(z.object({ sec: z.enum(PAGE_SECTIONS), msg: text(300), action: text(60) }).strict())
      .max(20),
    lines: z
      .object({ greet: lineList, idle: lineList, travel: lineList, poke: lineList, sleep: lineList })
      .strict(),
    faq: z.array(z.object({ q: text(200), a: text(1_000) }).strict()).max(40),
  })
  .strict();

export const AI_BOTS = [
  ['Googlebot', 'Google Search', true],
  ['Google-Extended', 'Google AI (Gemini)', true],
  ['GPTBot', 'OpenAI (ChatGPT)', true],
  ['ClaudeBot', 'Anthropic (Claude)', true],
  ['PerplexityBot', 'Perplexity', true],
  ['Bingbot', 'Bing & Copilot', true],
  ['CCBot', 'Common Crawl', false],
] as const;
export type CrawlerName = (typeof AI_BOTS)[number][0];

/** The WhatsApp share message; {url} is replaced by the site address (added at the end if missing). */
export const DEFAULT_SHARE_MESSAGE = [
  "Hi! Have a look at *Dubbaka Sathwik's* portfolio:",
  '',
  '• Full-stack developer and creative designer from Hyderabad',
  '• Web apps, AI tools and graphic design',
  '• Open for freelance work',
  '',
  '{url}',
].join('\n');

export const seoSchema = z
  .object({
    domain: z.url({ protocol: /^https$/ }).max(200),
    verify: z
      .string()
      .max(200)
      .regex(/^[A-Za-z0-9_-]*$/, 'Paste only the verification code'),
    ogImage: z.union([assetSchema, z.literal('')]),
    extraRobots: z.string().max(2_000),
    bots: z.record(z.enum(AI_BOTS.map((b) => b[0]) as [CrawlerName, ...CrawlerName[]]), z.boolean()),
    person: z
      .object({
        name: text(120),
        alt: text(200),
        job: text(200),
        school: text(200),
        city: text(200),
        email: z.union([z.email().max(200), z.literal('')]),
        same: z.array(linkSchema).max(12),
        knows: tags,
      })
      .strict(),
    aiAbout: text(2_000),
    // Share button next to "Hire me" (owner request 2026-12-12). Older documents have no `share`:
    // the default below fills it in, so no migration is needed.
    share: z
      .object({ on: z.boolean(), message: z.string().max(500) })
      .strict()
      .default({ on: true, message: DEFAULT_SHARE_MESSAGE }),
  })
  .strict();

export const settingsSchema = z
  .object({
    siteTitle: text(120),
    seoDesc: text(320),
    keywords: tags,
    theme: z.enum(['Light', 'Dark']),
    doodles: z.boolean(),
    motion: z.boolean(),
    /** cursor effect on desktops (owner request 2026-12-06): falling doodles, orange line trail, or none */
    cursor: z.enum(['none', 'doodles', 'trail']).default('doodles'),
    aiTone: z.enum(['Professional', 'Friendly', 'Concise', 'Playful']),
    // Alert switches moved out of the content to the `settings` collection (lib/alerts.ts, migration 0004).
  })
  .strict();

export const siteContentSchema = z
  .object({
    sections: sectionsSchema,
    order: z.array(z.enum(PAGE_SECTIONS)).length(PAGE_SECTIONS.length),
    bot: botSchema,
    seo: seoSchema,
    settings: settingsSchema,
  })
  .strict()
  .superRefine((c, ctx) => {
    if (new Set(c.order).size !== c.order.length)
      ctx.addIssue({ code: 'custom', path: ['order'], message: 'Each section must appear once' });
    // Item ids must be unique across the whole document; they key media, SEO overrides and links.
    const seen = new Set<string>();
    for (const key of SECTION_KEYS) {
      for (const it of c.sections[key].items as Array<{ id: string }>) {
        if (seen.has(it.id))
          ctx.addIssue({ code: 'custom', path: ['sections', key], message: `Duplicate item id ${it.id}` });
        seen.add(it.id);
      }
    }
  });

export type SiteContent = z.infer<typeof siteContentSchema>;
export type Sections = SiteContent['sections'];
export type Project = z.infer<typeof projectSchema>;
export type Creative = z.infer<typeof creativeSchema>;
export type JourneyItem = z.infer<typeof journeySchema>;
export type EventItem = z.infer<typeof eventSchema>;
export type Certificate = z.infer<typeof certificateSchema>;
export type BlogPost = z.infer<typeof blogSchema>;
export type BotSettings = z.infer<typeof botSchema>;
export type SeoSettings = z.infer<typeof seoSchema>;
export type SiteSettings = z.infer<typeof settingsSchema>;
