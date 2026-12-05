'use client';
/**
 * Card pages that turn like a 3D cube (owner request 2026-12-05): a section shows one page of
 * cards (6 by default, 3 on phones) and the rest are reached by turning the cube with the
 * arrows, the dots or a swipe; the page never grows. Short rows are centred.
 * Under reduced motion the page changes without the turn.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

const PHONE = '(max-width: 760px)';
const subscribe = (fn: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener('change', fn);
  return () => m.removeEventListener('change', fn);
};
const usePhone = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );

type Turn = { from: number; dir: 1 | -1; id: number } | null;

export function Cube<T>({
  items,
  per = 6,
  perPhone = 3,
  cols = 3,
  resetKey = '',
  label,
  faceClass = '',
  render,
  getKey,
}: {
  items: T[];
  per?: number;
  perPhone?: number;
  /** cards per row on wide screens (short rows are centred) */
  cols?: number;
  /** changing it (e.g. the active filter) goes back to the first page */
  resetKey?: string;
  /** e.g. "projects": used in button labels and the page status */
  label: string;
  faceClass?: string;
  render: (item: T, index: number) => ReactNode;
  getKey: (item: T) => string;
}) {
  const phone = usePhone();
  const size = Math.max(1, phone ? perPhone : per);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const [state, setState] = useState({ page: 0, key: resetKey, size });
  const [turn, setTurn] = useState<Turn>(null);
  const touch = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // filter or layout changed → first page (derived during render, no effect needed)
  if (state.key !== resetKey || state.size !== size) {
    setState({ page: 0, key: resetKey, size });
    if (turn) setTurn(null);
  }
  const page = Math.min(state.page, pages - 1);

  const go = (to: number, dir: 1 | -1) => {
    const next = ((to % pages) + pages) % pages;
    if (next === page) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setTurn(reduce ? null : { from: page, dir, id: Date.now() });
    setState((s) => ({ ...s, page: next }));
  };

  // keep the section in view when a turn changes the height (phones)
  useEffect(() => {
    if (!turn || !root.current) return;
    const r = root.current.getBoundingClientRect();
    if (r.top < 0) root.current.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [turn]);

  const face = (p: number, cls: string, hidden = false) => (
    <div
      key={cls.includes('out') ? `out-${p}` : `page-${p}`}
      className={`cube-face ${faceClass} ${cls}`}
      style={{ ['--cols' as string]: String(phone ? 1 : cols) }}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      onAnimationEnd={cls.includes('cube-in') ? () => setTurn(null) : undefined}
    >
      {items.slice(p * size, p * size + size).map((it, i) => (
        <div key={getKey(it)} className="cube-cell" style={{ ['--ci' as string]: String(i) }}>
          {render(it, p * size + i)}
        </div>
      ))}
    </div>
  );

  return (
    <div className="cbx" ref={root}>
      <div
        className={'cube-view' + (turn ? ' cube-anim' : '')}
        onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const x0 = touch.current;
          touch.current = null;
          const x1 = e.changedTouches[0]?.clientX;
          if (x0 === null || x1 === undefined || pages < 2 || Math.abs(x1 - x0) < 50) return;
          if (x1 < x0) go(page + 1, 1);
          else go(page - 1, -1);
        }}
      >
        {turn && face(turn.from, turn.dir > 0 ? 'cube-out-l' : 'cube-out-r', true)}
        {face(page, turn ? (turn.dir > 0 ? 'cube-in-l' : 'cube-in-r') : 'cube-now')}
      </div>
      {pages > 1 && (
        <div className="cube-nav">
          <button
            type="button"
            className="cube-arrow"
            onClick={() => go(page - 1, -1)}
            aria-label={`Previous ${label}`}
          >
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
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <div className="cube-dots" role="group" aria-label={`${label} pages`}>
            {Array.from({ length: pages }, (_, k) => (
              <button
                key={k}
                type="button"
                className={k === page ? 'on' : ''}
                aria-label={`Page ${k + 1} of ${pages}`}
                aria-current={k === page ? 'true' : undefined}
                onClick={() => go(k, k > page ? 1 : -1)}
              >
                <i />
              </button>
            ))}
          </div>
          <button
            type="button"
            className="cube-arrow"
            onClick={() => go(page + 1, 1)}
            aria-label={`Next ${label}`}
          >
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
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <span className="cube-status" aria-live="polite">
            {page * size + 1}–{Math.min(items.length, (page + 1) * size)} of {items.length} {label}
          </span>
        </div>
      )}
    </div>
  );
}
