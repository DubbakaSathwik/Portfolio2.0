'use client';
/**
 * Standalone detail page (REQ-007), ported from ProjectPage.dc.html. The design shows the project
 * variant; per the handoff, events, creative pieces, certificates and articles use the same layout
 * with their own labels.
 */
import { trackVisit } from '@/components/site/visit';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { Detail } from '@/lib/site/view';
import { Rich } from '@/components/site/ui';
import { THEME_KEY, useStoredTheme, writePref } from '@/components/site/prefs';
import { Logo } from '@/components/site/Logo';

export const PP_PRE_PAINT = `(function(){try{var p=document.currentScript.parentElement,t=localStorage.getItem('${THEME_KEY}');if(t==='dark')p.classList.add('dark');else if(t==='light')p.classList.remove('dark')}catch(e){}})();`;

const LABELS: Record<
  Detail['kind'],
  { all: string; section: string; one: string; side: string; chips: string }
> = {
  proj: {
    all: 'All projects',
    section: 'projects',
    one: 'Projects',
    side: 'Like this project?',
    chips: 'Tech stack',
  },
  cre: {
    all: 'All creative work',
    section: 'creative',
    one: 'Creative',
    side: 'Like this piece?',
    chips: 'Tools used',
  },
  ev: { all: 'All events', section: 'events', one: 'Events', side: 'Planning an event?', chips: 'Tags' },
  cert: {
    all: 'All certificates',
    section: 'certificates',
    one: 'Certificates',
    side: 'Want to work together?',
    chips: 'Skills demonstrated',
  },
  blog: { all: 'All articles', section: 'blog', one: 'Blog', side: 'Enjoyed the article?', chips: 'Tags' },
  jour: { all: 'Journey', section: 'journey', one: 'Journey', side: 'Want to work together?', chips: 'Tags' },
};

type Neighbour = {
  title: string;
  href: string;
  meta: string;
  kicker: string;
  lead: Detail['lead'];
  image: string;
};

export function DetailPage({
  d,
  slug,
  path,
  prev,
  next,
  more,
  name,
  copy,
  defaultDark,
}: {
  d: Detail;
  slug: string;
  path: string;
  prev: Neighbour | null;
  next: Neighbour | null;
  more: Neighbour[];
  name: string;
  copy: string;
  defaultDark: boolean;
}) {
  const L = LABELS[d.kind];
  const stored = useStoredTheme();
  const dark = stored ? stored === 'dark' : defaultDark;
  const ns = Math.max(1, d.shots.length);
  const [shot, setShot] = useState(0);
  const [copied, setCopied] = useState(false);
  const hold = useRef(false);
  const si = shot % ns;
  const blocks = d.blocks.filter((b, k, a) => !(b.isH && (!a[k + 1] || a[k + 1]!.isH)));
  const word = d.title
    .split(/[\s–\-:&]+/)[0]!
    .toUpperCase()
    .slice(0, 12);

  useEffect(() => {
    if (ns < 2) return;
    const iv = setInterval(() => {
      if (hold.current || document.hidden) return;
      setShot((s) => s + 1);
    }, 3600);
    return () => clearInterval(iv);
  }, [ns]);
  useEffect(() => trackVisit(path), [path]);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + path);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };
  const factOf = (k: string) => d.facts.find((f) => f.k === k)?.v;
  const chips = d.facts.slice(0, 3).map((f) => f.v);

  return (
    <div className="scr-pp">
      <div className={'pp' + (dark ? ' dark' : '')} suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: PP_PRE_PAINT }} />
        <header className="pp-top">
          <div className="pp-wrap">
            <Link className="pp-brand" href="/">
              <Logo size={40} className="pp-logo" />
              <span className="pp-hide">{name}</span>
            </Link>
            <span className="pp-sp" />
            <Link className="pp-btn pp-hide" href={`/#${L.section}`}>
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
              <span>{L.all}</span>
            </Link>
            <button
              type="button"
              className="pp-ib"
              onClick={() => writePref('local', THEME_KEY, dark ? 'light' : 'dark')}
              aria-label="Switch theme"
              aria-pressed={dark}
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
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            </button>
            <Link className="pp-btn" href="/">
              Visit portfolio
            </Link>
            <Link className="pp-btn pri" href="/#contact">
              Hire me
            </Link>
          </div>
        </header>
        <main className="pp-wrap" id="main">
          <nav className="pp-crumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <Link href={`/#${L.section}`}>{L.one}</Link>
            <span>/</span>
            <b aria-current="page">{d.title}</b>
          </nav>
          <section className="pp-hero">
            <div className="pp-chips">
              {chips.map((c, i) => (
                <span key={i} className={i === 0 ? 'pp-chip acc' : 'pp-chip'}>
                  {c}
                </span>
              ))}
            </div>
            <h1>{d.title}</h1>
            <p className="pp-lead">
              <Rich parts={d.lead} />
            </p>
            <div className="pp-acts">
              {d.links.map((l) => (
                <a
                  key={l.href}
                  className={l.cls.includes('pri') ? 'pp-btn pri' : 'pp-btn'}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {l.label}{' '}
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M7 17 17 7M8 7h9v9" />
                  </svg>
                </a>
              ))}
              <button type="button" className="pp-btn" onClick={share}>
                <svg
                  viewBox="0 0 24 24"
                  width="16"
                  height="16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
                  <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
                </svg>
                <span aria-live="polite">{copied ? 'Link copied' : 'Copy link'}</span>
              </button>
            </div>
          </section>
          <div
            className="pp-show"
            onMouseEnter={() => (hold.current = true)}
            onMouseLeave={() => (hold.current = false)}
          >
            <div className="pp-bar">
              <i />
              <i />
              <i />
              <span>
                dubbakasathwik.in/{path.split('/')[1]}/{slug}
              </span>
            </div>
            <div className="pp-vp">
              <div className="pp-track" style={{ transform: `translateX(${-si * 100}%)` }}>
                {Array.from({ length: ns }, (_, k) => (
                  <div key={k} className="pp-slide">
                    {d.shots[k] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        className="pp-img"
                        src={d.shots[k]}
                        alt={`${d.title}, image ${k + 1}`}
                        loading={k ? 'lazy' : 'eager'}
                      />
                    ) : (
                      <>
                        <b>{word}</b>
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
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <span className="pp-pos">
              {si + 1} / {ns}
            </span>
            {ns > 1 && (
              <>
                <button
                  type="button"
                  className="pp-nav l"
                  onClick={() => setShot(si - 1 + ns)}
                  aria-label="Previous screenshot"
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
                  className="pp-nav r"
                  onClick={() => setShot(si + 1)}
                  aria-label="Next screenshot"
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
                <div className="pp-dots">
                  {Array.from({ length: ns }, (_, k) => (
                    <button
                      key={k}
                      type="button"
                      className={k === si ? 'on' : ''}
                      onClick={() => setShot(k)}
                      aria-label={`Screenshot ${k + 1}`}
                    >
                      <i />
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          {ns > 1 && (
            <div className="pp-thumbs">
              {Array.from({ length: ns }, (_, k) => (
                <button
                  key={k}
                  type="button"
                  className={'pp-th' + (k === si ? ' on' : '')}
                  onClick={() => setShot(k)}
                  aria-label={`Screenshot ${k + 1}`}
                >
                  {d.shots[k] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.shots[k]} alt="" loading="lazy" decoding="async" />
                  )}
                  <span className="pp-th-n">{k + 1}</span>
                </button>
              ))}
            </div>
          )}
          <div className="pp-body">
            <article className="pp-art">
              {blocks.map((b, i) =>
                b.isH ? (
                  <h2 key={i}>{b.text}</h2>
                ) : (
                  <p key={i}>
                    <Rich parts={b.parts} />
                  </p>
                ),
              )}
              {!blocks.length && (
                <p>
                  <Rich parts={d.lead} />
                </p>
              )}
            </article>
            <aside className="pp-side">
              <div className="pp-card">
                <h4>At a glance</h4>
                <div className="pp-facts">
                  {d.facts.map((f) => (
                    <div key={f.k}>
                      <small>{f.k}</small>
                      <b>{f.v}</b>
                    </div>
                  ))}
                  {!factOf('Built by') && d.kind === 'proj' && (
                    <div>
                      <small>Built by</small>
                      <b>{name.split(' ').pop()}</b>
                    </div>
                  )}
                </div>
              </div>
              {d.chips.length > 0 && (
                <div className="pp-card">
                  <h4>{L.chips}</h4>
                  <div className="pp-tags">
                    {d.chips.map((c) => (
                      <span key={c} className="pp-tag">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <div className="pp-card pp-cta">
                <h4>{L.side}</h4>
                <p>Let&apos;s build something together.</p>
                <Link className="pp-btn" href="/#contact">
                  Get in touch
                </Link>
              </div>
            </aside>
          </div>
          {(prev || next) && (
            <nav className="pp-pn" aria-label={`More ${L.one.toLowerCase()}`}>
              {prev && (
                <Link className="pp-pnb" href={prev.href}>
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
                  <span>
                    <small>Previous</small>
                    <b>{prev.title}</b>
                  </span>
                </Link>
              )}
              {next && (
                <Link className="pp-pnb r" href={next.href}>
                  <span>
                    <small>Next</small>
                    <b>{next.title}</b>
                  </span>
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
                </Link>
              )}
            </nav>
          )}
          {more.length > 0 && (
            <section className="pp-more">
              <h2>More {L.one.toLowerCase()}</h2>
              <div className="pp-grid">
                {more.map((m) => (
                  <Link key={m.href} className="pp-mc" href={m.href}>
                    <span className="pp-mc-art">
                      {m.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={m.image} alt="" loading="lazy" decoding="async" />
                      ) : (
                        m.kicker
                      )}
                      {m.image && <span className="pp-mc-tag">{m.kicker}</span>}
                    </span>
                    <span className="pp-mc-b">
                      <small>{m.meta}</small>
                      <b>{m.title}</b>
                      <p>
                        <Rich parts={m.lead} />
                      </p>
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </main>
        <footer className="pp-foot">
          <div className="pp-wrap">
            <span>
              {copy} · <Link href="/privacy">Privacy</Link>
            </span>
            <Link href="/">Back to the portfolio</Link>
          </div>
        </footer>
      </div>
    </div>
  );
}
