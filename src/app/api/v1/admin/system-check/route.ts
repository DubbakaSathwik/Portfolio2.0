import { z } from 'zod';
import { adminRoute } from '@/server/http/admin-route';
import { json } from '@/server/http/errors';
import { readJson } from '@/server/http/request';
import { rateLimit } from '@/server/services/guards';
import { CHECK_IDS, runSystemCheck } from '@/server/services/system-check';

export const dynamic = 'force-dynamic';
export const maxDuration = 26;

const schema = z
  .object({
    checks: z
      .array(z.enum(CHECK_IDS as [string, ...string[]]))
      .max(CHECK_IDS.length)
      .optional(),
  })
  .strict();

/** Runs the live system check (all checks, or the listed ones). Never returns secret values. */
export const POST = adminRoute('system.check', {}, async (req, admin) => {
  await rateLimit(req, 'syscheck', admin.uid);
  const body = await readJson(req, schema);
  // the address the owner is on tells which deploy this is (Netlify does not report its context to the code)
  const host = (req.headers.get('x-forwarded-host') ?? new URL(req.url).host).slice(0, 120);
  return json(await runSystemCheck(admin, body.checks, { host }));
});
