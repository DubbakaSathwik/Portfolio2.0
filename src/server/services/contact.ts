import 'server-only';
import { z } from 'zod';
import { CONTACT_REASONS } from '@/lib/records';
import { messages } from '../repositories/records';
import { alert, cmsLink } from './alerts';
import { messageAlert, simpleAlert } from './alert-templates';
import { sendEmail } from './notify';

export const contactSchema = z
  .object({
    name: z.string().trim().min(2, 'Please enter your name.').max(120),
    email: z.email('Please enter a valid email address.').max(254),
    reason: z.enum(CONTACT_REASONS),
    phone: z
      .string()
      .trim()
      .max(40)
      .regex(/^[+\d\s()-]*$/, 'Use digits, spaces, + ( ) or - only.')
      .default(''),
    message: z.string().trim().min(10, 'Please write at least a sentence.').max(5_000),
    source: z.enum(['form', 'bot']).default('form'),
    /** Firebase App Check token (reCAPTCHA v3), single use. */
    humanToken: z.string().max(4_096).optional(),
    /** Honeypot: real users never fill it. */
    website: z.string().max(200).optional(),
  })
  .strict();

type Input = Pick<
  z.infer<typeof contactSchema>,
  'name' | 'email' | 'reason' | 'phone' | 'message' | 'source'
>;

/**
 * Stores the message FIRST (so it is never lost), then attempts email and Telegram delivery and
 * records the actual outcome on the message. `delivered` is true only if at least one channel
 * accepted it; the visitor sees success either way because the message is saved in the inbox.
 */
export async function submitContact(m: Input) {
  const id = await messages.create({
    name: m.name,
    email: m.email,
    reason: m.reason,
    phone: m.phone,
    body: m.message,
    source: m.source,
  });
  const text = `New message from ${m.name} <${m.email}>${m.phone ? `\nPhone: ${m.phone}` : ''}\nReason: ${m.reason}\n\n${m.message}`;
  const [email, sent] = await Promise.all([
    sendEmail({ subject: `Portfolio: ${m.reason} from ${m.name}`, text, replyTo: m.email }),
    alert('contact', messageAlert({ ...m, phone: m.phone ?? '' }, cmsLink('#messages'))),
  ]);
  const telegram = sent.telegram === 'queued' ? 'sent' : sent.telegram;
  await messages.setDelivery(id, { email, telegram });
  // "Delivery failures" alert: the message is safe in the inbox, but the owner should know.
  if (email === 'failed')
    await alert(
      'failure',
      simpleAlert(
        '⚠️',
        'Email copy failed',
        `The email copy of a message from ${m.name} could not be sent. The message is safe in the CMS inbox.`,
        cmsLink('#messages'),
      ),
    );
  return { id, delivered: email === 'sent' || telegram === 'sent' || sent.push === 'sent' };
}
