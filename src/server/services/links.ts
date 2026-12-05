import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Link checker (REQ-117). Only http(s) URLs on public hosts are fetched: private, loopback,
 * link-local and metadata addresses are refused (SSRF protection), and redirects are followed
 * manually so every hop is checked. HEAD first, GET fallback; 8 s timeout; at most 3 redirects.
 */
export type LinkResult = { url: string; ok: boolean; status: number | null; note: string };

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const p = ip.split('.').map(Number);
    const [a = 0, b = 0] = p;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
  return (
    v === '::' ||
    v === '::1' ||
    v.startsWith('fc') ||
    v.startsWith('fd') ||
    v.startsWith('fe8') ||
    v.startsWith('fe9') ||
    v.startsWith('fea') ||
    v.startsWith('feb')
  );
}

async function publicHost(u: URL): Promise<boolean> {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) return false;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
}

export async function checkLink(raw: string): Promise<LinkResult> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { url: raw, ok: false, status: null, note: 'Not a valid link' };
  }
  for (let hop = 0; hop <= 3; hop++) {
    if (!(await publicHost(url)))
      return { url: raw, ok: false, status: null, note: 'Host not allowed or not found' };
    try {
      let r = await fetch(url, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(8_000) });
      if (r.status === 405 || r.status === 403 || r.status === 501)
        r = await fetch(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(8_000) });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        url = new URL(r.headers.get('location')!, url);
        continue;
      }
      await r.body?.cancel().catch(() => {});
      return {
        url: raw,
        ok: r.status < 400,
        status: r.status,
        note: r.status < 400 ? 'OK' : `HTTP ${r.status}`,
      };
    } catch {
      return { url: raw, ok: false, status: null, note: 'No response (timeout or connection error)' };
    }
  }
  return { url: raw, ok: false, status: null, note: 'Too many redirects' };
}

export async function checkLinks(urls: string[]): Promise<LinkResult[]> {
  const unique = [...new Set(urls)].slice(0, 60);
  const out: LinkResult[] = [];
  for (let i = 0; i < unique.length; i += 6)
    out.push(...(await Promise.all(unique.slice(i, i + 6).map(checkLink))));
  return out;
}
