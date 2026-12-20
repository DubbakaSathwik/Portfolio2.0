/**
 * Upgrades stored or imported content written by older versions of the schema to the current
 * shape before it is validated. Pure and idempotent. Used by migration 0003, snapshot restore
 * and backup import, so old restore points and old exports keep working.
 */
import { withDesignFields } from './defaults';
import { DEFAULT_SHARE_MESSAGE } from './schema';

export function upgradeContent(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const c = structuredClone(raw) as {
    sections?: Record<string, { fields?: Record<string, unknown> }>;
    settings?: Record<string, unknown>;
    seo?: Record<string, unknown>;
    bot?: Record<string, unknown>;
  };
  // Alert switches live in the `settings` collection since migration 0004.
  if (c.settings && typeof c.settings === 'object') delete c.settings.alerts;
  // The Share button settings (2026-12-12) are missing from older documents: fill them in, so the CMS
  // (which reads the draft through this function) always finds them.
  if (c.seo && typeof c.seo === 'object' && !('share' in c.seo))
    c.seo.share = { on: true, message: DEFAULT_SHARE_MESSAGE };
  // Wilder's idle timeline (2026-12-20) replaced the single "sleep after" number. The old engine ran the
  // doodles at 1/4 of it, the VR party at 1/2 and sleep at the full value: keep exactly that behaviour.
  if (c.bot && typeof c.bot === 'object') {
    const b = c.bot;
    if (typeof b.sleepAfter === 'number' && !('doodleAfter' in b)) {
      const s = b.sleepAfter;
      b.doodleAfter = Math.max(10, Math.round(s / 4));
      b.partyAfter = Math.max(10, Math.round(s / 4));
      b.sleepAfterParty = Math.max(10, Math.round(s / 2));
    }
    delete b.sleepAfter;
  }
  if (c.sections && typeof c.sections === 'object') {
    const secs = c.sections as Record<string, { fields: Record<string, unknown> }>;
    for (const s of Object.values(secs)) if (s && typeof s === 'object' && !s.fields) s.fields = {};
    withDesignFields(secs);
  }
  return c;
}
