'use client';
// TEMPORARY during Phase 2: replaced by the ported Wilder engine before the phase ends.
import type { BotSettings, SiteContent } from '@/lib/content/schema';
import type { NavItem, ResumeView } from '@/lib/site/view';

export function BotOverlay(_: {
  bot: BotSettings;
  nav: NavItem[];
  dark: boolean;
  setDark: (d: boolean) => void;
  contact: SiteContent['sections']['contact']['fields'];
  resumes: ResumeView[];
  skills: SiteContent['sections']['skills']['items'];
}) {
  return null;
}
