import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP, type LookupFunction } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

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

async function publicAddresses(u: URL): Promise<string[] | null> {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal')) return null;
  const addrs = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) return null;
  return addrs.map((a) => a.address);
}

/** Pin every connection attempt to one of the public addresses checked for this DNS answer. */
function pinnedLookup(address: string): LookupFunction {
  const family = isIP(address);
  return ((_hostname: string, options: { all?: boolean }, callback: (...args: unknown[]) => void) => {
    if (options?.all) callback(null, [{ address, family }]);
    else callback(null, address, family);
  }) as unknown as LookupFunction;
}

type LinkResponse = { status: number; location: string | null };

function requestPinned(url: URL, address: string, method: 'HEAD' | 'GET'): Promise<LinkResponse> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = send(url, { method, headers: { host: url.host }, lookup: pinnedLookup(address) }, (res) => {
      const result = { status: res.statusCode ?? 0, location: res.headers.location ?? null };
      // Never download a response body; the checker needs only status and redirect headers.
      res.destroy();
      resolve(result);
    });
    req.setTimeout(8_000, () => req.destroy(new Error('link check timeout')));
    req.once('error', reject);
    req.end();
  });
}

export async function checkLink(raw: string): Promise<LinkResult> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { url: raw, ok: false, status: null, note: 'Not a valid link' };
  }
  for (let hop = 0; hop <= 3; hop++) {
    const addresses = await publicAddresses(url);
    if (!addresses) return { url: raw, ok: false, status: null, note: 'Host not allowed or not found' };
    try {
      const address = addresses[0]!;
      let r = await requestPinned(url, address, 'HEAD');
      if (r.status === 405 || r.status === 403 || r.status === 501)
        r = await requestPinned(url, address, 'GET');
      if (r.status >= 300 && r.status < 400 && r.location) {
        url = new URL(r.location, url);
        continue;
      }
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
