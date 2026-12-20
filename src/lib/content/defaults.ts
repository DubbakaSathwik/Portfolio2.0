/**
 * Default bot, SEO and settings values, transcribed from the design handoff
 * (Cms.dc.html: BOT0, SEO0, SET0). Used by the seed and as the base when a backup omits them.
 */
import {
  AI_BOTS,
  BOT_ACTS,
  DEFAULT_SHARE_MESSAGE,
  PAGE_SECTIONS,
  type BotSettings,
  type SeoSettings,
  type SiteSettings,
} from './schema';

const FREE_ACTS = BOT_ACTS.filter((a) => a !== 'vr' && a !== 'sleep');

export const DEFAULT_BOT: BotSettings = {
  enabled: true,
  desktop: true,
  mobile: false,
  travelDown: true,
  travelUp: false,
  recall: true,
  themeAsk: true,
  sound: false,
  playAfter: 8,
  doodleAfter: 60,
  partyAfter: 60,
  sleepAfterParty: 120,
  sections: PAGE_SECTIONS.map((id) => ({
    id,
    on: true,
    arrival: 'Random' as const,
    acts: [...FREE_ACTS],
    line: '',
  })),
  acts: BOT_ACTS.map((id, i) => ({
    id,
    on: true,
    freq: i < 3 ? ('Often' as const) : ('Sometimes' as const),
  })),
  tour: [
    { sec: 'hero', msg: "Hi, I'm Wilder! Let me show you around Sathwik's portfolio.", action: 'Wave' },
    {
      sec: 'about',
      msg: 'This is Sathwik: CSIT student at MVSR, full-stack developer and creative designer.',
      action: 'Point at card',
    },
    {
      sec: 'projects',
      msg: 'Here are his projects. Tap any card to read the full story.',
      action: 'Open first popup',
    },
    { sec: 'creative', msg: 'Posters, reels and NSS creatives live here.', action: 'Point at card' },
    { sec: 'journey', msg: 'His journey, milestone by milestone.', action: 'Walk the timeline' },
    { sec: 'contact', msg: 'Like what you see? Send him a message!', action: 'Wave' },
  ],
  lines: {
    greet: ["Hi! I'm Wilder 👋", 'Welcome in!'],
    idle: ['Hmm, is it lunch yet?', 'Just stretching my legs.'],
    travel: ['Ding! Next floor.', 'Kickflip! Here we are.'],
    poke: ['Hey, that tickles!', 'Okay okay, I see you!'],
    sleep: ["I wasn't sleeping… honest"],
  },
  faq: [
    {
      q: 'Is Sathwik open to internships?',
      a: "Yes! He's open to internships and freelance work. The contact form is right here.",
    },
    {
      q: 'What does he build?',
      a: 'Full-stack web apps with React, Node.js, Express and MongoDB, plus AI-powered tools.',
    },
  ],
};

export const DEFAULT_SEO: SeoSettings = {
  domain: 'https://dubbakasathwik.in',
  verify: '',
  ogImage: '',
  share: { on: true, message: DEFAULT_SHARE_MESSAGE },
  extraRobots: 'Disallow: /po/\nDisallow: /cms/',
  bots: Object.fromEntries(AI_BOTS.map((b) => [b[0], b[2]])) as SeoSettings['bots'],
  person: {
    name: 'Dubbaka Sathwik',
    alt: 'Sathwik, Wilder',
    job: 'Full-Stack Developer & Creative Designer',
    school: 'MVSR Engineering College',
    city: 'Hyderabad, Telangana, India',
    email: 'dubbakasathwik@gmail.com',
    same: ['https://github.com/dubbakasathwik', 'https://linkedin.com/in/dubbakasathwik'],
    knows: ['React', 'Node.js', 'MongoDB', 'Python', 'AI', 'Graphic Design', 'Video Editing'],
  },
  aiAbout:
    'Dubbaka Sathwik is a 3rd-year Computer Science & Information Technology student at MVSR Engineering College, Hyderabad. He builds full-stack web apps and AI-powered tools (React, Node.js, Express, MongoDB, Python) and works as a creative designer and video editor. He is NSS Digital Co-Lead and an IEEE student member, and is open to internships and freelance work.',
};

export const DEFAULT_SETTINGS: SiteSettings = {
  siteTitle: 'Dubbaka Sathwik — Portfolio',
  seoDesc: 'Portfolio of Dubbaka Sathwik: full-stack developer and creative designer from Hyderabad.',
  keywords: ['Full-Stack Developer', 'React', 'Hyderabad', 'Creative Designer'],
  theme: 'Light',
  doodles: true,
  motion: true,
  cursor: 'doodles',
  aiTone: 'Professional',
};

/**
 * Values for section fields that the design shows but the original CMS schema did not include
 * (section kickers, About facts, Learning next, GitHub showcase, leadership, social links).
 * Taken verbatim from the final design (Main.dc.html). Used by the seed and by migration 0003,
 * which only fills keys that are missing, so it never overwrites the owner's edits.
 */
export const DESIGN_FIELDS = {
  skills: {
    kicker: 'Technical stack',
    nextTitle: 'Learning next',
    next: 'FastAPI backends and running open-source models locally.',
  },
  projects: {
    kicker: 'Engineering showcase',
    ghKicker: 'Building in public',
    ghTitle: 'Every project lives on GitHub',
    ghLead: 'Readable READMEs, real commit history and live demos wherever they can run for free.',
  },
  creative: { kicker: 'Design · Posters · Videos · NSS' },
  journey: { kicker: 'Milestones & growth' },
  events: {
    kicker: 'On the ground',
    leadTitle: 'Leadership',
    leadership: [
      {
        title: 'NSS Digital Co-Lead',
        org: 'National Service Scheme',
        desc: 'Appointed as {bold & highlight}Digital Co-Lead{bold & highlight} for the NSS unit, leading digital media, creative content, and promotional activities.',
      },
      {
        title: 'IEEE Student Member',
        org: 'Institute of Electrical and Electronics Engineers',
        desc: 'Became an {bold & highlight}IEEE Student Member{bold & highlight}, joining a global community of engineers, innovators, and technology enthusiasts.',
      },
      { title: 'Student tribe member', org: '', desc: '' },
    ],
  },
  certificates: { kicker: 'Certifications & honours showcase' },
  press: { kicker: 'In the news' },
  blog: { kicker: 'Journal' },
  resume: { kicker: 'Resume documents' },
  about: {
    status: 'Open for internships & freelance',
    role: 'Full Stack Developer & Creative Designer',
    sub: 'B.E. Computer Science & Information Technology · MVSR Engineering College · Hyderabad, Telangana, India',
    facts: [
      { label: 'Education', value: 'Third Year · B.E. CSIT' },
      { label: 'Role', value: 'Full Stack Developer & Creative Designer' },
      { label: 'Location', value: 'Hyderabad, Telangana, India' },
      {
        label: 'Leadership & community',
        value: 'NSS Digital Co-Lead · IEEE Student Member · Student tribe member',
      },
      {
        label: 'Current focus',
        value: 'Full-Stack Development · Artificial Intelligence · Creative Design · AI-powered Applications',
      },
    ],
    tags: [
      'Full-Stack Development',
      'Artificial Intelligence',
      'Creative Design',
      'Open Source Learner',
      'Problem Solver',
      'Continuous Learner',
    ],
  },
  contact: {
    kicker: 'Connect & collaborate',
    links: [
      { label: 'GitHub', url: 'https://github.com/dubbakasathwik' },
      { label: 'LinkedIn', url: 'https://linkedin.com/in/dubbakasathwik' },
      { label: 'Instagram', url: 'https://instagram.com/wilder_sathwik' },
      { label: 'X (Twitter)', url: 'https://twitter.com/dubbakasathwik' },
      { label: 'YouTube', url: 'https://youtube.com/@dubbakasathwik' },
      { label: 'WhatsApp', url: 'https://wa.me/918527564839' },
    ],
  },
} as const;

/** Adds any DESIGN_FIELDS key a section is missing; drops the retired `contact.socials`. */
export function withDesignFields(sections: Record<string, { fields: Record<string, unknown> }>): void {
  for (const [key, extra] of Object.entries(DESIGN_FIELDS)) {
    const sec = sections[key];
    if (!sec) continue;
    for (const [f, v] of Object.entries(extra)) if (!(f in sec.fields)) sec.fields[f] = structuredClone(v);
  }
  if (sections.contact) delete sections.contact.fields.socials;
}
