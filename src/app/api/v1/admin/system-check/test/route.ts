import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { activity } from '@/server/repositories/records';
import { rateLimit } from '@/server/services/guards';
import { sendEmailDetailed, sendTelegramDetailed } from '@/server/services/notify';
import { env } from '@/server/env';

export const dynamic = 'force-dynamic';

const schema = z.object({ channel: z.enum(['email', 'telegram']) }).strict();

/**
 * System check → "Send test …" (owner request): sends a real test notification and reports the
 * provider's own answer. Rate-limited with the system check; never returns key values.
 */
export const POST = adminRoute('system.test-notification', {}, async (req, admin) => {
  await rateLimit(req, 'syscheck', admin.uid);
  const { channel } = await readJson(req, schema);
  const when = new Date().toUTCString();
  const r =
    channel === 'email'
      ? await sendEmailDetailed({
          subject: 'Portfolio: test email from System check',
          text: `This is a test from your Portfolio CMS (System check), sent ${when}.\n\nIf you can read this, contact-form emails will reach you.`,
        })
      : await sendTelegramDetailed(
          `✅ Test from your Portfolio CMS (System check), sent ${when}. Telegram alerts work.`,
        );
  await activity.record(admin, 'system.test-notification', `${channel}: ${r.state}`);
  return json({ channel, ...r, ...(channel === 'email' && r.state === 'sent' ? { to: env().MAIL_TO } : {}) });
});
