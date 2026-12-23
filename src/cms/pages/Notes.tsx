'use client';
/** Notes (REQ-108): private notebook stored on the server: notes, prompts, snippets, reminders. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { NOTE_TYPES, type NoteType } from '@/lib/records';
import { api, errMsg } from '../api';
import { Spark, Switch, Tags } from '../fields';
import { useNav } from '../nav';
import { useCms } from '../store';
import { useApi, type Note } from '../types';

export const fmtDue = (s: string | null) => {
  if (!s) return '';
  const d = new Date(s);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString([], {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
};
export const dueState = (n: Pick<Note, 'due' | 'done'>) => {
  if (!n.due || n.done) return '';
  const ms = new Date(n.due).getTime() - Date.now();
  if (Number.isNaN(ms)) return '';
  return ms < 0 ? 'overdue' : ms < 864e5 ? 'soon' : 'later';
};
export const dueLabel = (n: Pick<Note, 'due' | 'done'>) => {
  if (n.done) return 'Done';
  const s = dueState(n);
  return s === 'overdue' ? 'Overdue' : s === 'soon' ? 'Today' : 'Upcoming';
};
/** ISO → value for <input type="datetime-local"> in the owner's time zone. */
const toLocalInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const tomorrow10 = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
};
const FILTERS = ['All', 'Pinned', ...NOTE_TYPES] as const;
type Patch = Partial<Pick<Note, 'type' | 'title' | 'body' | 'tags' | 'pin' | 'done' | 'due'>>;

export function NotesPage() {
  const S = useCms();
  const N = useNav();
  const { data, setData, err, loading } = useApi<{ items: Note[] }>('notes');
  const list = data?.items ?? [];
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState('');
  // per-note pending patches, saved 0.7 s after the last keystroke
  const pending = useRef(new Map<string, Patch>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    const jobs = [...pending.current.entries()];
    pending.current.clear();
    for (const [id, patch] of jobs) {
      try {
        setSaving('Saving…');
        await api(`notes/${id}`, { method: 'PATCH', body: patch });
        setSaving('Saved');
      } catch (e) {
        setSaving('');
        S.toast('Note not saved: ' + errMsg(e));
      }
    }
  }, [S]);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      void flush();
    },
    [flush],
  );

  const edit = (id: string, patch: Patch) => {
    setData((d) => (d ? { items: d.items.map((n) => (n.id === id ? { ...n, ...patch } : n)) } : d));
    pending.current.set(id, { ...pending.current.get(id), ...patch });
    setSaving('Unsaved…');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 700);
  };

  const create = async (type: NoteType, from?: Note) => {
    try {
      const n = await api<Note>('notes', {
        method: 'POST',
        body: from
          ? {
              type: from.type,
              title: (from.title || 'Untitled') + ' (copy)',
              body: from.body,
              tags: from.tags,
              pin: from.pin,
              done: false,
              due: from.due,
            }
          : {
              type,
              title: '',
              body: '',
              tags: [],
              pin: false,
              done: false,
              due: type === 'Reminder' ? tomorrow10() : null,
            },
      });
      setData((d) => ({ items: [n, ...(d?.items ?? [])] }));
      setOpenId(n.id);
    } catch (e) {
      S.toast(errMsg(e));
    }
  };
  const remove = async (n: Note) => {
    if (!confirm) {
      setConfirm(true);
      S.toast('Tap delete again to remove it');
      return;
    }
    try {
      pending.current.delete(n.id);
      await api(`notes/${n.id}`, { method: 'DELETE' });
      setData((d) => (d ? { items: d.items.filter((x) => x.id !== n.id) } : d));
      setOpenId(null);
      setConfirm(false);
      S.toast('Note deleted');
    } catch (e) {
      S.toast(errMsg(e));
    }
  };

  const ql = q.trim().toLowerCase();
  const isRem = (n: Note) => n.type === 'Reminder' && n.due && !n.done;
  const cards = list
    .slice()
    .sort(
      (a, b) =>
        Number(b.pin) - Number(a.pin) ||
        Number(!isRem(a)) - Number(!isRem(b)) ||
        String(a.due ?? '9').localeCompare(String(b.due ?? '9')) ||
        b.updatedAt.localeCompare(a.updatedAt),
    )
    .filter((n) => filter === 'All' || (filter === 'Pinned' ? n.pin : n.type === filter))
    .filter((n) => !ql || `${n.title} ${n.body} ${n.tags.join(' ')}`.toLowerCase().includes(ql));
  const NN = list.find((n) => n.id === openId);
  const close = () => {
    setOpenId(null);
    setConfirm(false);
    void flush();
  };

  return (
    <>
      <p className="c-mut">
        Your private notebook: quick notes, AI prompts you reuse, text snippets, and reminders with a date and
        time. Notes are never published to the website.
      </p>
      <div className="c-nbar">
        <div className="c-search grow">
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
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            placeholder="Search notes"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search notes"
          />
        </div>
        <div className="c-nadd">
          {NOTE_TYPES.map((t) => (
            <button key={t} type="button" className="c-btn ghost sm" onClick={() => void create(t)}>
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
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>{t}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="c-chips">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={'c-chip' + (filter === f ? ' on' : '')}
            onClick={() => setFilter(f)}
          >
            {f}{' '}
            <em className="c-fn">
              {f === 'All' ? list.length : list.filter((x) => (f === 'Pinned' ? x.pin : x.type === f)).length}
            </em>
          </button>
        ))}
      </div>
      {loading && !data && <p className="c-mut">Loading notes…</p>}
      {err && <p className="c-err">{err}</p>}
      <div className="c-split">
        <div className="c-notes">
          {cards.map((n) => (
            <button
              key={n.id}
              type="button"
              className={
                'c-note t-' + n.type.toLowerCase() + (openId === n.id ? ' on' : '') + (n.done ? ' done' : '')
              }
              onClick={() => setOpenId(n.id)}
            >
              <span className="c-note-h">
                <span className="c-ntype">{n.type}</span>
                {n.pin && (
                  <span className="c-pin" aria-label="Pinned">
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
                      <path d="M12 17v5" />
                      <path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z" />
                    </svg>
                  </span>
                )}
              </span>
              <b className="c-note-t">{n.title || 'Untitled'}</b>
              <span className="c-note-b">{n.body.length > 180 ? n.body.slice(0, 177) + '…' : n.body}</span>
              {n.type === 'Reminder' && n.due && (
                <span className="c-note-d">
                  <span className={'c-due ' + (n.done ? 'done' : dueState(n))}>{dueLabel(n)}</span>
                  <small>{fmtDue(n.due)}</small>
                </span>
              )}
              <span className="c-note-tags">
                {n.tags.map((t) => (
                  <i key={t}>#{t}</i>
                ))}
              </span>
            </button>
          ))}
          {data && !cards.length && (
            <p className="c-mut sm">
              {list.length ? 'No notes match.' : 'No notes yet. Add one with the buttons above.'}
            </p>
          )}
        </div>
        {NN && (
          <div className="c-editor">
            <div className="c-ed-h">
              <button type="button" className="c-ib" onClick={close} aria-label="Close note">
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
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <div className="c-seg sm">
                {NOTE_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={'c-seg-i' + (NN.type === t ? ' on' : '')}
                    onClick={() =>
                      edit(NN.id, { type: t, due: t === 'Reminder' && !NN.due ? tomorrow10() : NN.due })
                    }
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            <div className="c-ed-b">
              <input
                className="c-in c-ntitle"
                type="text"
                maxLength={200}
                placeholder="Title"
                value={NN.title}
                onChange={(e) => edit(NN.id, { title: e.target.value })}
                aria-label="Note title"
              />
              {NN.type === 'Reminder' && (
                <>
                  <div className="c-fld">
                    <span className="c-lbl">Remind me on</span>
                    <input
                      className="c-in"
                      type="datetime-local"
                      value={toLocalInput(NN.due)}
                      onChange={(e) =>
                        edit(NN.id, { due: e.target.value ? new Date(e.target.value).toISOString() : null })
                      }
                      aria-label="Reminder date and time"
                    />
                  </div>
                  <div className="c-row">
                    <span className="c-row-l">Mark as done</span>
                    <Switch
                      on={NN.done}
                      onTxt="Done"
                      offTxt="Not done"
                      toggle={() => edit(NN.id, { done: !NN.done })}
                    />
                  </div>
                </>
              )}
              <textarea
                className={'c-area long' + (NN.type === 'Prompt' || NN.type === 'Snippet' ? ' mono' : '')}
                maxLength={20000}
                placeholder="Write anything: points, a prompt, a link, a snippet…"
                value={NN.body}
                onChange={(e) => edit(NN.id, { body: e.target.value })}
                aria-label="Note text"
              ></textarea>
              <div className="c-fld">
                <span className="c-lbl">Tags</span>
                <Tags list={NN.tags} set={(tags) => edit(NN.id, { tags: tags.slice(0, 20) })} label="tags" />
              </div>
              <div className="c-row">
                <span className="c-row-l">Pin to the top</span>
                <Switch
                  on={NN.pin}
                  onTxt="Pinned"
                  offTxt="Not pinned"
                  toggle={() => edit(NN.id, { pin: !NN.pin })}
                />
              </div>
              <small className="c-mut sm" aria-live="polite">
                {saving}
              </small>
            </div>
            <div className="c-ed-f">
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() =>
                  navigator.clipboard.writeText(NN.body).then(
                    () => S.toast('Copied'),
                    () => S.toast('Select the text to copy it'),
                  )
                }
              >
                Copy
              </button>
              {NN.type === 'Prompt' && (
                <button
                  type="button"
                  className="c-btn ai sm"
                  aria-label="Use in AI"
                  onClick={() => N.go('ai', { aiq: NN.body })}
                >
                  <Spark />
                  <span>Use in AI</span>
                </button>
              )}
              <button
                type="button"
                className="c-btn ghost sm hide-m"
                onClick={() => void create(NN.type, NN)}
              >
                Duplicate
              </button>
              <button type="button" className="c-btn danger sm" onClick={() => void remove(NN)}>
                {confirm ? 'Tap again to delete' : 'Delete'}
              </button>
              <span className="grow"></span>
              <button type="button" className="c-btn pri sm" onClick={close}>
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
