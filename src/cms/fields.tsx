'use client';
/**
 * The CMS field renderers (design: Cms.dc.html `fieldsFor`): text, url, number, select, area,
 * rich (Bold / Highlight / Clear marks + live preview), tags, switch, plus two the design lacks:
 * `rows` (small tables such as social links) and `asset` (upload an image or PDF to Blobs).
 */
import { Fragment, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { parseRich, plainText } from '@/lib/content/rich';
import { errMsg, uploadFile } from './api';
import { useNav } from './nav';
import type { Field } from './schema-ui';
import { useCms } from './store';

const X = ({ s = 12 }: { s?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={s}
    height={s}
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
export const Spark = () => (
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
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
    <path d="m12 8 1.5 2.5L16 12l-2.5 1.5L12 16l-1.5-2.5L8 12l2.5-1.5z" />
  </svg>
);

export function AskAi({ onClick }: { onClick: () => void }) {
  return (
    <button className="c-aibtn" type="button" onClick={onClick}>
      <Spark />
      <span>Ask AI</span>
    </button>
  );
}

/** A tag editor: chips with remove buttons and an input that adds on Enter or comma. */
export function Tags({
  list,
  set,
  label,
  placeholder = 'Type and press Enter',
}: {
  list: string[];
  set: (v: string[]) => void;
  label: string;
  placeholder?: string;
}) {
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== ',') return;
    e.preventDefault();
    const t = e.currentTarget.value.trim();
    if (t && !list.includes(t)) set([...list, t]);
    e.currentTarget.value = '';
  };
  return (
    <div className="c-tags">
      {list.map((t, i) => (
        <span key={t + i} className="c-tag">
          {t}
          <button
            type="button"
            onClick={() => set(list.filter((_, j) => j !== i))}
            aria-label={`Remove ${t}`}
          >
            <X />
          </button>
        </span>
      ))}
      <input
        className="c-tagin"
        type="text"
        placeholder={placeholder}
        onKeyDown={key}
        aria-label={`Add to ${label}`}
      />
    </div>
  );
}

export function Switch({
  on,
  toggle,
  label,
  onTxt = 'On',
  offTxt = 'Off',
  sm,
}: {
  on: boolean;
  toggle: () => void;
  label?: string;
  onTxt?: string;
  offTxt?: string;
  sm?: boolean;
}) {
  return (
    <button
      type="button"
      className={'c-switch' + (sm ? ' sm' : '') + (on ? ' on' : '')}
      aria-pressed={on}
      // the visible On/Off text must be part of the accessible name (WCAG 2.5.3 label in name)
      aria-label={label && !sm ? `${label}: ${on ? onTxt : offTxt}` : label}
      onClick={toggle}
    >
      <i></i>
      {!sm && <span>{on ? onTxt : offTxt}</span>}
    </button>
  );
}

type FieldProps = {
  f: Field;
  value: unknown;
  set: (v: unknown) => void;
  /** where this field lives, for AI context and error matching ("Projects › INTELLI-Query") */
  title: string;
  /** other values of the same item, passed to AI as context */
  context?: Record<string, unknown>;
  /** dotted content path, used to show validation problems next to the field */
  path?: string;
};

export function FieldEditor({ f, value, set, title, context, path }: FieldProps) {
  const { openAi } = useNav();
  const { issues, toast } = useCms();
  const str = typeof value === 'string' ? value : value == null ? '' : String(value);
  const problem = path ? issues.find((i) => i.path === path || i.path.startsWith(path + '.')) : undefined;

  const ai = () =>
    openAi({
      label: f.label,
      title,
      kind: f.type === 'rich' ? 'rich' : f.type === 'tags' ? 'tags' : f.type === 'area' ? 'area' : 'text',
      current: Array.isArray(value) ? value.join(', ') : str,
      context: context
        ? Object.entries(context)
            .filter(
              ([k, v]) =>
                k !== f.k &&
                k !== 'id' &&
                k !== 'seo' &&
                k !== 'shots' &&
                (typeof v === 'string' || Array.isArray(v)),
            )
            .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : plainText(String(v)).slice(0, 400)}`)
            .join('\n')
        : '',
      apply: (v) =>
        set(
          f.type === 'tags'
            ? v
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean)
            : v,
        ),
    });

  const wrap = (mk: string) => (e: MouseEvent) => {
    e.preventDefault();
    const ta = e.currentTarget.closest('.c-rich')?.querySelector('textarea');
    if (!ta) return;
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    if (a === b) {
      toast(
        'Select some words first, then tap ' +
          (mk === '**' ? 'Bold' : mk === '__' ? 'Underline' : 'Highlight'),
      );
      return;
    }
    set(str.slice(0, a) + mk + str.slice(a, b) + mk + str.slice(b));
  };
  const areaCls = 'c-area' + (f.long ? ' long' : '');

  return (
    <div className="c-fld">
      <div className="c-fld-h">
        <span className="c-lbl">{f.label}</span>
        {f.ai && <AskAi onClick={ai} />}
      </div>
      {(f.type === 'text' || f.type === 'url') && (
        <input
          className="c-in"
          type={f.type === 'url' ? 'url' : 'text'}
          inputMode={f.type === 'url' ? 'url' : undefined}
          placeholder={f.type === 'url' ? 'https://…' : undefined}
          value={str}
          onChange={(e) => set(e.target.value)}
          aria-label={f.label}
          aria-invalid={problem ? true : undefined}
        />
      )}
      {f.type === 'num' && (
        <input
          className="c-in num"
          type="number"
          value={typeof value === 'number' ? value : 0}
          onChange={(e) => set(Number(e.target.value) || 0)}
          aria-label={f.label}
          aria-invalid={problem ? true : undefined}
        />
      )}
      {f.type === 'select' && (
        <select className="c-in" value={str} onChange={(e) => set(e.target.value)} aria-label={f.label}>
          {!f.opts?.includes(str) && <option value={str}>{str || 'Choose…'}</option>}
          {(f.opts ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
      {f.type === 'area' && (
        <textarea
          className={areaCls}
          value={str}
          onChange={(e) => set(e.target.value)}
          aria-label={f.label}
        ></textarea>
      )}
      {f.type === 'rich' && (
        <div className="c-rich">
          <div className="c-rbar">
            <button type="button" className="c-rb" onMouseDown={wrap('**')} title="**text**">
              <b>B</b> Bold
            </button>
            <button type="button" className="c-rb hl" onMouseDown={wrap('##')} title="##text##">
              <b>A</b> Highlight
            </button>
            <button type="button" className="c-rb" onMouseDown={wrap('__')} title="__text__">
              <u>U</u> Underline
            </button>
            <button type="button" className="c-rb" onClick={() => set(plainText(str))}>
              Clear marks
            </button>
            <span className="c-cnt">{str.length} chars</span>
          </div>
          <textarea
            className={areaCls}
            value={str}
            onChange={(e) => set(e.target.value)}
            aria-label={f.label}
          ></textarea>
          <p className="c-prev">
            <span className="c-prev-l">Preview</span>
            {parseRich(str).map((s, i) => (
              <Fragment key={i}>
                <span className={s.c}>{s.t}</span>
              </Fragment>
            ))}
          </p>
        </div>
      )}
      {f.type === 'tags' && (
        <Tags list={Array.isArray(value) ? (value as string[]) : []} set={set} label={f.label} />
      )}
      {f.type === 'bool' && <Switch on={Boolean(value)} toggle={() => set(!value)} />}
      {f.type === 'rows' && (
        <Rows f={f} value={Array.isArray(value) ? (value as Array<Record<string, string>>) : []} set={set} />
      )}
      {f.type === 'asset' && <Asset f={f} value={str} set={set} />}
      {f.hint && !problem && <small className="c-mut sm">{f.hint}</small>}
      {problem && <small className="c-err">{problem.message}</small>}
    </div>
  );
}

/** Small table editor: one card per row, add / remove / reorder. */
function Rows({
  f,
  value,
  set,
}: {
  f: Field;
  value: Array<Record<string, string>>;
  set: (v: unknown) => void;
}) {
  const cols = f.cols ?? [];
  const put = (i: number, k: string, v: string) => set(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= value.length) return;
    const a = value.slice();
    [a[i], a[j]] = [a[j]!, a[i]!];
    set(a);
  };
  return (
    <div className="c-col">
      {value.map((r, i) => (
        <div key={i} className="c-step">
          <div className="c-step-h">
            <span className="c-num">{i + 1}</span>
            <span className="grow"></span>
            <button
              type="button"
              className="c-ib"
              onClick={() => move(i, -1)}
              disabled={i === 0}
              aria-label="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              className="c-ib"
              onClick={() => move(i, 1)}
              disabled={i === value.length - 1}
              aria-label="Move down"
            >
              ↓
            </button>
            <button
              type="button"
              className="c-ib"
              onClick={() => set(value.filter((_, j) => j !== i))}
              aria-label={`Remove row ${i + 1}`}
            >
              <X s={16} />
            </button>
          </div>
          {cols.map((c) =>
            c.type === 'area' ? (
              <textarea
                key={c.k}
                className="c-area sm"
                placeholder={c.label}
                value={r[c.k] ?? ''}
                onChange={(e) => put(i, c.k, e.target.value)}
                aria-label={`${c.label} ${i + 1}`}
              ></textarea>
            ) : (
              <input
                key={c.k}
                className="c-in"
                type={c.type === 'url' ? 'url' : 'text'}
                placeholder={c.type === 'url' ? 'https://…' : c.label}
                value={r[c.k] ?? ''}
                onChange={(e) => put(i, c.k, e.target.value)}
                aria-label={`${c.label} ${i + 1}`}
              />
            ),
          )}
        </div>
      ))}
      <button
        type="button"
        className="c-btn ghost sm"
        onClick={() => set([...value, Object.fromEntries(cols.map((c) => [c.k, '']))])}
      >
        + Add row
      </button>
    </div>
  );
}

/** Image or PDF: upload to Blobs (or type a site path), with a preview and a remove button. */
function Asset({ f, value, set }: { f: Field; value: string; set: (v: unknown) => void }) {
  const { toast } = useCms();
  const [busy, setBusy] = useState(false);
  const isImg = f.accept !== 'pdf';
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadFile(file);
      set(r.url);
      toast('Uploaded ' + file.name);
    } catch (e) {
      toast(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="c-col">
      {value && isImg && (
        <div
          className="c-shot"
          style={{ backgroundImage: `url("${value}")`, width: 160 }}
          role="img"
          aria-label="Current image"
        ></div>
      )}
      {value && !isImg && (
        <a className="c-link" href={value} target="_blank" rel="noopener">
          Open the current PDF
        </a>
      )}
      <div className="c-row wrap">
        <input
          className="c-in"
          type="text"
          value={value}
          placeholder={isImg ? '/uploads/… or upload' : '/resume/… or upload'}
          onChange={(e) => set(e.target.value)}
          aria-label={f.label}
        />
        <label className="c-btn ghost sm">
          {busy ? <span className="c-spin">Uploading…</span> : value ? 'Replace' : 'Upload'}
          <input
            type="file"
            hidden
            accept={isImg ? 'image/jpeg,image/png,image/webp,image/gif' : 'application/pdf'}
            disabled={busy}
            onChange={(e) => {
              void pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        {value && (
          <button type="button" className="c-btn ghost sm" onClick={() => set('')}>
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
