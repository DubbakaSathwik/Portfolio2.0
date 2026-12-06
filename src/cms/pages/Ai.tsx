'use client';
/**
 * AI assistant (REQ-112, redesigned on owner request 2026-12-05): a chat like Wilder's, about the
 * owner's draft. A section picker chooses what the AI is given (several sections, or the whole
 * site); the conversation stays until "New chat"; any answer can be copied or put straight into a
 * field. Answers stream in (Groq → NVIDIA → Gemini, on the server).
 */
import { useEffect, useRef, useState } from 'react';
import { parseRich } from '@/lib/content/rich';
import { PAGE_SECTIONS, type PageSectionKey } from '@/lib/content/schema';
import { apiStream, errMsg } from '../api';
import { Spark } from '../fields';
import { useNav } from '../nav';
import { SECTIONS_UI } from '../schema-ui';
import { useCms } from '../store';
import { useApi, type Health } from '../types';

type Msg = { role: 'user' | 'assistant'; content: string; error?: boolean };
const KEY = 'ds-cms-ai-chat';
const loadChat = (): { msgs: Msg[]; secs: PageSectionKey[] } => {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? '') as { msgs: Msg[]; secs: PageSectionKey[] };
    return {
      msgs: Array.isArray(j.msgs) ? j.msgs.slice(-40) : [],
      secs: Array.isArray(j.secs) ? j.secs : [],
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
  const [chat, setChat] = useState<{ msgs: Msg[]; secs: PageSectionKey[] }>({ msgs: [], secs: [] });
  const [q, setQ] = useState(N.aiq ?? '');
  const [busy, setBusy] = useState(false);
  const [useFor, setUseFor] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  // restore the conversation (kept until "New chat"); read after mount, never during render
  useEffect(() => {
    const t = setTimeout(() => setChat(loadChat()), 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(chat));
    } catch {
      /* storage full or blocked: the chat still works */
    }
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [chat]);
  useEffect(() => () => abort.current?.abort(), []);

  const secs = chat.secs;
  const setSecs = (fn: (s: PageSectionKey[]) => PageSectionKey[]) =>
    setChat((c) => ({ ...c, secs: fn(c.secs) }));
  const pageSecs = D.order.filter((k): k is PageSectionKey =>
    (PAGE_SECTIONS as readonly string[]).includes(k),
  );

  const send = async (text: string, only?: PageSectionKey[]) => {
    const question = text.trim();
    if (!question || busy) return;
    const ctxSecs = only ?? secs;
    if (only) setSecs(() => only);
    const history = [
      ...chat.msgs.filter((m) => !m.error),
      { role: 'user' as const, content: question },
    ].slice(-20);
    setChat((c) => ({
      ...c,
      msgs: [...c.msgs, { role: 'user', content: question }, { role: 'assistant', content: '' }],
    }));
    setQ('');
    setBusy(true);
    const put = (fn: (m: Msg) => Msg) =>
      setChat((c) => ({ ...c, msgs: [...c.msgs.slice(0, -1), fn(c.msgs[c.msgs.length - 1]!)] }));
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      await apiStream(
        'ai/chat',
        {
          messages: history.map((m) => ({ role: m.role, content: m.content.slice(0, 6000) })),
          sections: ctxSecs,
          tone: D.settings.aiTone,
        },
        (piece) => put((m) => ({ ...m, content: m.content + piece })),
        ctl.signal,
      );
    } catch (e) {
      if (!ctl.signal.aborted) put((m) => ({ ...m, content: errMsg(e), error: true }));
    } finally {
      setBusy(false);
      abort.current = null;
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
                      disabled={busy || off}
                      onClick={() => void send(p.q, p.secs)}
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
              <div className="c-ai-bub">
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
              <button type="submit" className="c-btn pri" disabled={!q.trim() || off}>
                <Spark />
                <span>Send</span>
              </button>
            )}
            {chat.msgs.length > 0 && !busy && (
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() => setChat((c) => ({ ...c, msgs: [] }))}
              >
                New chat
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
