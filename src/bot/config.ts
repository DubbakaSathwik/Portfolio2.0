/**
 * Builds Wilder's configuration from the published content: the CMS Bot studio settings plus the
 * site's own sections, skills, projects and resumes. Nothing here is hard-coded portfolio data,
 * so new content entered in the CMS reaches the bot on the next publish.
 */
import type { BotSettings, SiteContent } from '@/lib/content/schema';
import { plainText } from '@/lib/content/rich';
import { SECTION_DOM_ID, type NavItem, type ResumeView } from '@/lib/site/view';
import type { WilderConfig } from './engine';

/** Tour "action" (CMS select) → avatar pose; "Open first popup" also lets the tour pause on the cards. */
const ACTION_POSE: Record<string, { pose: string; focus?: boolean }> = {
  Wave: { pose: 'wave' },
  'Point at card': { pose: 'point' },
  'Open first popup': { pose: 'point', focus: true },
  'Walk the timeline': { pose: 'look' },
  'Tap around': { pose: 'point' },
  Jump: { pose: 'jump' },
  'Thumbs up': { pose: 'jump' },
};
const FREQ_WEIGHT = { Often: 3, Sometimes: 2, Rarely: 1 } as const;

/** Canonical keys the engine's role matcher understands (it maps synonyms like "js" or "node.js" onto these). */
const SKILL_KEY: Record<string, string> = {
  js: 'javascript',
  'react.js': 'react',
  reactjs: 'react',
  'node.js': 'node',
  nodejs: 'node',
  'express.js': 'express',
  mongo: 'mongodb',
  'mongo db': 'mongodb',
  mysql: 'sql',
  postgresql: 'sql',
  'machine learning': 'ai',
  ml: 'ai',
  'graphic design': 'design',
  canva: 'design',
  'video editing': 'video',
  capcut: 'video',
  'full stack': 'full-stack',
};
export const skillKey = (s: string) => {
  const k = s.trim().toLowerCase();
  return SKILL_KEY[k] ?? k;
};

/** Keyword → "why" lines for the role matcher, derived from skills, project tech, creative work and leadership. */
export function buildEvidence(c: SiteContent): Record<string, string> {
  const S = c.sections;
  const ev = new Map<string, { skill?: string; projects: string[] }>();
  const get = (k: string) => {
    let e = ev.get(k);
    if (!e) ev.set(k, (e = { projects: [] }));
    return e;
  };
  if (S.skills.on) for (const g of S.skills.items) for (const s of g.items) get(skillKey(s)).skill ??= s;
  const projects = S.projects.on ? S.projects.items : [];
  for (const p of projects)
    for (const t of p.tech) {
      const e = get(skillKey(t));
      if (!e.projects.includes(p.title)) e.projects.push(p.title);
    }
  const out: Record<string, string> = {};
  for (const [k, e] of ev) {
    const parts: string[] = [];
    if (e.projects.length)
      parts.push(
        e.projects.slice(0, 3).join(', ') +
          (e.projects.length > 3 ? ` and ${e.projects.length - 3} more` : ''),
      );
    if (e.skill) parts.push(`Skills: ${e.skill}`);
    out[k] = parts.join(' · ');
  }
  if (projects.length)
    out['full-stack'] ??= `${projects.length} project${projects.length === 1 ? '' : 's'} on this site`;
  if (S.creative.on && S.creative.items.length)
    out.design ??= `${S.creative.items.length} pieces in Creative`;
  const lead = S.events.on ? S.events.fields.leadership.filter((r) => r.title) : [];
  if (lead.length) out.leadership ??= lead.map((r) => (r.org ? `${r.title}, ${r.org}` : r.title)).join(' · ');
  return out;
}

export function buildWilderConfig(o: {
  bot: BotSettings;
  nav: NavItem[];
  content: SiteContent;
  resumes: ResumeView[];
}): WilderConfig {
  const { bot, nav, content } = o;
  const secs = nav.map((n) => ({ id: n.id, label: n.label }));
  const visible = new Set(secs.map((s) => s.id));
  const pick = (l: string[]) => l.map((x) => x.trim()).filter(Boolean);

  const arrival: Record<string, string> = {};
  const secActs: Record<string, string[]> = {};
  const off: Record<string, boolean> = {};
  const secLines: Record<string, string> = {};
  for (const s of bot.sections) {
    const id = SECTION_DOM_ID[s.id];
    if (s.arrival !== 'Random') arrival[id] = s.arrival;
    secActs[id] = s.acts;
    if (!s.on) off[id] = true;
    if (s.line.trim()) secLines[id] = s.line.trim();
  }
  const acts: Record<string, boolean> = {};
  const weights: Record<string, number> = {};
  for (const a of bot.acts) {
    acts[a.id] = a.on;
    weights[a.id] = FREQ_WEIGHT[a.freq];
  }
  const greet = pick(bot.lines.greet);
  const sleep = pick(bot.lines.sleep);

  return {
    secs,
    tour: bot.tour
      .map((t) => ({
        sec: SECTION_DOM_ID[t.sec],
        text: t.msg.trim(),
        ...(ACTION_POSE[t.action] ?? { pose: 'talk' }),
      }))
      .filter((t) => t.text && visible.has(t.sec)),
    qa: bot.faq
      .filter((f) => f.q.trim() && f.a.trim())
      .map((f) => ({ label: f.q.trim(), a: f.a.trim(), go: null })),
    pokes: pick(bot.lines.poke),
    resumes: o.resumes.map((r) => ({
      id: r.id,
      title: r.title,
      sub: r.note || plainText(r.summary).slice(0, 90),
      href: r.file ? `/api/v1/resume/${encodeURIComponent(r.id)}` : '',
    })),
    evidence: buildEvidence(content),
    sound: bot.sound,
    cfg: {
      playAfter: bot.playAfter,
      doodleAfter: bot.doodleAfter,
      partyAfter: bot.partyAfter,
      sleepAfterParty: bot.sleepAfterParty,
      travelDown: bot.travelDown,
      travelUp: bot.travelUp,
      recall: bot.recall,
      arrival,
      acts,
      secActs,
      weights,
      off,
      // one greeting/sleep line is picked per page load so the CMS list rotates between visits
      greet: greet.length ? (greet[Math.floor(Math.random() * greet.length)] ?? '') : '',
      idleLines: pick(bot.lines.idle),
      secLines,
      travelLines: pick(bot.lines.travel),
      themeMenu: bot.themeAsk,
      sleepLine: sleep.length ? (sleep[Math.floor(Math.random() * sleep.length)] ?? '') : '',
    },
  };
}
