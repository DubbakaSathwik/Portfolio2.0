import 'server-only';
import { z } from 'zod';
import { alertSettings } from '../repositories/alerts';
import { analytics, rateLimits } from '../repositories/records';
import { visitors } from '../repositories/visitors';
import { clientIp } from '../http/request';
import { classify, istDay, parseNetlifyGeo, parseUserAgent, SESSION_ID, VISITOR_ID } from '@/lib/visitor';
import { env } from '../env';
import { alert, cmsLink } from './alerts';
import { securityAlert, visitAlert } from './alert-templates';

/** Most "genuine visitor" alerts the whole site sends per hour (flood protection, SEC-001). */
export const VISIT_ALERTS_PER_HOUR = 12;

/** Only known page shapes are recorded, so the collections cannot be flooded with junk paths. */
export const PAGE_PATH = /^\/(?:(?:projects|events|creative|achievements|blog)\/[a-z0-9-]{1,80})?$/;

export const visitSchema = z
  .object({
    visitorId: z.string().regex(VISITOR_ID),
    sessionId: z.string().regex(SESSION_ID),
    event: z.enum(['view', 'engaged']),
    path: z.string().max(120).regex(PAGE_PATH),
    referrer: z.string().max(500).default(''),
    screen: z
      .string()
      .regex(/^\d{2,5}x\d{2,5}$/)
      .or(z.literal(''))
      .default(''),
    viewport: z
      .string()
      .regex(/^\d{2,5}x\d{2,5}$/)
      .or(z.literal(''))
      .default(''),
    lang: z
      .string()
      .max(35)
      .regex(/^[A-Za-z0-9-]*$/)
      .default(''),
    tz: z
      .string()
      .max(60)
      .regex(/^[A-Za-z0-9_/+-]*$/)
      .default(''),
    webdriver: z.boolean().default(false),
    languages: z.number().int().min(0).max(50).default(1),
    unique: z.boolean().default(false), // the browser's once-per-day flag (daily counters)
  })
  .strict();
export type VisitInput = z.infer<typeof visitSchema>;

/** Keeps where a visitor came from without query strings (which can hold tokens or emails). */
export function cleanReferrer(raw: string): string {
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return '';
    if (u.origin === new URL(env().SITE_URL).origin) return '';
    return `${u.host}${u.pathname === '/' ? '' : u.pathname}`.slice(0, 300);
  } catch {
    return '';
  }
}

/**
 * The visit beacon (owner choice: full visitor detail with a privacy notice).
 * view → records the page and session; engaged → marks a real person and may alert the owner
 * ("genuine visitor": a human browser that interacted, once per visitor per day by default).
 */
export async function recordVisit(req: Request, b: VisitInput) {
  const ua = (req.headers.get('user-agent') ?? '').slice(0, 400);
  const geo = parseNetlifyGeo(req.headers.get('x-nf-geo'));
  const d = parseUserAgent(ua);
  const { kind, reasons } = classify(ua, { webdriver: b.webdriver, languages: b.languages });
  const device = { ...d, screen: b.screen, viewport: b.viewport, lang: b.lang, tz: b.tz };
  const ip = clientIp(req).slice(0, 64);

  if (b.event === 'view') {
    const { visitor } = await visitors.view(b.visitorId, b.sessionId, b.path, {
      ip,
      geo,
      device,
      ua,
      kind,
      reasons,
      referrer: cleanReferrer(b.referrer),
    });
    await analytics.hit(new Date().toISOString().slice(0, 10), b.path, b.unique);
    return { kind, visits: visitor.visits };
  }

  const v = await visitors.engage(b.visitorId, b.sessionId, reasons, kind);
  if (!v || kind !== 'human') return { kind, alerted: false };
  const s = await alertSettings.get();
  if (!(await visitors.claimAlert(v._id, s.visitRule, istDay(), v.visits))) return { kind, alerted: false };
  // Anyone can invent visitor ids, so "genuine visitor" alerts have a ceiling for the whole site
  // (SEC-001): past it the visit is still recorded in Analytics, only the notification is skipped.
  const budget = await rateLimits.consume('visit-alerts-hour', VISIT_ALERTS_PER_HOUR, 3600);
  if (!budget.ok) {
    if (budget.retryAfter > 0 && (await rateLimits.consume('visit-alerts-capped-notice', 1, 3600)).ok)
      await alert(
        'security',
        securityAlert(
          {
            title: 'Visitor alerts capped',
            detail: `More than ${VISIT_ALERTS_PER_HOUR} visitor alerts in an hour; extra ones are not sent (visits are still recorded)`,
            ip: '',
            place: '',
            extra: '',
          },
          cmsLink('#analytics'),
        ),
      );
    return { kind, alerted: false };
  }
  const dev = [
    d.type[0]!.toUpperCase() + d.type.slice(1),
    `${d.browser}${d.browserVersion ? ` ${d.browserVersion.split('.')[0]}` : ''}`,
    `${d.os}${d.osVersion ? ` ${d.osVersion}` : ''}`,
  ].join(' · ');
  await alert(
    'visit',
    visitAlert(
      {
        visitorId: v._id,
        visitNo: v.visits,
        firstVisit: v.visits === 1,
        label: v.label,
        city: geo.city,
        region: geo.region,
        country: geo.country,
        ip,
        device: dev,
        screen: b.screen,
        lang: b.lang,
        page: b.path,
        referrer: v.firstReferrer,
        kind: 'Real browser, interacted with the page',
      },
      cmsLink(`#analytics/${v._id}`),
    ),
  );
  return { kind, alerted: true };
}
