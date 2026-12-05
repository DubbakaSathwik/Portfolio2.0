import { json, route } from '@/server/http/errors';
import { assertSameOrigin, readJson } from '@/server/http/request';
import { contactSchema, submitContact } from '@/server/services/contact';
import { rateLimit, verifyTurnstile } from '@/server/services/guards';

export const dynamic = 'force-dynamic';

/** REQ-014: validate → rate limit → Turnstile → store → email + Telegram → honest result. */
export const POST = route('contact', async (req) => {
  assertSameOrigin(req);
  const body = await readJson(req, contactSchema);
  await rateLimit(req, 'contact');
  if (body.website) return json({ ok: true, delivered: false }, { status: 202 }); // silently drop bots
  await verifyTurnstile(req, body.turnstileToken);
  const r = await submitContact(body);
  return json({ ok: true, id: r.id, delivered: r.delivered }, { status: 201 });
});
