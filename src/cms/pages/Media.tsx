'use client';
/** Media (REQ-104): screenshots per item (uploaded to Netlify Blobs), plus the library of uploaded files. */
import { useState } from 'react';
import type { SectionKey } from '@/lib/content/schema';
import { api, errMsg, uploadFile } from '../api';
import { itemsOf, itemTitle } from '../items';
import { SECTIONS_UI } from '../schema-ui';
import { useCms } from '../store';
import { fmtWhen, useApi, type MediaItem } from '../types';

const GROUPS = (
  ['projects', 'creative', 'journey', 'events', 'certificates'] as const satisfies readonly SectionKey[]
).filter((k) => SECTIONS_UI[k].list?.shots);
const MAX_SHOTS = 8;
const X = () => (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
);
const kb = (n: number) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

export function MediaPage() {
  const S = useCms();
  const D = S.c!;
  const [tab, setTab] = useState<(typeof GROUPS)[number] | 'library'>('projects');
  const [busy, setBusy] = useState<string | null>(null);
  const lib = useApi<{ items: MediaItem[] }>(tab === 'library' ? 'media' : null);
  const [confirm, setConfirm] = useState<string | null>(null);

  const setShots = (sec: SectionKey, id: string, what: string, fn: (s: string[]) => string[]) =>
    S.edit(`Media › ${what}`, (d) => {
      const it = itemsOf(d, sec).find((x) => x.id === id);
      if (it) it.shots = fn((it.shots as string[]) ?? []);
    });

  const pick = async (sec: SectionKey, id: string, title: string, files: File[], have: number) => {
    const imgs = files.filter((f) => /^image\/(jpeg|png|webp|gif)$/.test(f.type));
    if (imgs.length < files.length) S.toast('Only JPG, PNG, WebP or GIF images can be added.');
    const room = MAX_SHOTS - have;
    if (imgs.length > room)
      S.toast(`Up to ${MAX_SHOTS} screenshots per item; ${imgs.length - room} skipped.`);
    setBusy(id);
    try {
      for (const f of imgs.slice(0, Math.max(0, room))) {
        const r = await uploadFile(f, `${title}: screenshot`);
        setShots(sec, id, title, (s) => [...s, r.url].slice(0, MAX_SHOTS));
      }
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setBusy(null);
    }
  };

  const used = (url: string) => JSON.stringify(D).includes(url);
  const remove = async (m: MediaItem) => {
    if (confirm !== m.key) {
      setConfirm(m.key);
      S.toast(
        used(`/media/${m.key}`)
          ? 'This file is still used on the site. Tap again to delete it anyway.'
          : 'Tap delete again to remove it',
      );
      return;
    }
    try {
      await api(`media/${m.key}`, { method: 'DELETE' });
      setConfirm(null);
      S.toast('Deleted ' + m.name);
      void lib.reload();
    } catch (e) {
      S.toast(errMsg(e));
    }
  };

  return (
    <>
      <p className="c-mut">
        Add screenshots for each item. They play as the slideshow at the top of the popup and the item&apos;s
        own page; the first one is also its card and share image. Files are checked (JPG, PNG, WebP or GIF, up
        to 4 MB) and stored on Netlify.
      </p>
      <div className="c-chips">
        {GROUPS.map((k) => (
          <button
            key={k}
            type="button"
            className={'c-chip' + (tab === k ? ' on' : '')}
            onClick={() => setTab(k)}
          >
            {SECTIONS_UI[k].name} · {D.sections[k].items.length}
          </button>
        ))}
        <button
          type="button"
          className={'c-chip' + (tab === 'library' ? ' on' : '')}
          onClick={() => setTab('library')}
        >
          All uploads
        </button>
      </div>

      {tab !== 'library' && (
        <div className="c-media">
          {itemsOf(D, tab).map((it) => {
            const shots = (it.shots as string[]) ?? [];
            const title = itemTitle(tab, it) || 'Untitled';
            return (
              <div key={it.id} className="c-card">
                <div className="c-card-h">
                  <div>
                    <b className="c-mt">{title}</b>
                    <small className="c-mut sm">
                      {SECTIONS_UI[tab].list!.one} ·{' '}
                      {busy === it.id
                        ? 'Uploading…'
                        : shots.length
                          ? `${shots.length} added`
                          : 'No screenshots yet'}
                    </small>
                  </div>
                  <label
                    className="c-btn ghost sm"
                    aria-disabled={busy !== null || shots.length >= MAX_SHOTS}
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
                      <rect x="3" y="4" width="18" height="16" rx="2.5" />
                      <circle cx="9" cy="10" r="2" />
                      <path d="m21 16-5-5-9 9" />
                    </svg>
                    <span>Add</span>
                    <input
                      className="c-file"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      disabled={busy !== null || shots.length >= MAX_SHOTS}
                      onChange={(e) => {
                        void pick(tab, it.id, title, Array.from(e.target.files ?? []), shots.length);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                <div className="c-shots">
                  {shots.map((u, j) => (
                    <div key={u + j} className="c-shot" style={{ backgroundImage: `url("${u}")` }}>
                      {j > 0 && (
                        <button
                          type="button"
                          className="c-ib sm"
                          style={{ left: 6, right: 'auto' }}
                          onClick={() =>
                            setShots(tab, it.id, title, (s) => [s[j]!, ...s.filter((_, k) => k !== j)])
                          }
                          aria-label={`Make screenshot ${j + 1} the cover`}
                          title="Make this the cover"
                        >
                          ★
                        </button>
                      )}
                      <button
                        type="button"
                        className="c-ib sm"
                        onClick={() => setShots(tab, it.id, title, (s) => s.filter((_, k) => k !== j))}
                        aria-label={`Remove screenshot ${j + 1}`}
                      >
                        <X />
                      </button>
                    </div>
                  ))}
                  {!shots.length && (
                    <div className="c-shot empty">
                      <span>16:9 screenshots</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {!D.sections[tab].items.length && (
            <p className="c-mut">No {SECTIONS_UI[tab].list!.label.toLowerCase()} yet.</p>
          )}
        </div>
      )}

      {tab === 'library' && (
        <div className="c-card">
          <div className="c-card-h">
            <h3 className="c-h3">Uploaded files</h3>
            <span className="c-pill">{lib.data?.items.length ?? 0} files</span>
          </div>
          {lib.loading && <p className="c-mut sm">Loading…</p>}
          {lib.err && <p className="c-err">{lib.err}</p>}
          {lib.data && !lib.data.items.length && (
            <p className="c-mut sm">
              Nothing uploaded yet. Images that came with the old site live in the site itself and are not
              listed here.
            </p>
          )}
          <div className="c-items">
            {(lib.data?.items ?? []).map((m) => {
              const url = `/media/${m.key}`;
              return (
                <div key={m.key} className="c-item">
                  <a className="c-item-open" href={url} target="_blank" rel="noopener">
                    <b>{m.name || m.key}</b>
                    <small>
                      {m.mime.replace(/^\w+\//, '').toUpperCase()} · {kb(m.size)} · {fmtWhen(m.createdAt)} ·{' '}
                      {used(url) ? 'in use' : 'not used'}
                    </small>
                  </a>
                  <div className="c-sec-a">
                    <button type="button" className="c-btn danger sm" onClick={() => void remove(m)}>
                      {confirm === m.key ? 'Tap again' : 'Delete'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
