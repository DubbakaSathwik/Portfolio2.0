'use client';
/** Publish (REQ-105): review what changed, publish the draft to the live site (no redeploy), or discard. */
import { useState } from 'react';
import { type SectionKey } from '@/lib/content/schema';
import { api, errMsg } from '../api';
import { useNav } from '../nav';
import { SECTIONS_UI } from '../schema-ui';
import { CHANGE_LABEL, useCms } from '../store';

const areaName = (k: string) =>
  k.startsWith('sections.') ? (SECTIONS_UI[k.slice(9) as SectionKey]?.name ?? k) : (CHANGE_LABEL[k] ?? k);

export function PublishPage() {
  const S = useCms();
  const N = useNav();
  const [state, setState] = useState<'idle' | 'run' | 'done'>('idle');
  const [msg, setMsg] = useState('');
  const [confirm, setConfirm] = useState<'publish' | 'discard' | null>(null);
  const n = S.changed.length;
  const pending = S.save !== 'idle' && S.save !== 'saved';

  const publish = async () => {
    if (confirm !== 'publish') {
      setConfirm('publish');
      return;
    }
    setConfirm(null);
    setState('run');
    setMsg('');
    try {
      if (pending && !(await S.flush()))
        throw new Error('Your latest edits could not be saved. Fix the note at the top of the page first.');
      const r = await api<{ version: number; telegram: string }>('content/publish', {
        method: 'POST',
        body: { version: S.getVersion() },
      });
      await S.refreshChanges();
      S.clearLog();
      setState('done');
      setMsg(
        `Live now (version ${r.version}). The site, its pages, sitemap and robots.txt updated without a redeploy.${r.telegram === 'sent' ? ' Telegram alert sent.' : ''}`,
      );
    } catch (e) {
      setState('idle');
      setMsg(errMsg(e));
    }
  };
  const discard = async () => {
    if (confirm !== 'discard') {
      setConfirm('discard');
      return;
    }
    setConfirm(null);
    try {
      await api('content/discard', { method: 'POST', body: { version: S.getVersion() } });
      await S.reload();
      S.clearLog();
      setMsg('');
      S.toast('Draft reset to the live site. A restore point of your changes was saved.');
    } catch (e) {
      setMsg(errMsg(e));
    }
  };

  return (
    <div className="c-card">
      <div className="c-card-h">
        <h3 className="c-h3">Unpublished changes</h3>
        <span className="c-pill">{n ? `${n} unpublished` : 'All published'}</span>
      </div>
      {S.changed.map((k) => (
        <div key={k} className="c-chg">
          <p>{areaName(k)}</p>
          <small>{S.log.find((l) => l.where.startsWith(areaName(k)))?.at ?? 'changed'}</small>
        </div>
      ))}
      {S.log.length > 0 && (
        <details>
          <summary className="c-mut sm">Edits in this session ({S.log.length})</summary>
          {S.log.map((c) => (
            <div key={c.where} className="c-chg">
              <p>{c.where}</p>
              <small>{c.at}</small>
            </div>
          ))}
        </details>
      )}
      {!n && state !== 'done' && <p className="c-mut sm">The live site matches your draft.</p>}
      {S.publishedVersion === null && (
        <p className="c-mut sm">
          Nothing has been published yet: visitors currently see the built-in starter content.
        </p>
      )}
      {state === 'run' && (
        <>
          <div className="c-prog">
            <i></i>
          </div>
          <p className="c-mut sm c-spin">Publishing…</p>
        </>
      )}
      {state === 'done' && <p className="c-ok">{msg}</p>}
      {state !== 'done' && msg && <p className="c-err">{msg}</p>}
      {S.save === 'invalid' && (
        <p className="c-err">
          Some fields need fixing before you can publish.{' '}
          <button type="button" className="c-link" onClick={() => N.go('content')}>
            Open Content
          </button>
        </p>
      )}
      {confirm === 'publish' && (
        <p className="c-mut sm">
          A restore point of the current live site is saved first. Tap Publish now again to confirm.
        </p>
      )}
      {confirm === 'discard' && (
        <p className="c-mut sm">
          This throws away every unpublished change (a restore point keeps a copy). Tap Discard all again to
          confirm.
        </p>
      )}
      <div className="c-step-f">
        <button
          type="button"
          className="c-btn ghost"
          onClick={() => void discard()}
          disabled={!n || state === 'run' || S.publishedVersion === null}
        >
          {confirm === 'discard' ? 'Tap again to discard' : 'Discard all'}
        </button>
        <span className="grow"></span>
        <button
          type="button"
          className="c-btn pri"
          onClick={() => void publish()}
          disabled={state === 'run' || S.save === 'invalid' || S.save === 'conflict' || (!n && !pending)}
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 16V4" />
            <path d="m6 10 6-6 6 6" />
            <path d="M4 20h16" />
          </svg>
          <span>{confirm === 'publish' ? 'Tap again to publish' : 'Publish now'}</span>
        </button>
      </div>
    </div>
  );
}
