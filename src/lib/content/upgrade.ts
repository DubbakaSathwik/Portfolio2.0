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
  };
  // Alert switches live in the `settings` collection since migration 0004.
  if (c.settings && typeof c.settings === 'object') delete c.settings.alerts;
  // The Share button settings (2026-12-12) are missing from older documents: fill them in, so the CMS
  // (which reads the draft through this function) always finds them.
  if (c.seo && typeof c.seo === 'object' && !('share' in c.seo))
    c.seo.share = { on: true, message: DEFAULT_SHARE_MESSAGE };
  if (c.sections && typeof c.sections === 'object') {
    const secs = c.sections as Record<string, { fields: Record<string, unknown> }>;
    for (const s of Object.values(secs)) if (s && typeof s === 'object' && !s.fields) s.fields = {};
    withDesignFields(secs);
  }
  return c;
}
