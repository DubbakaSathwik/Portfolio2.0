/**
 * What the CMS lets the owner edit, where, and how: the design's `SCHEMA` (Cms.dc.html),
 * aligned field-for-field with the Zod content model in src/lib/content/schema.ts. A test checks
 * that every editable key exists in the model and every model field is reachable here.
 */
import {
  CERT_CATS,
  CREATIVE_TYPES,
  EVENT_ROLES,
  JOURNEY_KINDS,
  PRESS_KINDS,
  PROJECT_CATS,
  PROJECT_STATUS,
  type SectionKey,
} from '@/lib/content/schema';

export type FieldType =
  'text' | 'url' | 'num' | 'select' | 'area' | 'rich' | 'tags' | 'bool' | 'rows' | 'asset';
export type Field = {
  k: string;
  label: string;
  type: FieldType;
  ai?: boolean;
  long?: boolean;
  opts?: readonly string[];
  /** rows: the columns of each row */
  cols?: Array<{ k: string; label: string; type: 'text' | 'url' | 'area' }>;
  /** asset: what may be picked or uploaded */
  accept?: 'image' | 'pdf';
  hint?: string;
};
/** `shots`: the items carry a screenshot list (managed on the Media page). */
export type ListDef = {
  label: string;
  one: string;
  title: string;
  sub: string;
  fields: Field[];
  shots?: boolean;
};
export type SectionDef = {
  name: string;
  group: 'Site shell' | 'Page sections';
  icon: string;
  fields: Field[];
  list?: ListDef;
};

const T = (k: string, label: string, type: FieldType, extra: Partial<Field> = {}): Field => ({
  k,
  label,
  type,
  ...extra,
});
const heading = [
  T('kicker', 'Small label', 'text'),
  T('title', 'Heading', 'text'),
  T('lead', 'Intro line', 'text', { ai: true }),
];

export const SECTIONS_UI: Record<SectionKey, SectionDef> = {
  loader: {
    name: 'Loading screen',
    group: 'Site shell',
    icon: 'loader',
    fields: [
      T('welcome', 'Welcome heading', 'text'),
      T('sub', 'Line under your name', 'text'),
      T('steps', 'Loading steps', 'tags', { hint: '1 to 6 short steps' }),
      T('seconds', 'Length (seconds)', 'num', { hint: '3 to 8 seconds' }),
    ],
  },
  header: {
    name: 'Header & navigation',
    group: 'Site shell',
    icon: 'header',
    fields: [
      T('name', 'Name in the header', 'text'),
      T('avail', 'Availability pill', 'text', { ai: true }),
      T('showAvail', 'Show availability pill', 'bool'),
      T('hire', 'Hire button label', 'text'),
    ],
  },
  hero: {
    name: 'Hero',
    group: 'Page sections',
    icon: 'home',
    fields: [
      T('hi', 'Greeting', 'text'),
      T('name', 'Your name', 'text'),
      T('roles', 'Roles', 'tags', { ai: true }),
      T('tagline', 'Tagline', 'text', { ai: true }),
      T('intro', 'Intro paragraph', 'rich', { ai: true }),
      T('cta1', 'Main button', 'text'),
      T('cta2', 'Second button', 'text'),
    ],
    list: {
      label: 'Stat cards',
      one: 'stat card',
      title: 'value',
      sub: 'label',
      fields: [T('value', 'Big value', 'text'), T('label', 'Caption', 'text', { ai: true })],
    },
  },
  about: {
    name: 'About me',
    group: 'Page sections',
    icon: 'user',
    fields: [
      ...heading,
      T('photo', 'Profile photo', 'asset', { accept: 'image' }),
      T('status', 'Status line on the photo card', 'text'),
      T('role', 'Role under your name', 'text', { ai: true }),
      T('sub', 'Line under the role', 'text', { ai: true }),
      T('facts', 'Quick facts', 'rows', {
        cols: [
          { k: 'label', label: 'Label', type: 'text' },
          { k: 'value', label: 'Value', type: 'text' },
        ],
      }),
      T('tags', 'Profile tags', 'tags', { ai: true }),
      T('quote', 'Feature quote', 'rich', { ai: true }),
      T('journey', 'My Journey', 'rich', { ai: true, long: true }),
      T('philosophy', 'My Philosophy', 'rich', { ai: true, long: true }),
      T('internships', 'Internships count', 'num'),
      T('learning', 'Currently learning', 'text', { ai: true }),
      T('learningSub', 'Learning details', 'text'),
      T('stack', 'Tech stack chips', 'tags', { ai: true }),
    ],
  },
  skills: {
    name: 'Skills',
    group: 'Page sections',
    icon: 'layers',
    fields: [
      ...heading,
      T('nextTitle', '"Learning next" heading', 'text'),
      T('next', 'Learning next', 'text', { ai: true }),
    ],
    list: {
      label: 'Skill groups',
      one: 'skill group',
      title: 'cat',
      sub: 'items',
      fields: [T('cat', 'Group name', 'text'), T('items', 'Skills', 'tags', { ai: true })],
    },
  },
  projects: {
    name: 'Projects',
    group: 'Page sections',
    icon: 'code',
    fields: [
      ...heading,
      T('ghKicker', 'GitHub showcase label', 'text'),
      T('ghTitle', 'GitHub showcase heading', 'text'),
      T('ghLead', 'GitHub showcase intro', 'text', { ai: true }),
    ],
    list: {
      label: 'Projects',
      one: 'project',
      shots: true,
      title: 'title',
      sub: 'cat',
      fields: [
        T('title', 'Project name', 'text'),
        T('cat', 'Category', 'select', { opts: PROJECT_CATS }),
        T('year', 'Year', 'text'),
        T('status', 'Status', 'select', { opts: PROJECT_STATUS }),
        T('featured', 'Featured on the site', 'bool'),
        T('summary', 'Card summary', 'rich', { ai: true }),
        T('long', 'Full overview (popup)', 'rich', { ai: true, long: true }),
        T('tech', 'Tech stack', 'tags', { ai: true }),
        T('demo', 'Live demo link', 'url'),
        T('github', 'GitHub link', 'url'),
      ],
    },
  },
  creative: {
    name: 'Creative works',
    group: 'Page sections',
    icon: 'palette',
    fields: heading,
    list: {
      label: 'Creative pieces',
      one: 'piece',
      shots: true,
      title: 'title',
      sub: 'type',
      fields: [
        T('title', 'Title', 'text'),
        T('type', 'Type', 'select', { opts: CREATIVE_TYPES }),
        T('date', 'Released', 'text'),
        T('featured', 'Featured on the site', 'bool'),
        T('short', 'Card text', 'rich', { ai: true }),
        T('detail', 'Story behind it (popup)', 'rich', { ai: true, long: true }),
        T('tools', 'Tools used', 'tags', { ai: true }),
        T('link', 'Posted work link', 'url'),
      ],
    },
  },
  journey: {
    name: 'Journey',
    group: 'Page sections',
    icon: 'route',
    fields: heading,
    list: {
      label: 'Milestones',
      one: 'milestone',
      shots: true,
      title: 'title',
      sub: 'year',
      fields: [
        T('year', 'Year', 'text'),
        T('title', 'Milestone', 'text'),
        T('org', 'Organisation', 'text'),
        T('role', 'Your role', 'text'),
        T('kind', 'Filter group', 'select', { opts: JOURNEY_KINDS }),
        T('short', 'Timeline text', 'rich', { ai: true }),
        T('detail', 'What happened (popup)', 'rich', { ai: true, long: true }),
        T('tags', 'Tags', 'tags', { ai: true }),
      ],
    },
  },
  events: {
    name: 'Events',
    group: 'Page sections',
    icon: 'calendar',
    fields: [
      ...heading,
      T('leadTitle', 'Leadership heading', 'text'),
      T('leadership', 'Leadership roles', 'rows', {
        cols: [
          { k: 'title', label: 'Role', type: 'text' },
          { k: 'org', label: 'Organisation', type: 'text' },
          { k: 'desc', label: 'What you do', type: 'area' },
        ],
      }),
    ],
    list: {
      label: 'Events',
      one: 'event',
      shots: true,
      title: 'title',
      sub: 'role',
      fields: [
        T('title', 'Event', 'text'),
        T('role', 'What you did', 'select', { opts: EVENT_ROLES }),
        T('date', 'Date', 'text'),
        T('place', 'Venue', 'text'),
        T('desc', 'Description', 'rich', { ai: true }),
        T('art', 'Poster word (when there is no photo)', 'text', {
          hint: 'Up to 12 characters, e.g. 1ST or CTF',
        }),
      ],
    },
  },
  certificates: {
    name: 'Certificates',
    group: 'Page sections',
    icon: 'award',
    fields: heading,
    list: {
      label: 'Certificates',
      one: 'certificate',
      shots: true,
      title: 'title',
      sub: 'cat',
      fields: [
        T('title', 'Title', 'text'),
        T('cat', 'Category', 'select', { opts: CERT_CATS }),
        T('date', 'Date', 'text'),
        T('org', 'Organised by', 'text'),
        T('desc', 'Card text', 'rich', { ai: true }),
        T('detail', 'Details (popup)', 'rich', { ai: true, long: true }),
        T('skills', 'Skills shown', 'tags', { ai: true }),
        T('credential', 'Credential link', 'url'),
      ],
    },
  },
  press: {
    name: 'Features & press',
    group: 'Page sections',
    icon: 'news',
    fields: heading,
    list: {
      label: 'Mentions',
      one: 'mention',
      title: 'title',
      sub: 'outlet',
      fields: [
        T('outlet', 'Publication or channel', 'text'),
        T('title', 'Headline', 'text', { ai: true }),
        T('kind', 'Type', 'select', { opts: PRESS_KINDS }),
        T('date', 'Date', 'text'),
        T('link', 'Link', 'url'),
      ],
    },
  },
  blog: {
    name: 'Blog',
    group: 'Page sections',
    icon: 'pen',
    fields: heading,
    list: {
      label: 'Articles',
      one: 'article',
      title: 'title',
      sub: 'date',
      fields: [
        T('title', 'Title', 'text', { ai: true }),
        T('cat', 'Category', 'text'),
        T('date', 'Date', 'text'),
        T('read', 'Read time', 'text'),
        T('snippet', 'Card snippet', 'area', { ai: true }),
        T('content', 'Article (use ### for subheadings)', 'area', { ai: true, long: true }),
        T('tags', 'Tags', 'tags', { ai: true }),
      ],
    },
  },
  resume: {
    name: 'Resume',
    group: 'Page sections',
    icon: 'file',
    fields: heading,
    list: {
      label: 'Resume versions',
      one: 'resume',
      title: 'title',
      sub: 'note',
      fields: [
        T('title', 'Name', 'text'),
        T('note', 'Line under the name', 'text'),
        T('file', 'PDF file', 'asset', { accept: 'pdf' }),
        T('summary', 'Summary', 'area', { ai: true }),
      ],
    },
  },
  contact: {
    name: 'Contact',
    group: 'Page sections',
    icon: 'mail',
    fields: [
      T('kicker', 'Small label', 'text'),
      T('title', 'Heading', 'text', { ai: true }),
      T('lead', 'Intro line', 'area', { ai: true }),
      T('email', 'Email', 'text'),
      T('phone', 'Phone', 'text'),
      T('location', 'Location', 'text'),
      T('avail', 'Availability line', 'text', { ai: true }),
      T('links', 'Social buttons', 'rows', {
        cols: [
          { k: 'label', label: 'Label', type: 'text' },
          { k: 'url', label: 'Link', type: 'url' },
        ],
      }),
    ],
  },
  footer: {
    name: 'Footer',
    group: 'Site shell',
    icon: 'footer',
    fields: [
      T('tagline', 'Tagline', 'text', { ai: true }),
      T('copy', 'Copyright line', 'text'),
      T('credit', 'Credit line', 'text'),
    ],
  },
};

/** Shell sections have a fixed place; page sections follow `content.order`. */
export const SHELL_KEYS = ['loader', 'header', 'footer'] as const satisfies readonly SectionKey[];

/** Default value for a new item's field. */
export function emptyValue(f: Field): unknown {
  switch (f.type) {
    case 'select':
      return f.opts?.[0] ?? '';
    case 'tags':
    case 'rows':
      return [];
    case 'bool':
      return false;
    case 'num':
      return 0;
    default:
      return '';
  }
}
