import { describe, expect, it } from 'vitest';
import { alertSettingsSchema, DEFAULT_ALERT_SETTINGS, DIGESTIBLE } from '@/lib/alerts';
import { classify, istDay, istTime, NO_GEO, parseNetlifyGeo, parseUserAgent } from '@/lib/visitor';
import {
  digest,
  esc,
  messageAlert,
  securityAlert,
  simpleAlert,
  visitAlert,
} from '@/server/services/alert-templates';
import { alertsFromLegacy } from '@/server/migrations';

const UA = {
  winChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  android:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 16_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0 Mobile/15E148 Safari/604.1',
  androidTab:
    'Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0 Safari/537.36',
  macFirefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.1; rv:133.0) Gecko/20100101 Firefox/133.0',
  edge: 'Mozilla/5.0 (Windows NT 6.1; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 Edg/120.0.2210',
  opera:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36 OPR/106.0',
  chromeos:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
  headless:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36',
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  curl: 'curl/8.5.0',
};

describe('user agent parsing', () => {
  it.each([
    [
      UA.winChrome,
      { type: 'desktop', browser: 'Chrome', browserVersion: '131.0', os: 'Windows', osVersion: '10/11' },
    ],
    [UA.android, { type: 'mobile', browser: 'Chrome', os: 'Android', osVersion: '14' }],
    [UA.iphone, { type: 'mobile', browser: 'Safari', browserVersion: '17.5', os: 'iOS', osVersion: '17.5' }],
    [UA.ipad, { type: 'tablet', browser: 'Chrome', os: 'iOS', osVersion: '16.2' }],
    [UA.androidTab, { type: 'tablet', browser: 'Samsung Internet', os: 'Android' }],
    [UA.macFirefox, { type: 'desktop', browser: 'Firefox', os: 'macOS', osVersion: '14.1' }],
    [UA.edge, { browser: 'Edge', os: 'Windows', osVersion: '7' }],
    [UA.opera, { browser: 'Opera', os: 'Linux' }],
    [UA.chromeos, { os: 'ChromeOS' }],
    [UA.googlebot, { type: 'bot' }],
    ['', { type: 'desktop', browser: 'Other', os: 'Other' }],
  ])('%s', (ua, want) => {
    expect(parseUserAgent(ua)).toMatchObject(want);
  });
});

describe('visit classification', () => {
  it('a normal browser is human', () => {
    expect(classify(UA.android, { webdriver: false, languages: 2 })).toEqual({ kind: 'human', reasons: [] });
  });
  it('crawlers and scripts are bots', () => {
    expect(classify(UA.googlebot).kind).toBe('bot');
    expect(classify(UA.curl).kind).toBe('bot');
  });
  it('automation signals mark a browser as automated, with reasons', () => {
    expect(classify(UA.headless).reasons).toContain('headless browser');
    expect(classify(UA.winChrome, { webdriver: true }).reasons).toContain('automation flag (webdriver)');
    expect(classify(UA.winChrome, { languages: 0 }).kind).toBe('automated');
    expect(classify('').reasons).toContain('no user agent');
  });
});

describe('Netlify geolocation header', () => {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64');
  it('reads city, region, country and rounded coordinates', () => {
    expect(
      parseNetlifyGeo(
        enc({
          city: 'Hyderabad',
          country: { code: 'in', name: 'India' },
          subdivision: { code: 'TG', name: 'Telangana' },
          timezone: 'Asia/Kolkata',
          latitude: 17.38714,
          longitude: 78.49167,
        }),
      ),
    ).toEqual({
      city: 'Hyderabad',
      country: 'India',
      countryCode: 'IN',
      region: 'Telangana',
      timezone: 'Asia/Kolkata',
      lat: 17.39,
      lon: 78.49,
    });
  });
  it('missing, malformed or odd values give an empty location', () => {
    expect(parseNetlifyGeo(null)).toEqual(NO_GEO);
    expect(parseNetlifyGeo('not base64 json')).toEqual(NO_GEO);
    expect(
      parseNetlifyGeo(enc({ city: 7, latitude: 'x', country: { name: 'X'.repeat(200) } })),
    ).toMatchObject({
      city: '',
      lat: null,
      country: 'X'.repeat(80),
    });
  });
});

describe('India time helpers', () => {
  it('istDay rolls over at midnight IST, not UTC', () => {
    expect(istDay(new Date('2026-12-05T18:29:00Z'))).toBe('2026-12-05');
    expect(istDay(new Date('2026-12-05T18:31:00Z'))).toBe('2026-12-06');
  });
  it('istTime ends with IST', () => {
    expect(istTime(new Date('2026-12-05T13:12:00Z'))).toMatch(/IST$/);
  });
});

describe('alert settings', () => {
  it('defaults validate and only quiet events can wait for the digest', () => {
    expect(alertSettingsSchema.parse(DEFAULT_ALERT_SETTINGS)).toEqual(DEFAULT_ALERT_SETTINGS);
    expect(DIGESTIBLE).not.toContain('contact');
    expect(DIGESTIBLE).not.toContain('security');
    expect(DEFAULT_ALERT_SETTINGS.events.cms.push).toBe(false);
  });
  it('legacy content switches carry over', () => {
    const s = alertsFromLegacy({ master: false, contact: false, publish: true, resumeDownloads: false });
    expect(s.telegram).toBe(false);
    expect(s.events.contact.telegram).toBe(false);
    expect(s.events.resume.telegram).toBe(false);
    expect(s.events.backup.telegram).toBe(true);
    expect(alertsFromLegacy(undefined)).toEqual(DEFAULT_ALERT_SETTINGS);
    expect(alertsFromLegacy('junk')).toEqual(DEFAULT_ALERT_SETTINGS);
  });
});

describe('alert designs (Telegram HTML)', () => {
  it('escapes every visitor-controlled value', () => {
    expect(esc('<b>&"')).toBe('&lt;b&gt;&amp;"');
    const m = messageAlert(
      {
        name: '<script>x</script>',
        email: 'a@b.c',
        reason: 'Other',
        message: '<a href="https://evil.example">click</a>',
        source: 'bot',
      },
      'https://site.test/cms#messages',
    );
    expect(m.telegram).not.toContain('<script>');
    expect(m.telegram).not.toContain('<a href="https://evil');
    expect(m.telegram).toContain('&lt;script&gt;');
    expect(m.telegram).toContain('Wilder');
    expect(m.push.title).toContain('<script>'); // push text is plain text, drawn by the OS
  });
  it('visit cards differ for new and returning visitors and link to Analytics', () => {
    const base = {
      visitorId: 'v-abcdefabcdef12',
      label: '',
      city: 'Pune',
      region: 'Maharashtra',
      country: 'India',
      ip: '203.0.113.9',
      device: 'Mobile · Chrome 131 · Android 14',
      screen: '412x915',
      lang: 'en-IN',
      page: '/',
      referrer: '',
      kind: 'Real browser',
    };
    const first = visitAlert({ ...base, visitNo: 1, firstVisit: true }, 'https://s.test/cms#analytics/x');
    expect(first.telegram).toContain('New visitor');
    expect(first.telegram).toContain('Direct');
    expect(first.push.tag).toBe('visit-v-abcdefabcdef12');
    const back = visitAlert(
      {
        ...base,
        visitNo: 4,
        firstVisit: false,
        label: 'Recruiter',
        referrer: 'linkedin.com',
        city: '',
        region: '',
        country: '',
      },
      'https://s.test/cms',
    );
    expect(back.telegram).toContain('visit #4');
    expect(back.telegram).toContain('Unknown location');
    expect(back.push.title).toContain('Recruiter');
    expect(back.push.body).toContain('via linkedin.com');
  });
  it('security and simple cards', () => {
    const s = securityAlert(
      { title: 'Blocked', detail: 'x tried', ip: '1.2.3.4', place: '' },
      'https://s.test/cms#system',
    );
    expect(s.telegram).toContain('🛡️');
    expect(s.push.body).toBe('x tried');
    const p = simpleAlert('✅', 'Published', 'a'.repeat(300), 'https://s.test/cms', 'pub');
    expect(p.push.body.length).toBeLessThanOrEqual(160);
    expect(p.push.tag).toBe('pub');
    expect(simpleAlert('✅', 'x', 'y', 'u').push).not.toHaveProperty('tag');
  });
  it('the digest numbers items and stays under Telegram’s size limit', () => {
    expect(digest([{ text: 'one' }], 15)).toContain('1 alert in the last 15 min');
    const many = digest(
      Array.from({ length: 40 }, (_, i) => ({ text: `${i} ${'x'.repeat(300)}` })),
      30,
    );
    expect(many.length).toBeLessThan(4096);
    expect(many).toMatch(/…and \d+ more/);
  });
});
