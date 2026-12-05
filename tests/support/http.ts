import { vi } from 'vitest';

type Handler = (req: Request, ctx: { params: Promise<Record<string, unknown>> }) => Promise<Response>;

/** Calls a Next.js route handler directly with a real Request (same code path as production). */
export async function call(
  handler: unknown,
  opts: {
    method?: string;
    path?: string;
    body?: unknown;
    raw?: BodyInit;
    headers?: Record<string, string>;
    params?: Record<string, unknown>;
  } = {},
) {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  let body: BodyInit | undefined = opts.raw;
  if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers['content-type'] ??= 'application/json';
  }
  headers['x-forwarded-for'] ??= '203.0.113.7';
  const req = new Request(`http://localhost:3000${opts.path ?? '/'}`, {
    method: opts.method ?? 'GET',
    headers,
    body,
  });
  const res = await (handler as Handler)(req, { params: Promise.resolve(opts.params ?? {}) });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  return {
    status: res.status,
    headers: res.headers,
    json: json as Record<string, unknown> & {
      error?: { code: string; message: string; fields?: Record<string, string> };
    },
    text,
  };
}

type Stub = { match: RegExp; respond: (url: string, init?: RequestInit) => Response | Promise<Response> };
export type Recorded = { url: string; body: string };

/**
 * Stubs OUTBOUND third-party HTTP (Resend, Telegram, Turnstile, Gemini) at the fetch boundary.
 * Every other request (Firebase Auth emulator, MongoDB is not HTTP) goes through untouched.
 * Returns the recorded calls so tests can assert what would have been sent.
 */
export function stubFetch(stubs: Stub[]) {
  const original = globalThis.fetch;
  const calls: Recorded[] = [];
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const s = stubs.find((x) => x.match.test(url));
    if (!s) return original(input, init);
    calls.push({
      url,
      body:
        typeof init?.body === 'string'
          ? init.body
          : init?.body instanceof URLSearchParams
            ? init.body.toString()
            : '',
    });
    return s.respond(url, init);
  });
  return { calls, restore: () => spy.mockRestore() };
}

export const ok = (body: unknown = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
