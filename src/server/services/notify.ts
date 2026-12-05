import 'server-only';
import { env } from '../env';
import { log } from '../log';
import type { DeliveryState } from '@/lib/records';

/**
 * Outbound notifications. Each function reports what actually happened:
 * 'sent' only after the provider accepted the request, 'skipped' when not configured,
 * 'failed' otherwise. Nothing is ever reported as sent without a 2xx from the provider.
 */

/** Email via Resend (https://resend.com/docs/api-reference/emails/send-email). Plain text only. */
export async function sendEmail(msg: {
  subject: string;
  text: string;
  replyTo?: string;
}): Promise<DeliveryState> {
  const e = env();
  if (!e.RESEND_API_KEY || !e.MAIL_FROM || !e.MAIL_TO) return 'skipped';
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${e.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: e.MAIL_FROM,
        to: [e.MAIL_TO],
        subject: msg.subject.slice(0, 200),
        text: msg.text,
        ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (r.ok) return 'sent';
    log.warn('mail.rejected', { status: r.status });
    return 'failed';
  } catch (err) {
    log.error('mail.unreachable', err);
    return 'failed';
  }
}

/**
 * Telegram Bot API sendMessage. Sent as plain text (no parse_mode), so user-supplied
 * text cannot inject formatting or links into the alert.
 */
export async function sendTelegram(text: string): Promise<DeliveryState> {
  const e = env();
  if (!e.TELEGRAM_BOT_TOKEN || !e.TELEGRAM_CHAT_ID) return 'skipped';
  try {
    const r = await fetch(`https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: e.TELEGRAM_CHAT_ID,
        text: text.slice(0, 4000),
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (r.ok) return 'sent';
    log.warn('telegram.rejected', { status: r.status });
    return 'failed';
  } catch (err) {
    log.error('telegram.unreachable', err);
    return 'failed';
  }
}

export function integrationStatus() {
  const e = env();
  return {
    email: Boolean(e.RESEND_API_KEY && e.MAIL_FROM && e.MAIL_TO),
    telegram: Boolean(e.TELEGRAM_BOT_TOKEN && e.TELEGRAM_CHAT_ID),
    ai: Boolean(e.GEMINI_API_KEY),
    turnstile: Boolean(e.TURNSTILE_SECRET_KEY),
    storage: e.STORAGE_DRIVER,
  };
}
