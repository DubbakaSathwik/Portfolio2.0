/**
 * Default bot, SEO and settings values, transcribed from the design handoff
 * (Cms.dc.html: BOT0, SEO0, SET0). Used by the seed and as the base when a backup omits them.
 */
import { AI_BOTS, BOT_ACTS, PAGE_SECTIONS, type BotSettings, type SeoSettings, type SiteSettings } from './schema';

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
  sleepAfter: 240,
  sections: PAGE_SECTIONS.map((id) => ({ id, on: true, arrival: 'Random' as const, acts: [...FREE_ACTS], line: '' })),
  acts: BOT_ACTS.map((id, i) => ({ id, on: true, freq: i < 3 ? ('Often' as const) : ('Sometimes' as const) })),
  tour: [
    { sec: 'hero', msg: "Hi, I'm Wilder! Let me show you around Sathwik's portfolio.", action: 'Wave' },
    {
      sec: 'about',
      msg: 'This is Sathwik: CSIT student at MVSR, full-stack developer and creative designer.',
      action: 'Point at card',
    },
    { sec: 'projects', msg: 'Here are his projects. Tap any card to read the full story.', action: 'Open first popup' },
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
    { q: 'What does he build?', a: 'Full-stack web apps with React, Node.js, Express and MongoDB, plus AI-powered tools.' },
  ],
};

export const DEFAULT_SEO: SeoSettings = {
  domain: 'https://dubbakasathwik.in',
  verify: '',
  ogImage: '',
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
  aiTone: 'Professional',
  alerts: { master: true, contact: true, publish: true, resumeDownloads: false, backups: true, failures: true },
};
