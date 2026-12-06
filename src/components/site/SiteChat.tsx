'use client';
/**
 * "Ask about Sathwik": the website's AI chat (owner request 2026-12-05), a separate chat box.
 * Answers stream in word by word and name the sections they came from. Each question carries a
 * spam-check token; the server limits questions per visitor and per day.
 */
import { useEffect, useRef, useState } from 'react';
import { plainText } from '@/lib/content/rich';
import { SECTION_DOM_ID } from '@/lib/site/view';
import type { PageSectionKey } from '@/lib/content/schema';
import { getHumanToken, HUMAN_CHECK_SITE_KEY } from './human-check';
import { RecaptchaNote } from './ContactForm';
import { Rich } from './ui';

type Msg = {
  role: 'user' | 'assistant';
  content: string;
  sections?: Array<{ key: PageSectionKey; label: string }>;
  error?: boolean;
};

const STARTERS = [
  'What has he built?',
  'What are his main skills?',
  'Is he open to internships?',
  'Tell me about his design work',
];

export function SiteChat({ name, dark }: { name: string; dark: boolean }) {
  const first = plainText(name).split(/\s+/).pop() || 'him';
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [msgs]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  useEffect(() => () => abort.current?.abort(), []);

  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    const history = msgs
      .filter((m) => !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
    setMsgs((m) => [...m, { role: 'user', content: question }, { role: 'assistant', content: '' }]);
    setQ('');
    setBusy(true);
    const ctl = new AbortController();
    abort.current = ctl;
    const put = (fn: (a: Msg) => Msg) => setMsgs((m) => [...m.slice(0, -1), fn(m[m.length - 1]!)]);
    try {
      const token = HUMAN_CHECK_SITE_KEY ? await getHumanToken() : undefined;
      const r = await fetch('/api/v1/site-ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history, ...(token ? { token } : {}) }),
        signal: ctl.signal,
      });
      if (!r.ok || !r.body) {
        const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(j.error?.message ?? 'The assistant could not answer right now.');
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      let gotMeta = false;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        if (!gotMeta) {
          const nl = buf.indexOf('\n');
          if (nl < 0) continue;
          const meta = JSON.parse(buf.slice(0, nl)) as { sections: Msg['sections'] };
          gotMeta = true;
          buf = buf.slice(nl + 1);
          put((a) => ({ ...a, sections: meta.sections }));
        }
        const add = buf;
        buf = '';
        if (add) put((a) => ({ ...a, content: a.content + add }));
      }
    } catch (e) {
      if (ctl.signal.aborted) return;
      put((a) => ({ ...a, content: e instanceof Error ? e.message : 'Something went wrong.', error: true }));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const goTo = (key: PageSectionKey) => {
    document.getElementById(SECTION_DOM_ID[key])?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className={'sc' + (dark ? ' dark' : '') + (open ? ' open' : '')}>
      <button
        type="button"
        className="sc-fab"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="sc-panel"
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
          <path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
        </svg>
        <span>{open ? 'Close' : `Ask about ${first}`}</span>
      </button>
      {open && (
        <section id="sc-panel" className="sc-panel" role="dialog" aria-label={`Ask about ${first}`}>
          <header className="sc-head">
            <span className="sc-dot" aria-hidden="true" />
            <div>
              <b>Ask about {first}</b>
              <small>Answers come only from this website</small>
            </div>
            {msgs.length > 0 && (
              <button type="button" className="sc-clear" onClick={() => setMsgs([])} disabled={busy}>
                New chat
              </button>
            )}
          </header>
          <div className="sc-list" ref={list} aria-live="polite">
            {!msgs.length && (
              <div className="sc-hello">
                <p>
                  Hi! I can tell you about {first}&apos;s projects, skills, experience and more. What would
                  you like to know?
                </p>
                <div className="sc-starters">
                  {STARTERS.map((s) => (
                    <button key={s} type="button" onClick={() => void ask(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={`sc-msg ${m.role}${m.error ? ' err' : ''}`}>
                {m.role === 'assistant' && !m.content && busy && i === msgs.length - 1 ? (
                  <span className="sc-typing" aria-label="Thinking">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <p>
                    <Rich text={m.content} />
                  </p>
                )}
                {m.sections && m.sections.length > 0 && m.content && (
                  <div className="sc-src">
                    <span>From</span>
                    {m.sections.map((s) => (
                      <button key={s.key} type="button" onClick={() => goTo(s.key)}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <form
            className="sc-form"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(q);
            }}
          >
            <textarea
              ref={input}
              value={q}
              maxLength={500}
              rows={1}
              placeholder={`Ask anything about ${first}…`}
              aria-label="Your question"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void ask(q);
                }
              }}
            />
            <button type="submit" disabled={busy || !q.trim()} aria-label="Send">
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
          {HUMAN_CHECK_SITE_KEY && <RecaptchaNote />}
        </section>
      )}
    </div>
  );
}
