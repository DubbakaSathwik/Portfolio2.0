/**
 * Visitor helpers (pure, shared by the server and tests): user-agent parsing, human/bot
 * classification, Netlify geolocation, and the India-time calendar day used for "once per day".
 */

export type Device = {
  type: 'desktop' | 'mobile' | 'tablet' | 'bot';
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
};
export type VisitorKind = 'human' | 'bot' | 'automated';
export type Geo = {
  country: string;
  countryCode: string;
  region: string;
  city: string;
  lat: number | null;
  lon: number | null;
  timezone: string;
};
export const NO_GEO: Geo = {
  country: '',
  countryCode: '',
  region: '',
  city: '',
  lat: null,
  lon: null,
  timezone: '',
};

const BOT =
  /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|pinterest|vkshare|w3c_validator|lighthouse|pagespeed|gtmetrix|curl\/|wget\/|python-|python\/|axios\/|node-fetch|undici|go-http-client|okhttp|java\/|libwww|httpclient|postman|insomnia|scrapy|phantomjs/i;

const ver = (m: RegExpMatchArray | null, i = 1) =>
  (m?.[i] ?? '').replace(/_/g, '.').split('.').slice(0, 2).join('.');

export function parseUserAgent(ua: string): Device {
  const u = ua || '';
  let browser = 'Other';
  let browserVersion = '';
  const pick = (name: string, re: RegExp) => {
    const m = u.match(re);
    if (m && browser === 'Other') {
      browser = name;
      browserVersion = ver(m);
    }
  };
  pick('Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/);
  pick('Opera', /(?:OPR|Opera)\/([\d.]+)/);
  pick('Samsung Internet', /SamsungBrowser\/([\d.]+)/);
  pick('Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/);
  pick('Chrome', /(?:Chrome|CriOS)\/([\d.]+)/);
  pick('Safari', /Version\/([\d.]+).*Safari/);

  let os = 'Other';
  let osVersion = '';
  let m: RegExpMatchArray | null;
  if ((m = u.match(/Windows NT ([\d.]+)/))) {
    os = 'Windows';
    osVersion =
      ({ '10.0': '10/11', '6.3': '8.1', '6.2': '8', '6.1': '7' } as Record<string, string>)[m[1]!] ?? m[1]!;
  } else if ((m = u.match(/(?:iPhone|iPad|iPod).*OS ([\d_]+)/))) {
    os = 'iOS';
    osVersion = ver(m);
  } else if ((m = u.match(/Android ([\d.]+)/))) {
    os = 'Android';
    osVersion = ver(m);
  } else if ((m = u.match(/Mac OS X ([\d_.]+)/))) {
    os = 'macOS';
    osVersion = ver(m);
  } else if (/CrOS/.test(u)) os = 'ChromeOS';
  else if (/Linux/.test(u)) os = 'Linux';

  const type: Device['type'] = BOT.test(u)
    ? 'bot'
    : /iPad|Tablet|PlayBook|Silk/.test(u) || (/Android/.test(u) && !/Mobile/.test(u))
      ? 'tablet'
      : /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/.test(u)
        ? 'mobile'
        : 'desktop';
  return { type, browser, browserVersion, os, osVersion };
}

export type Signals = { webdriver?: boolean; languages?: number; touch?: boolean };

/**
 * human: a real browser ran the page. bot: a known crawler, preview fetcher or script.
 * automated: a browser driven by automation (webdriver flag, headless build, no languages).
 * A visit becomes "genuine" only when a human also interacts with the page (scroll, tap, key).
 */
export function classify(ua: string, s: Signals = {}): { kind: VisitorKind; reasons: string[] } {
  const reasons: string[] = [];
  if (!ua) reasons.push('no user agent');
  if (BOT.test(ua)) return { kind: 'bot', reasons: ['known crawler or script'] };
  if (/HeadlessChrome|Headless/i.test(ua)) reasons.push('headless browser');
  if (s.webdriver) reasons.push('automation flag (webdriver)');
  if (s.languages === 0) reasons.push('no browser languages');
  return reasons.length ? { kind: 'automated', reasons } : { kind: 'human', reasons: [] };
}

/** Netlify's `x-nf-geo` request header: base64 JSON. Missing or malformed → empty location. */
export function parseNetlifyGeo(header: string | null): Geo {
  if (!header) return NO_GEO;
  try {
    const j = JSON.parse(Buffer.from(header, 'base64').toString('utf8')) as {
      city?: string;
      country?: { code?: string; name?: string };
      subdivision?: { code?: string; name?: string };
      timezone?: string;
      latitude?: number;
      longitude?: number;
    };
    const num = (v: unknown) =>
      typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
    const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
    return {
      country: s(j.country?.name, 80),
      countryCode: s(j.country?.code, 2).toUpperCase(),
      region: s(j.subdivision?.name, 80),
      city: s(j.city, 80),
      lat: num(j.latitude),
      lon: num(j.longitude),
      timezone: s(j.timezone, 60),
    };
  } catch {
    return NO_GEO;
  }
}

/** Calendar day in India time (the owner's day), e.g. "2026-12-05". */
export function istDay(d: Date = new Date()): string {
  return new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** "5 Dec 2026, 6:42 PM IST" */
export function istTime(d: Date = new Date()): string {
  return (
    d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }) + ' IST'
  );
}

export const VISITOR_ID = /^v-[a-z0-9]{12,32}$/;
export const SESSION_ID = /^s-[a-z0-9]{8,32}$/;
