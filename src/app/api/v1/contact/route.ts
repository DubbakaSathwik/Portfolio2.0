import { json, route } from '@/server/http/errors';
import { assertSameOrigin, readJson } from '@/server/http/request';
import { contactSchema, submitContact } from '@/server/services/contact';
import { rateLimit } from '@/server/services/guards';
import { assertOpen } from '@/server/services/maintenance';
import { verifyHuman } from '@/server/services/human-check';

export const dynamic = 'force-dynamic';

/** REQ-014: validate → rate limit → human check (App Check) → store → email + Telegram → honest result. */
export const POST = route('contact', async (req) => {
  assertSameOrigin(req);
  await assertOpen();
  const body = await readJson(req, contactSchema);
  await rateLimit(req, 'contact');
  if (body.website) return json({ ok: true, delivered: false }, { status: 202 }); // silently drop bots
  await verifyHuman(req, body.humanToken);
  const r = await submitContact(body);
  return json({ ok: true, id: r.id, delivered: r.delivered }, { status: 201 });
});
