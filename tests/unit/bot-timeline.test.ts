import { describe, expect, it } from 'vitest';
import { buildWilderConfig } from '@/bot/config';
import { idleTarget, idleTimeline } from '@/bot/engine';
import { botSchema, siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { upgradeContent } from '@/lib/content/upgrade';
import { buildView } from '@/lib/site/view';
import seed from '@/content/seed.json';

const base = () => siteContentSchema.parse(structuredClone(seed)) as SiteContent;
const allOn = () => true;

describe('Wilder idle timeline: doodles → VR party → sleep', () => {
  const cfg = { doodleAfter: 60, partyAfter: 60, sleepAfterParty: 120 };
  it('adds each step to the one before it', () => {
    expect(idleTimeline(cfg)).toEqual({ doodle: 60, vr: 120, sleep: 240 });
    expect(idleTimeline({ doodleAfter: 20, partyAfter: 45, sleepAfterParty: 30 })).toEqual({
      doodle: 20,
      vr: 65,
      sleep: 95,
    });
  });
  it('picks the right step for how long nobody did anything', () => {
    expect(idleTarget(10, cfg, allOn)).toBeNull();
    expect(idleTarget(60, cfg, allOn)).toBe('doodle');
    expect(idleTarget(119, cfg, allOn)).toBe('doodle');
    expect(idleTarget(120, cfg, allOn)).toBe('vr');
    expect(idleTarget(239, cfg, allOn)).toBe('vr');
    expect(idleTarget(240, cfg, allOn)).toBe('sleep');
    expect(idleTarget(9999, cfg, allOn)).toBe('sleep');
  });
  it('follows the owner’s own numbers', () => {
    const mine = { doodleAfter: 15, partyAfter: 30, sleepAfterParty: 45 }; // doodles 0:15, party 0:45, sleep 1:30
    expect(idleTarget(14, mine, allOn)).toBeNull();
    expect(idleTarget(15, mine, allOn)).toBe('doodle');
    expect(idleTarget(45, mine, allOn)).toBe('vr');
    expect(idleTarget(89, mine, allOn)).toBe('vr');
    expect(idleTarget(90, mine, allOn)).toBe('sleep');
  });
  it('skips a step that is switched off but keeps the others’ times', () => {
    expect(idleTarget(130, cfg, (a) => a !== 'vr')).toBe('doodle');
    expect(idleTarget(250, cfg, (a) => a !== 'sleep')).toBe('vr');
    expect(idleTarget(100, cfg, (a) => a !== 'tap')).toBeNull();
  });
});

describe('the timeline in the bot settings', () => {
  it('reaches the engine config from the CMS settings', () => {
    const c = base();
    c.bot.doodleAfter = 25;
    c.bot.partyAfter = 35;
    c.bot.sleepAfterParty = 50;
    const view = buildView(c);
    const cfg = buildWilderConfig({ bot: c.bot, nav: view.nav, content: c, resumes: view.resumes });
    expect(cfg.cfg).toMatchObject({ doodleAfter: 25, partyAfter: 35, sleepAfterParty: 50 });
    expect(cfg.cfg).not.toHaveProperty('sleepAfter');
  });
  it('ships with the same behaviour as before: doodles 1:00, party 2:00, sleep 4:00', () => {
    const b = base().bot;
    expect(idleTimeline(b)).toEqual({ doodle: 60, vr: 120, sleep: 240 });
  });
  it('limits each step', () => {
    const ok = (p: Record<string, number>) => botSchema.safeParse({ ...base().bot, ...p }).success;
    expect(ok({ doodleAfter: 10 })).toBe(true);
    expect(ok({ doodleAfter: 9 })).toBe(false);
    expect(ok({ doodleAfter: 1801 })).toBe(false);
    expect(ok({ partyAfter: 9 })).toBe(false);
    expect(ok({ sleepAfterParty: 3601 })).toBe(false);
    expect(ok({ sleepAfterParty: 3600 })).toBe(true);
  });
});

describe('older content with the single "sleep after" number', () => {
  const old = (sleepAfter: number) => {
    const c = structuredClone(seed) as unknown as { bot: Record<string, unknown> };
    delete c.bot.doodleAfter;
    delete c.bot.partyAfter;
    delete c.bot.sleepAfterParty;
    c.bot.sleepAfter = sleepAfter;
    return c;
  };
  it('keeps exactly the old behaviour: doodles at ¼, party at ½, sleep at the full value', () => {
    const up = siteContentSchema.parse(upgradeContent(old(240))) as SiteContent;
    expect(idleTimeline(up.bot)).toEqual({ doodle: 60, vr: 120, sleep: 240 });
    const up2 = siteContentSchema.parse(upgradeContent(old(600))) as SiteContent;
    expect(idleTimeline(up2.bot)).toEqual({ doodle: 150, vr: 300, sleep: 600 });
    expect(up2.bot.sleepAfter).toBeUndefined();
  });
  it('is idempotent and never overrides the new numbers', () => {
    const once = upgradeContent(old(240));
    expect(upgradeContent(once)).toEqual(once);
    const c = old(240);
    Object.assign(c.bot, { doodleAfter: 30, partyAfter: 40, sleepAfterParty: 50 });
    const up = siteContentSchema.parse(upgradeContent(c)) as SiteContent;
    expect(idleTimeline(up.bot)).toEqual({ doodle: 30, vr: 70, sleep: 120 });
    expect(up.bot.sleepAfter).toBeUndefined();
  });
});
