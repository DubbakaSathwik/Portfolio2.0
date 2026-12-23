import 'server-only';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { parseNetlifyGeo, parseUserAgent } from '@/lib/visitor';
import type { AdminContext } from '../auth/admin';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { clientIp, ipKey } from '../http/request';
import { adminSessions, otpStore } from '../repositories/adminsessions';
import { activity, rateLimits } from '../repositories/records';
import { esc } from './alert-templates';
import { sendTelegramHtml } from './notify';

/**
 * Telegram sign-in codes for the CMS (owner request 2026-12-23). After Google sign-in the owner
 * must type a 6-digit code that is sent to their own Telegram chat; that unlocks a browser
 * session (an HttpOnly cookie) which every admin route then requires. A session can be ended from
 * the CMS, and "Lock out all sessions" ends every one and revokes the Firebase tokens too.
 */
export const SESSION_COOKIE = 'ds_sid';
export const CODE_TTL_SEC = 300;
export const RESEND_SEC = 45;
export const MAX_TRIES = 5;

export type OtpMode = 'off' | 'required' | 'unavailable';
/** What a code is for: signing in, or confirming a website lock-out (maintenance). */
export type OtpPurpose = 'login' | 'maintenance';
const keyOf = (uid: string, purpose: OtpPurpose) => (purpose === 'login' ? uid : `${uid}:${purpose}`);

/**
 * Whether sign-in codes apply. `auto` (default): on when Telegram is set up. `on`: always required,
 * and sign-in is refused while Telegram is not set up (fail closed). `off`: the emergency switch
 * for when Telegram is unreachable. The Auth emulator (development and tests) never asks for a
 * code unless ADMIN_OTP=on.
 */
export function otpMode(): OtpMode {
  const e = env();
  if (e.ADMIN_OTP === 'off') return 'off';
  if (e.FIREBASE_AUTH_EMULATOR_HOST && e.ADMIN_OTP !== 'on') return 'off';
  if (e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_CHAT_ID) return 'required';
  return e.ADMIN_OTP === 'on' ? 'unavailable' : 'off';
}

export const makeCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
const hashCode = (key: string, code: string) =>
  createHmac('sha256', env().IP_HASH_SECRET).update(`otp:${key}:${code}`).digest('hex');
const sameHash = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

const secure = () => new URL(env().SITE_URL).protocol === 'https:';
export const sessionCookie = (token: string) =>
  `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict${secure() ? '; Secure' : ''}`;
export const clearedCookie = () =>
  `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure() ? '; Secure' : ''}`;
const readCookie = (req: Request) =>
  (req.headers.get('cookie') ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(SESSION_COOKIE + '='))
    ?.slice(SESSION_COOKIE.length + 1) ?? '';

/** The id of this browser's live session, or null. */
export async function currentSessionId(req: Request, admin: AdminContext): Promise<string | null> {
  const t = readCookie(req);
  return t ? adminSessions.verify(t, admin.uid) : null;
}

/** Called for every admin request (adminRoute): refuses it until the browser has a verified session. */
export async function requireOtpSession(req: Request, admin: AdminContext): Promise<void> {
  const mode = otpMode();
  if (mode === 'off') return;
  if (mode === 'unavailable')
    throw new ApiError(
      'SERVICE_UNAVAILABLE',
      'Sign-in codes are required (ADMIN_OTP=on) but Telegram is not set up. Add TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Netlify, or set ADMIN_OTP=off.',
    );
  if (!(await currentSessionId(req, admin)))
    throw new ApiError('OTP_REQUIRED', 'Enter the code sent to your Telegram to continue.');
}

const where = (req: Request) => {
  const g = parseNetlifyGeo(req.headers.get('x-nf-geo'));
  const d = parseUserAgent(req.headers.get('user-agent') ?? '');
  return {
    ip: clientIp(req),
    place: [g.city, g.region, g.country].filter(Boolean).join(', '),
    device: `${d.browser}${d.browserVersion ? ' ' + d.browserVersion : ''} on ${d.os}${d.type === 'mobile' ? ' (phone)' : ''}`,
  };
};

const needMode = () => {
  if (otpMode() !== 'required') throw new ApiError('BAD_REQUEST', 'Sign-in codes are not switched on.');
};
const limit = async (key: string, max: number, windowSec: number) => {
  const r = await rateLimits.consume(key, max, windowSec);
  if (!r.ok)
    throw new ApiError('RATE_LIMITED', 'Too many tries. Please wait a few minutes.', undefined, {
      'retry-after': String(r.retryAfter),
    });
};

/** Sends a new code to Telegram (not again within RESEND_SEC, so reloading the page cannot flood the chat). */
export async function sendCode(req: Request, admin: AdminContext, purpose: OtpPurpose = 'login') {
  needMode();
  const key = keyOf(admin.uid, purpose);
  const existing = await otpStore.get(key);
  if (existing && existing.expiresAt.getTime() > Date.now()) {
    const wait = RESEND_SEC - Math.floor((Date.now() - existing.sentAt.getTime()) / 1000);
    if (wait > 0)
      return {
        sent: false,
        resendIn: wait,
        expiresIn: Math.round((existing.expiresAt.getTime() - Date.now()) / 1000),
      };
  }
  await limit(`otp-send:${key}`, 5, 900);
  await limit('otp-send-all', 30, 86_400);
  const code = makeCode();
  await otpStore.put(key, hashCode(key, code), CODE_TTL_SEC);
  const w = where(req);
  const head =
    purpose === 'maintenance'
      ? [
          '🛠 <b>Website lock-out code</b>',
          '━━━━━━━━━━━━━━',
          `<b>Code</b>  <code>${code}</code>`,
          `Valid for ${CODE_TTL_SEC / 60} minutes, one use.`,
          'Typing it in the CMS puts the public website on the maintenance page.',
        ]
      : [
          '🔐 <b>CMS sign-in code</b>',
          '━━━━━━━━━━━━━━',
          `<b>Code</b>  <code>${code}</code>`,
          `Valid for ${CODE_TTL_SEC / 60} minutes, one use.`,
        ];
  const r = await sendTelegramHtml(
    [
      ...head,
      '',
      `<b>Account</b>  ${esc(admin.email || 'the owner')}`,
      `<b>From</b>  ${esc([w.place, w.ip].filter(Boolean).join(' · '))}`,
      `<b>Device</b>  ${esc(w.device)}`,
      '',
      '<i>Not you? Do not share this code. Open the CMS → Settings → Security → Lock out all sessions.</i>',
    ].join('\n'),
  );
  if (r.state !== 'sent') {
    await otpStore.clear(key);
    throw new ApiError(
      'UPSTREAM_FAILED',
      `The code could not be sent to Telegram (${('reason' in r && r.reason) || r.state}). Check the bot in System check.`,
    );
  }
  return { sent: true, resendIn: RESEND_SEC, expiresIn: CODE_TTL_SEC };
}

/** Checks a code (single use, 5 tries, rate limited). Throws if it is wrong, expired or used up. */
export async function checkCode(
  req: Request,
  admin: AdminContext,
  code: string,
  purpose: OtpPurpose = 'login',
) {
  needMode();
  const key = keyOf(admin.uid, purpose);
  await limit(`otp-verify:${key}`, 10, 900);
  await limit(`otp-verify-ip:${ipKey(req)}`, 20, 900);
  const rec = await otpStore.get(key);
  if (!rec || rec.expiresAt.getTime() <= Date.now())
    throw new ApiError('BAD_REQUEST', 'That code has expired. Ask for a new one.');
  const tries = await otpStore.bump(key);
  if (tries > MAX_TRIES) {
    await otpStore.clear(key);
    throw new ApiError('BAD_REQUEST', 'Too many wrong tries. Ask for a new code.');
  }
  if (!sameHash(rec.hash, hashCode(key, code))) {
    if (tries >= MAX_TRIES) {
      await otpStore.clear(key);
      const { securityEvent } = await import('./alerts');
      await securityEvent(
        req,
        'otp-failed',
        purpose === 'login' ? 'Wrong CMS sign-in codes' : 'Wrong website lock-out codes',
        `${MAX_TRIES} wrong codes were typed for ${admin.email || 'the owner'}; the code was cancelled`,
      );
      throw new ApiError('BAD_REQUEST', 'Too many wrong tries. Ask for a new code.');
    }
    throw new ApiError(
      'BAD_REQUEST',
      `That code is not right. ${MAX_TRIES - tries} ${MAX_TRIES - tries === 1 ? 'try' : 'tries'} left.`,
    );
  }
  await otpStore.clear(key); // single use
}

/** Checks the sign-in code and, if right, opens a session: returns its cookie secret. */
export async function verifyCode(req: Request, admin: AdminContext, code: string): Promise<string> {
  await checkCode(req, admin, code, 'login');
  const w = where(req);
  const token = await adminSessions.create(admin.uid, admin.email, {
    device: w.device,
    place: w.place || w.ip,
  });
  await activity.record(admin, 'auth.otp', w.device);
  return token;
}

/** Ends sessions: every other one, or all of them and the Firebase tokens too (a full lock-out). */
export async function lockOut(req: Request, admin: AdminContext, scope: 'all' | 'others') {
  const cur = await currentSessionId(req, admin);
  const uids = await adminSessions.revokeAll(scope === 'others' ? cur : null);
  if (scope === 'all') {
    const { adminAuth } = await import('../auth/admin');
    await Promise.all([...new Set([...uids, admin.uid])].map((u) => adminAuth().revokeRefreshTokens(u)));
  }
  await activity.record(admin, scope === 'all' ? 'auth.lockout' : 'auth.lockout-others');
  const { securityEvent } = await import('./alerts');
  await securityEvent(
    req,
    'lockout',
    scope === 'all' ? 'All CMS sessions locked out' : 'Other CMS sessions signed out',
    `${admin.email || 'The owner'} used the lock-out button; ${scope === 'all' ? 'everyone, including that browser, must sign in with a new code' : 'every other browser must sign in with a new code'}`,
  );
}
