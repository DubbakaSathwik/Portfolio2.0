'use client';
/**
 * "AI fill" for an item editor (owner request 2026-12-20): paste everything about a project (or
 * piece, milestone…) and the AI fills in the form fields it can find. Fields the text does not
 * mention are left alone and listed as not found. The owner can then chat ("make the summary
 * shorter", "set the year to 2025") to change the proposal, and applies it with one button.
 * Nothing is written to the draft until "Apply".
 */
import { useState } from 'react';
import { cleanValues, FILL_TYPES, previewValue, type FillField, type FillType } from '@/lib/ai-fill';
import { api, errMsg } from './api';
import { Spark } from './fields';
import type { Field, ListDef } from './schema-ui';
import { useApi, type Health } from './types';

type Result = { values: Record<string, unknown>; missing: string[]; notes: string };
type Line = { who: 'me' | 'ai'; text: string };

const isFillable = (f: Field) => (FILL_TYPES as readonly string[]).includes(f.type);
const toFillField = (f: Field): FillField => ({
  k: f.k,
  label: f.label,
  type: f.type as FillType,
  ...(f.ai ? { gen: true } : {}),
  ...(f.long ? { long: true } : {}),
  ...(f.type === 'select' && f.opts ? { opts: [...f.opts] } : {}),
  ...(f.k === 'year' || f.k === 'date' ? { max: 20 } : {}),
});
const empty = (v: unknown) =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || v === false;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function AiFill({
  list,
  item,
  onApply,
  onClose,
}: {
  list: ListDef;
  item: Record<string, unknown>;
  onApply: (values: Record<string, unknown>, notFound: string[]) => void;
  onClose: () => void;
}) {
  const health = useApi<Health>('health');
  const off = Boolean(health.data && !health.data.integrations.ai);
  const fields = list.fields.filter(isFillable);
  const fillFields = fields.map(toFillField);
  const skipped = list.fields.filter((f) => !isFillable(f));

  const [source, setSource] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const [skip, setSkip] = useState<string[]>([]); // found fields the owner un-ticked
  const [chat, setChat] = useState<Line[]>([]);
  const [ask, setAsk] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const call = async (instruction?: string) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      const r = await api<Result>('ai/fill', {
        method: 'POST',
        body: {
          one: list.one,
          fields: fillFields,
          source: source.trim(),
          ...(instruction && res ? { proposal: res.values, instruction } : {}),
        },
      });
      const c = cleanValues(fillFields, r.values); // never trust the answer: re-check before use
      const next = { ...c, notes: r.notes || '' };
      setRes(next);
      setChat((l) => [
        ...(instruction ? [...l, { who: 'me' as const, text: instruction }] : []),
        {
          who: 'ai' as const,
          text: next.notes || `Found ${Object.keys(c.values).length} of ${fillFields.length} fields.`,
        },
      ]);
      if (!instruction) setSkip([]);
      setAsk('');
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const found = res ? fillFields.filter((f) => f.k in res.values) : [];
  const chosen = found.filter((f) => !skip.includes(f.k));
  const notFound = res ? fillFields.filter((f) => res.missing.includes(f.k)) : [];

  return (
    <div className="c-fill" role="region" aria-label="AI fill">
      {off && (
        <p className="c-err" role="alert">
          AI is not connected. Add a Groq, NVIDIA or Gemini key on the server (System check explains how).
        </p>
      )}
      <div className="c-fld">
        <span className="c-lbl">Paste everything about this {list.one}</span>
        <textarea
          className="c-area long"
          maxLength={12000}
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder={`What it is, what you built, the tech, the year, the links, how it went… in any order. I fill the fields I can find in it and tell you which ones I could not.`}
          aria-label={`Everything about this ${list.one}`}
        ></textarea>
        <div className="c-row wrap">
          <button
            type="button"
            className="c-btn pri sm"
            disabled={busy || off || !source.trim()}
            onClick={() => void call()}
          >
            <Spark />
            <span>{busy && !res ? 'Reading…' : res ? 'Fill again from this text' : 'Fill the fields'}</span>
          </button>
          <button type="button" className="c-btn ghost sm" onClick={onClose}>
            Back to the fields
          </button>
          <span className="c-cnt">{source.length} / 12000</span>
        </div>
        {err && (
          <p className="c-err" role="alert">
            {err}
          </p>
        )}
      </div>

      {res && (
        <>
          <p className="c-fill-sum" role="status">
            <b>
              Found {found.length} of {fillFields.length} fields.
            </b>{' '}
            {notFound.length ? (
              <>
                Not found in your text, so left as they are: <b>{notFound.map((f) => f.label).join(', ')}</b>.
              </>
            ) : (
              'Everything was found.'
            )}
          </p>
          <ul className="c-fill-list" aria-label="What I found">
            {fillFields.map((f) => {
              const has = f.k in res.values;
              const cur = item[f.k];
              const v = res.values[f.k];
              const replaces = has && !empty(cur) && !same(cur, v);
              return (
                <li key={f.k} className={'c-fill-row' + (has ? '' : ' none')}>
                  {has ? (
                    <label>
                      <input
                        type="checkbox"
                        checked={!skip.includes(f.k)}
                        onChange={(e) =>
                          setSkip((s) => (e.target.checked ? s.filter((x) => x !== f.k) : [...s, f.k]))
                        }
                      />
                      <b>{f.label}</b>
                    </label>
                  ) : (
                    <b>{f.label}</b>
                  )}
                  {has ? (
                    <span>
                      {previewValue(v)}
                      {replaces && <em className="c-mut"> · replaces what is there now</em>}
                    </span>
                  ) : (
                    <span className="c-mut">
                      Not found, left as it is{empty(cur) ? '' : ` (now: ${previewValue(cur, 60)})`}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {(skipped.length > 0 || list.shots) && (
            <p className="c-mut sm">
              Not filled by AI:{' '}
              {[...skipped.map((f) => f.label), ...(list.shots ? ['Screenshots (Media page)'] : [])].join(
                ', ',
              )}
              .
            </p>
          )}

          <div
            className="c-fill-chat"
            role="log"
            aria-label="Chat with the AI about these values"
            aria-live="polite"
          >
            {chat.map((l, i) => (
              <p key={i} className={'c-fill-msg ' + l.who}>
                {l.text}
              </p>
            ))}
          </div>
          <div className="c-fld">
            <span className="c-lbl">Tell me what to change</span>
            <textarea
              className="c-area sm"
              rows={2}
              maxLength={800}
              value={ask}
              onChange={(e) => setAsk(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (ask.trim()) void call(ask.trim());
                }
              }}
              placeholder="e.g. make the card summary shorter · the year is 2025 · add Docker to the tech stack · the status is ongoing"
              aria-label="Tell the AI what to change"
            ></textarea>
            <div className="c-row wrap">
              <button
                type="button"
                className="c-btn ghost sm"
                disabled={busy || off || !ask.trim()}
                onClick={() => void call(ask.trim())}
              >
                <Spark />
                <span>{busy ? 'Changing…' : 'Change it'}</span>
              </button>
            </div>
          </div>
          <div className="c-row wrap">
            <button
              type="button"
              className="c-btn pri"
              disabled={busy || !chosen.length}
              onClick={() =>
                onApply(
                  Object.fromEntries(chosen.map((f) => [f.k, res.values[f.k]])),
                  notFound.map((f) => f.label),
                )
              }
            >
              Apply {chosen.length} field{chosen.length === 1 ? '' : 's'} to this {list.one}
            </button>
            <small className="c-mut">Nothing changes until you press Apply.</small>
          </div>
        </>
      )}
    </div>
  );
}
