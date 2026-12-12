import { describe, expect, it } from 'vitest';
import {
  describeError,
  envProblems,
  explainRefusal,
  redact,
  secretValues,
  whyRefused,
} from '@/server/services/check-errors';
import { fakeAuthKey, fakeGoogleKey, fakeGroqKey } from '../support/fake-secrets';

describe('redact', () => {
  it('hides env secrets and well-known key shapes anywhere in a message', () => {
    const secrets = secretValues({
      GEMINI_API_KEY: 'my-very-secret-key-123',
      NEXT_PUBLIC_X_KEY: 'public-value-here',
    });
    const out = redact(
      `failed with my-very-secret-key-123 at mongodb+srv://user:pw@cluster.example.net/db and Bearer abcdefgh12345678 ${fakeGoogleKey('R')} public-value-here`,
      secrets,
    );
    expect(out).not.toMatch(/my-very-secret|user:pw|abcdefgh12345678|AIzaSy/);
    expect(out).toContain('public-value-here'); // NEXT_PUBLIC_ values are public by design
  });
});

describe('describeError', () => {
  it('keeps name, code, cause and the first message line, never the connection string', () => {
    const e = Object.assign(new Error('connect failed to mongodb://u:p@h/db\nsecond line'), {
      name: 'MongoServerSelectionError',
      code: 'ECONNREFUSED',
      cause: { code: 'ENOTFOUND' },
    });
    const t = describeError(e, []);
    expect(t).toContain('MongoServerSelectionError');
    expect(t).toContain('ECONNREFUSED');
    expect(t).toContain('cause ENOTFOUND');
    expect(t).not.toMatch(/u:p@h|second line/);
  });
  it('handles non-errors', () => {
    expect(describeError('plain text')).toBe('plain text');
    expect(describeError(undefined)).toBe('Unknown error');
  });
});

describe('whyRefused', () => {
  it('reads Google array-style and OpenAI-style errors, and plain text', async () => {
    const g = new Response(
      JSON.stringify([
        { error: { status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } },
      ]),
      { status: 400 },
    );
    expect(await whyRefused(g, [])).toBe('INVALID_ARGUMENT: API key not valid. Please pass a valid API key.');
    expect(
      await whyRefused(
        new Response(JSON.stringify({ error: { message: 'Invalid API Key' } }), { status: 401 }),
        [],
      ),
    ).toBe('Invalid API Key');
    expect(await whyRefused(new Response('upstream broke', { status: 502 }), [])).toBe('upstream broke');
    expect(await whyRefused(new Response('{}', { status: 400 }), [])).toBe(''); // nothing useful: no raw JSON
  });
});

describe('explainRefusal', () => {
  const p = { name: 'Google Gemini', keyVar: 'GEMINI_API_KEY', modelVar: 'GEMINI_MODEL' };
  it('recognises the cases that work locally but fail on Netlify', () => {
    expect(
      explainRefusal({
        ...p,
        status: 400,
        why: 'FAILED_PRECONDITION: User location is not supported for the API use.',
      }).summary,
    ).toMatch(/blocks the region/);
    expect(
      explainRefusal({
        ...p,
        status: 403,
        why: 'API_KEY_HTTP_REFERRER_BLOCKED: Requests from referer <empty> are blocked.',
      }).summary,
    ).toMatch(/restricted/);
    const bad = explainRefusal({
      ...p,
      status: 400,
      why: 'INVALID_ARGUMENT: API key not valid. Please pass a valid API key.',
    });
    expect(bad.summary).toMatch(/rejected the API key/);
    expect(bad.fix.join(' ')).toMatch(/Deploy Previews/);
  });
  it('covers quota, model, server error and unknown refusals with the provider words', () => {
    expect(explainRefusal({ ...p, status: 429, why: 'RESOURCE_EXHAUSTED: quota' }).summary).toMatch(/quota/);
    expect(
      explainRefusal({ ...p, status: 404, why: 'models/x is not found for API version v1beta' }).summary,
    ).toMatch(/model/i);
    expect(explainRefusal({ ...p, status: 503, why: '' }).summary).toMatch(/server error/);
    expect(explainRefusal({ ...p, status: 400, why: 'something odd' }).summary).toContain('something odd');
  });
});

describe('envProblems', () => {
  it('finds quotes, stray whitespace, placeholders and wrong shapes without printing values', () => {
    const issues = envProblems({
      GEMINI_API_KEY: `"${fakeGoogleKey()}"`,
      GROQ_API_KEY: `${fakeGroqKey()} `,
      NVIDIA_API_KEY: 'your-key-here',
      TELEGRAM_CHAT_ID: 'abc',
      GEMINI_MODEL: 'models/gemini-x',
      RESEND_API_KEY: '',
    });
    const by = (n: string) =>
      issues
        .filter((i) => i.name === n)
        .map((i) => i.issue)
        .join(' | ');
    expect(by('GEMINI_API_KEY')).toMatch(/quotes/);
    expect(by('GROQ_API_KEY')).toMatch(/space or line break/);
    expect(by('NVIDIA_API_KEY')).toMatch(/placeholder/);
    expect(by('TELEGRAM_CHAT_ID')).toMatch(/does not look right/);
    expect(by('GEMINI_MODEL')).toMatch(/does not look right/);
    expect(by('RESEND_API_KEY')).toMatch(/empty/);
    expect(JSON.stringify(issues)).not.toContain('AIzaSy');
  });
  it('accepts both Google key formats: AIza and the newer AQ. authorization keys', () => {
    expect(envProblems({ GEMINI_API_KEY: fakeGoogleKey() })).toEqual([]);
    expect(envProblems({ GEMINI_API_KEY: fakeAuthKey() })).toEqual([]);
    expect(envProblems({ GEMINI_API_KEY: 'sk-not-a-google-key-at-all-0000000000' })[0]?.issue).toMatch(
      /does not look right/,
    );
  });
  it('accepts clean values and validates the service account shape', () => {
    expect(
      envProblems({
        GEMINI_API_KEY: fakeGoogleKey(),
        GEMINI_MODEL: 'gemini-2.5-flash',
        SITE_URL: 'https://example.com',
      }),
    ).toEqual([]);
    expect(envProblems({ FIREBASE_SERVICE_ACCOUNT: 'not json' })[0]?.issue).toMatch(/not valid JSON/);
    const sa = JSON.stringify({ private_key: 'k', client_email: 'a@b.c', project_id: 'p' });
    expect(envProblems({ FIREBASE_SERVICE_ACCOUNT: sa })).toEqual([]);
    expect(envProblems({ FIREBASE_SERVICE_ACCOUNT: Buffer.from(sa).toString('base64') })).toEqual([]);
  });
});
