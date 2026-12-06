import 'server-only';
import { env } from '../env';
import { ApiError } from '../http/errors';
import { fetchFailure } from '../http/fetch-error';
import { log } from '../log';
import { usage } from '../repositories/usage';

/**
 * Language models behind one interface (owner choice 2026-12-05): NVIDIA Nemotron (website AI),
 * Groq (fast, used first in the CMS) and Gemini (optional). All three speak the OpenAI-compatible
 * chat-completions protocol, so one client covers them. A failing provider (network, timeout,
 * quota, 5xx, refused key) hands over to the next one in the chain.
 */
export type ProviderId = 'nvidia' | 'groq' | 'gemini';
export type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };
export type Use = 'cms' | 'site-router' | 'site-answer';

type Provider = { id: ProviderId; label: string; url: string; key: string; model: string };

export const PROVIDER_LABEL: Record<ProviderId, string> = {
  nvidia: 'NVIDIA Nemotron',
  groq: 'Groq',
  gemini: 'Google Gemini',
};

export function provider(id: ProviderId, use: Use = 'cms'): Provider | null {
  const e = env();
  if (id === 'nvidia' && e.NVIDIA_API_KEY)
    return {
      id,
      label: PROVIDER_LABEL[id],
      url: 'https://integrate.api.nvidia.com/v1',
      key: e.NVIDIA_API_KEY,
      model: use === 'site-router' ? e.NVIDIA_ROUTER_MODEL || e.NVIDIA_MODEL : e.NVIDIA_MODEL,
    };
  if (id === 'groq' && e.GROQ_API_KEY)
    return {
      id,
      label: PROVIDER_LABEL[id],
      url: 'https://api.groq.com/openai/v1',
      key: e.GROQ_API_KEY,
      model: e.GROQ_MODEL,
    };
  if (id === 'gemini' && e.GEMINI_API_KEY)
    return {
      id,
      label: PROVIDER_LABEL[id],
      url: 'https://generativelanguage.googleapis.com/v1beta/openai',
      key: e.GEMINI_API_KEY,
      model: e.GEMINI_MODEL,
    };
  return null;
}

/** Provider order per use: the CMS prefers Groq (fast); the website prefers NVIDIA Nemotron. */
export const CHAINS: Record<Use, ProviderId[]> = {
  cms: ['groq', 'nvidia', 'gemini'],
  'site-router': ['nvidia', 'groq', 'gemini'],
  'site-answer': ['nvidia', 'groq', 'gemini'],
};
export const configured = (use: Use) =>
  CHAINS[use].map((id) => provider(id, use)).filter(Boolean) as Provider[];

/** timeoutMs is the budget for the whole chain (Netlify stops a function after about 26 s). */
type Opts = { maxTokens: number; temperature?: number; timeoutMs: number; json?: boolean };
const MIN_TRY_MS = 2500;

/** Errors worth trying the next provider for (anything but our own bad request). */
class ProviderError extends Error {
  constructor(
    message: string,
    readonly retry: boolean,
  ) {
    super(message);
  }
}

async function post(p: Provider, msgs: ChatMsg[], o: Opts, stream: boolean): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`${p.url}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
      body: JSON.stringify({
        model: p.model,
        messages: msgs,
        max_tokens: o.maxTokens,
        temperature: o.temperature ?? 0.6,
        stream,
        ...(o.json && p.id !== 'nvidia' ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(o.timeoutMs),
    });
  } catch (err) {
    const f = fetchFailure(err, p.label, Math.round(o.timeoutMs / 1000));
    log.warn('llm.unreachable', { provider: p.id, code: f.code });
    throw new ProviderError(f.message, true);
  }
  if (!r.ok) {
    log.warn('llm.rejected', { provider: p.id, status: r.status });
    const why =
      r.status === 429
        ? `${p.label}: the quota is used up for now.`
        : r.status === 404
          ? `${p.label}: the model "${p.model}" does not exist.`
          : r.status === 401 || r.status === 403
            ? `${p.label} refused the API key.`
            : `${p.label} answered ${r.status}.`;
    throw new ProviderError(why, true);
  }
  return r;
}

/** Reasoning models may think out loud in <think>…</think>; visitors only see the answer. */
export const stripThinking = (s: string) => s.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();

/** One complete answer, trying each configured provider in turn. */
export async function complete(
  use: Use,
  msgs: ChatMsg[],
  o: Opts,
): Promise<{ text: string; provider: ProviderId }> {
  const ps = configured(use);
  if (!ps.length)
    throw new ApiError('NOT_CONFIGURED', 'No AI provider is set up yet (NVIDIA, Groq or Gemini key).');
  const errors: string[] = [];
  const deadline = Date.now() + o.timeoutMs;
  for (const p of ps) {
    const left = deadline - Date.now();
    if (left < MIN_TRY_MS) break;
    try {
      const r = await post(p, msgs, { ...o, timeoutMs: left }, false);
      await usage.bump(use === 'cms' ? 'ai' : 'siteai');
      const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const text = stripThinking(j.choices?.[0]?.message?.content ?? '');
      if (!text) throw new ProviderError(`${p.label} sent an empty answer.`, true);
      return { text, provider: p.id };
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      errors.push(err.message);
    }
  }
  throw new ApiError(
    'UPSTREAM_FAILED',
    `The AI did not answer. ${errors.join(' ')} See System check → AI.`.slice(0, 600),
  );
}

/**
 * Streams an answer as text chunks. Falls back to the next provider only before the first
 * chunk; after that, a failure ends the stream with what was written.
 */
export async function* streamChat(
  use: Use,
  msgs: ChatMsg[],
  o: Opts,
  onProvider?: (id: ProviderId) => void,
): AsyncGenerator<string> {
  const ps = configured(use);
  if (!ps.length)
    throw new ApiError('NOT_CONFIGURED', 'No AI provider is set up yet (NVIDIA, Groq or Gemini key).');
  const errors: string[] = [];
  const deadline = Date.now() + o.timeoutMs;
  for (const p of ps) {
    const left = deadline - Date.now();
    if (left < MIN_TRY_MS) break;
    let r: Response;
    try {
      r = await post(p, msgs, { ...o, timeoutMs: left }, true);
    } catch (err) {
      if (!(err instanceof ProviderError)) throw err;
      errors.push(err.message);
      continue;
    }
    await usage.bump(use === 'cms' ? 'ai' : 'siteai');
    onProvider?.(p.id);
    yield* readSse(r);
    return;
  }
  throw new ApiError(
    'UPSTREAM_FAILED',
    `The AI did not answer. ${errors.join(' ')} See System check → AI.`.slice(0, 600),
  );
}

/**
 * Removes <think>…</think> from a stream of text pieces. Tags can be split across pieces
 * ("<thi" + "nk>"), so a tail that could be the start of a tag is held back until the next piece.
 */
export class ThinkFilter {
  private carry = '';
  private thinking = false;
  private started = false;
  push(piece: string): string {
    let s = this.carry + piece;
    this.carry = '';
    let out = '';
    for (;;) {
      const tag = this.thinking ? '</think>' : '<think>';
      const at = s.indexOf(tag);
      if (at >= 0) {
        if (!this.thinking) out += s.slice(0, at);
        s = s.slice(at + tag.length);
        this.thinking = !this.thinking;
        continue;
      }
      // keep a tail that might be the beginning of the tag
      let keep = 0;
      for (let n = Math.min(tag.length - 1, s.length); n > 0; n--)
        if (tag.startsWith(s.slice(-n))) {
          keep = n;
          break;
        }
      if (!this.thinking) out += s.slice(0, s.length - keep);
      this.carry = s.slice(s.length - keep);
      break;
    }
    if (!this.started) out = out.replace(/^\s+/, '');
    if (out) this.started = true;
    return out;
  }
  /** what is left at the end of the stream */
  end(): string {
    const rest = this.thinking ? '' : this.carry;
    this.carry = '';
    return this.started ? rest : rest.trimStart();
  }
}

/** OpenAI-style server-sent events → text, with <think> sections removed. */
async function* readSse(r: Response): AsyncGenerator<string> {
  const reader = r.body!.getReader();
  const dec = new TextDecoder();
  const think = new ThinkFilter();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          const rest = think.end();
          if (rest) yield rest;
          return;
        }
        let piece = '';
        try {
          piece =
            (JSON.parse(data) as { choices?: Array<{ delta?: { content?: string | null } }> }).choices?.[0]
              ?.delta?.content ?? '';
        } catch {
          continue;
        }
        const out = think.push(piece);
        if (out) yield out;
      }
    }
    const rest = think.end();
    if (rest) yield rest;
  } finally {
    reader.releaseLock();
  }
}

/** The first JSON object in a model's answer (models sometimes wrap it in prose or fences). */
export function firstJson(text: string): unknown {
  const s = text.indexOf('{');
  const e = text.lastIndexOf('}');
  if (s < 0 || e <= s) throw new Error('no JSON object');
  return JSON.parse(text.slice(s, e + 1));
}
