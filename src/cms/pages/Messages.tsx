'use client';
/** Messages (REQ-109): contact-form inbox with status, delivery results, reply by email, delete. */
import { useEffect, useState } from 'react';
import { MESSAGE_STATUS, type MessageStatus } from '@/lib/records';
import { api, errMsg } from '../api';
import { Spark } from '../fields';
import { useNav } from '../nav';
import { useCms } from '../store';
import { fmtDate, fmtWhen, type Message } from '../types';

const FILTERS = ['Inbox', ...MESSAGE_STATUS] as const;
type Filter = (typeof FILTERS)[number];
const DELIVERY: Record<string, string> = { sent: 'sent', failed: 'failed', skipped: 'not set up' };

export function MessagesPage() {
  const S = useCms();
  const N = useNav();
  const [filter, setFilter] = useState<Filter>('Inbox');
  const [list, setList] = useState<Message[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [confirm, setConfirm] = useState(false);

  const fetchPage = (f: Filter, before?: string) =>
    api<{ items: Message[]; next: string | null }>(
      `messages?${new URLSearchParams({ status: f, limit: '50', ...(before ? { before } : {}) })}`,
    );
  useEffect(() => {
    let alive = true;
    fetchPage(filter).then(
      (r) => {
        if (!alive) return;
        setList(r.items);
        setNext(r.next);
        setErr('');
      },
      (e: unknown) => alive && setErr(errMsg(e)),
    );
    return () => {
      alive = false;
    };
  }, [filter]);
  const loadOlder = async (before: string) => {
    try {
      const r = await fetchPage(filter, before);
      setList((cur) => [...(cur ?? []), ...r.items]);
      setNext(r.next);
    } catch (e) {
      setErr(errMsg(e));
    }
  };

  const setStatus = async (m: Message, status: MessageStatus, note?: string) => {
    try {
      await api(`messages/${m.id}`, { method: 'PATCH', body: { status } });
      setList((l) => (l ? l.map((x) => (x.id === m.id ? { ...x, status } : x)) : l));
      void S.refreshUnread();
      if (note) S.toast(note);
    } catch (e) {
      S.toast(errMsg(e));
    }
  };
  const open = (m: Message) => {
    setOpenId(m.id);
    setReply('');
    setConfirm(false);
    if (m.status === 'New') void setStatus(m, 'Read');
  };
  const remove = async (m: Message) => {
    if (!confirm) {
      setConfirm(true);
      S.toast('Tap delete again to remove it for good');
      return;
    }
    try {
      await api(`messages/${m.id}`, { method: 'DELETE' });
      setList((l) => (l ? l.filter((x) => x.id !== m.id) : l));
      setOpenId(null);
      void S.refreshUnread();
      S.toast('Message deleted');
    } catch (e) {
      S.toast(errMsg(e));
    }
  };

  const MM = list?.find((m) => m.id === openId);
  const first = MM?.name.split(' ')[0] ?? '';
  const mail = MM
    ? `mailto:${MM.email}?subject=${encodeURIComponent('Re: ' + MM.reason)}&body=${encodeURIComponent(reply)}`
    : '';

  return (
    <>
      <p className="c-mut">
        Messages sent through your contact form and Wilder&apos;s contact helper land here. Each one is also
        emailed and sent to Telegram when those are set up.
      </p>
      <div className="c-chips">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={'c-chip' + (filter === f ? ' on' : '')}
            onClick={() => {
              setFilter(f);
              setList(null);
              setOpenId(null);
            }}
          >
            {f}
            {f === 'New' && S.unread > 0 && <em className="c-fn">{S.unread}</em>}
          </button>
        ))}
      </div>
      {err && <p className="c-err">{err}</p>}
      <div className="c-split">
        <div className="c-card c-inbox">
          {!list && !err && <p className="c-mut sm">Loading…</p>}
          {list?.map((m) => (
            <button
              key={m.id}
              type="button"
              className={'c-msg' + (openId === m.id ? ' on' : '') + (m.status === 'New' ? ' new' : '')}
              onClick={() => open(m)}
            >
              <span className="c-msg-h">
                <b>{m.name}</b>
                <small>{fmtWhen(m.createdAt)}</small>
              </span>
              <span className="c-msg-s">{m.reason}</span>
              <span className="c-msg-p">{m.body.length > 90 ? m.body.slice(0, 90) + '…' : m.body}</span>
              <span className="c-ntype">{m.source === 'bot' ? 'Via Wilder' : 'Contact form'}</span>
            </button>
          ))}
          {list && !list.length && (
            <p className="c-mut sm">
              {filter === 'Inbox' ? 'No messages yet.' : `No ${filter.toLowerCase()} messages.`}
            </p>
          )}
          {next && (
            <button type="button" className="c-btn ghost sm" onClick={() => void loadOlder(next)}>
              Load older messages
            </button>
          )}
        </div>
        {MM && (
          <div className="c-editor">
            <div className="c-ed-h">
              <button
                type="button"
                className="c-ib"
                onClick={() => setOpenId(null)}
                aria-label="Back to inbox"
              >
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
              <div>
                <small>
                  {MM.source === 'bot' ? 'Via Wilder' : 'Contact form'} · {fmtDate(MM.createdAt)}
                </small>
                <b>{MM.reason}</b>
              </div>
            </div>
            <div className="c-ed-b">
              <div className="c-row">
                <span className="c-row-l">
                  <b>{MM.name}</b>
                  <br />
                  <small className="c-mut">
                    {MM.email}
                    {MM.phone ? ` · ${MM.phone}` : ''}
                  </small>
                </span>
                <span className={'c-pill' + (MM.status === 'Replied' ? ' ok' : '')}>{MM.status}</span>
              </div>
              <p className="c-msg-body">{MM.body}</p>
              <p className="c-mut sm">
                Email {DELIVERY[MM.delivery.email]} · Telegram {DELIVERY[MM.delivery.telegram]}
                {(MM.delivery.email === 'failed' || MM.delivery.telegram === 'failed') && (
                  <>
                    {' · '}
                    <button type="button" className="c-link" onClick={() => N.go('system')}>
                      Check why
                    </button>
                  </>
                )}
              </p>
              <div className="c-fld">
                <div className="c-fld-h">
                  <span className="c-lbl">Your reply</span>
                  <button
                    className="c-aibtn"
                    type="button"
                    onClick={() =>
                      N.openAi({
                        label: `Reply to ${MM.name}`,
                        title: 'Messages',
                        kind: 'area',
                        current: reply,
                        context: `Message from ${MM.name} about "${MM.reason}":\n${MM.body}\n\nWrite a short email reply from Sathwik, greeting ${first}. Use [BRACKETS] for availability or prices you do not know.`,
                        apply: setReply,
                      })
                    }
                  >
                    <Spark />
                    <span>Draft with AI</span>
                  </button>
                </div>
                <textarea
                  className="c-area"
                  placeholder="Write a reply…"
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  aria-label="Reply"
                ></textarea>
              </div>
            </div>
            <div className="c-ed-f">
              {MM.status === 'Archived' ? (
                <button
                  type="button"
                  className="c-btn ghost sm"
                  onClick={() => void setStatus(MM, 'Read', 'Moved back to the inbox')}
                >
                  Unarchive
                </button>
              ) : (
                <button
                  type="button"
                  className="c-btn ghost sm"
                  onClick={() => {
                    void setStatus(MM, 'Archived', 'Archived');
                    setOpenId(null);
                  }}
                >
                  Archive
                </button>
              )}
              <button
                type="button"
                className="c-btn ghost sm hide-m"
                onClick={() => void setStatus(MM, 'New', 'Marked unread')}
              >
                Mark unread
              </button>
              <button type="button" className="c-btn danger sm" onClick={() => void remove(MM)}>
                {confirm ? 'Tap again' : 'Delete'}
              </button>
              <span className="grow"></span>
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() => void setStatus(MM, 'Replied', 'Marked as replied')}
              >
                Mark replied
              </button>
              <a className="c-btn pri sm" href={mail}>
                Reply by email
              </a>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
