'use client';
/**
 * System check → Diagnostics (owner request 2026-12-10): shows why the server is failing, even when
 * the admin routes themselves cannot answer.
 *  1. "Server load check" calls /api/v1/diag, a separate public route that tries to load each
 *     server module and reports the exact error (name, code, first line; never keys or values).
 *  2. "Failed requests in this browser" lists every call the CMS made that did not succeed, and
 *     says whether the app answered with its own error or the host failed before the app ran.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { failedClear, failedSnapshot, failedSubscribe } from '../api';
import { useCms } from '../store';
import { fmtWhen } from '../types';

type Probe = { module: string; ok: boolean; name?: string; code?: string; message?: string };
type Diag = { node: string; results: Probe[] };

export function DiagnoseCard() {
  const S = useCms();
  const calls = useSyncExternalStore(failedSubscribe, failedSnapshot, failedSnapshot);
  const [diag, setDiag] = useState<Diag | null>(null);
  const [state, setState] = useState<'busy' | 'done' | 'error'>('busy');
  const [note, setNote] = useState('');

  const load = useCallback(
    (alive: () => boolean) =>
      fetch('/api/v1/diag', { cache: 'no-store' })
        .then(async (r) => {
          const json = (r.headers.get('content-type') ?? '').includes('json');
          if (!alive()) return;
          if (!r.ok || !json) {
            setDiag(null);
            setNote(
              `The check itself failed: HTTP ${r.status}${json ? '' : ' (no JSON: the host failed before the app ran)'}. Open Netlify → Logs & metrics → Functions for the error text.`,
            );
            setState('error');
            return;
          }
          const d = (await r.json()) as Diag;
          if (!alive()) return;
          setDiag(d);
          setState('done');
        })
        .catch(() => {
          if (!alive()) return;
          setDiag(null);
          setNote('Could not reach the server.');
          setState('error');
        }),
    [],
  );
  useEffect(() => {
    let alive = true;
    void load(() => alive);
    return () => {
      alive = false;
    };
  }, [load]);
  const rerun = () => {
    setState('busy');
    setNote('');
    void load(() => true);
  };

  const bad = diag?.results.filter((p) => !p.ok) ?? [];
  const report = () =>
    [
      `Diagnostics ${new Date().toISOString()}`,
      diag ? `Node ${diag.node}` : note,
      ...(diag?.results ?? []).map(
        (p) =>
          `${p.ok ? 'OK  ' : 'FAIL'} ${p.module}${p.ok ? '' : `: ${p.name ?? ''} ${p.code ?? ''} ${p.message ?? ''}`}`,
      ),
      '',
      'Failed requests in this browser:',
      ...calls.map((c) => `${c.at} ${c.method} ${c.path} -> ${c.status} [${c.kind}] ${c.code} ${c.message}`),
    ].join('\n');

  return (
    <div className="c-card">
      <div className="c-card-h">
        <div>
          <h3 className="c-h3">Diagnostics</h3>
          <small className="c-mut sm">
            Why the server fails, in plain text. Shows error names and messages only, never key values.
          </small>
        </div>
        <div className="c-row wrap">
          <button
            type="button"
            className="c-btn ghost sm"
            onClick={() =>
              void navigator.clipboard.writeText(report()).then(
                () => S.toast('Diagnostics copied'),
                () => S.toast('Copy is blocked here'),
              )
            }
          >
            Copy report
          </button>
          <button type="button" className="c-btn pri sm" onClick={rerun} disabled={state === 'busy'}>
            {state === 'busy' ? <span className="c-spin">Checking…</span> : 'Run again'}
          </button>
        </div>
      </div>

      <h4 className="c-h3">Server load check</h4>
      {note && <p className="c-err">{note}</p>}
      {diag && (
        <>
          <p className="c-mut sm">
            Node {diag.node}.{' '}
            {bad.length
              ? `${bad.length} server module${bad.length > 1 ? 's' : ''} could not be loaded:`
              : 'Every server module loaded.'}
          </p>
          <ul className="c-ul">
            {diag.results.map((p) => (
              <li key={p.module}>
                <span className={p.ok ? 'c-pill ok' : 'c-pill bad'}>{p.ok ? 'OK' : 'Failed'}</span>{' '}
                <code>{p.module}</code>
                {!p.ok && (
                  <div className="c-mut sm">
                    {[p.name, p.code].filter(Boolean).join(' · ')} {p.message}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <h4 className="c-h3">
        Failed requests in this browser{' '}
        {calls.length > 0 && (
          <button type="button" className="c-btn ghost sm" onClick={failedClear}>
            Clear
          </button>
        )}
      </h4>
      {calls.length === 0 ? (
        <p className="c-mut sm">None since this page was opened.</p>
      ) : (
        <ul className="c-ul">
          {calls.map((c, i) => (
            <li key={`${c.at}-${i}`}>
              <span className="c-pill bad">{c.status || 'No reply'}</span>{' '}
              <code>
                {c.method} {c.path}
              </code>{' '}
              <small className="c-mut">{fmtWhen(c.at)}</small>
              <div className="c-mut sm">
                {c.kind === 'host' ? 'Host error. ' : c.kind === 'offline' ? 'No answer. ' : `${c.code}. `}
                {c.message}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
