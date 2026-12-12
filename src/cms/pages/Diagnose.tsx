'use client';
/**
 * System check → Diagnostics (owner request 2026-12-10): why the server is failing, in plain text.
 *  1. "Recent server errors": errors the server hit while answering requests (kept 14 days, same
 *     error = one row with a counter; secrets are removed before they are stored).
 *  2. "Failed requests in this browser": every call the CMS made that did not succeed, marking a
 *     host failure (no app JSON: the server function crashed or timed out) apart from our own
 *     errors. This list still works when the admin routes themselves cannot answer.
 * The module-load and environment checks live in the System check list above.
 */
import { useState, useSyncExternalStore } from 'react';
import { api, errMsg, failedClear, failedSnapshot, failedSubscribe } from '../api';
import { useCms } from '../store';
import { fmtWhen, useApi } from '../types';

type Row = {
  id: string;
  route: string;
  kind: 'unhandled' | 'config' | 'upstream';
  error: string;
  count: number;
  firstAt: string;
  lastAt: string;
};
const KIND: Record<Row['kind'], string> = {
  unhandled: 'Unexpected error',
  config: 'Settings error',
  upstream: 'Service error',
};

export function DiagnoseCard() {
  const S = useCms();
  const calls = useSyncExternalStore(failedSubscribe, failedSnapshot, failedSnapshot);
  const errs = useApi<{ items: Row[] }>('errors');
  const [busy, setBusy] = useState(false);
  const rows = errs.data?.items ?? [];

  const clear = async () => {
    setBusy(true);
    try {
      await api('errors', { method: 'DELETE' });
      await errs.reload();
      S.toast('Error list cleared');
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const report = () =>
    [
      `Diagnostics ${new Date().toISOString()}`,
      '',
      'Recent server errors:',
      ...(rows.length
        ? rows.map((r) => `${r.lastAt} ${KIND[r.kind]} ${r.route} x${r.count}: ${r.error}`)
        : [errs.err ? `(could not load: ${errs.err})` : '(none)']),
      '',
      'Failed requests in this browser:',
      ...(calls.length
        ? calls.map((c) => `${c.at} ${c.method} ${c.path} -> ${c.status} [${c.kind}] ${c.code} ${c.message}`)
        : ['(none)']),
    ].join('\n');

  return (
    <div className="c-card">
      <div className="c-card-h">
        <div>
          <h3 className="c-h3">Diagnostics</h3>
          <small className="c-mut sm">
            Why the server fails, in plain text. Error names and messages only, never key values.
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
          <button
            type="button"
            className="c-btn pri sm"
            onClick={() => void errs.reload()}
            disabled={errs.loading}
          >
            {errs.loading ? <span className="c-spin">Loading…</span> : 'Refresh'}
          </button>
        </div>
      </div>

      <h4 className="c-h3">
        Recent server errors{' '}
        {rows.length > 0 && (
          <button type="button" className="c-btn ghost sm" onClick={() => void clear()} disabled={busy}>
            Clear
          </button>
        )}
      </h4>
      {errs.err ? (
        <p className="c-err">
          The error list could not be loaded: {errs.err} (If this is a host error, the server function itself
          is failing: open Netlify → Logs &amp; metrics → Functions.)
        </p>
      ) : rows.length === 0 ? (
        <p className="c-mut sm">None in the last 14 days.</p>
      ) : (
        <ul className="c-ul">
          {rows.map((r) => (
            <li key={r.id}>
              <span className="c-pill bad">{KIND[r.kind]}</span> <code>{r.route}</code>{' '}
              <small className="c-mut">
                {r.count > 1 ? `${r.count} times, last ` : ''}
                {fmtWhen(r.lastAt)}
              </small>
              <div className="c-mut sm">{r.error}</div>
            </li>
          ))}
        </ul>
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
