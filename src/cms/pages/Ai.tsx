'use client';
/** AI assistant page (REQ-112): free-form requests and presets, answered by Gemini on the server. */
import { Fragment, useState } from 'react';
import { parseRich, plainText } from '@/lib/content/rich';
import { api, errMsg } from '../api';
import { Spark } from '../fields';
import { useNav } from '../nav';
import { useCms } from '../store';
import { useApi, type Health } from '../types';

export function AiPage() {
  const S = useCms();
  const N = useNav();
  const D = S.c!;
  const health = useApi<Health>('health');
  const [q, setQ] = useState(N.aiq ?? '');
  const [ans, setAns] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const context = [
    `About: ${D.seo.aiAbout}`,
    `Roles: ${D.sections.hero.fields.roles.join(', ')}`,
    `Projects: ${D.sections.projects.items.map((p) => `${p.title} (${p.tech.slice(0, 4).join(', ')})`).join('; ')}`,
    `Skills: ${D.sections.skills.items
      .flatMap((g) => g.items)
      .slice(0, 30)
      .join(', ')}`,
  ]
    .join('\n')
    .slice(0, 4000);
  const ask = async (instruction: string, field = 'Free request') => {
    const t = instruction.trim();
    if (!t) return;
    setBusy(true);
    setErr('');
    setAns([]);
    try {
      const r = await api<{ options: string[] }>('ai/suggest', {
        method: 'POST',
        body: {
          field,
          section: 'AI assistant',
          current: '',
          context,
          instruction: t.slice(0, 500),
          tone: D.settings.aiTone,
          kind: 'area',
        },
      });
      setAns(r.options);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const presets = [
    {
      t: 'Write a short bio',
      field: 'Short bio',
      i: 'Write a 2–3 sentence professional bio for the About section.',
    },
    {
      t: 'Rewrite my projects for recruiters',
      field: 'Project pitch',
      i: 'Pick my strongest project and describe it for a recruiter in 2 sentences: what it does, the stack, the impact.',
    },
    {
      t: 'Suggest 3 blog ideas',
      field: 'Blog idea',
      i: 'Suggest a blog post idea based on my projects: a title and one sentence on what it covers.',
    },
    {
      t: 'Tagline ideas',
      field: 'Tagline',
      i: 'Write a short tagline (under 10 words) for the hero section.',
    },
  ];
  const off = health.data && !health.data.integrations.ai;

  return (
    <>
      <div className="c-card c-ainote">
        <Spark />
        <p>
          {off ? (
            <>
              <b>Ask AI is not connected.</b> Add a Gemini API key on the server (GEMINI_API_KEY).{' '}
              <button type="button" className="c-link" onClick={() => N.go('system')}>
                See how in System check
              </button>
            </>
          ) : (
            <>
              <b>Gemini, on your server.</b> Answers use your portfolio as context and write [BRACKETS]
              instead of inventing facts. Every field with an Ask AI button can be rewritten from anywhere in
              the CMS.
            </>
          )}
        </p>
      </div>
      <h3 className="c-h3">Start from an idea</h3>
      <div className="c-chips">
        {presets.map((p) => (
          <button
            key={p.t}
            type="button"
            className="c-chip"
            disabled={busy}
            onClick={() => {
              setQ(p.t);
              void ask(p.i, p.field);
            }}
          >
            {p.t}
          </button>
        ))}
      </div>
      <div className="c-card">
        <span className="c-lbl">Or ask in your own words</span>
        <textarea
          className="c-area"
          maxLength={500}
          placeholder="e.g. Write a two-line intro for recruiters"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Ask AI"
        ></textarea>
        <div className="c-step-f">
          <span className="c-cnt">{q.length} / 500</span>
          <span className="grow"></span>
          <button
            type="button"
            className="c-btn pri"
            onClick={() => void ask(q)}
            disabled={busy || !q.trim()}
          >
            <Spark />
            <span>{busy ? 'Thinking…' : 'Ask'}</span>
          </button>
        </div>
      </div>
      {busy && (
        <div className="c-prog">
          <i></i>
        </div>
      )}
      {err && <p className="c-err">{err}</p>}
      {ans.length > 0 && (
        <div className="c-outs">
          {ans.map((a, i) => (
            <div key={i} className="c-out">
              <p>
                {parseRich(a).map((s, k) => (
                  <Fragment key={k}>
                    <span className={s.c}>{s.t}</span>
                  </Fragment>
                ))}
              </p>
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() =>
                  navigator.clipboard.writeText(plainText(a)).then(
                    () => S.toast('Copied'),
                    () => S.toast('Select the text to copy it'),
                  )
                }
              >
                Copy
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
