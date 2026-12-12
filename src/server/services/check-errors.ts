/**
 * Turns failures into text the owner can act on (System check, Diagnostics).
 * Everything that reaches the CMS passes through `redact`, so keys, tokens and connection strings
 * never show, even when a provider or driver echoes them back in an error message.
 */

const SECRET_NAME = /(KEY|TOKEN|SECRET|PASSWORD|URI|SERVICE_ACCOUNT|DSN)/i;

/** Values of the environment variables that hold secrets (long enough to be worth hiding). */
export function secretValues(env: Record<string, string | undefined> = process.env): string[] {
  return Object.entries(env)
    .filter(([k, v]) => SECRET_NAME.test(k) && !k.startsWith('NEXT_PUBLIC_') && (v ?? '').trim().length >= 8)
    .map(([, v]) => (v as string).trim());
}

const PATTERNS: Array<[RegExp, string]> = [
  [/mongodb(\+srv)?:\/\/[^\s"'<>]+/gi, 'mongodb://[hidden]'],
  [/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/g, 'Bearer [hidden]'],
  [/AIza[0-9A-Za-z_-]{20,}/g, '[hidden Google key]'],
  [/\bgsk_[A-Za-z0-9]{16,}/g, '[hidden Groq key]'],
  [/\bnvapi-[A-Za-z0-9_-]{16,}/g, '[hidden NVIDIA key]'],
  [/\bre_[A-Za-z0-9_]{16,}/g, '[hidden Resend key]'],
  [/\b\d{8,10}:[A-Za-z0-9_-]{30,}/g, '[hidden Telegram token]'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[hidden private key]'],
];

export function redact(text: string, secrets: string[] = secretValues()): string {
  let out = text;
  for (const s of secrets) if (s) out = out.split(s).join('[hidden]');
  for (const [re, to] of PATTERNS) out = out.replace(re, to);
  return out;
}

const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** `Name [CODE] (cause CODE): first line of the message`, redacted and shortened. */
export function describeError(e: unknown, secrets?: string[], max = 240): string {
  if (e === null || e === undefined) return 'Unknown error';
  if (typeof e !== 'object') return redact(oneLine(String(e), max), secrets);
  const err = e as {
    name?: string;
    code?: string | number;
    codeName?: string;
    message?: string;
    cause?: unknown;
  };
  const cause = err.cause as { code?: string; message?: string } | undefined;
  const code = err.codeName ?? err.code;
  const bits = [
    err.name && err.name !== 'Error' ? err.name : '',
    code !== undefined ? `[${code}]` : '',
    cause?.code ? `(cause ${cause.code})` : '',
  ].filter(Boolean);
  const msg = String(err.message ?? '').split('\n')[0] ?? '';
  return redact(oneLine(`${bits.join(' ')}${bits.length && msg ? ': ' : ''}${msg}`, max) || 'Error', secrets);
}

/** The provider's own short reason from a failed HTTP response (JSON error or plain text). */
export async function whyRefused(r: Response, secrets?: string[]): Promise<string> {
  try {
    const raw = (await r.text()).slice(0, 2_000);
    let msg: unknown = raw;
    try {
      const j = JSON.parse(raw) as unknown;
      const e = (Array.isArray(j) ? j[0] : j) as {
        error?: { message?: string; status?: string } | string;
        message?: string;
        detail?: string;
        description?: string;
        name?: string;
      };
      const inner = typeof e?.error === 'string' ? e.error : e?.error?.message;
      const status = typeof e?.error === 'object' ? e?.error?.status : undefined;
      const text = inner ?? e?.message ?? e?.detail ?? e?.description ?? e?.name;
      // JSON without any message field has nothing useful to show (not the raw JSON)
      msg = text ? [status, text].filter(Boolean).join(': ') : '';
    } catch {
      /* not JSON: use the text */
    }
    return redact(oneLine(String(msg), 220), secrets);
  } catch {
    return '';
  }
}

export type Explained = { summary: string; fix: string[] };

/**
 * Explains an HTTP refusal from a provider. `why` is the provider's own text (from whyRefused);
 * known causes get specific steps, anything else still shows the provider's words.
 */
export function explainRefusal(p: {
  name: string;
  status: number;
  why: string;
  keyVar: string;
  modelVar?: string;
  keyLink?: string;
}): Explained {
  const { name, status, why, keyVar, modelVar, keyLink } = p;
  const reason = why ? `: ${why}` : '';
  const newKey = `Create a new key${keyLink ? ` (${keyLink})` : ''}, paste it with no quotes or spaces, and update ${keyVar} for the Production AND Deploy Previews contexts.`;
  const redeploy =
    'Netlify applies variable changes only to NEW deploys: trigger a deploy after changing it.';

  if (/location is not supported|not available in your (country|region)|FAILED_PRECONDITION/i.test(why))
    return {
      summary: `${name} blocks the region this server runs in (${status})${reason}`,
      fix: [
        "Google only serves some regions, and the free tier needs billing in others. Your computer may be in a supported region while Netlify's servers are not.",
        'Netlify → Site configuration → Functions → change the function region, or enable billing for the key in Google AI Studio / Cloud.',
        `Or leave ${keyVar} empty: the other AI providers keep working.`,
      ],
    };
  if (
    /API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_IP_ADDRESS_BLOCKED|referer|referrer|IP address restriction|API_KEY_ANDROID|API_KEY_IOS/i.test(
      why,
    )
  )
    return {
      summary: `${name}: this key is restricted to other websites, apps or addresses (${status})${reason}`,
      fix: [
        'Google Cloud → APIs & Services → Credentials → open the key → set "Application restrictions" to None (or allow server use).',
        "A key restricted to your computer's IP or to a website works locally and fails from Netlify.",
      ],
    };
  if (
    /API key not valid|API_KEY_INVALID|invalid api key|incorrect api key|Invalid API Key/i.test(why) ||
    status === 401
  )
    return {
      summary: `${name} rejected the API key (${status})${reason}`,
      fix: [newKey, redeploy],
    };
  if (
    /PERMISSION_DENIED|SERVICE_DISABLED|has not been used|is not enabled|API has not been/i.test(why) ||
    status === 403
  )
    return {
      summary: `${name} refused access (${status})${reason}`,
      fix: [
        'The key is valid but not allowed to use this API: enable the API for the key\'s project (for Gemini: "Generative Language API"), or use a key created in AI Studio.',
        redeploy,
      ],
    };
  if (/quota|RESOURCE_EXHAUSTED|rate limit|too many requests|billing/i.test(why) || status === 429)
    return {
      summary: `${name}: quota or rate limit reached (${status})${reason}`,
      fix: ['Wait a minute and re-check, or raise the quota / enable billing with the provider.'],
    };
  if (
    /model.*(not found|does not exist|not supported)|is not found for API version|NOT_FOUND|decommissioned/i.test(
      why,
    ) ||
    status === 404
  )
    return {
      summary: `The model${modelVar ? ` set in ${modelVar}` : ''} was not found at ${name} (${status})${reason}`,
      fix: [
        `Pick a current model id from the provider's model list and set ${modelVar ?? 'the model variable'} (letters, digits, dots and dashes only).`,
        redeploy,
      ],
    };
  if (status >= 500)
    return {
      summary: `${name} had a server error (${status})${reason}`,
      fix: [
        "This is on the provider's side. Re-check in a few minutes; the fallback providers keep answering meanwhile.",
      ],
    };
  return {
    summary: `${name} refused the request (${status})${reason}`,
    fix: [
      `Re-check ${keyVar}${modelVar ? ` and ${modelVar}` : ''}; the provider's message above says what it did not accept.`,
      redeploy,
    ],
  };
}

export type EnvProblem = { name: string; issue: string; fix: string };

const SHAPES: Record<string, { test: RegExp; hint: string }> = {
  GEMINI_API_KEY: {
    test: /^(AIza[0-9A-Za-z_-]{30,}|AQ\.[A-Za-z0-9._-]{20,})$/,
    hint: 'starts with "AIza" or "AQ." (Google AI Studio keys; the newer "AQ." authorization keys need the right header)',
  },
  GROQ_API_KEY: { test: /^gsk_[A-Za-z0-9]{20,}$/, hint: 'starts with "gsk_"' },
  NVIDIA_API_KEY: { test: /^nvapi-[A-Za-z0-9_-]{20,}$/, hint: 'starts with "nvapi-"' },
  RESEND_API_KEY: { test: /^re_[A-Za-z0-9_]{10,}$/, hint: 'starts with "re_"' },
  TELEGRAM_BOT_TOKEN: {
    test: /^\d{6,}:[A-Za-z0-9_-]{25,}$/,
    hint: 'looks like 123456789:AA… (digits, a colon, then letters)',
  },
  TELEGRAM_CHAT_ID: {
    test: /^(-?\d+|@[A-Za-z0-9_]{4,})$/,
    hint: 'is a number (negative for groups) or @channelname',
  },
  MONGODB_URI: { test: /^mongodb(\+srv)?:\/\//, hint: 'starts with mongodb:// or mongodb+srv://' },
  SITE_URL: {
    test: /^https?:\/\/[^/\s]+\/?$/,
    hint: 'is just the address, like https://example.com (no path)',
  },
  CRON_SECRET: { test: /^.{32,}$/, hint: 'is at least 32 characters' },
  IP_HASH_SECRET: { test: /^.{32,}$/, hint: 'is at least 32 characters' },
  GEMINI_MODEL: {
    test: /^[a-z0-9.-]+$/,
    hint: 'uses lowercase letters, digits, dots and dashes only (no "models/" prefix)',
  },
  GROQ_MODEL: {
    test: /^[A-Za-z0-9._/-]+$/,
    hint: 'is a model id (letters, digits, dots, slashes, colons and dashes)',
  },
  NVIDIA_MODEL: { test: /^[A-Za-z0-9._/-]+$/, hint: 'is a model id such as nvidia/model-name' },
  MAIL_TO: { test: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, hint: 'is an email address' },
};
const PLACEHOLDER = /^(your[-_ ]|xxx+|changeme|change-me|todo|example|placeholder|<.*>|\.\.\.)/i;

/**
 * Looks at the RAW values (before the app trims them) for the mistakes that make a key work on a
 * laptop and fail on Netlify: surrounding quotes, spaces, line breaks, placeholders, wrong shape.
 * Never returns a value, only the name and what is wrong.
 */
export function envProblems(raw: Record<string, string | undefined>): EnvProblem[] {
  const out: EnvProblem[] = [];
  const names = new Set([...Object.keys(SHAPES), 'FIREBASE_SERVICE_ACCOUNT']);
  for (const name of names) {
    const v = raw[name];
    if (v === undefined) continue;
    if (v === '') {
      out.push({
        name,
        issue: 'is set but empty',
        fix: 'Delete the variable or give it a value, then redeploy.',
      });
      continue;
    }
    if (/^["'`].*["'`]$/s.test(v.trim()))
      out.push({
        name,
        issue: 'is wrapped in quotes',
        fix: 'Paste the bare value with no quotes. Local .env files strip them; Netlify keeps them, so the key is sent wrong.',
      });
    if (v !== v.trim())
      out.push({
        name,
        issue: 'has a space or line break before or after it',
        fix: 'Re-paste the value with nothing around it.',
      });
    if (/[\r\n]/.test(v.trim()) && name !== 'FIREBASE_SERVICE_ACCOUNT')
      out.push({ name, issue: 'contains a line break', fix: 'The value must be one line. Re-paste it.' });
    if (/\\n/.test(v) && name !== 'FIREBASE_SERVICE_ACCOUNT')
      out.push({
        name,
        issue: 'contains a literal "\\n"',
        fix: 'Remove the "\\n" text; it was probably copied with a newline.',
      });
    const bare = v.trim().replace(/^["'`]|["'`]$/g, '');
    if (PLACEHOLDER.test(bare))
      out.push({ name, issue: 'still holds a placeholder', fix: 'Replace it with the real value.' });
    const shape = SHAPES[name];
    if (shape && !shape.test.test(bare))
      out.push({
        name,
        issue: `does not look right (it should ${shape.hint})`,
        fix: 'Copy it again from the provider; if it is correct, ignore this warning.',
      });
    if (name === 'FIREBASE_SERVICE_ACCOUNT') {
      try {
        const txt = bare.startsWith('{') ? bare : Buffer.from(bare, 'base64').toString('utf8');
        const j = JSON.parse(txt) as { private_key?: string; client_email?: string; project_id?: string };
        if (!j.private_key || !j.client_email || !j.project_id)
          out.push({
            name,
            issue: 'is JSON but misses private_key, client_email or project_id',
            fix: 'Download a fresh service-account key (Firebase → Project settings → Service accounts) and paste it whole.',
          });
      } catch {
        out.push({
          name,
          issue: 'is not valid JSON (or base64 of JSON)',
          fix: 'Paste the whole downloaded file, or its base64 text, on one value.',
        });
      }
    }
  }
  return out;
}
