import 'server-only';
import { MIGRATIONS } from '../migrations';
import { siteContentSchema, type SiteContent } from '@/lib/content/schema';
import { upgradeContent } from '@/lib/content/upgrade';
import { fetchFailure } from '../http/fetch-error';
import { PROVIDER_LABEL, provider, type ProviderId } from './llm';
import { usage } from '../repositories/usage';
import { detailEntries } from '@/lib/seo';
import type { AdminContext } from '../auth/admin';
import { adminAuth, firebaseApp } from '../auth/admin';
import { env } from '../env';
import * as contentRepo from '../repositories/content';
import { appliedMigrations, failedDeliveries, mediaKeys, pingMs } from '../repositories/health';
import { messages, rateLimits } from '../repositories/records';
import { alertSettings, pushDevices, reminderState } from '../repositories/alerts';
import { adminSessions } from '../repositories/adminsessions';
import { maintenanceRepo } from '../repositories/maintenance';
import { otpMode } from './admin-otp';
import { serverErrors } from '../repositories/errors';
import { listServerBackups } from './backup';
import { objectStore } from './storage';
import { describeError, envProblems, explainRefusal, secretValues, whyRefused } from './check-errors';

/**
 * "System check" (owner request 2026-12-05): actively tests every key and service the site
 * depends on and explains how to fix each problem. Every check runs in isolation with a
 * timeout; secret VALUES are never returned, only whether they work.
 */
export type CheckStatus = 'ok' | 'warn' | 'fail' | 'skip';
export type CheckResult = {
  id: string;
  group: 'Core' | 'Sign-in' | 'Storage' | 'Contact & alerts' | 'AI' | 'Content & SEO' | 'Operations';
  label: string;
  status: CheckStatus;
  detail: string;
  /** Plain steps to fix it, including where the key comes from. Empty when ok. */
  fix: string[];
  link?: { label: string; href: string };
  ms: number;
};

type Check = Omit<CheckResult, 'ms' | 'status' | 'detail' | 'fix'> & {
  run: (ctx: Ctx) => Promise<Pick<CheckResult, 'status' | 'detail'> & { fix?: string[] }>;
};
type Ctx = {
  admin: AdminContext;
  host: string;
  content: { draft: SiteContent | null; published: SiteContent | null };
};

const T = (ms: number) => AbortSignal.timeout(ms);
const NETLIFY_ENV = 'Netlify → Site configuration → Environment variables';
const ok = (detail: string) => ({ status: 'ok' as const, detail });
const warn = (detail: string, fix: string[] = []) => ({ status: 'warn' as const, detail, fix });
const fail = (detail: string, fix: string[] = []) => ({ status: 'fail' as const, detail, fix });
const skip = (detail: string, fix: string[] = []) => ({ status: 'skip' as const, detail, fix });

/**
 * Google's newer AI Studio keys start with "AQ." (older ones with "AIza") and reports differ on which
 * header each style accepts on the OpenAI-compatible endpoint. This asks the key check both ways and
 * says what each answered, so the owner (and the code) can see which one works. Never throws.
 */
async function authProbe(url: string, key: string): Promise<string> {
  const styles: Array<[string, Record<string, string>]> = [
    ['Authorization: Bearer', { authorization: `Bearer ${key}` }],
    ['x-goog-api-key', { 'x-goog-api-key': key }],
  ];
  const out = await Promise.all(
    styles.map(async ([label, headers]) => {
      const t0 = Date.now();
      try {
        const r = await fetch(`${url}/models`, { headers, signal: T(5000) });
        const why = r.ok ? '' : await whyRefused(r);
        return `${label} → HTTP ${r.status} in ${Date.now() - t0} ms${why ? ` (${why})` : ''}`;
      } catch (e) {
        return `${label} → ${describeError(e)}`;
      }
    }),
  );
  return out.join('; ');
}

/**
 * One AI provider: the key is accepted (model list) and a tiny real request is timed — the
 * same path the CMS and the website AI use.
 */
function aiCheck(
  id: ProviderId,
  label: string,
  keyVar: 'NVIDIA_API_KEY' | 'GROQ_API_KEY' | 'GEMINI_API_KEY',
  modelVar: 'NVIDIA_MODEL' | 'GROQ_MODEL' | 'GEMINI_MODEL',
  link: { label: string; href: string },
): Check {
  return {
    id,
    group: 'AI',
    label,
    link,
    async run() {
      const p = provider(id, id === 'nvidia' ? 'site-answer' : 'cms');
      if (!p)
        return skip(`Not set up (${keyVar} is empty).`, [
          `${link.label}: create a key.`,
          `Set ${keyVar} in .env.local and in ${NETLIFY_ENV}.`,
        ]);
      const name = PROVIDER_LABEL[id];
      // Gemini only: start asking the key check both ways now, in parallel, so it costs no extra time
      const probe = id === 'gemini' ? authProbe(p.url, p.key) : null;
      const auth = async () => (probe ? ` Header styles tried on the key check: ${await probe}.` : '');
      let r: Response;
      const tModels = Date.now();
      try {
        r = await fetch(`${p.url}/models`, {
          headers: { authorization: `Bearer ${p.key}` },
          signal: T(5000),
        });
      } catch (err) {
        return fail(fetchFailure(err, name, 5).message + (await auth()), [
          'Check the internet connection of the computer or server running the site.',
          'A VPN, proxy, firewall or antivirus can block the AI service: allow it or turn it off and re-check.',
        ]);
      }
      const keyCheckMs = Date.now() - tModels;
      // Google answers a wrong key with 400 ("API key not valid"), others with 401/403
      if (r.status === 400 || r.status === 401 || r.status === 403) {
        const x = explainRefusal({
          name,
          status: r.status,
          why: await whyRefused(r),
          keyVar,
          modelVar,
          keyLink: link.label,
        });
        return fail(x.summary + (await auth()), x.fix);
      }
      const t0 = Date.now();
      try {
        const g = await fetch(`${p.url}/chat/completions`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
          body: JSON.stringify({
            model: p.model,
            messages: [{ role: 'user', content: 'Reply with the single word OK.' }],
            max_tokens: 64,
          }),
          // both AI calls together must stay under the 20 s cap of one check, or the cap hides the cause
          signal: T(14_000),
        });
        await usage.bump('ai');
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        if (g.status === 404) {
          const why = await whyRefused(g);
          const x = explainRefusal({ name, status: 404, why, keyVar, modelVar, keyLink: link.label });
          return fail(
            `The model "${p.model}" does not exist (renamed or retired)${why ? `: ${why}` : '.'}`,
            x.fix,
          );
        }
        if (g.status === 429) {
          const why = await whyRefused(g);
          return warn(`The key works, but the ${name} quota is used up for now${why ? `: ${why}` : '.'}`, [
            'Wait and re-check, or raise the quota / enable billing with the provider.',
          ]);
        }
        if (!g.ok) {
          const x = explainRefusal({
            name,
            status: g.status,
            why: await whyRefused(g),
            keyVar,
            modelVar,
            keyLink: link.label,
          });
          return fail(x.summary + (await auth()), x.fix);
        }
        if (Date.now() - t0 > 8_000)
          return warn(`Works, but slowly: ${p.model} answered in ${secs} s.`, [
            'Requests over about 25 s fail (Netlify stops functions at about 26 s).',
            `Try a faster model in ${modelVar}.`,
          ]);
        return ok(`Key works · ${p.model} answered a test request in ${secs} s`);
      } catch (err) {
        const keyCheck = ` The key check (list models) answered HTTP ${r.status} in ${keyCheckMs} ms${r.ok ? ', so the connection and the key work and only the test request hangs' : ''}.`;
        return fail(fetchFailure(err, name, 14).message + keyCheck + (await auth()), [
          `If it timed out: ${name} accepted the connection but did not answer in 14 s. That usually means this server's region is slow or blocked for ${name} (try a different Netlify function region), or the model is slow (set ${modelVar} to a faster one). If the key check above says HTTP 200, the key and the connection are fine: set ${modelVar} to a faster, non-"thinking" model.`,
          'If the connection failed: check the internet connection, VPN, proxy, firewall or antivirus.',
        ]);
      }
    },
  };
}

const CHECKS: Check[] = [
  /* ---------------- Core ---------------- */
  {
    id: 'env',
    group: 'Core',
    label: 'Server configuration',
    async run() {
      const e = env();
      const site = new URL(e.SITE_URL).origin;
      if (e.APP_ENV !== 'production')
        return warn(`Running in ${e.APP_ENV} mode (storage: ${e.STORAGE_DRIVER}).`, [
          `Set APP_ENV=production in ${NETLIFY_ENV} for the live site.`,
        ]);
      return ok(`Production mode · site ${site}`);
    },
  },
  {
    id: 'runtime',
    group: 'Core',
    label: 'Which deploy am I looking at?',
    async run({ host }) {
      const e = process.env;
      const onNetlify =
        e.NETLIFY === 'true' || Boolean(e.AWS_LAMBDA_FUNCTION_NAME) || Boolean(e.NETLIFY_BLOBS_CONTEXT);
      // Netlify does not pass its deploy context to the running code, so the address is the clue:
      // previews live at deploy-preview-N--site.netlify.app, branch deploys at branch--site.netlify.app
      const kind = /^deploy-preview-\d+--/.test(host)
        ? 'deploy-preview'
        : /^[^.]+--[^.]+\.netlify\.app$/.test(host)
          ? 'branch-deploy'
          : e.CONTEXT || (onNetlify ? 'production or a custom domain' : 'local');
      const bits = [
        `address: ${host || 'unknown'}`,
        `kind: ${kind}`,
        `Node ${process.version}`,
        onNetlify ? 'running on Netlify' : 'not on Netlify (local or another host)',
        ...(e.AWS_REGION ? [`function region ${e.AWS_REGION}`] : []),
        ...(e.COMMIT_REF ? [`commit ${e.COMMIT_REF.slice(0, 7)}`] : []),
        ...(e.DEPLOY_ID ? [`deploy ${e.DEPLOY_ID.slice(0, 10)}`] : []),
      ];
      if (/deploy-preview|branch-deploy/.test(kind))
        return warn(`${bits.join(' · ')}. This is a preview, not the live site.`, [
          `A preview uses the "Deploy Previews" / "Branch deploys" values of each variable in ${NETLIFY_ENV}, which can differ from Production.`,
          'Netlify applies variable changes only to deploys built AFTER the change: trigger a new deploy to pick them up.',
          'A preview does not run database migrations: a "migration not applied" problem on a preview clears when production deploys.',
        ]);
      return ok(
        `${bits.join(' · ')}. Variable changes in Netlify reach this deploy only after a new deploy.`,
      );
    },
  },
  {
    id: 'env-hygiene',
    group: 'Core',
    label: 'Environment values (quotes, spaces, shape)',
    async run() {
      const found = envProblems(process.env);
      if (!found.length)
        return ok('No quotes, stray spaces, placeholders or wrong shapes found in the values that are set.');
      const hard = found.filter((f) =>
        /quotes|space or line break|line break|placeholder|empty|not valid JSON|misses/.test(f.issue),
      );
      const list = found
        .slice(0, 8)
        .map((f) => `${f.name} ${f.issue}`)
        .join('; ');
      const more = found.length > 8 ? ` (+${found.length - 8} more)` : '';
      const fix = [...new Set(found.map((f) => `${f.name}: ${f.fix}`))].slice(0, 8);
      return hard.length
        ? fail(`${list}${more}`, [...fix, 'Values are never shown here, only what is wrong with them.'])
        : warn(`${list}${more}`, fix);
    },
  },
  {
    id: 'modules',
    group: 'Core',
    label: 'Server modules load on this host',
    async run() {
      const tries: Array<[string, () => Promise<unknown>]> = [
        ['firebase-admin/app', () => import('firebase-admin/app')],
        ['firebase-admin/auth', () => import('firebase-admin/auth')],
        ['firebase-admin/app-check', () => import('firebase-admin/app-check')],
        ['firebase-admin/messaging', () => import('firebase-admin/messaging')],
      ];
      const bad: string[] = [];
      for (const [name, load] of tries) {
        try {
          await load();
        } catch (e) {
          bad.push(`${name}: ${describeError(e)}`);
        }
      }
      if (bad.length)
        return fail(`${bad.length} module(s) cannot load here. ${bad.join(' | ')}`, [
          'A dependency of Firebase Admin cannot be loaded by this host (for example an ES-module-only package: see DECISIONS.md, 2026-12-10).',
          'Every route that uses Firebase Admin fails until this is fixed.',
        ]);
      return ok(`All ${tries.length} Firebase Admin entry points load`);
    },
  },
  {
    id: 'db-write',
    group: 'Core',
    label: 'Database accepts writes',
    async run() {
      try {
        const t0 = Date.now();
        const r = await rateLimits.consume('syscheck-probe', 1_000_000, 60);
        if (!r.ok) return warn('The write test hit its own limit; re-check in a minute.');
        return ok(`A test write succeeded in ${Date.now() - t0} ms`);
      } catch (e) {
        const why = describeError(e);
        return fail(`The database refused a test write: ${why}`, [
          /not authorized|Unauthorized|requires authentication/i.test(why)
            ? 'The database user can read but not write: Atlas → Database Access → give it readWrite on this database.'
            : /quota|storage|space|over the limit/i.test(why)
              ? 'The cluster is full (free clusters hold 512 MB): delete old data or upgrade the cluster.'
              : 'Check the cluster is not paused and not read-only (Atlas → Database).',
        ]);
      }
    },
  },
  {
    id: 'domain',
    group: 'Core',
    label: 'Site address',
    async run({ content }) {
      const site = new URL(env().SITE_URL).origin;
      const seo = content.published?.seo.domain.replace(/\/+$/, '');
      if (!seo) return skip('No published content yet.');
      if (seo !== site)
        return warn(
          `SITE_URL is ${site} but SEO & discovery uses ${seo}. Links in the sitemap use the SEO domain.`,
          [`Make them match: CMS → SEO & discovery → Domain, or SITE_URL in ${NETLIFY_ENV}.`],
        );
      return ok(`Both use ${site}`);
    },
  },
  {
    id: 'database',
    group: 'Core',
    label: 'Database (MongoDB Atlas)',
    link: { label: 'MongoDB Atlas', href: 'https://cloud.mongodb.com/' },
    async run() {
      let ms: number;
      try {
        ms = await pingMs();
      } catch (e) {
        const why = describeError(e);
        const hint = /auth|credential|password|not authorized|Unauthorized/i.test(why)
          ? 'The user name or password in MONGODB_URI is wrong, or the user has no rights: Atlas → Database Access.'
          : /ENOTFOUND|querySrv|EAI_AGAIN/i.test(why)
            ? 'The cluster address in MONGODB_URI cannot be found: copy the connection string again from Atlas → Connect.'
            : 'Atlas → Network Access → allow 0.0.0.0/0 (Netlify has no fixed IPs); a paused free cluster needs Resume.';
        return fail(`The database did not answer: ${why}`, [
          hint,
          `Check MONGODB_URI and MONGODB_DB in ${NETLIFY_ENV} (user with readWrite on that database).`,
        ]);
      }
      const applied = await appliedMigrations();
      const missing = MIGRATIONS.map((m) => m.id).filter((id) => !applied.includes(id));
      if (missing.length)
        return fail(
          `Reachable (${ms} ms) but ${missing.length} migration(s) not applied: ${missing.join(', ')}.`,
          ['On your computer, with the production MONGODB_URI: npm run migrate'],
        );
      return ms > 800
        ? warn(`Reachable but slow (${ms} ms).`, [
            'A free cluster far from the Netlify region is slower; consider an Atlas region close to the site.',
          ])
        : ok(`Reachable in ${ms} ms · all ${applied.length} migrations applied`);
    },
  },
  /* ---------------- Sign-in ---------------- */
  {
    id: 'firebase-admin',
    group: 'Sign-in',
    label: 'Firebase service account',
    link: {
      label: 'Firebase console → Service accounts',
      href: 'https://console.firebase.google.com/project/_/settings/serviceaccounts/adminsdk',
    },
    async run() {
      try {
        const r = await adminAuth().listUsers(1000);
        const admins = r.users.filter((u) => u.customClaims?.admin === true);
        if (!admins.length)
          return warn('Credentials work, but no account has the admin role.', [
            'Sign in to /cms once, then run on your computer: npm run admin:grant -- <your-gmail>',
          ]);
        return ok(`Credentials work · ${admins.length} admin account${admins.length > 1 ? 's' : ''}`);
      } catch (e) {
        return fail(`The server cannot use Firebase: ${describeError(e)}`, [
          'Firebase console → Project settings → Service accounts → Generate new private key.',
          `Paste the JSON (or its base64) as FIREBASE_SERVICE_ACCOUNT in ${NETLIFY_ENV}, and FIREBASE_PROJECT_ID.`,
        ]);
      }
    },
  },
  {
    id: 'firebase-web',
    group: 'Sign-in',
    label: 'Firebase web config (Google sign-in)',
    async run() {
      const need = [
        'NEXT_PUBLIC_FIREBASE_API_KEY',
        'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
        'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
        'NEXT_PUBLIC_FIREBASE_APP_ID',
      ];
      const missing = need.filter((k) => !process.env[k]);
      if (env().NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST)
        return warn('Signing in through the local Auth emulator (development only).', [
          'For the live site, remove NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST and set the four NEXT_PUBLIC_FIREBASE_* web config values.',
        ]);
      if (missing.length)
        return fail(`Missing: ${missing.join(', ')}.`, [
          'Firebase console → Project settings → Your apps → Web app → config values.',
          `Add them in ${NETLIFY_ENV}, then redeploy (they are built into the page).`,
        ]);
      return ok(
        'All four values are set. Also add your domain under Authentication → Settings → Authorized domains.',
      );
    },
  },
  {
    id: 'admin-otp',
    group: 'Sign-in',
    label: 'Telegram sign-in codes',
    async run() {
      const e = env();
      if (e.ADMIN_OTP === 'off')
        return warn('Switched off with ADMIN_OTP=off: Google sign-in alone opens the CMS.', [
          `Remove ADMIN_OTP (or set it to "on") in ${NETLIFY_ENV}, then redeploy, to ask for a Telegram code at every sign-in.`,
        ]);
      if (e.FIREBASE_AUTH_EMULATOR_HOST && e.ADMIN_OTP !== 'on')
        return skip('Not asked in development (Auth emulator).');
      const mode = otpMode();
      if (mode === 'unavailable')
        return fail('ADMIN_OTP=on but Telegram is not set up, so nobody can sign in.', [
          `Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in ${NETLIFY_ENV} (see the Telegram check), or set ADMIN_OTP=off to switch codes off.`,
        ]);
      if (mode === 'off')
        return warn('Not active: Telegram is not set up, so Google sign-in alone opens the CMS.', [
          `Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in ${NETLIFY_ENV} (see the Telegram check): every sign-in then asks for a code.`,
        ]);
      const n = await adminSessions.count().catch(() => 0);
      return ok(
        `On: every CMS sign-in needs a code sent to your Telegram · ${n} signed-in browser${n === 1 ? '' : 's'}. If Telegram is ever unreachable, set ADMIN_OTP=off in ${NETLIFY_ENV} to get in.`,
      );
    },
  },
  {
    id: 'maintenance',
    group: 'Core',
    label: 'Website lock-out (maintenance page)',
    async run() {
      const m = await maintenanceRepo.get();
      if (!m.on) return ok('The website is open to visitors.');
      return warn(
        `The public website is showing the maintenance page${m.since ? ` since ${m.since.slice(0, 16).replace('T', ' ')} UTC` : ''}.`,
        ['CMS → Settings → Website lock-out → "Bring the website back" when you are done.'],
      );
    },
  },
  /* ---------------- Storage ---------------- */
  {
    id: 'blobs',
    group: 'Storage',
    label: 'File storage (Netlify Blobs)',
    async run() {
      const key = `health/probe-${Date.now()}.txt`;
      const data = new TextEncoder().encode('ok');
      let back: Awaited<ReturnType<Awaited<ReturnType<typeof objectStore>>['get']>>;
      try {
        const s = await objectStore('media');
        await s.put(key, data, { contentType: 'text/plain' });
        back = await s.get(key);
        await s.delete(key);
      } catch (e) {
        return fail(`File storage failed: ${describeError(e)}`, [
          'Netlify → check that Blobs is available for the site (it works only on Netlify, not on other hosts), then redeploy.',
          `Make sure STORAGE_DRIVER=blobs in ${NETLIFY_ENV}.`,
        ]);
      }
      if (!back || new TextDecoder().decode(back.data) !== 'ok')
        return fail('A test file could not be read back.', [
          'Check that Blobs is enabled for the site in Netlify; redeploy.',
        ]);
      return ok(`Write, read and delete work (${env().STORAGE_DRIVER} driver)`);
    },
  },
  {
    id: 'backups',
    group: 'Storage',
    label: 'Weekly backup',
    async run({ admin }) {
      const list = await listServerBackups(admin);
      const last = list.at(-1);
      if (!last)
        return warn('No server backup yet.', [
          'CMS → Backup & import → Back up now, and set CRON_SECRET so the weekly job can run.',
        ]);
      const age = Math.floor((Date.now() - Date.parse(last.slice(7, 17))) / 864e5);
      if (age > 8)
        return warn(`Last backup is ${age} days old (${last}).`, [
          `Check CRON_SECRET in ${NETLIFY_ENV} and the weekly-backup function log in Netlify.`,
        ]);
      return ok(
        `Last backup ${age === 0 ? 'today' : `${age} day${age > 1 ? 's' : ''} ago`} · ${list.length} kept`,
      );
    },
  },
  {
    id: 'server-errors',
    group: 'Operations',
    label: 'Recent server errors',
    async run({ admin }) {
      const r = await serverErrors.since(admin, new Date(Date.now() - 24 * 3600 * 1000));
      if (!r.kinds) return ok('No server errors were recorded in the last 24 hours.');
      return warn(
        `${r.kinds} kind${r.kinds > 1 ? 's' : ''} of server error in the last 24 hours. Latest: ${r.latest?.route ?? '?'}: ${r.latest?.error ?? ''}`,
        [
          'Open Diagnostics below for the full list and how often each happened.',
          'Press Clear there once the cause is fixed, so a new one stands out.',
        ],
      );
    },
  },
  {
    id: 'cron',
    group: 'Operations',
    label: 'Scheduled job secret',
    async run() {
      const s = process.env.CRON_SECRET ?? '';
      if (s.length < 32)
        return fail(
          s
            ? 'CRON_SECRET is shorter than 32 characters.'
            : 'CRON_SECRET is not set, so the weekly backup cannot run.',
          [
            `Generate a value (node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))") and add it as CRON_SECRET in ${NETLIFY_ENV}.`,
          ],
        );
      return ok('Set (32+ characters)');
    },
  },
  /* ---------------- Contact & alerts ---------------- */
  {
    id: 'human-check',
    group: 'Contact & alerts',
    label: 'Spam check (Firebase App Check · reCAPTCHA)',
    link: { label: 'Firebase → App Check', href: 'https://console.firebase.google.com/project/_/appcheck' },
    async run() {
      const e = env();
      const enterprise = e.NEXT_PUBLIC_RECAPTCHA_PROVIDER !== 'v3';
      const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;
      const steps = enterprise
        ? [
            'Google Cloud console (project of your Firebase app) → Security → Fraud Defense / reCAPTCHA → Create key: platform Website, domains: your site, your Netlify domain and localhost → copy the key ID (site key).',
            'Firebase console → App Check → Apps → your web app → "Fraud Defense (formerly reCAPTCHA Enterprise)" → paste the SITE key → Save.',
            `Set NEXT_PUBLIC_RECAPTCHA_SITE_KEY (the same site key) in ${NETLIFY_ENV}, then redeploy.`,
          ]
        : [
            'google.com/recaptcha/admin → create a reCAPTCHA v3 key for your domains (add localhost for testing) → copy the site key and secret key.',
            'Firebase console → App Check → Apps → your web app → reCAPTCHA → paste the SECRET key → Save.',
            `Set NEXT_PUBLIC_RECAPTCHA_SITE_KEY (the SITE key) and NEXT_PUBLIC_RECAPTCHA_PROVIDER=v3 in ${NETLIFY_ENV}, then redeploy.`,
          ];
      const kind = enterprise ? 'Fraud Defense (reCAPTCHA Enterprise)' : 'reCAPTCHA v3';
      if (!e.NEXT_PUBLIC_RECAPTCHA_SITE_KEY)
        return fail('NEXT_PUBLIC_RECAPTCHA_SITE_KEY is not set: the contact form has no spam check.', steps);
      if (!appId)
        return fail(
          'NEXT_PUBLIC_FIREBASE_APP_ID is not set, so App Check cannot identify the web app.',
          steps,
        );
      // With the Auth emulator the Admin SDK has no real service account (it would fall back to a
      // machine default credential), so the registration cannot be read.
      const cred = e.FIREBASE_AUTH_EMULATOR_HOST ? undefined : firebaseApp().options.credential;
      if (!cred)
        return warn(
          `Site key set (${kind}). App Check registration cannot be checked with the Auth emulator.`,
          ['Run this check with the real Firebase service account.'],
        );
      const { access_token } = await cred.getAccessToken();
      const project = appId.split(':')[1] ?? e.FIREBASE_PROJECT_ID; // the project NUMBER is part of the app id
      const r = await fetch(
        `https://firebaseappcheck.googleapis.com/v1/projects/${encodeURIComponent(project)}/apps/${encodeURIComponent(appId)}/${enterprise ? 'recaptchaEnterpriseConfig' : 'recaptchaV3Config'}`,
        { headers: { authorization: `Bearer ${access_token}` }, signal: T(8000) },
      );
      if (r.status === 404)
        return fail(`App Check has no ${kind} provider registered for this web app.`, steps.slice(1));
      if (r.status === 401 || r.status === 403)
        return warn('Site key set, but the service account may not read App Check settings.', [
          'In Google Cloud IAM, give the Firebase service account the "Firebase App Check Admin" role, or check App Check in the Firebase console yourself.',
        ]);
      if (!r.ok) return warn(`App Check answered ${r.status}.`, ['Try again later.']);
      const j = (await r.json()) as { siteSecretSet?: boolean; siteKey?: string };
      if (enterprise && j.siteKey !== e.NEXT_PUBLIC_RECAPTCHA_SITE_KEY)
        return fail(
          j.siteKey
            ? 'App Check is registered with a different site key than NEXT_PUBLIC_RECAPTCHA_SITE_KEY.'
            : 'App Check has no Fraud Defense site key saved for this web app.',
          ['Make the site key in Firebase → App Check and NEXT_PUBLIC_RECAPTCHA_SITE_KEY the same.'],
        );
      if (!enterprise && !j.siteSecretSet)
        return fail('App Check is registered, but the reCAPTCHA secret key is missing.', steps.slice(1, 2));
      if (e.NEXT_PUBLIC_APPCHECK_DEBUG)
        return warn('Working, with App Check debug mode on (development only).', [
          'Remove NEXT_PUBLIC_APPCHECK_DEBUG before deploying; production refuses it.',
        ]);
      return ok(
        `Site key set · ${kind} registered in App Check · tokens verified and consumed on each message`,
      );
    },
  },
  {
    id: 'email',
    group: 'Contact & alerts',
    label: 'Email delivery (Resend)',
    link: { label: 'Resend → API keys / Domains', href: 'https://resend.com/domains' },
    async run() {
      const e = env();
      if (!e.RESEND_API_KEY || !e.MAIL_FROM || !e.MAIL_TO)
        return skip('Not configured: contact messages are saved and sent to Telegram only.', [
          'resend.com → API Keys → create key; Domains → add dubbakasathwik.in and add its DNS records.',
          `Set RESEND_API_KEY, MAIL_FROM (e.g. Portfolio <hello@dubbakasathwik.in>) and MAIL_TO in ${NETLIFY_ENV}.`,
        ]);
      const r = await fetch('https://api.resend.com/domains', {
        headers: { authorization: `Bearer ${e.RESEND_API_KEY}` },
        signal: T(8000),
      });
      if (r.status === 401 || r.status === 403) {
        // A "Sending access" key may send email but not list domains: that is a valid setup.
        const body = (await r.json().catch(() => ({}))) as { name?: string };
        if (body.name === 'restricted_api_key')
          return ok(
            'Sending-only key accepted. Its access cannot list domains, so check yourself that the MAIL_FROM domain shows "Verified" in Resend → Domains.',
          );
        return fail('Resend rejected the API key.', [
          'Copy the key again from Resend → API Keys (no quotes or spaces), or create a new one, and update RESEND_API_KEY.',
          'Either "Sending access" or "Full access" works; Full access also lets this check confirm the domain is verified.',
        ]);
      }
      if (!r.ok) {
        const why = await whyRefused(r);
        return warn(`Resend answered ${r.status}${why ? `: ${why}` : '.'}`, [
          'Try again later; check status.resend.com.',
        ]);
      }
      const j = (await r.json()) as { data?: Array<{ name: string; status: string }> };
      const fromDomain = e.MAIL_FROM.match(/@([^>\s]+)/)?.[1]?.toLowerCase();
      const d = j.data?.find((x) => x.name.toLowerCase() === fromDomain);
      if (!d)
        return fail(`The sending domain ${fromDomain ?? '(none)'} is not added in Resend.`, [
          'Resend → Domains → Add domain, then add the DNS records it shows.',
        ]);
      if (d.status !== 'verified')
        return warn(`Domain ${d.name} is "${d.status}" in Resend.`, [
          'Add or fix the DNS records shown in Resend → Domains, then press Verify.',
        ]);
      return ok(`Key works · ${d.name} verified`);
    },
  },
  {
    id: 'telegram',
    group: 'Contact & alerts',
    label: 'Telegram alerts',
    link: { label: 'BotFather', href: 'https://t.me/BotFather' },
    async run() {
      const e = env();
      if (!e.TELEGRAM_BOT_TOKEN || !e.TELEGRAM_CHAT_ID)
        return skip('Not configured: no Telegram alerts.', [
          'Telegram → @BotFather → /newbot → copy the token.',
          'Send any message to your bot, then open https://api.telegram.org/bot<token>/getUpdates to find your chat id.',
          `Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in ${NETLIFY_ENV}.`,
        ]);
      const me = await fetch(`https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/getMe`, {
        signal: T(6000),
      });
      if (!me.ok)
        return fail(
          `Telegram rejected the bot token (${me.status}): ${(await whyRefused(me)) || 'no reason given'}`,
          ['Check the token with @BotFather (/token) and update TELEGRAM_BOT_TOKEN.'],
        );
      const bot = ((await me.json()) as { result?: { username?: string } }).result?.username ?? 'bot';
      const chat = await fetch(
        `https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/getChat?chat_id=${encodeURIComponent(e.TELEGRAM_CHAT_ID)}`,
        { signal: T(6000) },
      );
      if (!chat.ok)
        return fail(
          `Token works (@${bot}) but the chat id is wrong or you never messaged the bot (${chat.status}): ${(await whyRefused(chat)) || 'no reason given'}`,
          [`Open Telegram, send /start to @${bot}, then re-check TELEGRAM_CHAT_ID.`],
        );
      return ok(`@${bot} can message your chat`);
    },
  },
  {
    id: 'phone-push',
    group: 'Contact & alerts',
    label: 'Phone notifications (installed CMS)',
    link: { label: 'Firebase console', href: 'https://console.firebase.google.com/' },
    async run() {
      const e = env();
      const missing = [
        !e.NEXT_PUBLIC_FIREBASE_VAPID_KEY && 'NEXT_PUBLIC_FIREBASE_VAPID_KEY',
        !e.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID && 'NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID',
      ].filter(Boolean);
      if (missing.length)
        return warn(
          `Phone notifications cannot be turned on: ${missing.join(' and ')} ${missing.length > 1 ? 'are' : 'is'} not set.`,
          [
            'Firebase console → Project settings → Cloud Messaging → Web Push certificates → Generate key pair; copy the key into NEXT_PUBLIC_FIREBASE_VAPID_KEY.',
            'Firebase console → Project settings → General (or Cloud Messaging): copy the Sender ID into NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID.',
            `Add both in ${NETLIFY_ENV}, then redeploy: they are built into the page, so a new deploy is needed.`,
            'Then open the CMS on your phone (installed to the Home Screen) → Alerts → Enable on this device.',
          ],
        );
      const [{ count, lastOkAt }, s] = await Promise.all([pushDevices.summary(), alertSettings.get()]);
      if (!count)
        return warn('The keys are set, but no phone is registered yet.', [
          'Open the CMS on your phone → Alerts → Install the CMS (Add to Home Screen), open it from the Home Screen, then Enable on this device.',
          'On iPhone this works only after the CMS is added to the Home Screen (iOS 16.4 or newer).',
          'Registering again is needed on each address: a phone registered on the netlify.app address does not receive pushes for the new domain.',
        ]);
      if (!s.push)
        return warn(
          `${count} phone${count === 1 ? '' : 's'} registered, but phone notifications are switched off.`,
          ['CMS → Alerts → Phone notifications: switch them on.'],
        );
      return ok(
        `${count} phone${count === 1 ? '' : 's'} registered` +
          (lastOkAt
            ? ` · last notification delivered ${lastOkAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`
            : ' · none delivered yet (use the test button in CMS → Alerts)'),
      );
    },
  },
  {
    id: 'reminders',
    group: 'Contact & alerts',
    label: 'Scheduled reminders',
    async run() {
      const [s, state, { count }] = await Promise.all([
        alertSettings.get(),
        reminderState.get(),
        pushDevices.summary(),
      ]);
      const on = s.reminders.filter((r) => r.on);
      if (!on.length) return skip('No reminder is switched on (CMS → Alerts → Reminders).');
      const reachable =
        (s.push && count > 0) || (s.telegram && Boolean(env().TELEGRAM_BOT_TOKEN && env().TELEGRAM_CHAT_ID));
      if (!reachable)
        return warn(
          `${on.length} reminder${on.length === 1 ? ' is' : 's are'} on, but nothing can deliver them.`,
          [
            'Switch on Telegram alerts or register a phone (see the checks above), then reminders can arrive.',
          ],
        );
      const last = Object.values(state)
        .map((x) => x.at)
        .sort()
        .pop();
      return ok(
        `${on.length} reminder${on.length === 1 ? '' : 's'} on · checked hourly` +
          (last ? ` · last sent ${last.slice(0, 16).replace('T', ' ')} UTC` : ' · none sent yet'),
      );
    },
  },
  {
    id: 'deliveries',
    group: 'Contact & alerts',
    label: 'Recent message deliveries',
    async run({ admin }) {
      const [failed, counts] = await Promise.all([failedDeliveries(30), messages.counts(admin)]);
      if (failed)
        return warn(
          `${failed} message(s) in the last 30 days had a failed email or Telegram delivery (they are still in the inbox).`,
          ['Fix the Email / Telegram checks above; read the messages in CMS → Messages.'],
        );
      return ok(`No failed deliveries in 30 days · ${counts.unread} unread`);
    },
  },
  /* ---------------- AI ---------------- */
  aiCheck('nvidia', 'Website AI · NVIDIA Nemotron', 'NVIDIA_API_KEY', 'NVIDIA_MODEL', {
    label: 'build.nvidia.com → API keys',
    href: 'https://build.nvidia.com/settings/api-keys',
  }),
  aiCheck('groq', 'CMS AI · Groq', 'GROQ_API_KEY', 'GROQ_MODEL', {
    label: 'console.groq.com → API keys',
    href: 'https://console.groq.com/keys',
  }),
  aiCheck('gemini', 'AI backup · Google Gemini (optional)', 'GEMINI_API_KEY', 'GEMINI_MODEL', {
    label: 'Google AI Studio → API keys',
    href: 'https://aistudio.google.com/apikey',
  }),
  /* ---------------- Content & SEO ---------------- */
  {
    id: 'content',
    group: 'Content & SEO',
    label: 'Content documents',
    async run({ content }) {
      if (!content.draft || !content.published)
        return fail('Draft or published content is missing.', ['Run npm run migrate against this database.']);
      return ok('Draft and published content are valid');
    },
  },
  {
    id: 'unpublished',
    group: 'Content & SEO',
    label: 'Unpublished changes',
    async run({ admin }) {
      const c = await contentRepo.changeSummary(admin);
      if (c.changed.length)
        return warn(
          `${c.changed.length} part(s) changed but not published: ${c.changed.map((x) => x.replace('sections.', '')).join(', ')}.`,
          ['Review them, then press Publish in the CMS.'],
        );
      return ok('The live site matches the draft');
    },
  },
  {
    id: 'media-refs',
    group: 'Content & SEO',
    label: 'Images and files used by content',
    async run({ content }) {
      const c = content.published;
      if (!c) return skip('No published content.');
      const keys = await mediaKeys();
      const refs: Array<{ where: string; url: string }> = [];
      if (c.sections.about.fields.photo)
        refs.push({ where: 'About photo', url: c.sections.about.fields.photo });
      for (const [k, s] of Object.entries(c.sections))
        for (const it of s.items as Array<{ title?: string; shots?: string[]; file?: string }>) {
          for (const u of it.shots ?? []) refs.push({ where: `${k}: ${it.title ?? ''}`, url: u });
          if (it.file) refs.push({ where: `${k}: ${it.title ?? ''}`, url: it.file });
        }
      const missingUploads = refs.filter((r) => r.url.startsWith('/media/') && !keys.has(r.url.slice(7)));
      // Static files (legacy uploads, resumes) are checked over HTTP against the live site.
      const origin = new URL(env().SITE_URL).origin;
      const statics = refs.filter((r) => r.url.startsWith('/') && !r.url.startsWith('/media/')).slice(0, 120);
      const missingStatic: typeof refs = [];
      for (let i = 0; i < statics.length; i += 10)
        await Promise.all(
          statics.slice(i, i + 10).map(async (r) => {
            const res = await fetch(origin + encodeURI(r.url), { method: 'HEAD', signal: T(6000) }).catch(
              () => null,
            );
            if (!res || !res.ok) missingStatic.push(r);
          }),
        );
      const missing = [...missingUploads, ...missingStatic];
      if (missing.length)
        return fail(
          `${missing.length} referenced file(s) are missing: ${missing
            .slice(0, 6)
            .map((m) => `${m.where} (${m.url})`)
            .join('; ')}${missing.length > 6 ? '…' : ''}`,
          [
            'Open the item in CMS → Content and upload the image again, or remove the broken reference, then publish.',
          ],
        );
      return ok(`All ${refs.length} referenced images and files are reachable`);
    },
  },
  {
    id: 'seo',
    group: 'Content & SEO',
    label: 'Search & sharing readiness',
    async run({ content }) {
      const c = content.published;
      if (!c) return skip('No published content.');
      const entries = detailEntries(c);
      const noImg = entries.filter((e) => e.kind !== 'blog' && !e.image).map((e) => e.title);
      const issues: string[] = [];
      if (!c.seo.verify) issues.push('no Google Search Console verification code');
      if (!c.seo.ogImage) issues.push('no social share image');
      if (noImg.length)
        issues.push(
          `${noImg.length} page(s) without an image (${noImg.slice(0, 4).join(', ')}${noImg.length > 4 ? '…' : ''})`,
        );
      if (issues.length)
        return warn(`Sitemap lists ${entries.length + 1} pages. To improve: ${issues.join('; ')}.`, [
          'CMS → SEO & discovery (verification code, share image) and CMS → Media (screenshots).',
        ]);
      return ok(
        `Sitemap lists ${entries.length + 1} pages; every page has an image; Search Console verified`,
      );
    },
  },
];

export const CHECK_IDS = CHECKS.map((c) => c.id);

export async function runSystemCheck(admin: AdminContext, only?: string[], meta: { host?: string } = {}) {
  let draft: SiteContent | null = null;
  let published: SiteContent | null = null;
  try {
    const both = await contentRepo.readBoth();
    const parse = (d: unknown) => {
      const r = siteContentSchema.safeParse(upgradeContent(d));
      return r.success ? r.data : null;
    };
    draft = both.draft ? parse(both.draft.data) : null;
    published = both.published ? parse(both.published.data) : null;
  } catch {
    /* the database check reports this */
  }
  const ctx: Ctx = { admin, host: meta.host ?? '', content: { draft, published } };
  const secrets = secretValues();
  const list = only?.length ? CHECKS.filter((c) => only.includes(c.id)) : CHECKS;
  const results = await Promise.all(
    list.map(async (c): Promise<CheckResult> => {
      const t0 = Date.now();
      try {
        const r = await Promise.race([
          c.run(ctx),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 20_000)),
        ]);
        return {
          id: c.id,
          group: c.group,
          label: c.label,
          ...(c.link ? { link: c.link } : {}),
          status: r.status,
          detail: r.detail,
          fix: r.status === 'ok' ? [] : (r.fix ?? []),
          ms: Date.now() - t0,
        };
      } catch (e) {
        const timeout = e instanceof Error && e.message === 'timeout';
        return {
          id: c.id,
          group: c.group,
          label: c.label,
          ...(c.link ? { link: c.link } : {}),
          status: 'fail',
          detail: timeout
            ? 'The check timed out after 20 s.'
            : `The check crashed: ${describeError(e, secrets)}`,
          fix: [
            timeout
              ? 'Run it again in a minute. A service that never answers is usually blocked by a firewall, paused or down.'
              : 'This error text comes from the server itself: search for it, or paste it into Copy report and send it to your developer.',
            'If it keeps failing, see the hint for this service in DEPLOYMENT.md.',
          ],
          ms: Date.now() - t0,
        };
      }
    }),
  );
  const summary = { ok: 0, warn: 0, fail: 0, skip: 0 };
  for (const r of results) summary[r.status]++;
  return { ranAt: new Date().toISOString(), summary, results };
}
