'use client';
import { startEntrance } from './fx';
/** Header, section wheel, doodles, detail popup and loader overlay (ported from the design). */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { SiteContent } from '@/lib/content/schema';
import type { Detail, NavItem } from '@/lib/site/view';
import { DOODLE_ART } from './doodle-art';
import { Rich, css } from './ui';
import { Logo } from './Logo';
import { SocialIcon } from './social-icons';
import { loadShareImage, shareToWhatsApp } from './share';

/* ---------------- header ---------------- */
export function Header({
  s,
  nav,
  active,
  compact,
  dark,
  setDark,
  onNav,
  share,
  shareUrl,
  shareImage,
}: {
  s: SiteContent['sections'];
  nav: NavItem[];
  active: number;
  compact: boolean;
  dark: boolean;
  setDark: (d: boolean) => void;
  onNav: (i: number, e: React.MouseEvent) => void;
  share: SiteContent['seo']['share'];
  shareUrl: string;
  shareImage: string;
}) {
  const h = s.header.fields;
  // On phones the image is read in advance: the share sheet only opens inside the tap itself.
  const shareFile = useRef<File | null>(null);
  useEffect(() => {
    if (!share.on || !shareImage || !window.matchMedia('(pointer: coarse)').matches) return;
    let alive = true;
    void loadShareImage(shareImage).then((f) => {
      if (alive) shareFile.current = f;
    });
    return () => {
      alive = false;
    };
  }, [share.on, shareImage]);
  return (
    <header className={compact ? 'hdr compact' : 'hdr'}>
      <div className="wrap top1">
        <a className="brand" href="#home">
          <Logo size={40} className="brand-logo" />
          <span style={{ fontSize: 19 }}>{h.name}</span>
        </a>
        {h.showAvail && h.avail && (
          <span className="avail-pill">
            <b />
            {h.avail}
          </span>
        )}
        <div className="tswitch" role="group" aria-label="Theme">
          <button
            type="button"
            aria-label="Light mode"
            aria-pressed={dark ? 'false' : 'true'}
            onClick={() => setDark(false)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4.5" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Dark mode"
            aria-pressed={dark ? 'true' : 'false'}
            onClick={() => setDark(true)}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
            </svg>
          </button>
        </div>
        <span id="wb-slot" className="wb-slot" />
        {share.on && (
          <button
            type="button"
            className="share-btn"
            aria-label="Share on WhatsApp"
            title="Share on WhatsApp"
            onClick={() =>
              void shareToWhatsApp({
                message: share.message,
                url: shareUrl,
                image: shareFile.current,
                title: h.name,
              })
            }
          >
            <SocialIcon label="WhatsApp" />
          </button>
        )}
        <a className="fancy accent sm" href="#contact">
          <span className="top-key" />
          <span className="text">{h.hire}</span>
          <span className="bottom-key-1" />
          <span className="bottom-key-2" />
        </a>
      </div>
      <nav className="wrap top2" aria-label="Main">
        {nav.map((n, i) => (
          <a
            key={n.id}
            className={i === active ? 'on' : ''}
            href={`#${n.id}`}
            aria-current={i === active ? 'true' : undefined}
            onClick={(e) => onNav(i, e)}
          >
            {n.label}
          </a>
        ))}
      </nav>
    </header>
  );
}

/* ---------------- right-side wheel ---------------- */
export function Wheel({
  nav,
  active,
  onNav,
}: {
  nav: NavItem[];
  active: number;
  onNav: (i: number, e: React.MouseEvent) => void;
}) {
  const [open, setOpen] = useState(false);
  const total = String(nav.length).padStart(2, '0');
  return (
    <nav
      className={open ? 'wheel open' : 'wheel'}
      aria-label="Sections"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <div className="glow" />
      <svg className="arc" viewBox="0 0 400 820" aria-hidden="true">
        <path
          d="M400 30 A 380 380 0 0 0 400 790"
          fill="none"
          stroke="#BFC9D1"
          strokeWidth="2"
          strokeDasharray="3 9"
        />
      </svg>
      {nav.map((n, i) => {
        const k = i - active;
        const ang = (k * 15 * Math.PI) / 180;
        const R = 340;
        const x = R * (1 - Math.cos(ang));
        const y = R * Math.sin(ang);
        const vis = Math.abs(k) <= 5;
        const op = vis ? Math.max(0.12, 1 - Math.abs(k) * 0.19) : 0;
        const sc = Math.max(0.62, 1 - Math.abs(k) * 0.09);
        const style = css(
          `right:${x.toFixed(0)}px;top:calc(50% + ${y.toFixed(0)}px);transform:translateY(-50%) scale(${sc.toFixed(2)});` +
            (open ? `opacity:${op.toFixed(2)}` : ''),
        );
        return (
          <a
            key={n.id}
            className={k === 0 ? 'wi on' : 'wi'}
            href={`#${n.id}`}
            style={style}
            tabIndex={open ? 0 : -1}
            onClick={(e) => onNav(i, e)}
          >
            {n.label}
          </a>
        );
      })}
      <div className="rest">
        <span className="wlbl">{nav[active]?.label}</span>
        <div className="ticks">
          {nav.map((n, i) => (
            <i key={n.id} className={i === active ? 'on' : ''} />
          ))}
        </div>
        <span className="wnum">
          {String(active + 1).padStart(2, '0')} / {total}
        </span>
      </div>
    </nav>
  );
}

/* ---------------- doodles ---------------- */
const DD: Array<[string, number, number, number]> = [
  ['atom', 46, 16, 92],
  ['hex', 6, 62, 70],
  ['braces', 47, 66, 64],
  ['term', 84, 10, 76],
  ['db', 3, 30, 62],
  ['leaf', 72, 74, 54],
  ['git', 33, 10, 60],
  ['cloud', 58, 4, 74],
  ['gear', 20, 82, 58],
  ['py', 90, 70, 62],
  ['bug', 64, 40, 60],
  ['rocket', 28, 44, 56],
  ['atom', 88, 40, 58],
  ['cloud', 12, 6, 60],
];

/** Doodles layer + click burst. `kickAt(x, y)` scatters them (called on page clicks). */
export function useDoodles(dark: boolean) {
  const [kick, setKick] = useState<Record<number, [number, number]>>({});
  const [burst, setBurst] = useState<{ x: number; y: number; flip: boolean } | null>(null);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  const kickAt = (cx: number, cy: number) => {
    const W = window.innerWidth || 1440;
    const H = window.innerHeight || 900;
    const k: Record<number, [number, number]> = {};
    DD.forEach(([, lx, ty, s], i) => {
      const dx = (lx / 100) * W + s / 2 - cx;
      const dy = (ty / 100) * H + s / 2 - cy;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 360) {
        const p = ((360 - dist) / 360) * 150;
        k[i] = [(dx / dist) * p, (dy / dist) * p];
      }
    });
    setKick(k);
    setBurst((b) => ({ x: cx, y: cy, flip: !b?.flip }));
    clearTimeout(t.current);
    t.current = setTimeout(() => setKick({}), 380);
  };
  const layer = (
    <>
      <div className="doodles" aria-hidden="true">
        {DD.map(([k, lx, ty, s], i) => {
          const kk = kick[i] ?? [0, 0];
          const style = css(
            `left:${lx}%;top:${ty}%;width:${s}px;height:${s}px;opacity:${dark ? 0.45 : 0.6};transform:translate(${kk[0]}px,${kk[1]}px) rotate(${(kk[0] / 4).toFixed(0)}deg)`,
          );
          const fstyle = css(
            `--dur:${6 + (i % 5)}s;--dx:${(i % 2 ? -1 : 1) * (8 + (i % 7))}px;--dy:${-(10 + (i % 9))}px;--r0:${-4 - (i % 6)}deg;--r1:${4 + (i % 5)}deg;animation-delay:-${(i * 0.7).toFixed(1)}s`,
          );
          return (
            <div key={i} className={kk[0] || kk[1] ? 'dd kick' : 'dd'} style={style}>
              <span className="fl" style={fstyle}>
                {DOODLE_ART[k]}
              </span>
            </div>
          );
        })}
      </div>
      {burst && (
        <div
          className={burst.flip ? 'burst a' : 'burst b'}
          style={{ left: burst.x, top: burst.y }}
          aria-hidden="true"
        >
          <i className="r1" />
          <i className="r2" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <b key={a} style={{ ['--a' as string]: `${a}deg` } as CSSProperties} />
          ))}
        </div>
      )}
    </>
  );
  return { layer, kickAt };
}

/* ---------------- detail popup ---------------- */
export function DetailModal({
  list,
  index,
  onClose,
  onGo,
}: {
  list: Detail[];
  index: number;
  onClose: () => void;
  onGo: (i: number) => void;
}) {
  const d = list[index]!;
  const nShot = Math.max(1, d.shots.length);
  // The slide index resets whenever another item is shown (derived, no effect needed).
  const [shotState, setShotState] = useState({ for: index, n: 0 });
  const shot = shotState.for === index ? shotState.n : 0;
  const setShot = (f: number | ((n: number) => number)) =>
    setShotState((st) => ({ for: index, n: typeof f === 'function' ? f(st.for === index ? st.n : 0) : f }));
  const hold = useRef(false);
  const t0 = useRef(0);
  const swipe = useRef<number | null>(null);
  // each photo's own shape (width / height), so its frame fits it exactly
  const [ratio, setRatio] = useState<Record<string, number>>({});
  // the photo shown enlarged over everything (index), or null
  const [zoomState, setZoomState] = useState<{ for: number; k: number | null }>({ for: index, k: null });
  const zoom = zoomState.for === index ? zoomState.k : null;
  const setZoom = (k: number | null) => setZoomState({ for: index, k });
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const si = shot % nShot;
  // the key handler is bound once per item; these keep it current
  const zoomRef = useRef<number | null>(null);
  const nShotRef = useRef(nShot);
  useEffect(() => {
    zoomRef.current = zoom;
    nShotRef.current = nShot;
    if (zoom !== null) hold.current = true; // no auto-advance behind the enlarged photo
  });

  useEffect(() => {
    t0.current = Date.now();
    panel.current?.querySelector('.md-scroll')?.scrollTo({ top: 0 });
  }, [index]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    document.documentElement.classList.add('md-lock');
    closeBtn.current?.focus();
    return () => {
      document.documentElement.classList.remove('md-lock');
      prev?.focus?.();
    };
  }, []);
  useEffect(() => {
    if (nShot < 2) return;
    const iv = setInterval(() => {
      if (hold.current || document.hidden || Date.now() - t0.current < 3600) return;
      t0.current = Date.now();
      setShotState((st) => ({ for: index, n: (st.for === index ? st.n : 0) + 1 }));
    }, 400);
    return () => clearInterval(iv);
  }, [nShot, index]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (zoomRef.current !== null) {
        if (e.key === 'Escape') setZoomState((z) => ({ ...z, k: null }));
        else if (e.key === 'ArrowRight')
          setZoomState((z) => ({ ...z, k: ((z.k ?? 0) + 1) % nShotRef.current }));
        else if (e.key === 'ArrowLeft')
          setZoomState((z) => ({ ...z, k: ((z.k ?? 0) - 1 + nShotRef.current) % nShotRef.current }));
        return;
      }
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && list.length > 1) onGo((index + 1) % list.length);
      else if (e.key === 'ArrowLeft' && list.length > 1) onGo((index - 1 + list.length) % list.length);
      else if (e.key === 'Tab' && panel.current) {
        // keep focus inside the dialog
        const f = panel.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled])');
        if (!f.length) return;
        const first = f[0]!;
        const last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [index, list.length, onClose, onGo]);

  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const k = Math.min(1, e.currentTarget.scrollTop / 260);
    panel.current?.style.setProperty('--mdk', k.toFixed(3));
  };
  const blocks = d.blocks.filter((b, i, a) => !(b.isH && (!a[i + 1] || a[i + 1]!.isH)));

  return (
    <div className={`md-wrap md-${d.kind}`} role="dialog" aria-modal="true" aria-label={d.title}>
      <div className="md-back" onClick={onClose} />
      <div className="md-panel" ref={panel}>
        <div className="md-grab" aria-hidden="true" />
        <div className="md-scroll" onScroll={onScroll}>
          <div
            className="md-hero"
            style={{ background: d.bg, color: d.fg }}
            onMouseEnter={() => (hold.current = true)}
            onMouseLeave={() => {
              hold.current = false;
              t0.current = Date.now();
            }}
          >
            <span className="md-orb" />
            <span className="md-grid" />
            <div
              className="md-shots"
              onTouchStart={(e) => (swipe.current = e.touches[0]?.clientX ?? null)}
              onTouchEnd={(e) => {
                const x0 = swipe.current;
                swipe.current = null;
                const x1 = e.changedTouches[0]?.clientX;
                if (x0 === null || x1 === undefined || nShot < 2 || Math.abs(x1 - x0) < 40) return;
                setShot(x1 < x0 ? si + 1 : si - 1 + nShot);
                t0.current = Date.now();
              }}
            >
              <div className="md-track" style={{ transform: `translateX(${-si * 100}%)` }}>
                {Array.from({ length: nShot }, (_, k) => (
                  <div key={k} className="md-shot">
                    <div
                      className={'md-frame' + (d.shots[k] ? ' fit' : '')}
                      style={
                        d.shots[k] ? { ['--r' as string]: String(ratio[d.shots[k]!] ?? 16 / 9) } : undefined
                      }
                    >
                      <div className="md-bar">
                        <i />
                        <i />
                        <i />
                        <span>{d.title.slice(0, 40)}</span>
                      </div>
                      {!d.shots[k] && (
                        <div className="md-ph">
                          <b>{d.word}</b>
                          <small>
                            {
                              {
                                proj: 'Project',
                                cre: 'Creative work',
                                jour: 'Milestone',
                                ev: 'Event',
                                cert: 'Certificate',
                                blog: 'Article',
                              }[d.kind]
                            }
                          </small>
                        </div>
                      )}
                      {d.shots[k] && (
                        <button
                          type="button"
                          className="md-zoomable"
                          aria-label={`Enlarge ${d.title}, image ${k + 1}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setZoom(k);
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            className="md-imgel"
                            src={d.shots[k]}
                            alt={`${d.title}, image ${k + 1}`}
                            decoding="async"
                            onLoad={(e) => {
                              const im = e.currentTarget;
                              const r = im.naturalWidth / Math.max(1, im.naturalHeight);
                              const src = d.shots[k]!;
                              if (r > 0) setRatio((m) => (m[src] === r ? m : { ...m, [src]: r }));
                            }}
                          />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <span className="md-kick">{d.kicker}</span>
            {nShot > 1 && (
              <>
                <button
                  type="button"
                  className="md-snav l"
                  aria-label="Previous image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShot(si - 1 + nShot);
                    t0.current = Date.now();
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="md-snav r"
                  aria-label="Next image"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShot(si + 1);
                    t0.current = Date.now();
                  }}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
                <span className="md-shotpos" aria-live="polite">
                  {si + 1} / {nShot}
                </span>
              </>
            )}
            {nShot > 1 && (
              <div className="md-dots">
                {Array.from({ length: nShot }, (_, k) => (
                  <button
                    key={k}
                    type="button"
                    className={k === si ? 'on' : ''}
                    aria-label={`Show screenshot ${k + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setShot(k);
                      t0.current = Date.now();
                    }}
                  >
                    <i />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="md-body">
            {d.meta && <p className="md-meta">{d.meta}</p>}
            <h2 className="md-title">{d.title}</h2>
            {d.lead.length > 0 && (
              <p className="md-lead">
                <Rich parts={d.lead} />
              </p>
            )}
            {d.facts.length > 0 && (
              <div className="md-facts">
                {d.facts.map((f) => (
                  <div key={f.k}>
                    <small>{f.k}</small>
                    <b>{f.v}</b>
                  </div>
                ))}
              </div>
            )}
            {(d.links.length > 0 || d.href) && (
              <div className="md-links">
                {d.links.map((l) => (
                  <a key={l.href} className={l.cls} href={l.href} target="_blank" rel="noopener noreferrer">
                    {l.label}{' '}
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
                      <path d="M7 17 17 7M8 7h9v9" />
                    </svg>
                  </a>
                ))}
                {d.href && (
                  <a className={d.links.length ? 'md-btn' : 'md-btn pri'} href={d.href}>
                    Open full page
                  </a>
                )}
              </div>
            )}
            {blocks.map((b, i) =>
              b.isH ? (
                <h3 key={i} className="md-h">
                  <i />
                  {b.text}
                </h3>
              ) : (
                <p key={i} className="md-p">
                  <Rich parts={b.parts} />
                </p>
              ),
            )}
            {d.chips.length > 0 && (
              <>
                <h3 className="md-h">
                  <i />
                  {d.chipsTitle}
                </h3>
                <div className="md-chips">
                  {d.chips.map((c) => (
                    <span key={c}>{c}</span>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
        <button ref={closeBtn} className="md-x" type="button" aria-label="Close" onClick={onClose}>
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
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
        {list.length > 1 && (
          <div className="md-foot">
            <button
              className="md-nav md-prev"
              type="button"
              onClick={() => onGo((index - 1 + list.length) % list.length)}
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
              Previous
            </button>
            <span className="md-pos">
              {index + 1} / {list.length}
            </span>
            <button className="md-nav md-next" type="button" onClick={() => onGo((index + 1) % list.length)}>
              Next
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
          </div>
        )}
      </div>
      {zoom !== null && d.shots[zoom] && (
        <div
          className="md-zoom"
          role="dialog"
          aria-label={`${d.title}, image ${zoom + 1}`}
          onClick={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={d.shots[zoom]}
            alt={`${d.title}, image ${zoom + 1}`}
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="md-zoom-x"
            aria-label="Close the enlarged image"
            onClick={() => setZoom(null)}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
          {d.shots.length > 1 && (
            <>
              <button
                type="button"
                className="md-snav l"
                aria-label="Previous image"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom((zoom - 1 + d.shots.length) % d.shots.length);
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m15 18-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                className="md-snav r"
                aria-label="Next image"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom((zoom + 1) % d.shots.length);
                }}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="18"
                  height="18"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="m9 18 6-6-6-6" />
                </svg>
              </button>
              <span className="md-shotpos">
                {zoom + 1} / {d.shots.length}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------------- loader overlay ---------------- */
/**
 * Loader (REQ-001), ported from Loader.dc.html. Runs as an overlay over the hero; the curtain then
 * lifts straight onto the page (the design's "Welcome in" demo screen is canvas-only). Shown on
 * each page load unless reduced motion is enabled, and dismissible with a click or any key.
 */
export function Loader({
  f,
  name,
  onDone,
}: {
  f: SiteContent['sections']['loader']['fields'];
  name: string;
  onDone: () => void;
}) {
  const [pct, setPct] = useState(0);
  const [lifted, setLifted] = useState(false);
  // The component is re-mounted (new key) for each run, so state starts fresh.
  useEffect(() => {
    const total = f.seconds * 1000;
    const t0 = Date.now();
    let to: ReturnType<typeof setTimeout> | undefined;
    const iv = setInterval(() => {
      const t = Math.min(1, (Date.now() - t0) / total);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      setPct(Math.round(e * 100));
      if (t >= 1) {
        clearInterval(iv);
        to = setTimeout(() => setLifted(true), 300);
      }
    }, 40);
    return () => {
      clearInterval(iv);
      clearTimeout(to);
    };
  }, [f.seconds]);
  useEffect(() => {
    if (!lifted) return;
    startEntrance(); // the page animates in while the curtain lifts
    const t = setTimeout(onDone, 950);
    return () => clearTimeout(t);
  }, [lifted, onDone]);
  useEffect(() => {
    const skip = () => setLifted(true);
    window.addEventListener('keydown', skip);
    return () => window.removeEventListener('keydown', skip);
  }, []);
  const steps = f.steps;
  const idx = Math.min(steps.length - 1, Math.floor(pct / (100 / steps.length)));
  return (
    <div className="ld-overlay" onClick={() => setLifted(true)}>
      <div
        className={lifted ? 'L lifted' : 'L'}
        role="status"
        aria-label={`Loading portfolio, ${pct} percent`}
      >
        <div className="cur t" />
        <div className="cur b" />
        <div className="front" style={{ position: 'absolute', inset: 0, zIndex: 6 }}>
          <div className="grid" />
          <div className="glow" />
          <div className="corner">
            <Logo size={34} className="brand-logo" />
            dubbakasathwik.in
          </div>
          <div className="mid">
            <svg className="pencil" viewBox="0 0 200 200" width="200" height="200" aria-hidden="true">
              <defs>
                <clipPath id="pencil-eraser">
                  <rect rx="5" ry="5" width="30" height="30" />
                </clipPath>
              </defs>
              <circle
                className="pencil__stroke"
                r="70"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeDasharray="439.82 439.82"
                strokeDashoffset="439.82"
                strokeLinecap="round"
                transform="rotate(-113,100,100)"
              />
              <g className="pencil__rotate" transform="translate(100,100)">
                <g fill="none">
                  <circle
                    className="pencil__body1"
                    r="64"
                    stroke="#4C6070"
                    strokeWidth="30"
                    strokeDasharray="402.12 402.12"
                    strokeDashoffset="402"
                    transform="rotate(-90)"
                  />
                  <circle
                    className="pencil__body2"
                    r="74"
                    stroke="#5E7586"
                    strokeWidth="10"
                    strokeDasharray="464.96 464.96"
                    strokeDashoffset="465"
                    transform="rotate(-90)"
                  />
                  <circle
                    className="pencil__body3"
                    r="54"
                    stroke="#3A4C5A"
                    strokeWidth="10"
                    strokeDasharray="339.29 339.29"
                    strokeDashoffset="339"
                    transform="rotate(-90)"
                  />
                </g>
                <g className="pencil__eraser" transform="rotate(-90) translate(49,0)">
                  <g className="pencil__eraser-skew">
                    <rect fill="#EAEFEF" rx="5" ry="5" width="30" height="30" />
                    <rect fill="#D4DCE1" width="5" height="30" clipPath="url(#pencil-eraser)" />
                    <rect fill="#BFC9D1" width="30" height="20" />
                    <rect fill="#A9B6C0" width="15" height="20" />
                    <rect fill="#D4DCE1" width="5" height="20" />
                  </g>
                </g>
                <g className="pencil__point" transform="rotate(-90) translate(49,-30)">
                  <polygon fill="#FFB57E" points="15 0,30 30,0 30" />
                  <polygon fill="#FF9B51" points="15 0,6 30,0 30" />
                  <polygon fill="#EAEFEF" points="15 0,20 10,10 10" />
                </g>
              </g>
            </svg>
            <p className="name" aria-label={name}>
              {name.split('').map((ch, i) => (
                <span key={i} style={{ animationDelay: `${(0.5 + i * 0.16).toFixed(2)}s` }}>
                  {ch === ' ' ? ' ' : ch}
                </span>
              ))}
            </p>
            <p className="sub">{f.sub}</p>
          </div>
          <p className="cnt">
            {pct}
            <em>%</em>
          </p>
          <div className="steps">
            {steps.map((label, i) => (
              <span key={i} className={i < idx || pct >= 100 ? 'done' : i === idx ? 'now' : ''}>
                {i === idx && pct < 100 ? label + '…' : label}
              </span>
            ))}
          </div>
          <div className="bar">
            <i style={{ animationDuration: `${f.seconds}s` }} />
          </div>
        </div>
      </div>
    </div>
  );
}
