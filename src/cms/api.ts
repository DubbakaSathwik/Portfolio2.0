'use client';
/**
 * Typed client for /api/v1/admin/*. Every call sends the signed-in user's Firebase ID token;
 * a 401 locks the CMS (session expired or signed out), a 403 means the account is not the owner.
 */
import { cmsAuth } from './firebase';

export class CmsApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

type Listener = (status: 401 | 403, code: string) => void;
let onAuthFail: Listener = () => {};
export const setAuthFailHandler = (l: Listener) => {
  onAuthFail = l;
};

/* ---------- failed calls seen by this browser: shown in System check → Diagnostics ---------- */
export type FailedCall = {
  at: string;
  method: string;
  path: string;
  status: number;
  /** app = our own JSON error; host = the server answered without our JSON (it crashed or timed out
   *  before the app could reply); offline = the request never got an answer. */
  kind: 'app' | 'host' | 'offline';
  code: string;
  message: string;
};
let failed: FailedCall[] = [];
const failListeners = new Set<() => void>();
const noteFailure = (f: Omit<FailedCall, 'at'>) => {
  failed = [{ ...f, at: new Date().toISOString() }, ...failed].slice(0, 40);
  failListeners.forEach((l) => l());
};
export const failedSubscribe = (l: () => void) => {
  failListeners.add(l);
  return () => void failListeners.delete(l);
};
export const failedSnapshot = () => failed;
export const failedClear = () => {
  failed = [];
  failListeners.forEach((l) => l());
};

/* ---------- in-flight requests: drives the CMS activity bar ---------- */
let inFlight = 0;
const busyListeners = new Set<() => void>();
const setBusy = (d: number) => {
  inFlight = Math.max(0, inFlight + d);
  busyListeners.forEach((f) => f());
};
export const busySubscribe = (f: () => void) => {
  busyListeners.add(f);
  return () => void busyListeners.delete(f);
};
export const busyNow = () => inFlight > 0;

async function token(): Promise<string> {
  const u = cmsAuth().currentUser;
  if (!u) throw new CmsApiError(401, 'UNAUTHENTICATED', 'Please sign in again.');
  return u.getIdToken();
}

export async function api<T>(
  path: string,
  o: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    raw?: BodyInit;
    type?: string;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { authorization: `Bearer ${await token()}` };
  let body: BodyInit | undefined;
  if (o.raw !== undefined) {
    body = o.raw;
    if (o.type) headers['content-type'] = o.type;
  } else if (o.body !== undefined) {
    body = JSON.stringify(o.body);
    headers['content-type'] = 'application/json';
  }
  let r: Response;
  setBusy(1);
  try {
    r = await fetch(`/api/v1/admin/${path}`, { method: o.method ?? 'GET', headers, body, cache: 'no-store' });
  } catch {
    setBusy(-1);
    noteFailure({
      method: o.method ?? 'GET',
      path: `admin/${path}`,
      status: 0,
      kind: 'offline',
      code: 'OFFLINE',
      message: 'No answer from the server (offline, blocked or timed out).',
    });
    throw new CmsApiError(
      0,
      'OFFLINE',
      'You seem to be offline. Your changes are kept on this page; try again.',
    );
  }
  try {
    return await readResponse<T>(r, `${o.method ?? 'GET'} admin/${path}`);
  } finally {
    setBusy(-1);
  }
}

async function readResponse<T>(r: Response, what: string): Promise<T> {
  if (r.status === 401 || r.status === 403) {
    const code =
      (
        (await r
          .clone()
          .json()
          .catch(() => null)) as { error?: { code?: string } } | null
      )?.error?.code ?? '';
    onAuthFail(r.status, code);
  }
  const ct = r.headers.get('content-type') ?? '';
  if (!r.ok) {
    const j = ct.includes('json')
      ? ((await r.json().catch(() => ({}))) as {
          error?: { code?: string; message?: string; fields?: Record<string, string> };
        })
      : {};
    const [method = 'GET', ...rest] = what.split(' ');
    const isJson = ct.includes('json') && Boolean(j.error);
    // 401/403 are normal sign-in states, not faults worth listing
    if (r.status !== 401 && r.status !== 403)
      noteFailure({
        method,
        path: rest.join(' '),
        status: r.status,
        kind: isJson ? 'app' : 'host',
        code: j.error?.code ?? (isJson ? 'ERROR' : 'NON_JSON'),
        message: isJson
          ? (j.error?.message ?? '')
          : 'The host answered without our JSON error: the server function failed before the app could reply.',
      });
    throw new CmsApiError(
      r.status,
      j.error?.code ?? 'ERROR',
      j.error?.message ?? `The server answered ${r.status}.`,
      j.error?.fields,
    );
  }
  if (ct.includes('json')) return (await r.json()) as T;
  return (await r.text()) as T;
}

/**
 * POSTs JSON and reads a streamed text answer, calling `onText` with each piece. Errors before the
 * stream starts arrive as normal API errors.
 */
export async function apiStream(
  path: string,
  body: unknown,
  onText: (piece: string) => void,
  signal?: AbortSignal,
): Promise<void> {
  const headers = { authorization: `Bearer ${await token()}`, 'content-type': 'application/json' };
  setBusy(1);
  try {
    let r: Response;
    try {
      r = await fetch(`/api/v1/admin/${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal,
      });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new CmsApiError(0, 'OFFLINE', 'You seem to be offline. Try again.');
    }
    if (!r.ok || !r.body) {
      await readResponse(r, `POST admin/${path}`);
      return;
    }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const t = dec.decode(value, { stream: true });
      if (t) onText(t);
    }
  } finally {
    setBusy(-1);
  }
}

/** Downloads a GET endpoint's response as a file (exports). */
export async function download(path: string, name: string): Promise<void> {
  const r = await fetch(`/api/v1/admin/${path}`, { headers: { authorization: `Bearer ${await token()}` } });
  if (!r.ok) throw new CmsApiError(r.status, 'ERROR', `Export failed (${r.status}).`);
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export type Uploaded = { key: string; url: string; mime: string; size: number; name: string };
const UPLOAD_MAX = 4 * 1024 * 1024;
/** Uploads one file to Netlify Blobs via the media API (type and magic bytes are checked on the server). */
export async function uploadFile(f: File, alt = ''): Promise<Uploaded> {
  if (f.size > UPLOAD_MAX) throw new CmsApiError(413, 'PAYLOAD_TOO_LARGE', `${f.name} is larger than 4 MB.`);
  const q = new URLSearchParams({ name: f.name.slice(0, 120), ...(alt ? { alt } : {}) });
  return api<Uploaded>(`media?${q}`, { method: 'POST', raw: f, type: f.type || 'application/octet-stream' });
}
