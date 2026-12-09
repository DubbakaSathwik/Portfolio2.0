import { z } from 'zod';
import { ALERT_IDS, type AlertEvent } from '@/lib/alerts';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { rateLimit } from '@/server/services/guards';
import { cmsLink } from '@/server/services/alerts';
import {
  messageAlert,
  securityAlert,
  simpleAlert,
  visitAlert,
  type Rich,
} from '@/server/services/alert-templates';
import { sendTelegramHtml } from '@/server/services/notify';
import { sendPush } from '@/server/services/push';

export const dynamic = 'force-dynamic';

const schema = z.object({ event: z.enum(ALERT_IDS), channel: z.enum(['telegram', 'push']) }).strict();

/** A realistic sample of each alert design, so the owner can see exactly what arrives. */
function sample(e: AlertEvent): Rich {
  switch (e) {
    case 'visit':
      return visitAlert(
        {
          visitorId: 'v-sample000000',
          visitNo: 3,
          firstVisit: false,
          label: 'Sample · Recruiter',
          city: 'Hyderabad',
          region: 'Telangana',
          country: 'India',
          ip: '203.0.113.7',
          device: 'Mobile · Chrome 131 · Android 14',
          screen: '412x915',
          lang: 'en-IN',
          page: '/projects/intelli-query',
          referrer: 'linkedin.com',
          kind: 'Real browser, interacted with the page',
        },
        cmsLink('#analytics'),
      );
    case 'contact':
      return messageAlert(
        {
          name: 'Sample Visitor',
          email: 'sample@example.com',
          reason: 'Internship',
          message: 'This is a sample message so you can see how new messages look.',
          source: 'form',
        },
        cmsLink('#messages'),
      );
    case 'security':
      return securityAlert(
        {
          title: 'Blocked CMS access',
          detail: 'sample@example.com tried to open the CMS',
          ip: '198.51.100.23',
          place: 'Sample City, Sample Country',
        },
        cmsLink('#system'),
      );
    case 'resume':
      return simpleAlert(
        '📄',
        'Resume downloaded',
        'Full Stack Developer Intern Resume · from Hyderabad, Telangana, India',
        cmsLink('#analytics'),
      );
    case 'cms':
      return simpleAlert(
        '✅',
        'Published · v42',
        'Projects: 1 added, 2 edited · Hero: text',
        cmsLink('#publish'),
      );
    case 'backup':
      return simpleAlert('🗄', 'Weekly backup saved', 'weekly/2026-12-07.json · 128 KB', cmsLink('#backup'));
    case 'failure':
      return simpleAlert(
        '⚠️',
        'Email copy failed',
        'The email copy of a message could not be sent. The message is safe in the CMS inbox.',
        cmsLink('#messages'),
      );
  }
}

/** Sends one sample to one channel, ignoring the switches (so the design can be checked anytime). */
export const POST = adminRoute('alerts.test', { checkRevoked: true }, async (req, admin) => {
  await rateLimit(req, 'syscheck', admin.uid);
  const { event, channel } = await readJson(req, schema);
  const rich = sample(event);
  rich.push.title = `[Test] ${rich.push.title}`;
  if (channel === 'telegram') {
    const r = await sendTelegramHtml(`🧪 <i>Test of the "${event}" alert</i>\n\n${rich.telegram}`);
    return json({ channel, ...r });
  }
  const r = await sendPush(rich.push);
  return json({ channel, state: r.state, ...(r.reason ? { reason: r.reason } : {}), sent: r.sent });
});
