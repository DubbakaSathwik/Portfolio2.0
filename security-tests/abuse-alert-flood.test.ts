/**
 * SEC-ABUSE-01: an anonymous attacker must not be able to turn the public visit beacon into a
 * notification flood against the owner (Telegram / phone push). Each fake "genuine visitor"
 * (fresh visitor id + real-browser user agent + an `engaged` event) would otherwise cost the owner
 * one message, with no ceiling except the per-IP beacon limit.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as visit from '@/app/api/v1/analytics/visit/route';
import { resetEnvCache } from '@/server/env';
import { VISIT_ALERTS_PER_HOUR } from '@/server/services/visits';
import { call, ok, stubFetch } from '../tests/support/http';
import { resetDatabase } from '../tests/support/db';

const ORIGIN = 'http://localhost:3000';
const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
let tg: ReturnType<typeof stubFetch>;

beforeAll(resetDatabase);
beforeEach(() => {
  Object.assign(process.env, { TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_CHAT_ID: '42' });
  resetEnvCache();
  tg = stubFetch([{ match: /^https:\/\/api\.telegram\.org\//, respond: () => ok({ ok: true }) }]);
});
afterEach(() => {
  tg.restore();
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
  resetEnvCache();
});

const hit = (i: number, event: 'view' | 'engaged') =>
  call(visit.POST, {
    method: 'POST',
    headers: { origin: ORIGIN, 'user-agent': CHROME, 'x-forwarded-for': `203.0.113.${(i % 200) + 1}` },
    body: {
      visitorId: `v-flood${String(i).padStart(8, '0')}`,
      sessionId: `s-flood${String(i).padStart(4, '0')}`,
      event,
      path: '/',
      languages: 2,
      screen: '1920x1080',
      viewport: '1900x960',
      lang: 'en-US',
      tz: 'UTC',
      unique: true,
    },
  });

describe('SEC-ABUSE-01 visitor-alert flooding', () => {
  it('caps how many "genuine visitor" alerts one burst of fake visitors can send', async () => {
    for (let i = 0; i < 60; i++) {
      expect((await hit(i, 'view')).status).toBe(204);
      expect((await hit(i, 'engaged')).status).toBe(204);
    }
    // 60 distinct fake visitors in a minute: the owner gets the 12 allowed alerts plus ONE
    // "alerts capped" notice, not 60 messages (before the fix: 60).
    expect(tg.calls.length).toBeLessThanOrEqual(VISIT_ALERTS_PER_HOUR + 1);
  });
});
