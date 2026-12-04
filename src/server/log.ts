import 'server-only';

/**
 * Structured JSON logging. Only explicitly passed, non-sensitive fields are written:
 * never tokens, emails, IPs, message bodies or secrets. Keys matching SENSITIVE are redacted
 * as a safety net.
 */
const SENSITIVE = /token|secret|password|authorization|cookie|email|ip|body|key|uri/i;

type Fields = Record<string, string | number | boolean | null | undefined>;

function clean(fields: Fields = {}): Fields {
  const out: Fields = {};
  for (const [k, v] of Object.entries(fields)) out[k] = SENSITIVE.test(k) ? '[redacted]' : v;
  return out;
}

function write(level: 'info' | 'warn' | 'error', event: string, fields?: Fields) {
  if (process.env.APP_ENV === 'test' && level === 'info') return;
  const line = JSON.stringify({ level, event, at: new Date().toISOString(), ...clean(fields) });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.info(line);
}

export const log = {
  info: (event: string, fields?: Fields) => write('info', event, fields),
  warn: (event: string, fields?: Fields) => write('warn', event, fields),
  error: (event: string, err?: unknown, fields?: Fields) =>
    write('error', event, {
      ...fields,
      errName: err instanceof Error ? err.name : typeof err,
      // Error messages from drivers can contain hostnames or values; keep them short.
      errMessage: err instanceof Error ? err.message.slice(0, 200) : undefined,
    }),
};
