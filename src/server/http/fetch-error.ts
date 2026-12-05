import 'server-only';

/**
 * Why an outbound fetch threw, in words the owner can act on (no URLs or secrets). Node's fetch
 * reports timeouts as TimeoutError/AbortError and network failures as a TypeError whose `cause`
 * carries a code such as ENOTFOUND or ECONNRESET.
 */
export function fetchFailure(
  err: unknown,
  service: string,
  timeoutSec: number,
): { code: string; message: string } {
  const e = err as { name?: string; cause?: { code?: string; name?: string } };
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError')
    return { code: 'TIMEOUT', message: `${service} took longer than ${timeoutSec} seconds to answer.` };
  const code = String(e?.cause?.code ?? e?.cause?.name ?? 'NETWORK').slice(0, 40);
  const why: Record<string, string> = {
    ENOTFOUND: 'the server name could not be found (no internet connection or DNS problem)',
    EAI_AGAIN: 'the server name could not be looked up right now (DNS problem)',
    ECONNREFUSED: 'the connection was refused',
    ECONNRESET: 'the connection was cut (often a firewall, VPN, proxy or antivirus)',
    ETIMEDOUT: 'the connection timed out (network or firewall)',
    UND_ERR_CONNECT_TIMEOUT: 'the connection timed out (network or firewall)',
    CERT_HAS_EXPIRED: 'a security certificate problem (often a proxy or antivirus inspecting HTTPS)',
    UNABLE_TO_VERIFY_LEAF_SIGNATURE:
      'a security certificate problem (often a proxy or antivirus inspecting HTTPS)',
    SELF_SIGNED_CERT_IN_CHAIN: 'a security certificate problem (often a proxy or antivirus inspecting HTTPS)',
  };
  return {
    code,
    message: `${service} could not be reached (${code}): ${why[code] ?? 'a network error'}.`,
  };
}
