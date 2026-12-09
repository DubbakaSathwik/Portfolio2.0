/** SEC-INJ-05: CR/LF in visitor-supplied fields must not reach email headers (header injection). */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as contact from '@/app/api/v1/contact/route';
import { resetEnvCache } from '@/server/env';
import { setHumanVerifierForTests } from '@/server/services/human-check';
import { call, ok, stubFetch } from '../tests/support/http';
import { resetDatabase } from '../tests/support/db';

let restore = () => {};
beforeAll(async () => {
  await resetDatabase();
  setHumanVerifierForTests(async () => 'ok');
});
afterEach(() => {
  restore();
  for (const k of ['RESEND_API_KEY', 'MAIL_FROM', 'MAIL_TO']) delete process.env[k];
  resetEnvCache();
});

describe('SEC-INJ-05 email header injection', () => {
  it('a name containing CR/LF and a fake Bcc header cannot add headers or lines to the subject', async () => {
    Object.assign(process.env, {
      RESEND_API_KEY: 're_test_key',
      MAIL_FROM: 'Portfolio <noreply@example.test>',
      MAIL_TO: 'owner@example.test',
    });
    resetEnvCache();
    const s = stubFetch([{ match: /^https:\/\/api\.resend\.com\//, respond: () => ok({ id: 'x' }) }]);
    restore = s.restore;
    const r = await call(contact.POST, {
      method: 'POST',
      headers: { origin: 'http://localhost:3000', 'x-nf-client-connection-ip': '192.0.2.88' },
      body: {
        name: 'Eve\r\nBcc: attacker@example.test\r\nX-Injected: 1',
        email: 'eve@example.test',
        reason: 'Web development',
        message: 'synthetic header injection attempt message',
        humanToken: 't',
      },
    });
    expect(r.status).toBe(201); // control: the message was accepted and the mail call was made
    const mail = s.calls.find((c) => c.url.includes('resend'));
    expect(mail, 'the mail provider was called').toBeTruthy();
    const body = JSON.parse(mail!.body) as { subject: string; reply_to?: string };
    expect(body.subject).not.toMatch(/[\r\n]/);
    expect(body.subject).toContain('Eve');
  });
});
