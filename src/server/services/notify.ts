import 'server-only';
import { env } from '../env';
import { log } from '../log';
import type { DeliveryState } from '@/lib/records';
import { usage } from '../repositories/usage';

/**
 * Outbound notifications. Each function reports what actually happened:
 * 'sent' only after the provider accepted the request, 'skipped' when not configured,
 * 'failed' otherwise. Nothing is ever reported as sent without a 2xx from the provider.
 */

/** The outcome plus, on failure, the provider's own explanation (used by the System check test buttons). */
export type Delivery = { state: DeliveryState; reason?: string };

/** The provider's error text, without anything that could be a secret (the Telegram token is in its URL). */
async function providerReason(r: Response, secret?: string): Promise<string> {
  const j = (await r.json().catch(() => ({}))) as {
    message?: string;
    description?: string;
    error?: { message?: string };
  };
  let t = String(j.message ?? j.description ?? j.error?.message ?? `HTTP ${r.status}`);
  if (secret) t = t.split(secret).join('[hidden]');
  return `${t.slice(0, 300)} (HTTP ${r.status})`;
}

/** Email via Resend (https://resend.com/docs/api-reference/emails/send-email). Plain text only. */
export async function sendEmail(msg: {
  subject: string;
  text: string;
  replyTo?: string;
}): Promise<DeliveryState> {
  return (await sendEmailDetailed(msg)).state;
}
export async function sendEmailDetailed(msg: {
  subject: string;
  text: string;
  replyTo?: string;
}): Promise<Delivery> {
  const e = env();
  if (!e.RESEND_API_KEY || !e.MAIL_FROM || !e.MAIL_TO)
    return { state: 'skipped', reason: 'RESEND_API_KEY, MAIL_FROM or MAIL_TO is not set.' };
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: e.MAIL_FROM,
        to: [e.MAIL_TO],
        // no CR/LF or other control characters: a visitor's name must never add mail headers (SEC-003)
        subject: msg.subject.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').slice(0, 200),
        text: msg.text,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (r.ok) {
      await usage.bump('email');
      return { state: 'sent' };
    }
    log.warn('mail.rejected', { status: r.status });
    return { state: 'failed', reason: await providerReason(r, e.RESEND_API_KEY) };
  } catch (err) {
    log.error('mail.unreachable', err);
    return { state: 'failed', reason: 'Resend could not be reached (network error or timeout).' };
  }
}

/**
 * Telegram Bot API sendMessage. Sent as plain text (no parse_mode), so user-supplied
 * text cannot inject formatting or links into the alert.
 */
export async function sendTelegram(text: string): Promise<DeliveryState> {
  return (await sendTelegramDetailed(text)).state;
}
/** HTML parse mode: the caller must have escaped every dynamic value (see alert-templates.ts). */
export async function sendTelegramHtml(html: string): Promise<Delivery> {
  return sendTelegramDetailed(html, true);
}
export async function sendTelegramDetailed(text: string, html = false): Promise<Delivery> {
  const e = env();
  if (!e.TELEGRAM_BOT_TOKEN || !e.TELEGRAM_CHAT_ID)
    return { state: 'skipped', reason: 'TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not set.' };
  try {
    const r = await fetch(`https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: e.TELEGRAM_CHAT_ID,
        text: text.slice(0, 4000),
        disable_web_page_preview: true,
        ...(html ? { parse_mode: 'HTML' } : {}),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (r.ok) {
      await usage.bump('telegram');
      return { state: 'sent' };
    }
    log.warn('telegram.rejected', { status: r.status });
    return { state: 'failed', reason: await providerReason(r, e.TELEGRAM_BOT_TOKEN) };
  } catch (err) {
    log.error('telegram.unreachable', err);
    return { state: 'failed', reason: 'Telegram could not be reached (network error or timeout).' };
  }
}

export function integrationStatus() {
  const e = env();
  return {
    email: Boolean(e.RESEND_API_KEY && e.MAIL_FROM && e.MAIL_TO),
    telegram: Boolean(e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_CHAT_ID),
    ai: Boolean(e.GROQ_API_KEY || e.NVIDIA_API_KEY || e.GEMINI_API_KEY),
    siteAi: Boolean(e.NVIDIA_API_KEY || e.GROQ_API_KEY || e.GEMINI_API_KEY),
    humanCheck: Boolean(e.NEXT_PUBLIC_RECAPTCHA_SITE_KEY),
    storage: e.STORAGE_DRIVER,
  };
}
