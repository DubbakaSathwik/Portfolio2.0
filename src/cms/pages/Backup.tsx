'use client';
/** Backup & import (REQ-106, REQ-110): exports, import with preview, restore points, weekly server backups. */
import { useState } from 'react';
import { PAGE_SECTIONS } from '@/lib/content/schema';
import { SECTION_LABEL } from '@/lib/site/view';
import { api, download, errMsg } from '../api';
import { useCms } from '../store';
import { fmtDate, fmtWhen, useApi, type Snapshot } from '../types';

type Preview = {
  kind: 'cms' | 'legacy';
  label: string;
  exportedAt: string | null;
  counts: Record<string, number>;
  notes: number;
};
const DL = (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 4v11" />
    <path d="m7 10 5 5 5-5" />
    <path d="M5 20h14" />
  </svg>
);
const stamp = () => new Date().toISOString().slice(0, 10);

/** The old site's backup embeds PDFs as data: URLs; they are not imported, so they are dropped before upload. */
function stripEmbedded(v: unknown): unknown {
  if (typeof v === 'string') return v.length > 20_000 && v.startsWith('data:') ? '' : v;
  if (Array.isArray(v)) return v.map(stripEmbedded);
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stripEmbedded(x)]));
  return v;
}

export function BackupPage() {
  const S = useCms();
  const snaps = useApi<{ items: Snapshot[] }>('snapshots');
  const weekly = useApi<{ items: string[] }>('backups');
  const [imp, setImp] = useState<{ name: string; data?: unknown; preview?: Preview; err?: string } | null>(
    null,
  );
  const [mode, setMode] = useState<'replace' | 'merge'>('merge');
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);

  const exp = (format: string, name: string) => async () => {
    try {
      await download(`export?format=${format}`, name);
      S.toast('Downloaded ' + name);
    } catch (e) {
      S.toast(errMsg(e));
    }
  };
  const exports = [
    {
      t: 'Full backup',
      s: 'All content, Wilder, SEO, settings and your notes (.json, can be imported later)',
      go: exp('json', `portfolio-backup-${stamp()}.json`),
    },
    { t: 'Spreadsheet', s: 'Every item of every section (.csv)', go: exp('csv', `portfolio-${stamp()}.csv`) },
    {
      t: 'Readable copy',
      s: 'All content as a Markdown document (.md)',
      go: exp('md', `portfolio-${stamp()}.md`),
    },
    { t: 'robots.txt', s: 'As it will be after the next publish', go: exp('robots', 'robots.txt') },
    { t: 'sitemap.xml', s: 'Every page link, with images', go: exp('sitemap', 'sitemap.xml') },
    { t: 'llms.txt', s: 'The summary AI assistants read', go: exp('llms', 'llms.txt') },
  ];

  const pick = async (f: File | undefined) => {
    if (!f) return;
    setImp({ name: f.name });
    let data: unknown;
    try {
      data = stripEmbedded(JSON.parse(await f.text()));
    } catch {
      setImp({ name: f.name, err: 'This file is not valid JSON.' });
      return;
    }
    try {
      const preview = await api<Preview>('import', { method: 'POST', body: { mode: 'preview', data } });
      setImp({ name: f.name, data, preview });
      setMode(preview.kind === 'cms' ? 'replace' : 'merge');
    } catch (e) {
      setImp({ name: f.name, err: errMsg(e) });
    }
  };
  const apply = async () => {
    if (!imp?.data) return;
    setBusy('import');
    try {
      await S.flush();
      await api('import', { method: 'POST', body: { mode, version: S.getVersion(), data: imp.data } });
      await S.reload();
      setImp(null);
      void snaps.reload();
      S.toast('Imported into the draft. Review it, then publish.');
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const saveNow = async () => {
    setBusy('snap');
    try {
      await S.flush();
      await api('snapshots', {
        method: 'POST',
        body: {
          reason: `Manual restore point · ${new Date().toLocaleDateString([], { day: 'numeric', month: 'short' })}`,
        },
      });
      void snaps.reload();
      S.toast('Restore point saved');
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const restore = async (s: Snapshot) => {
    if (confirm !== s.id) {
      setConfirm(s.id);
      S.toast('Tap Restore again: your current draft is saved as a restore point first');
      return;
    }
    setBusy(s.id);
    try {
      await S.flush();
      await api(`snapshots/${s.id}/restore`, { method: 'POST', body: { version: S.getVersion() } });
      await S.reload();
      setConfirm(null);
      void snaps.reload();
      S.toast('Restored into the draft. The live site changes when you publish.');
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const runBackup = async () => {
    setBusy('weekly');
    try {
      const r = await api<{ key: string }>('backups/run', { method: 'POST' });
      void weekly.reload();
      S.toast('Backup saved: ' + r.key.replace('weekly/', ''));
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setBusy('');
    }
  };

  const P = imp?.preview;
  const rows = P
    ? [
        PAGE_SECTIONS.filter((k) => (P.counts[k] ?? 0) > 0)
          .map((k) => `${SECTION_LABEL[k]} (${P.counts[k]})`)
          .join(', ') || 'Section text only',
        P.kind === 'cms'
          ? 'Wilder, SEO and settings'
          : 'Wilder, SEO and settings are kept from your current draft',
        P.notes ? `${P.notes} notes` : '',
      ].filter(Boolean)
    : [];

  return (
    <>
      <p className="c-mut">
        Keep a copy of everything, move it to another computer, or bring back an older version. Nothing here
        touches the live website until you publish.
      </p>
      <div className="c-two">
        <div className="c-card">
          <div className="c-card-h">
            <h3 className="c-h3">Export</h3>
          </div>
          <p className="c-mut sm">Downloads are made from your current draft.</p>
          <div className="c-exps">
            {exports.map((x) => (
              <button key={x.t} type="button" className="c-exp" onClick={() => void x.go()}>
                <span className="c-qi">{DL}</span>
                <span>
                  <b>{x.t}</b>
                  <small>{x.s}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="c-col">
          <div className="c-card">
            <h3 className="c-h3">Import</h3>
            <p className="c-mut sm">
              Bring in a backup from this CMS, or the backup file from your old portfolio site; it&apos;s
              converted automatically. You see what it contains before anything changes.
            </p>
            <label className="c-drop">
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 16V5" />
                <path d="m7 10 5-5 5 5" />
                <path d="M5 20h14" />
              </svg>
              <b>Choose a backup file</b>
              <small>.json · from this CMS or the old site</small>
              <input
                className="c-file"
                type="file"
                accept=".json,application/json"
                onChange={(e) => {
                  void pick(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            {imp && !imp.err && !P && <p className="c-mut sm">Reading {imp.name}…</p>}
            {imp?.err && (
              <p className="c-err">
                {imp.name}: {imp.err}
              </p>
            )}
            {P && (
              <div className="c-impbox">
                <div className="c-row">
                  <span className="c-row-l">
                    <b>{imp!.name}</b>
                    <br />
                    <small className="c-mut">
                      {P.label} · {P.exportedAt ? fmtDate(P.exportedAt) : 'unknown date'}
                    </small>
                  </span>
                </div>
                <p className="c-lbl">This file contains</p>
                <ul className="c-ul">
                  {rows.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <div className="c-opts">
                  {(
                    [
                      [
                        'replace',
                        'Replace current',
                        'Swap your draft for the file (a restore point is saved first)',
                      ],
                      ['merge', 'Merge', 'Keep yours, add new items from the file'],
                    ] as const
                  ).map(([k, t, s]) => (
                    <button
                      key={k}
                      type="button"
                      className={'c-opt' + (mode === k ? ' on' : '')}
                      aria-pressed={mode === k}
                      onClick={() => setMode(k)}
                    >
                      <b>{t}</b>
                      <small>{s}</small>
                    </button>
                  ))}
                </div>
                <div className="c-step-f">
                  <button type="button" className="c-btn ghost sm" onClick={() => setImp(null)}>
                    Cancel
                  </button>
                  <span className="grow"></span>
                  <button
                    type="button"
                    className="c-btn pri sm"
                    onClick={() => void apply()}
                    disabled={busy === 'import'}
                  >
                    {busy === 'import' ? <span className="c-spin">Importing…</span> : 'Import'}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="c-card">
            <div className="c-card-h">
              <h3 className="c-h3">Restore points</h3>
              <button
                type="button"
                className="c-btn pri sm"
                onClick={() => void saveNow()}
                disabled={busy === 'snap'}
              >
                {busy === 'snap' ? <span className="c-spin">Saving…</span> : 'Save one now'}
              </button>
            </div>
            {snaps.err && <p className="c-err">{snaps.err}</p>}
            {snaps.data && !snaps.data.items.length && (
              <p className="c-mut sm">
                None yet. One is saved automatically before every publish, import, restore and discard.
              </p>
            )}
            {(snaps.data?.items ?? []).map((s) => (
              <div key={s.id} className="c-snap">
                <span className="c-qi">
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="5" rx="1.5" />
                    <path d="M5 9v10h14V9" />
                    <path d="M10 13h4" />
                  </svg>
                </span>
                <span className="grow">
                  <b>{s.reason}</b>
                  <small>
                    {fmtDate(s.createdAt)} · {s.createdBy}
                  </small>
                </span>
                <button
                  type="button"
                  className="c-btn ghost sm"
                  onClick={() => void restore(s)}
                  disabled={busy === s.id}
                >
                  {busy === s.id ? (
                    <span className="c-spin">Restoring…</span>
                  ) : confirm === s.id ? (
                    'Tap to confirm'
                  ) : (
                    'Restore'
                  )}
                </button>
              </div>
            ))}
            <p className="c-mut sm">
              The newest 30 restore points are kept on the server. Restoring changes the draft only.
            </p>
          </div>
          <div className="c-card">
            <div className="c-card-h">
              <h3 className="c-h3">Automatic backups</h3>
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() => void runBackup()}
                disabled={busy === 'weekly'}
              >
                {busy === 'weekly' ? 'Backing up…' : 'Back up now'}
              </button>
            </div>
            <p className="c-mut sm">
              Every Monday at 03:30 UTC the server saves the draft and the live content to Netlify storage.
            </p>
            {weekly.err && <p className="c-err">{weekly.err}</p>}
            {weekly.data && !weekly.data.items.length && <p className="c-mut sm">No server backup yet.</p>}
            {(weekly.data?.items ?? [])
              .slice()
              .reverse()
              .slice(0, 8)
              .map((k) => (
                <div key={k} className="c-snap">
                  <span className="grow">
                    <b>{k.replace('weekly/', '').replace('.json', '')}</b>
                    <small>{fmtWhen(k.slice(7, 17) + 'T03:30:00Z')}</small>
                  </span>
                  <button
                    type="button"
                    className="c-ib sm"
                    onClick={() =>
                      void download(`backups?key=${encodeURIComponent(k)}`, `portfolio-${k.slice(7)}`).catch(
                        (e: unknown) => S.toast(errMsg(e)),
                      )
                    }
                    aria-label={`Download backup ${k}`}
                  >
                    {DL}
                  </button>
                </div>
              ))}
          </div>
        </div>
      </div>
    </>
  );
}
