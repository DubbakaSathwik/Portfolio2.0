'use client';
/** CMS navigation state (which page, section, item) and the shared "Ask AI" drawer target. */
import { createContext, useContext } from 'react';
import type { SectionKey } from '@/lib/content/schema';

export type Page =
  | 'dash'
  | 'content'
  | 'section'
  | 'bot'
  | 'media'
  | 'notes'
  | 'messages'
  | 'analytics'
  | 'alerts'
  | 'backup'
  | 'seo'
  | 'ai'
  | 'settings'
  | 'system'
  | 'publish';

export type NavState = {
  page: Page;
  sec: SectionKey;
  item: string | null;
  botTab: string;
  seoTab: string;
  /** a question handed to the AI assistant page (e.g. from a Prompt note) */
  aiq?: string;
  /** the visitor open on the Analytics page (#analytics/<visitorId>) */
  visitor?: string;
};

/** What "Ask AI" works on: one field, with its current value and a way to apply an option. */
export type AiTarget = {
  label: string;
  title: string;
  kind: 'text' | 'rich' | 'tags' | 'area';
  current: string;
  context?: string;
  apply: (v: string) => void;
};

type NavCtx = NavState & {
  go: (page: Page, extra?: Partial<NavState>) => void;
  set: (extra: Partial<NavState>) => void;
  openAi: (t: AiTarget) => void;
};
export const Nav = createContext<NavCtx | null>(null);
export const useNav = () => {
  const v = useContext(Nav);
  if (!v) throw new Error('useNav outside the CMS shell');
  return v;
};

export const NAV: Array<{ id: Page; label: string; ic: string; short?: string }> = [
  { id: 'dash', label: 'Dashboard', ic: 'grid', short: 'Home' },
  { id: 'content', label: 'Content', ic: 'doc' },
  { id: 'bot', label: 'Bot studio', ic: 'bot', short: 'Bot' },
  { id: 'media', label: 'Media', ic: 'image' },
  { id: 'notes', label: 'Notes', ic: 'note' },
  { id: 'messages', label: 'Messages', ic: 'inbox' },
  { id: 'analytics', label: 'Analytics', ic: 'chart' },
  { id: 'alerts', label: 'Alerts', ic: 'bell' },
  { id: 'backup', label: 'Backup & import', ic: 'archive' },
  { id: 'seo', label: 'SEO & discovery', ic: 'globe' },
  { id: 'ai', label: 'AI assistant', ic: 'spark' },
  { id: 'settings', label: 'Settings', ic: 'gear' },
  { id: 'system', label: 'System check', ic: 'pulse' },
  { id: 'publish', label: 'Publish', ic: 'up' },
];

/** Hash routes: #content, #section/projects, #section/projects/<itemId>, #bot/tour, #seo/robots … */
export function parseHash(h: string): Partial<NavState> {
  const [p, a, b] = h.replace(/^#\/?/, '').split('/');
  const page = NAV.some((n) => n.id === p) || p === 'section' ? (p as Page) : null;
  if (!page) return {};
  if (page === 'section' && a) return { page, sec: a as SectionKey, item: b ? decodeURIComponent(b) : null };
  if (page === 'bot' && a) return { page, botTab: a };
  if (page === 'seo' && a) return { page, seoTab: a };
  if (page === 'analytics') return { page, visitor: a && /^v-[a-z0-9]{12,32}$/.test(a) ? a : undefined };
  return { page };
}
export function toHash(s: NavState): string {
  if (s.page === 'section') return `#section/${s.sec}${s.item ? '/' + encodeURIComponent(s.item) : ''}`;
  if (s.page === 'bot') return `#bot/${s.botTab}`;
  if (s.page === 'seo') return `#seo/${s.seoTab}`;
  if (s.page === 'analytics' && s.visitor) return `#analytics/${s.visitor}`;
  return `#${s.page}`;
}
