/**
 * SEC-XSS-01/02: visitor-controlled text (contact form fields, user agent) that reaches the
 * owner's CMS must render as TEXT. A stored script would run with the owner's admin session.
 */
import { expect, test } from '@playwright/test';
import { resetRateLimits, signIn } from '../../tests/e2e/helpers';

const PAYLOAD_IMG = '<img src=x onerror="window.__xss=1">';
const PAYLOAD_SCRIPT = '<script>window.__xss=1</script>';

test.beforeAll(resetRateLimits);

test('SEC-XSS-01 hostile contact-form text is shown as text in the CMS inbox and never executes', async ({
  page,
  request,
}) => {
  const tag = `xss${Date.now().toString(36)}`;
  const send = await request.post('/api/v1/contact', {
    headers: { origin: 'http://localhost:3100' },
    data: {
      name: `${tag} ${PAYLOAD_IMG}`,
      email: 'xss@example.test',
      reason: 'Web development',
      phone: '',
      message: `${PAYLOAD_SCRIPT} ${PAYLOAD_IMG} <svg onload="window.__xss=1"> synthetic`,
      source: 'form',
    },
  });
  expect([201, 202]).toContain(send.status()); // control: the hostile message was accepted and stored

  await page.addInitScript(() => {
    (window as unknown as { __xssBefore: unknown }).__xssBefore = undefined;
  });
  await signIn(page, 'sec-owner@example.com');
  await page.goto('/cms#messages');
  await expect(page.getByText(tag).first()).toBeVisible();
  await page.getByText(tag).first().click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  // the markup is visible as literal text, and no element was created from it
  await expect(page.getByText('onerror=', { exact: false }).first()).toBeVisible();
  expect(await page.locator('img[src="x"], svg[onload]').count()).toBe(0);
});

test('SEC-XSS-02 a hostile User-Agent shown in Analytics never executes in the CMS', async ({ browser }) => {
  const evilUa = `Mozilla/5.0 (X11; Linux x86_64) ${PAYLOAD_IMG} Chrome/131.0.0.0 Safari/537.36`;
  const ctx = await browser.newContext({ userAgent: evilUa, baseURL: 'http://localhost:3100' });
  const visitor = await ctx.newPage();
  await visitor.goto('/');
  await visitor.waitForTimeout(1200);
  const vid = await visitor.evaluate(() => localStorage.getItem('ds-vid'));
  await ctx.close();
  expect(vid).toMatch(/^v-/);

  const admin = await browser.newPage({ baseURL: 'http://localhost:3100' });
  await signIn(admin, 'sec-owner@example.com');
  await admin.goto(`/cms#analytics/${vid}`);
  await expect(admin.getByText(vid!)).toBeVisible();
  // control: the hostile user agent really is displayed (as literal text), so the test exercised the sink
  await expect(admin.getByText('onerror=', { exact: false }).first()).toBeVisible();
  expect(await admin.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(await admin.locator('img[src="x"]').count()).toBe(0);
});
