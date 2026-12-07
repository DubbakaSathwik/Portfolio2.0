/**
 * AI providers (NVIDIA → Groq → Gemini chains), streaming, the website AI chat (two steps,
 * protections, daily cap) and the CMS assistant chat. Providers are stubbed at the HTTP boundary.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as siteAi from '@/app/api/v1/site-ai/route';
import * as adminSiteAi from '@/app/api/v1/admin/site-ai/route';
import * as chat from '@/app/api/v1/admin/ai/chat/route';
import { resetEnvCache } from '@/server/env';
import { ipKey } from '@/server/http/request';
import { rateLimits } from '@/server/repositories/records';
import { setHumanVerifierForTests } from '@/server/services/human-check';
import { complete, firstJson, streamChat, stripThinking, ThinkFilter } from '@/server/services/llm';
import { bearer, tokenFor } from '../support/auth';
import { call, ok, stubFetch } from '../support/http';
import { resetDatabase, testDb } from '../support/db';

const NV = /^https:\/\/integrate\.api\.nvidia\.com\//;
const GROQ = /^https:\/\/api\.groq\.com\//;
const ORIGIN = { origin: 'http://localhost:3000' };

/** An OpenAI-style server-sent-events body. */
const sse = (pieces: string[]) =>
  new Response(
    pieces.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`).join('') +
      'data: [DONE]\n\n',
    { headers: { 'content-type': 'text/event-stream' } },
  );
const done = (content: string) => ok({ choices: [{ message: { content } }] });
const isStream = (init?: RequestInit) => JSON.parse(String(init?.body ?? '{}')).stream === true;

let H: Record<string, string>;
let restore = () => {};
const keys = (k: Record<string, string>) => {
  Object.assign(process.env, k);
  resetEnvCache();
};
beforeAll(async () => {
  await resetDatabase();
  H = bearer((await tokenFor({ admin: true })).token);
  setHumanVerifierForTests(async (t) => (t.startsWith('ok-') ? 'ok' : 'invalid'));
});
afterAll(() => setHumanVerifierForTests(null));
afterEach(() => {
  restore();
  restore = () => {};
  for (const k of ['NVIDIA_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'NVIDIA_ROUTER_MODEL'])
    delete process.env[k];
  resetEnvCache();
});

describe('provider chain', () => {
  it('nothing configured → a clear 503-style error', async () => {
    await expect(
      complete('cms', [{ role: 'user', content: 'hi' }], { maxTokens: 10, timeoutMs: 5000 }),
    ).rejects.toMatchObject({
      code: 'NOT_CONFIGURED',
    });
  });

  it('falls back to the next provider and strips <think>', async () => {
    keys({ GROQ_API_KEY: 'g', NVIDIA_API_KEY: 'n' });
    const s = stubFetch([
      { match: GROQ, respond: () => new Response('busy', { status: 503 }) },
      { match: NV, respond: () => done('<think>hmm</think>Hello there') },
    ]);
    restore = s.restore;
    const r = await complete('cms', [{ role: 'user', content: 'hi' }], { maxTokens: 10, timeoutMs: 5000 });
    expect(r).toEqual({ text: 'Hello there', provider: 'nvidia' });
    expect(s.calls.map((c) => new URL(c.url).host)).toEqual(['api.groq.com', 'integrate.api.nvidia.com']);
    // keys travel in the Authorization header, never the URL
    expect(s.calls.every((c) => !c.url.includes('n') || !c.url.includes('key='))).toBe(true);
  });

  it('every provider failing names each reason', async () => {
    keys({ GROQ_API_KEY: 'g', NVIDIA_API_KEY: 'n' });
    const s = stubFetch([
      { match: GROQ, respond: () => new Response('', { status: 429 }) },
      { match: NV, respond: () => new Response('', { status: 401 }) },
    ]);
    restore = s.restore;
    await expect(
      complete('cms', [{ role: 'user', content: 'hi' }], { maxTokens: 10, timeoutMs: 5000 }),
    ).rejects.toThrow(/Groq: the quota is used up.*NVIDIA Nemotron refused the API key.*System check/);
  });

  it('streams text, dropping a <think> block split across chunks', async () => {
    keys({ GROQ_API_KEY: 'g' });
    const s = stubFetch([
      { match: GROQ, respond: () => sse(['<thi', 'nk>secret reasoning</th', 'ink>  Hi', ' there', '!']) },
    ]);
    restore = s.restore;
    let out = '';
    for await (const p of streamChat('cms', [{ role: 'user', content: 'hi' }], {
      maxTokens: 10,
      timeoutMs: 5000,
    }))
      out += p;
    expect(out).toBe('Hi there!');
  });

  it('the think filter holds back split tags and keeps lookalikes', () => {
    const f = new ThinkFilter();
    const out =
      ['<', 'think', '>', 'x', '</', 'thi', 'nk>', ' 2 <', ' 3', ' <th', 'e end']
        .map((p) => f.push(p))
        .join('') + f.end();
    expect(out).toBe('2 < 3 <the end');
  });

  it('helpers', () => {
    expect(stripThinking('<think>x</think> ok')).toBe('ok');
    expect(stripThinking('<think>never closed')).toBe('');
    expect(firstJson('Sure! ```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(() => firstJson('nope')).toThrow();
  });
});

describe('website AI chat', () => {
  const ask = (body: Record<string, unknown>, ip = '198.51.100.40') =>
    call(siteAi.POST, { method: 'POST', headers: { ...ORIGIN, 'x-forwarded-for': ip }, body });

  it('is off without a provider key, and refuses other origins', async () => {
    expect((await ask({ question: 'Who is he?' })).status).toBe(503);
    keys({ NVIDIA_API_KEY: 'n' });
    const r = await call(siteAi.POST, {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
      body: { question: 'hi?' },
    });
    expect(r.status).toBe(403);
  });

  it('step 1 picks the sections, step 2 streams an answer from them', async () => {
    keys({ NVIDIA_API_KEY: 'n' });
    const bodies: string[] = [];
    const s = stubFetch([
      {
        match: NV,
        respond: (_u, init) => {
          bodies.push(String(init?.body));
          return isStream(init)
            ? sse(['Nexora-AI is ', 'a multi-model dashboard.'])
            : done('{"sections": ["projects", "nope"], "offTopic": false}');
        },
      },
    ]);
    restore = s.restore;
    const r = await ask({ question: 'What is Nexora AI?', token: 'ok-1' });
    expect(r.status).toBe(200);
    const [meta, ...rest] = r.text.split('\n');
    expect(JSON.parse(meta!)).toEqual({ sections: [{ key: 'projects', label: 'Projects' }] });
    expect(rest.join('\n')).toBe('Nexora-AI is a multi-model dashboard.');
    // the answer step was given the Projects text and nothing else
    const answerReq = JSON.parse(bodies[1]!) as { messages: Array<{ content: string }> };
    expect(answerReq.messages[0]!.content).toContain('### Projects');
    expect(answerReq.messages[0]!.content).not.toContain('### About');
    expect(answerReq.messages[0]!.content).toMatch(/Nexora/);
  });

  it('declines off-topic questions without calling the answer model', async () => {
    keys({ NVIDIA_API_KEY: 'n' });
    const s = stubFetch([{ match: NV, respond: () => done('{"sections": [], "offTopic": true}') }]);
    restore = s.restore;
    const r = await ask({ question: 'Write me a poem about cats', token: 'ok-2' });
    expect(r.text.split('\n')[1]).toMatch(/only answer questions about Sathwik/);
    expect(s.calls).toHaveLength(1);
  });

  it('when the router fails, sections are guessed from the question', async () => {
    keys({ NVIDIA_API_KEY: 'n', GROQ_API_KEY: 'g' });
    const s = stubFetch([
      {
        match: NV,
        respond: (_u, init) => (isStream(init) ? new Response('', { status: 500 }) : done('not json at all')),
      },
      { match: GROQ, respond: (_u, init) => (isStream(init) ? sse(['From Groq.']) : done('garbage')) },
    ]);
    restore = s.restore;
    const r = await ask({ question: 'Which certificates does he hold?', token: 'ok-3' }, '198.51.100.41');
    expect(JSON.parse(r.text.split('\n')[0]!).sections.map((x: { key: string }) => x.key)).toContain(
      'certificates',
    );
    expect(r.text).toContain('From Groq.'); // answer fell back to Groq
  });

  it('spam check, 10 questions per visitor per hour, and the daily cap', async () => {
    keys({ NVIDIA_API_KEY: 'n', NEXT_PUBLIC_RECAPTCHA_SITE_KEY: 'site-key' });
    const s = stubFetch([
      { match: NV, respond: (_u, init) => (isStream(init) ? sse(['ok']) : done('{"sections":["about"]}')) },
    ]);
    restore = s.restore;
    expect((await ask({ question: 'Hi there?', token: 'bad' }, '198.51.100.50')).status).toBe(403);
    expect((await ask({ question: 'Hi there?' }, '198.51.100.50')).status).toBe(403);
    for (let i = 0; i < 8; i++)
      expect((await ask({ question: 'Hi there?', token: 'ok-x' }, '198.51.100.51')).status).toBe(200);
    expect((await ask({ question: 'Hi there?', token: 'ok-x' }, '198.51.100.51')).status).toBe(200);
    expect((await ask({ question: 'Hi there?', token: 'ok-x' }, '198.51.100.51')).status).toBe(200);
    expect((await ask({ question: 'Hi there?', token: 'ok-x' }, '198.51.100.51')).status).toBe(429); // 11th
    // daily cap from the CMS
    expect(
      (await call(adminSiteAi.PUT, { method: 'PUT', headers: H, body: { enabled: true, dailyCap: 0 } }))
        .status,
    ).toBe(200);
    const capped = await ask({ question: 'Hi there?', token: 'ok-y' }, '198.51.100.52');
    expect(capped.status).toBe(429);
    expect(capped.json.error?.message).toMatch(/for today/);
    // switched off in the CMS
    await call(adminSiteAi.PUT, { method: 'PUT', headers: H, body: { enabled: false, dailyCap: 200 } });
    expect((await ask({ question: 'Hi there?', token: 'ok-z' }, '198.51.100.53')).status).toBe(503);
    await call(adminSiteAi.PUT, { method: 'PUT', headers: H, body: { enabled: true, dailyCap: 200 } });
    delete process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY;
    // answers are counted for System check → Usage
    const u = await (await testDb()).collection('usage').findOne({});
    expect(u?.siteai).toBeGreaterThan(0);
  });

  it('CMS settings: status, validation, owner only', async () => {
    keys({ NVIDIA_API_KEY: 'n' });
    const g = await call(adminSiteAi.GET, { headers: H });
    expect(g.json).toMatchObject({
      settings: { enabled: true, dailyCap: 200 },
      providers: [{ id: 'nvidia', label: 'NVIDIA Nemotron', model: 'nvidia/nemotron-3-ultra-550b-a55b' }],
    });
    expect(
      (await call(adminSiteAi.PUT, { method: 'PUT', headers: H, body: { enabled: true, dailyCap: -1 } }))
        .status,
    ).toBe(400);
    expect((await call(adminSiteAi.GET, { headers: bearer((await tokenFor()).token) })).status).toBe(403);
  });

  it('enforces the daily website AI allowance per source IP', async () => {
    keys({ NVIDIA_API_KEY: 'n' });
    const s = stubFetch([
      { match: NV, respond: (_u, init) => (isStream(init) ? sse(['ok']) : done('{"sections":["about"]}')) },
    ]);
    restore = s.restore;
    const ip = '198.51.100.60';
    const req = new Request('http://localhost:3000', { headers: { 'x-forwarded-for': ip } });
    const key = `siteai-ip-day:${ipKey(req)}`;
    for (let i = 0; i < 20; i++) await rateLimits.consume(key, 20, 86_400);

    const blocked = await ask({ question: 'Hi there?', token: 'ok-day-limit' }, ip);
    expect(blocked.status).toBe(429);
    expect(blocked.json.error?.message).toMatch(/daily limit for this network/);
    expect(s.calls).toHaveLength(0);
    expect((await ask({ question: 'Hi there?', token: 'ok-other-ip' }, '198.51.100.61')).status).toBe(200);
  });
});

describe('CMS AI assistant chat', () => {
  it('streams an answer using the chosen sections of the draft', async () => {
    keys({ GROQ_API_KEY: 'g' });
    let sent = '';
    const s = stubFetch([
      {
        match: GROQ,
        respond: (_u, init) => {
          sent = String(init?.body);
          return sse(['Here is ', 'a bio.']);
        },
      },
    ]);
    restore = s.restore;
    const r = await call(chat.POST, {
      method: 'POST',
      headers: H,
      body: { messages: [{ role: 'user', content: 'Write a bio' }], sections: ['about'], tone: 'Friendly' },
    });
    expect(r.status).toBe(200);
    expect(r.text).toBe('Here is a bio.');
    const req = JSON.parse(sent) as { messages: Array<{ role: string; content: string }> };
    expect(req.messages[0]!.content).toContain('### About');
    expect(req.messages[0]!.content).not.toContain('### Projects');
    expect(req.messages[0]!.content).toContain('Tone: Friendly');
    expect(req.messages.at(-1)).toEqual({ role: 'user', content: 'Write a bio' });
  });

  it('no section chosen = the whole site; bad input and no key are refused', async () => {
    expect(
      (
        await call(chat.POST, {
          method: 'POST',
          headers: H,
          body: { messages: [{ role: 'user', content: 'x' }] },
        })
      ).status,
    ).toBe(503);
    keys({ GROQ_API_KEY: 'g' });
    let sent = '';
    const s = stubFetch([
      {
        match: GROQ,
        respond: (_u, init) => {
          sent = String(init?.body);
          return sse(['ok']);
        },
      },
    ]);
    restore = s.restore;
    await call(chat.POST, {
      method: 'POST',
      headers: H,
      body: { messages: [{ role: 'user', content: 'x' }] },
    });
    expect(sent).toContain('### Projects');
    expect(sent).toContain('### About');
    expect(
      (await call(chat.POST, { method: 'POST', headers: H, body: { messages: [], sections: ['nope'] } }))
        .status,
    ).toBe(400);
  });
});
