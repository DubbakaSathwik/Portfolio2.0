'use client';
/**
 * AI assistant (REQ-112, redesigned on owner request 2026-12-05): a chat like Wilder's, about the
 * owner's draft. A section picker chooses what the AI is given (several sections, or the whole
 * site); any answer can be copied or put straight into a field. Answers stream in (Groq → NVIDIA →
 * Gemini, on the server).
 *
 * Owner request 2026-12-20: conversations are saved (History) so they can be resumed, and because the
 * AI keeps no memory each question is sent on its own. "Follow up" under an answer attaches that
 * question + answer to the next question (at most 3 at a time); "Different version" and "Shorter"
 * are one-tap follow-ups.
 */
import { useEffect, useRef, useState } from 'react';
import { parseRich } from '@/lib/content/rich';
import {
  buildContext,
  CHAT_MSG_MAX,
  canFollowUp,
  chatTitle,
  MAX_FOLLOWUPS,
  MAX_SAVED_MESSAGES,
  type SavedMsg,
} from '@/lib/ai-chat';
import { PAGE_SECTIONS, type PageSectionKey } from '@/lib/content/schema';
import { api, apiStream, errMsg } from '../api';
import { Spark } from '../fields';
import { useNav } from '../nav';
import { SECTIONS_UI } from '../schema-ui';
import { useCms } from '../store';
import { fmtWhen, useApi, type Health } from '../types';

type Msg = SavedMsg;
type ChatState = { id?: string; msgs: Msg[]; secs: PageSectionKey[] };
type ChatItem = { id: string; title: string; updatedAt: string; count: number };
/** Where this browser last was: a saved chat's id, or "new" for an empty chat. */
const PTR = 'ds-cms-ai-chat-id';
/** The browser-only chat kept before history existed: imported once, then removed. */
const LEGACY = 'ds-cms-ai-chat';
const loadLegacy = (): { msgs: Msg[]; secs: PageSectionKey[] } => {
  try {
    const j = JSON.parse(localStorage.getItem(LEGACY) ?? '') as { msgs: Msg[]; secs: PageSectionKey[] };
    const msgs = (Array.isArray(j.msgs) ? j.msgs : [])
      .filter(
        (m) =>
          m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content,
      )
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, CHAT_MSG_MAX),
        ...(m.error ? { error: true } : {}),
      }))
      .slice(-MAX_SAVED_MESSAGES);
    return {
      msgs,
      secs: (Array.isArray(j.secs) ? j.secs : []).filter((k): k is PageSectionKey =>
        (PAGE_SECTIONS as readonly string[]).includes(k),
      ),
    };
  } catch {
    return { msgs: [], secs: [] };
  }
};

const PRESETS: Array<{ t: string; q: string; secs: PageSectionKey[] }> = [
  {
    t: 'Write a short bio',
    q: 'Write a 2–3 sentence professional bio for my About section.',
    secs: ['about', 'hero'],
  },
  {
    t: 'Pitch my best project',
    q: 'Pick my strongest project and pitch it to a recruiter in 2 sentences: what it does, the stack, the impact.',
    secs: ['projects'],
  },
  {
    t: '3 blog ideas',
    q: 'Suggest 3 blog post ideas from my projects, each a title and one sentence.',
    secs: ['projects', 'blog'],
  },
  {
    t: 'Tagline ideas',
    q: 'Give me 5 short taglines (under 10 words) for the hero section.',
    secs: ['hero', 'about'],
  },
  {
    t: 'Check my content',
    q: 'Review this content like a recruiter: what is unclear, missing or could be stronger?',
    secs: [],
  },
];

export function AiPage() {
  const S = useCms();
  const N = useNav();
  const D = S.c!;
  const health = useApi<Health>('health');
  const [chat, setChat] = useState<ChatState>({ msgs: [], secs: [] });
  const [q, setQ] = useState(N.aiq ?? '');
  const [busy, setBusy] = useState(false);
  const [useFor, setUseFor] = useState<number | null>(null);
  const [picked, setPicked] = useState<number[]>([]); // answers to follow up on (indexes into chat.msgs)
  const [showHist, setShowHist] = useState(false);
  const [delAsk, setDelAsk] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const hist = useApi<{ items: ChatItem[] }>('ai/chats');
  const list = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);
  const idRef = useRef<string | undefined>(undefined); // the open saved chat, read by async code

  // resume where the owner left off: the chat this browser had open, else (first visit here) the
  // old browser-only chat, imported once, else the newest saved chat
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let id = localStorage.getItem(PTR);
        if (id === 'new') return;
        if (!id) {
          const old = loadLegacy();
          if (old.msgs.length) {
            const made = await api<{ id: string }>('ai/chats', {
              method: 'POST',
              body: { title: chatTitle(old.msgs.find((m) => m.role === 'user')?.content ?? ''), ...old },
            });
            id = made.id;
            localStorage.setItem(PTR, id);
            localStorage.removeItem(LEGACY);
            void hist.reload();
          } else {
            id = (await api<{ items: ChatItem[] }>('ai/chats')).items[0]?.id ?? null;
          }
        }
        if (!id) return;
        const c = await api<{ id: string; msgs: Msg[]; secs: PageSectionKey[] }>(`ai/chats/${id}`);
        if (!alive) return;
        idRef.current = c.id;
        setChat({ id: c.id, msgs: c.msgs, secs: c.secs });
      } catch {
        localStorage.removeItem(PTR); // the saved chat is gone or unreachable: start fresh
      } finally {
        if (alive) setReady(true);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [chat.msgs]);
  useEffect(() => () => abort.current?.abort(), []);

  const secs = chat.secs;
  const setSecs = (fn: (s: PageSectionKey[]) => PageSectionKey[]) =>
    setChat((c) => ({ ...c, secs: fn(c.secs) }));
  const pageSecs = D.order.filter((k): k is PageSectionKey =>
    (PAGE_SECTIONS as readonly string[]).includes(k),
  );

  /** Saves the conversation (creating it the first time) so it can be resumed from History. */
  const persist = async (msgs: Msg[], ctxSecs: PageSectionKey[]) => {
    const keep = msgs.filter((m) => m.content).slice(-MAX_SAVED_MESSAGES);
    if (!keep.length) return;
    const body = {
      title: chatTitle(keep.find((m) => m.role === 'user')?.content ?? ''),
      secs: ctxSecs,
      msgs: keep,
    };
    try {
      if (idRef.current) await api(`ai/chats/${idRef.current}`, { method: 'PUT', body });
      else {
        const r = await api<{ id: string }>('ai/chats', { method: 'POST', body });
        idRef.current = r.id;
        setChat((c) => ({ ...c, id: r.id }));
      }
      localStorage.setItem(PTR, idRef.current!);
      void hist.reload();
    } catch (e) {
      S.toast('This chat could not be saved to History: ' + errMsg(e));
    }
  };

  /**
   * Sends one question on its own, plus the answers picked with "Follow up" (at most 3). `extra` adds
   * one more answer, for the one-tap "Different version" / "Shorter".
   */
  const send = async (text: string, opts: { only?: PageSectionKey[]; extra?: number } = {}) => {
    const question = text.trim();
    if (!question || busy || !ready) return;
    const pick = new Set(picked);
    if (opts.extra !== undefined) pick.add(opts.extra);
    if (pick.size > MAX_FOLLOWUPS) {
      S.toast(`You can follow up on at most ${MAX_FOLLOWUPS} answers at once.`);
      return;
    }
    const ctxSecs = opts.only ?? secs;
    if (opts.only) setSecs(() => opts.only!);
    const base = chat.msgs;
    const toSend = buildContext(base, [...pick], question);
    const fu = (toSend.length - 1) / 2;
    const ask: Msg = { role: 'user', content: question.slice(0, CHAT_MSG_MAX), ...(fu ? { fu } : {}) };
    setChat((c) => ({ ...c, msgs: [...c.msgs, ask, { role: 'assistant', content: '' }] }));
    setPicked([]);
    setUseFor(null);
    setQ('');
    setBusy(true);
    const put = (fn: (m: Msg) => Msg) =>
      setChat((c) => ({ ...c, msgs: [...c.msgs.slice(0, -1), fn(c.msgs[c.msgs.length - 1]!)] }));
    const ctl = new AbortController();
    abort.current = ctl;
    let acc = '';
    let failed = '';
    try {
      await apiStream(
        'ai/chat',
        { messages: toSend, sections: ctxSecs, tone: D.settings.aiTone },
        (piece) => {
          acc += piece;
          put((m) => ({ ...m, content: m.content + piece }));
        },
        ctl.signal,
      );
    } catch (e) {
      if (!ctl.signal.aborted) {
        failed = errMsg(e);
        put((m) => ({ ...m, content: failed, error: true }));
      }
    }
    const reply: Msg | null = failed
      ? { role: 'assistant', content: failed.slice(0, CHAT_MSG_MAX), error: true }
      : acc
        ? { role: 'assistant', content: acc.slice(0, CHAT_MSG_MAX) }
        : null;
    if (!reply) setChat((c) => ({ ...c, msgs: c.msgs.slice(0, -1) })); // stopped before any answer: no empty bubble
    await persist([...base, ask, ...(reply ? [reply] : [])], ctxSecs);
    setBusy(false);
    abort.current = null;
  };

  const toggleFollowUp = (i: number) => {
    if (picked.includes(i)) return setPicked(picked.filter((x) => x !== i));
    if (picked.length >= MAX_FOLLOWUPS)
      return S.toast(`You can follow up on at most ${MAX_FOLLOWUPS} answers at once. Remove one first.`);
    setPicked([...picked, i]);
  };

  const newChat = () => {
    idRef.current = undefined;
    localStorage.setItem(PTR, 'new');
    setChat((c) => ({ msgs: [], secs: c.secs }));
    setPicked([]);
    setUseFor(null);
    setShowHist(false);
  };
  const openChat = async (id: string) => {
    if (busy) return;
    try {
      const c = await api<{ id: string; msgs: Msg[]; secs: PageSectionKey[] }>(`ai/chats/${id}`);
      idRef.current = c.id;
      localStorage.setItem(PTR, c.id);
      setChat({ id: c.id, msgs: c.msgs, secs: c.secs });
      setPicked([]);
      setUseFor(null);
      setShowHist(false);
    } catch (e) {
      S.toast(errMsg(e));
      void hist.reload();
    }
  };
  const deleteChat = async (id: string) => {
    if (delAsk !== id) {
      setDelAsk(id);
      setTimeout(() => setDelAsk((d) => (d === id ? null : d)), 4000);
      return;
    }
    setDelAsk(null);
    try {
      await api(`ai/chats/${id}`, { method: 'DELETE' });
      if (idRef.current === id) newChat();
      void hist.reload();
      S.toast('Chat deleted');
    } catch (e) {
      S.toast(errMsg(e));
    }
  };

  /** fields of the chosen sections that take free text, for "Use this" */
  const targets = (secs.length ? secs : pageSecs).flatMap((k) =>
    SECTIONS_UI[k].fields
      .filter((f) => f.ai && (f.type === 'text' || f.type === 'area' || f.type === 'rich'))
      .map((f) => ({ sec: k, k: f.k, label: `${SECTIONS_UI[k].name} › ${f.label}` })),
  );
  const apply = (text: string, t: (typeof targets)[number]) => {
    S.edit(`AI › ${t.label}`, (d) => {
      (d.sections[t.sec].fields as Record<string, unknown>)[t.k] = text.trim();
    });
    setUseFor(null);
    S.toast(`Put into ${t.label}. It is in your draft; publish to show it.`, {
      label: 'Open',
      run: () => N.go('section', { sec: t.sec }),
    });
  };

  const off = Boolean(health.data && !health.data.integrations.ai);
  const allOn = !secs.length;
  return (
    <div className="c-ai">
      {off && (
        <div className="c-card c-ainote">
          <Spark />
          <p>
            <b>AI is not connected.</b> Add a Groq, NVIDIA or Gemini key on the server.{' '}
            <button type="button" className="c-link" onClick={() => N.go('system')}>
              See how in System check
            </button>
          </p>
        </div>
      )}
      <div className="c-ai-ctx">
        <span className="c-lbl">The AI reads</span>
        <div className="c-chips" role="group" aria-label="Sections the AI reads">
          <button
            type="button"
            className={'c-chip' + (allOn ? ' on' : '')}
            aria-pressed={allOn}
            onClick={() => setSecs(() => [])}
          >
            Whole site
          </button>
          {pageSecs.map((k) => {
            const on = secs.includes(k);
            return (
              <button
                key={k}
                type="button"
                className={'c-chip' + (on ? ' on' : '')}
                aria-pressed={on}
                onClick={() => setSecs((s) => (on ? s.filter((x) => x !== k) : [...s, k]))}
              >
                {SECTIONS_UI[k].name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="c-ai-top">
        <button
          type="button"
          className="c-btn ghost sm"
          aria-expanded={showHist}
          onClick={() => setShowHist((v) => !v)}
        >
          History{hist.data ? ` (${hist.data.items.length})` : ''}
        </button>
        <button
          type="button"
          className="c-btn ghost sm"
          disabled={busy || !chat.msgs.length}
          onClick={newChat}
        >
          New chat
        </button>
        <small className="c-mut">
          {ready
            ? 'Chats are saved automatically. Open one from History to carry on.'
            : 'Loading your last chat…'}
        </small>
      </div>
      {showHist && (
        <div className="c-card c-ai-hist" role="region" aria-label="Chat history">
          {!hist.data?.items.length ? (
            <p className="c-mut">No saved chats yet. Ask something and it is saved here.</p>
          ) : (
            hist.data.items.map((it) => (
              <div key={it.id} className={'c-ai-hrow' + (it.id === chat.id ? ' cur' : '')}>
                <button
                  type="button"
                  className="c-ai-hopen"
                  disabled={busy}
                  onClick={() => void openChat(it.id)}
                >
                  <b>{it.title}</b>
                  <small className="c-mut">
                    {fmtWhen(it.updatedAt)} · {Math.max(1, Math.ceil(it.count / 2))} question
                    {Math.ceil(it.count / 2) === 1 ? '' : 's'}
                    {it.id === chat.id ? ' · open now' : ''}
                  </small>
                </button>
                <button type="button" className="c-btn ghost sm" onClick={() => void deleteChat(it.id)}>
                  {delAsk === it.id ? 'Tap again to delete' : 'Delete'}
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <div className="c-ai-chat">
        <div className="c-ai-list" ref={list} aria-live="polite">
          {!chat.msgs.length && (
            <div className="c-ai-hello">
              <span className="c-ai-av" aria-hidden="true">
                <Spark />
              </span>
              <div>
                <b>Hi! I know your portfolio.</b>
                <p className="c-mut">
                  Pick what I should read above, then ask anything: rewrite a section, pitch a project, check
                  your content… I write [PLACEHOLDERS] instead of inventing facts.
                </p>
                <div className="c-chips">
                  {PRESETS.map((p) => (
                    <button
                      key={p.t}
                      type="button"
                      className="c-chip"
                      disabled={busy || off || !ready}
                      onClick={() => void send(p.q, { only: p.secs })}
                    >
                      {p.t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          {chat.msgs.map((m, i) => (
            <div key={i} className={`c-ai-msg ${m.role}${m.error ? ' err' : ''}`}>
              {m.role === 'assistant' && (
                <span className="c-ai-av" aria-hidden="true">
                  <Spark />
                </span>
              )}
              <div className={'c-ai-bub' + (picked.includes(i) ? ' fu' : '')}>
                {m.role === 'assistant' && !m.content && busy && i === chat.msgs.length - 1 ? (
                  <span className="c-ai-typing" aria-label="Thinking">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <p>
                    {parseRich(m.content).map((p, k) => (
                      <span key={k} className={p.c}>
                        {p.t}
                      </span>
                    ))}
                  </p>
                )}
                {m.role === 'user' && m.fu ? (
                  <small className="c-ai-fulabel">
                    ↩ Followed up on {m.fu} earlier answer{m.fu === 1 ? '' : 's'}
                  </small>
                ) : null}
                {m.role === 'assistant' && m.content && !m.error && !(busy && i === chat.msgs.length - 1) && (
                  <div className="c-ai-acts">
                    <button
                      type="button"
                      className="c-btn ghost sm"
                      onClick={() =>
                        navigator.clipboard.writeText(m.content).then(
                          () => S.toast('Copied'),
                          () => S.toast('Select the text to copy it'),
                        )
                      }
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      className="c-btn ghost sm"
                      aria-expanded={useFor === i}
                      onClick={() => setUseFor(useFor === i ? null : i)}
                    >
                      Use this…
                    </button>
                    {canFollowUp(chat.msgs, i) && (
                      <>
                        <button
                          type="button"
                          className={'c-btn sm ' + (picked.includes(i) ? 'pri' : 'ghost')}
                          aria-pressed={picked.includes(i)}
                          disabled={busy}
                          onClick={() => toggleFollowUp(i)}
                        >
                          {picked.includes(i) ? '✓ Following up' : '↩ Follow up'}
                        </button>
                        <button
                          type="button"
                          className="c-btn ghost sm"
                          disabled={busy || off}
                          onClick={() =>
                            void send('Give me a different version of that answer.', { extra: i })
                          }
                        >
                          Different version
                        </button>
                        <button
                          type="button"
                          className="c-btn ghost sm"
                          disabled={busy || off}
                          onClick={() => void send('Make that answer shorter.', { extra: i })}
                        >
                          Shorter
                        </button>
                      </>
                    )}
                  </div>
                )}
                {useFor === i && (
                  <div className="c-ai-use" role="group" aria-label="Put this answer into a field">
                    <small className="c-mut">Put this answer into:</small>
                    {targets.map((t) => (
                      <button
                        key={t.sec + t.k}
                        type="button"
                        className="c-chip"
                        onClick={() => apply(m.content, t)}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        <div className="c-ai-fu" role="group" aria-label="Follow-up context">
          {picked.length ? (
            <>
              <small>
                Following up on {picked.length} of {MAX_FOLLOWUPS}:
              </small>
              {[...picked]
                .sort((a, b) => a - b)
                .map((i) => (
                  <button
                    key={i}
                    type="button"
                    className="c-chip on"
                    aria-label={`Stop following up on: ${chat.msgs[i - 1]?.content.slice(0, 40) ?? ''}`}
                    onClick={() => setPicked(picked.filter((x) => x !== i))}
                  >
                    {(chat.msgs[i - 1]?.content ?? '').slice(0, 38)}
                    {(chat.msgs[i - 1]?.content.length ?? 0) > 38 ? '…' : ''} ✕
                  </button>
                ))}
            </>
          ) : (
            <small className="c-mut">
              Each question is sent on its own. Press “Follow up” under an answer to carry on from it (up to{' '}
              {MAX_FOLLOWUPS}).
            </small>
          )}
        </div>
        <form
          className="c-ai-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send(q);
          }}
        >
          <textarea
            className="c-area sm"
            maxLength={2000}
            rows={2}
            placeholder={
              allOn
                ? 'Ask about your whole portfolio…'
                : `Ask about ${secs.map((k) => SECTIONS_UI[k].name).join(', ')}…`
            }
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(q);
              }
            }}
            aria-label="Ask the AI"
          />
          <div className="c-ai-fbtns">
            {busy ? (
              <button type="button" className="c-btn ghost" onClick={() => abort.current?.abort()}>
                Stop
              </button>
            ) : (
              <button type="submit" className="c-btn pri" disabled={!q.trim() || off || !ready}>
                <Spark />
                <span>Send</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
