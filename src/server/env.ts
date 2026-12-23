import 'server-only';
import { z } from 'zod';

/**
 * Server-only configuration, validated once on first use. Values are never logged.
 * Optional integrations (mail, Telegram, AI, Turnstile) may be unset: the feature then reports
 * "not configured" honestly instead of pretending to work. See .env.example and DEPLOYMENT.md.
 */
const opt = z.string().trim().min(1).optional().catch(undefined);

const schema = z
  .object({
    APP_ENV: z.enum(['development', 'test', 'production']).default('development'),
    SITE_URL: z.url().default('http://localhost:3000'),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must be a mongodb:// or mongodb+srv:// URI'),
    MONGODB_DB: z.string().regex(/^[A-Za-z0-9_-]{1,38}$/),
    FIREBASE_PROJECT_ID: z.string().min(1),
    /** Service-account JSON, raw or base64. Not needed when the Auth emulator is used. */
    FIREBASE_SERVICE_ACCOUNT: opt,
    FIREBASE_AUTH_EMULATOR_HOST: opt,
    /** The CMS browser bundle's Auth emulator switch (development only). */
    NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST: opt,
    /** Secret used to HMAC client IPs for rate limiting; raw IPs are never stored. */
    IP_HASH_SECRET: z.string().min(32, 'IP_HASH_SECRET must be at least 32 characters'),
    STORAGE_DRIVER: z.enum(['blobs', 'fs']).default('blobs'),
    RESEND_API_KEY: opt,
    MAIL_FROM: opt,
    MAIL_TO: opt,
    /** Telegram sign-in codes for the CMS: auto (on when Telegram is set up), on (required, fail closed) or off */
    ADMIN_OTP: z.enum(['auto', 'on', 'off']).optional().catch(undefined),
    TELEGRAM_BOT_TOKEN: opt,
    TELEGRAM_CHAT_ID: opt,
    GEMINI_API_KEY: opt,
    // Model names are optional and not secret: a malformed value falls back to the default instead
    // of taking the whole server down; System check → "Environment values" says what is wrong.
    GEMINI_MODEL: z
      .string()
      .trim()
      .regex(/^[a-z0-9.-]+$/)
      .default('gemini-3.8-flash')
      .catch('gemini-3.8-flash'),
    /**
     * AI providers (owner choice 2026-12-05). All optional; with none, AI features say they are
     * not set up. NVIDIA Nemotron answers website visitors; Groq answers first in the CMS.
     */
    NVIDIA_API_KEY: opt,
    NVIDIA_MODEL: z
      .string()
      .trim()
      .regex(/^[\w./:-]+$/)
      .default('nvidia/nemotron-3-ultra-550b-a55b')
      .catch('nvidia/nemotron-3-ultra-550b-a55b'),
    /** the model that picks which sections a question is about (first step); default: NVIDIA_MODEL */
    NVIDIA_ROUTER_MODEL: z
      .string()
      .trim()
      .regex(/^[\w./:-]*$/)
      .default('')
      .catch(''),
    GROQ_API_KEY: opt,
    GROQ_MODEL: z
      .string()
      .trim()
      .regex(/^[\w./:-]+$/)
      .default('llama-3.3-70b-versatile')
      .catch('llama-3.3-70b-versatile'),
    /**
     * Human check (REQ-014): Firebase App Check with reCAPTCHA (Fraud Defense / Enterprise by
     * default, or classic v3). Nothing secret is needed here: the provider is registered in the
     * Firebase console and the server verifies tokens with the service account. The site key is
     * public (it is built into the page).
     */
    NEXT_PUBLIC_RECAPTCHA_SITE_KEY: opt,
    /** App Check provider: 'enterprise' (Fraud Defense, default: what Google issues now) or 'v3' (classic). */
    NEXT_PUBLIC_RECAPTCHA_PROVIDER: z.enum(['enterprise', 'v3']).default('enterprise'),
    /** Development only: App Check debug mode for localhost (true, or a registered debug token). */
    NEXT_PUBLIC_APPCHECK_DEBUG: opt,
    /**
     * Phone notifications (installed CMS): Firebase console → Project settings → Cloud Messaging →
     * Web Push certificates → key pair (public, built into the CMS), and the project's sender ID.
     */
    NEXT_PUBLIC_FIREBASE_VAPID_KEY: opt,
    NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: opt,
  })
  .superRefine((e, ctx) => {
    if (e.APP_ENV === 'production') {
      // Test-only conveniences must never be active in production.
      if (e.FIREBASE_AUTH_EMULATOR_HOST)
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_AUTH_EMULATOR_HOST'],
          message: 'not allowed in production',
        });
      if (e.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST)
        ctx.addIssue({
          code: 'custom',
          path: ['NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST'],
          message: 'not allowed in production',
        });
      if (e.STORAGE_DRIVER !== 'blobs')
        ctx.addIssue({ code: 'custom', path: ['STORAGE_DRIVER'], message: 'must be "blobs" in production' });
      if (!e.FIREBASE_SERVICE_ACCOUNT)
        ctx.addIssue({
          code: 'custom',
          path: ['FIREBASE_SERVICE_ACCOUNT'],
          message: 'required in production',
        });
      if (!e.NEXT_PUBLIC_RECAPTCHA_SITE_KEY)
        ctx.addIssue({
          code: 'custom',
          path: ['NEXT_PUBLIC_RECAPTCHA_SITE_KEY'],
          message: 'required in production',
        });
      if (e.NEXT_PUBLIC_APPCHECK_DEBUG)
        ctx.addIssue({
          code: 'custom',
          path: ['NEXT_PUBLIC_APPCHECK_DEBUG'],
          message: 'not allowed in production',
        });
    }
  });

export type Env = z.infer<typeof schema>;

/** The server's settings are invalid. Names the variables (never their values); answered as 503. */
export class ConfigError extends Error {
  constructor(
    public readonly variables: string[],
    message: string,
  ) {
    super(message);
    this.name = 'ConfigError';
  }
}
let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    // Report variable NAMES only, never values.
    const names = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    throw new ConfigError(
      [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? '')))].filter(Boolean),
      `Invalid server configuration: ${names}. Fix these variables in Netlify → Site configuration → Environment variables, then redeploy. Values are never shown.`,
    );
  }
  cached = parsed.data;
  return cached;
}

/** Test helper: re-read process.env on the next call. */
export function resetEnvCache(): void {
  cached = undefined;
}
