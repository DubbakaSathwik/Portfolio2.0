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
import { messages } from '../repositories/records';
import { listServerBackups } from './backup';
import { objectStore } from './storage';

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
type Ctx = { admin: AdminContext; content: { draft: SiteContent | null; published: SiteContent | null } };

const T = (ms: number) => AbortSignal.timeout(ms);
const NETLIFY_ENV = 'Netlify → Site configuration → Environment variables';
const ok = (detail: string) => ({ status: 'ok' as const, detail });
const warn = (detail: string, fix: string[] = []) => ({ status: 'warn' as const, detail, fix });
const fail = (detail: string, fix: string[] = []) => ({ status: 'fail' as const, detail, fix });
const skip = (detail: string, fix: string[] = []) => ({ status: 'skip' as const, detail, fix });

/**
 * The provider's own reason for a refusal (for example Google's "API key not valid"), shortened,
 * with the key removed, so a bare "400" says what is actually wrong. Shown to the owner only.
 */
async function whyRefused(r: Response, key: string): Promise<string> {
  try {
    const raw = (await r.text()).slice(0, 2_000);
    let msg: unknown = raw;
    try {
      const j = JSON.parse(raw) as unknown;
      const e = (Array.isArray(j) ? j[0] : j) as {
        error?: { message?: string } | string;
        message?: string;
        detail?: string;
      };
      msg = (typeof e?.error === 'string' ? e.error : e?.error?.message) ?? e?.message ?? e?.detail ?? raw;
    } catch {
      /* not JSON: use the text */
    }
    return String(msg).split(key).join('[key]').replace(/\s+/g, ' ').trim().slice(0, 200);
  } catch {
    return '';
  }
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
      let r: Response;
      try {
        r = await fetch(`${p.url}/models`, {
          headers: { authorization: `Bearer ${p.key}` },
          signal: T(8000),
        });
      } catch (err) {
        return fail(fetchFailure(err, name, 8).message, [
          'Check the internet connection of the computer or server running the site.',
          'A VPN, proxy, firewall or antivirus can block the AI service: allow it or turn it off and re-check.',
        ]);
      }
      if (r.status === 401 || r.status === 403)
        return fail(`${name} rejected the API key.`, [
          `Create a new key (${link.label}) and update ${keyVar}.`,
        ]);
      // Google answers a wrong key with 400 ("API key not valid"), not 401
      if (r.status === 400) {
        const why = await whyRefused(r, p.key);
        return fail(`${name} refused the key check (400)${why ? `: ${why}` : '.'}`, [
          /api key|credential/i.test(why)
            ? `Create a new key (${link.label}) and update ${keyVar} in ${NETLIFY_ENV}.`
            : `Re-check ${keyVar} and ${modelVar}.`,
        ]);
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
          signal: T(25_000),
        });
        await usage.bump('ai');
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        if (g.status === 404)
          return fail(`The model "${p.model}" does not exist (renamed or retired).`, [
            `Pick a current model id and set ${modelVar}.`,
          ]);
        if (g.status === 429)
          return warn(`The key works, but the ${name} quota is used up for now.`, ['Wait and re-check.']);
        if (!g.ok) {
          const why = await whyRefused(g, p.key);
          return fail(`${name} refused a test request (${g.status})${why ? `: ${why}` : '.'}`, [
            `Re-check ${keyVar} and ${modelVar}.`,
          ]);
        }
        if (Date.now() - t0 > 15_000)
          return warn(`Works, but slowly: ${p.model} answered in ${secs} s.`, [
            'Requests over about 25 s fail (Netlify stops functions at about 26 s).',
            `Try a faster model in ${modelVar}.`,
          ]);
        return ok(`Key works · ${p.model} answered a test request in ${secs} s`);
      } catch (err) {
        return fail(fetchFailure(err, name, 25).message, [
          `If it timed out: try again, or set ${modelVar} to a faster model.`,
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
      } catch {
        return fail('The database did not answer.', [
          'Atlas → Database → check the cluster is running (free clusters pause when idle: press Resume).',
          'Atlas → Network Access → allow 0.0.0.0/0 (Netlify has no fixed IPs).',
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
        return fail(`The server cannot use Firebase (${(e as { code?: string }).code ?? 'error'}).`, [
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
  /* ---------------- Storage ---------------- */
  {
    id: 'blobs',
    group: 'Storage',
    label: 'File storage (Netlify Blobs)',
    async run() {
      const s = await objectStore('media');
      const key = `health/probe-${Date.now()}.txt`;
      const data = new TextEncoder().encode('ok');
      await s.put(key, data, { contentType: 'text/plain' });
      const back = await s.get(key);
      await s.delete(key);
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
      if (!r.ok) return warn(`Resend answered ${r.status}.`, ['Try again later; check status.resend.com.']);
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
        return fail('Telegram rejected the bot token.', [
          'Check the token with @BotFather (/token) and update TELEGRAM_BOT_TOKEN.',
        ]);
      const bot = ((await me.json()) as { result?: { username?: string } }).result?.username ?? 'bot';
      const chat = await fetch(
        `https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/getChat?chat_id=${encodeURIComponent(e.TELEGRAM_CHAT_ID)}`,
        { signal: T(6000) },
      );
      if (!chat.ok)
        return fail(`Token works (@${bot}) but the chat id is wrong or you never messaged the bot.`, [
          `Open Telegram, send /start to @${bot}, then re-check TELEGRAM_CHAT_ID.`,
        ]);
      return ok(`@${bot} can message your chat`);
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

export async function runSystemCheck(admin: AdminContext, only?: string[]) {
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
  const ctx: Ctx = { admin, content: { draft, published } };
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
            : 'The check could not run (network or service error).',
          fix: [
            'Run the check again in a minute. If it keeps failing, see the hint for this service in DEPLOYMENT.md.',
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
