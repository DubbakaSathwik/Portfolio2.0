'use client';
/**
 * The 12 page sections, ported from design/handoff/design-source/Main.dc.html (same markup and
 * class names, so the design CSS applies unchanged) and bound to published content.
 */
import Link from 'next/link';
import { Fragment, useMemo, useRef, useState } from 'react';
import type { SiteContent } from '@/lib/content/schema';
import type { SiteView } from '@/lib/site/view';
import { ArrowRight, Fancy, Photo, Rich } from './ui';
import { ContactForm } from './ContactForm';
import { Cube } from './cube';
import { useTypeIn } from './typein';
import { SocialIcon, socialKind } from './social-icons';
import { Logo } from './Logo';

type S = SiteContent['sections'];
type Open = (kind: string, id: string) => void;

const Csh = ({
  kicker,
  title,
  lead,
  dark,
}: {
  kicker: string;
  title: string;
  lead: string;
  dark?: boolean;
}) => (
  <div className="csh">
    {kicker && (
      <p className="kicker" style={dark ? { color: '#BFC9D1' } : undefined}>
        {kicker}
      </p>
    )}
    <h2 style={dark ? { color: '#fff' } : undefined}>{title}</h2>
    {lead && (
      <p className="lead" style={dark ? { color: '#BFC9D1' } : undefined}>
        {lead}
      </p>
    )}
  </div>
);

function Filters<T>({
  labels,
  all,
  value,
  test,
  onPick,
}: {
  labels: string[];
  all: T[];
  value: string;
  test: (x: T, l: string) => boolean;
  onPick: (l: string) => void;
}) {
  return (
    <div className="filters fc" role="group" aria-label="Filter">
      {labels.map((label) => (
        <button
          key={label}
          className="filter"
          type="button"
          aria-pressed={value === label ? 'true' : 'false'}
          onClick={() => onPick(label)}
        >
          {label}
          <span className="n">{label === 'All' ? all.length : all.filter((x) => test(x, label)).length}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Cards open the popup on a click anywhere (mouse convenience) unless the click was on a link
 * inside the card. Keyboard and screen-reader users get a real button: the card's title.
 */
const cardClick = (open: Open, kind: string, id: string) => (e: React.MouseEvent) => {
  const t = e.target as HTMLElement;
  if (t.closest('a[href^="http"],a[href^="mailto"]')) return;
  open(kind, id);
};

/* ---------------- HERO ---------------- */
const HS_ICONS = [
  <>
    <path d="M2 9l10-5 10 5-10 5z" />
    <path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" />
  </>,
  <>
    <path d="m8 8-4 4 4 4" />
    <path d="m16 8 4 4-4 4" />
    <path d="m13.5 5-3 14" />
  </>,
  <>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
    <circle cx="17.5" cy="9" r="2.4" />
    <path d="M17 14.2c2.5.3 4.5 2.4 4.5 5.3" />
  </>,
  <>
    <path d="M12 22a10 10 0 1 1 10-10c0 2.8-2.2 4-4.5 4H15a2 2 0 0 0-1.5 3.3A2 2 0 0 1 12 22z" />
    <circle cx="7.5" cy="11" r="1.3" />
    <circle cx="11" cy="7" r="1.3" />
    <circle cx="16" cy="8.5" r="1.3" />
  </>,
];

export function Hero({ s, resumeHref }: { s: S; resumeHref: string }) {
  const f = s.hero.fields;
  const parts = f.name.trim().split(/\s+/);
  const last = parts.length > 1 ? parts.pop()! : '';
  return (
    <section className="hero2" id="home">
      <div className="wrap">
        <div className="row">
          <div>
            <span className="ptag">PORTFOLIO</span>
            <p className="hero-hi" style={{ marginTop: 20 }}>
              <span className="wave" />
              {f.hi}
            </p>
            <h1 style={{ margin: '10px 0 18px' }}>
              {parts.join(' ')}
              {last && <span className="last">{last}</span>}
            </h1>
            <div className="roles">
              {f.roles.map((r) => (
                <span key={r}>{r}</span>
              ))}
            </div>
            {f.tagline && (
              <p className="lead" style={{ maxWidth: '54ch' }}>
                “{f.tagline}”
              </p>
            )}
            <p className="muted" style={{ maxWidth: '56ch', marginTop: 12 }}>
              <Rich text={f.intro} />
            </p>
            <div className="hero-cta">
              <Fancy accent href="#projects">
                {f.cta1}
              </Fancy>
              <Fancy href={resumeHref}>{f.cta2}</Fancy>
            </div>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="hero-plate" />
            <div className="machine" style={{ transform: 'rotateX(10deg) rotateY(-16deg)' }}>
              <div className="loaders">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="rod" style={{ transform: `rotate(${i * 20}deg)` }} />
                ))}
              </div>
              <div className="loadersB">
                {Array.from({ length: 9 }, (_, i) => (
                  <div key={i} className="track" style={{ transform: `rotate(${i * 20}deg)` }}>
                    <div
                      className={i === 4 ? 'ball hot' : 'ball'}
                      style={{ animationDelay: `${(i * 0.2).toFixed(1)}s` }}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="hstats hs2">
          {s.hero.items.map((st, i) => {
            const m = st.value.match(/^(\d+)(\D{0,3})$/);
            return (
              <div key={st.id} className={i % 2 ? 'hs-c hs-dk' : 'hs-c'}>
                <span className="hs-ic">
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    {HS_ICONS[i % HS_ICONS.length]}
                  </svg>
                </span>
                {m ? (
                  <b>
                    <span className="hs-n">{m[1]}</span>
                    {m[2] && <em>{m[2]}</em>}
                  </b>
                ) : (
                  <b>{st.value}</b>
                )}
                <small>{st.label}</small>
              </div>
            );
          })}
        </div>
        <p className="scroll-cue">
          <i />
          Scroll to discover · click anywhere to scatter the doodles
        </p>
      </div>
    </section>
  );
}

/* ---------------- ABOUT ---------------- */
const FACT_ICONS: Record<string, React.ReactNode> = {
  education: (
    <>
      <path d="M2 9l10-5 10 5-10 5z" />
      <path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" />
      <path d="M22 9v6" />
    </>
  ),
  role: (
    <>
      <path d="M8 8l-4 4 4 4" />
      <path d="M16 8l4 4-4 4" />
      <path d="M13.5 5l-3 14" />
    </>
  ),
  location: (
    <>
      <path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z" />
      <circle cx="12" cy="10" r="2.6" />
    </>
  ),
  leadership: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17.5" cy="9" r="2.4" />
      <path d="M17 14.2c2.5.3 4.5 2.4 4.5 5.3" />
    </>
  ),
  focus: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <path d="M12 3V1M12 23v-2M3 12H1M23 12h-2" />
    </>
  ),
};
const factIcon = (label: string) => {
  const l = label.toLowerCase();
  return FACT_ICONS[
    l.includes('educ')
      ? 'education'
      : l.includes('locat')
        ? 'location'
        : l.includes('lead')
          ? 'leadership'
          : l.includes('focus')
            ? 'focus'
            : 'role'
  ];
};

export function About({ s, v, email, resumeHref }: { s: S; v: SiteView; email: string; resumeHref: string }) {
  const f = s.about.fields;
  const [openJ, setJ] = useState(false);
  const [openP, setP] = useState(false);
  const philosophy = f.philosophy.split(/\n{2,}/);
  const pull = philosophy.length > 1 ? philosophy.pop()! : '';
  const name = s.header.fields.name;
  const github = v.github.url;
  // the quote and the two story cards appear blank, then type in (owner request)
  const quoteRef = useRef<HTMLElement>(null);
  const journeyRef = useRef<HTMLDivElement>(null);
  const philoRef = useRef<HTMLDivElement>(null);
  useTypeIn(quoteRef, 'quote');
  useTypeIn(journeyRef, 'journey');
  useTypeIn(philoRef, 'philosophy');
  return (
    <section className="band" id="about">
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <div className="profile pf2">
          <div className="pf-banner">
            <span className="pf-orb o1" />
            <span className="pf-orb o2" />
            <span className="pf-grid" />
          </div>
          <div className="pf-body">
            <div className="pf-side">
              <div className="pf-ring">
                <div className="pf-photo">
                  {f.photo ? (
                    <Photo src={f.photo} alt={`${name}, profile photo`} className="pf-img" />
                  ) : (
                    <>
                      <div className="pf-mono">DS</div>
                      <span className="pf-cam">Profile photo</span>
                    </>
                  )}
                  <span className="pf-corner a" />
                  <span className="pf-corner b" />
                </div>
              </div>
              {f.status && (
                <div className="pf-status">
                  <i />
                  {f.status}
                </div>
              )}
              <div className="pf-mini v2">
                <div className="pm-int">
                  <b>{f.internships}</b>
                  <span>Internships</span>
                </div>
                <div className="pm-learn">
                  <span className="pm-lbl">
                    <i />
                    Currently learning
                  </span>
                  <b>{f.learning}</b>
                  <em>{f.learningSub}</em>
                </div>
              </div>
              {f.stack.length > 0 && (
                <div className="pf-stack">
                  <p className="pf-h">
                    <span />
                    Tech stack
                  </p>
                  <div className="pf-st">
                    {f.stack.map((t) => (
                      <b key={t}>{t}</b>
                    ))}
                  </div>
                </div>
              )}
              <div className="pf-quick">
                <p className="pf-h">
                  <span />
                  Quick contact
                </p>
                {email && (
                  <a href={`mailto:${email}`}>
                    <i>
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
                        <path d="M3 5h18v14H3zM3 7l9 6 9-6" />
                      </svg>
                    </i>
                    {email}
                  </a>
                )}
                {github && (
                  <a href={github} target="_blank" rel="noopener noreferrer">
                    <i>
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
                        <path d="M16 18l6-6-6-6" />
                        <path d="M8 6l-6 6 6 6" />
                      </svg>
                    </i>
                    {github.replace(/^https?:\/\//, '')}
                  </a>
                )}
              </div>
            </div>
            <div className="pf-main">
              <p className="pf-kick">Hello, I&apos;m</p>
              <h3 className="pf-name">{name}</h3>
              <p className="pf-role">
                {f.role.split(' & ').map((r, i, a) => (
                  <Fragment key={i}>
                    {r}
                    {i < a.length - 1 && <em> &amp; </em>}
                  </Fragment>
                ))}
              </p>
              <p className="pf-sub">{f.sub}</p>
              <div className="pf-links">
                {email && (
                  <a className="pf-b pri" href={`mailto:${email}`}>
                    Email me
                  </a>
                )}
                {github && (
                  <a className="pf-b" href={github} target="_blank" rel="noopener noreferrer">
                    GitHub
                  </a>
                )}
                {v.linkedin && (
                  <a className="pf-b" href={v.linkedin} target="_blank" rel="noopener noreferrer">
                    LinkedIn
                  </a>
                )}
                <a className="pf-b" href={resumeHref}>
                  Resume
                </a>
              </div>
              <div className="pf-facts">
                {f.facts.map((x, i) => (
                  <div
                    key={i}
                    className={i === f.facts.length - 1 && f.facts.length % 2 === 1 ? 'pf-f wide' : 'pf-f'}
                  >
                    <span className="pf-i">
                      <svg
                        viewBox="0 0 24 24"
                        width="20"
                        height="20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        {factIcon(x.label)}
                      </svg>
                    </span>
                    <div>
                      <small>{x.label}</small>
                      <strong>{x.value}</strong>
                    </div>
                  </div>
                ))}
              </div>
              {f.tags.length > 0 && (
                <div className="pf-tags">
                  {f.tags.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
              )}
              <div className="pf-stats">
                {v.about.stats.map((st) => (
                  <a key={st.id} href={`#${st.id}`}>
                    <b>{st.n}</b>
                    <span>{st.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
        {f.quote && (
          <figure className="ab-quote" ref={quoteRef}>
            <svg className="ab-qm" viewBox="0 0 48 48" aria-hidden="true">
              <path
                d="M8 34c0-8 4-14 12-18l2 4c-4 2-6 5-6 8h6v10H8zm20 0c0-8 4-14 12-18l2 4c-4 2-6 5-6 8h6v10H28z"
                fill="currentColor"
              />
            </svg>
            <blockquote>
              <Rich text={f.quote} />
            </blockquote>
            <figcaption>
              <span />
              {name}
            </figcaption>
          </figure>
        )}
        <div className="story2">
          <div className={'box ab-col' + (openJ ? ' open' : '')} ref={journeyRef}>
            <p className="ab-num">01 · Story</p>
            <h3>My Journey</h3>
            <div className="ab-body" id="ab-journey">
              {f.journey.split(/\n{2,}/).map((p, i) => (
                <p key={i}>
                  <Rich text={p} />
                </p>
              ))}
            </div>
            <button
              className="ab-more"
              type="button"
              aria-expanded={openJ}
              aria-controls="ab-journey"
              onClick={() => setJ(!openJ)}
            >
              <span>{openJ ? 'Show less' : 'Read my full journey'}</span>
              <Chevron />
            </button>
          </div>
          <div className={'box inv ab-col' + (openP ? ' open' : '')} ref={philoRef}>
            <p className="ab-num">02 · Mindset</p>
            <h3>My Philosophy</h3>
            <div className="ab-body" id="ab-philosophy">
              {philosophy.map((p, i) => (
                <p key={i}>
                  <Rich text={p} />
                </p>
              ))}
              {pull && (
                <p
                  className="pull"
                  style={{ color: '#fff', borderColor: '#FF9B51', fontSize: 24, margin: '22px 0 0' }}
                >
                  <Rich text={pull} />
                </p>
              )}
            </div>
            <button
              className="ab-more"
              type="button"
              aria-expanded={openP}
              aria-controls="ab-philosophy"
              onClick={() => setP(!openP)}
            >
              <span>{openP ? 'Show less' : 'Read my philosophy'}</span>
              <Chevron />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
const Chevron = () => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/* ---------------- SKILLS ---------------- */
const SKILL_ICONS = [
  'm8 6-6 6 6 6M16 6l6 6-6 6',
  'M3 4h18v16H3zM3 9h18M9 9v11',
  'M4 4h16v6H4zM4 14h16v6H4z',
  'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6',
  'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18',
  'm12 19 7-7 3 3-7 7zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18z',
  'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z',
];
export function Skills({ s }: { s: S }) {
  const f = s.skills.fields;
  return (
    <section className="band" id="skills" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <div className="grid g4">
          {s.skills.items.map((g, i) => (
            <div key={g.id} className="skill-cat">
              <header>
                <span className="skill-ic">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d={SKILL_ICONS[i % SKILL_ICONS.length]} />
                  </svg>
                </span>
                <h4>{g.cat}</h4>
                <span className="count">{g.items.length} items</span>
              </header>
              <div className="chips">
                {g.items.map((x) => (
                  <span key={x} className="chip">
                    {x}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {f.next && (
            <div
              className="skill-cat"
              style={{ background: '#FF9B51', borderColor: '#FF9B51', color: '#1B2731' }}
            >
              <h4 style={{ fontSize: 20 }}>{f.nextTitle}</h4>
              <p style={{ marginTop: 10 }}>{f.next}</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ---------------- PROJECTS ---------------- */
export function Projects({ s, v, open }: { s: S; v: SiteView; open: Open }) {
  const f = s.projects.fields;
  const [pf, setPf] = useState('All');
  const list = v.projects.filter((p) => pf === 'All' || p.cat === pf);
  const gh = v.github;
  return (
    <section className="band tint" id="projects">
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <Filters
          labels={v.filters.projects}
          all={v.projects}
          value={pf}
          test={(p, l) => p.cat === l}
          onPick={setPf}
        />
        <Cube
          items={list}
          resetKey={pf}
          label="projects"
          getKey={(p) => p.id}
          render={(p) => (
            <article key={p.id} className="p-card md-open" onClick={cardClick(open, 'proj', p.id)}>
              <div className="p-thumb">
                <div className="p-badges">
                  <span className="badge">{p.cat}</span>
                  {p.featured && <span className="badge star">★ Featured</span>}
                </div>
                {p.image ? (
                  <Photo src={p.image} alt={`${p.title} screenshot`} />
                ) : (
                  <svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <rect width="800" height="500" fill="#1B2731" />
                    <rect width="800" height="54" fill="#22303B" />
                    <circle cx="30" cy="27" r="7" fill={p.hue} />
                    <circle cx="52" cy="27" r="7" fill="#4A5B68" />
                    <circle cx="74" cy="27" r="7" fill="#4A5B68" />
                    <text
                      x="40"
                      y="128"
                      fill="#EAEFEF"
                      fontFamily="Space Grotesk, Inter, sans-serif"
                      fontSize="38"
                      fontWeight="700"
                    >
                      {p.title}
                    </text>
                    <rect x="40" y="154" width="300" height="10" rx="5" fill="#5B6B78" />
                    <rect x="40" y="220" width="330" height="230" rx="14" fill="#22303B" />
                    <rect x="64" y="250" width="200" height="12" rx="6" fill={p.hue} />
                    <rect x="64" y="282" width="270" height="9" rx="4" fill="#435868" />
                    <rect x="64" y="302" width="240" height="9" rx="4" fill="#435868" />
                    <rect x="64" y="380" width="120" height="40" rx="10" fill={p.hue} />
                    <rect x="400" y="100" width="360" height="350" rx="14" fill="#22303B" />
                    {p.bars.map((b, k) => (
                      <rect
                        key={k}
                        x={430 + k * 64}
                        y={b.y}
                        width="44"
                        height={b.h}
                        rx="6"
                        fill={k === 1 ? p.hue : '#BFC9D1'}
                      />
                    ))}
                  </svg>
                )}
              </div>
              <div className="p-body">
                <h3>
                  <button type="button" className="card-open">
                    {p.title}
                  </button>
                </h3>
                <p>
                  <Rich parts={p.sp} />
                </p>
                <div className="tags">
                  {p.stack.map((t) => (
                    <span key={t} className="tag">
                      {t}
                    </span>
                  ))}
                </div>
                <div className="p-links">
                  {p.demo && (
                    <a href={p.demo} target="_blank" rel="noopener noreferrer">
                      Live demo ↗
                    </a>
                  )}
                  {p.git && (
                    <a href={p.git} target="_blank" rel="noopener noreferrer">
                      GitHub ↗
                    </a>
                  )}
                </div>
                <div className="p-foot">
                  <span>
                    {p.cat} · {p.year}
                  </span>
                  <span className="go">
                    View details <ArrowRight />
                  </span>
                </div>
              </div>
            </article>
          )}
        />

        {gh.repos.length > 0 && (
          <div className="gh-section" style={{ marginTop: 72 }}>
            <div>
              <p className="kicker">{f.ghKicker}</p>
              <h3 style={{ fontSize: 34, margin: '14px 0 14px', fontFamily: 'var(--display)' }}>
                {f.ghTitle}
              </h3>
              <p className="lead">{f.ghLead}</p>
              {gh.url && (
                <div style={{ marginTop: 26 }}>
                  <Fancy href={gh.url} target="_blank" rel="noopener noreferrer">
                    Open GitHub
                  </Fancy>
                </div>
              )}
            </div>
            <div className="gh-wrap">
              <div className="gh-container" style={{ height: 360 }}>
                <div className="gh-spin gh-spin-blur" />
                <div className="gh-spin gh-spin-intense" />
                <div className="gh-backdrop" />
                <div className="gh-border">
                  <div className="gh-spin gh-spin-inside" />
                </div>
                <div className="gh-card">
                  <div className="gh-header">
                    <div className="gh-top">
                      <div className="gh-repo">
                        <a href={gh.url || '#projects'} {...EXT(gh.url)}>
                          {gh.user.toLowerCase()}
                        </a>
                        <span>/</span>
                        <a
                          className="name"
                          href={gh.url ? `${gh.url.replace(/\/$/, '')}?tab=repositories` : '#projects'}
                          {...EXT(gh.url)}
                        >
                          repositories
                        </a>
                      </div>
                      <div className="gh-space" />
                      <span className="gh-pfp">DS</span>
                    </div>
                    <div className="gh-tabs">
                      <span className="gh-tab" aria-current="true">
                        Repositories <span className="count">{gh.repos.length}</span>
                      </span>
                      {gh.url ? (
                        <a className="gh-tab" href={gh.url} target="_blank" rel="noopener noreferrer">
                          Recent commits ↗
                        </a>
                      ) : (
                        <span className="gh-tab">Recent commits</span>
                      )}
                    </div>
                  </div>
                  <div className="gh-content">
                    <div className="gh-list">
                      {gh.repos.map((r, i) => {
                        const Row = r.url ? 'a' : 'div';
                        return (
                          <Row
                            key={i}
                            className="gh-row"
                            {...(r.url
                              ? {
                                  href: r.url,
                                  target: '_blank',
                                  rel: 'noopener noreferrer',
                                }
                              : {})}
                          >
                            <svg viewBox="0 0 16 16" aria-hidden="true">
                              <path d="M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Z" />
                            </svg>
                            <div>
                              <div className="t">{r.name}</div>
                              <div className="d">{r.desc}</div>
                              <div className="meta">
                                {r.lang && (
                                  <span className="lang" style={{ ['--c' as string]: r.color }}>
                                    {r.lang}
                                  </span>
                                )}
                                <span>{r.cat}</span>
                              </div>
                            </div>
                          </Row>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

const EXT = (url: string) => (url ? { target: '_blank', rel: 'noopener noreferrer' } : {});

/* ---------------- CREATIVE ---------------- */
export function Creative({ s, v, open }: { s: S; v: SiteView; open: Open }) {
  const f = s.creative.fields;
  const [cf, setCf] = useState('All');
  const list = v.creative.filter((c) => cf === 'All' || c.type === cf);
  return (
    <section className="band" id="creative">
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <Filters
          labels={v.filters.creative}
          all={v.creative}
          value={cf}
          test={(c, l) => c.type === l}
          onPick={setCf}
        />
        <Cube
          items={list}
          resetKey={cf}
          label="creative works"
          getKey={(c) => c.id}
          render={(c) => (
            <article key={c.id} className="p-card md-open" onClick={cardClick(open, 'cre', c.id)}>
              <div className="p-thumb" style={{ aspectRatio: '4/3' }}>
                <div className="p-badges">
                  <span className="badge">{c.type}</span>
                  {c.featured && <span className="badge star">★ Featured</span>}
                </div>
                {c.image ? (
                  <Photo src={c.image} alt={`${c.title}: ${c.type.toLowerCase()}`} />
                ) : (
                  <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <rect width="400" height="300" fill={c.bg} />
                    <circle cx="330" cy="40" r="140" fill={c.fg} opacity=".13" />
                    <text
                      x="28"
                      y="190"
                      fill={c.fg}
                      fontFamily="Space Grotesk, Inter, sans-serif"
                      fontSize={c.size}
                      fontWeight="700"
                    >
                      {c.word}
                    </text>
                    <rect x="28" y="208" width="90" height="4" fill={c.fg} />
                    <text
                      x="28"
                      y="240"
                      fill={c.fg}
                      fontFamily="Inter, sans-serif"
                      fontSize="13"
                      letterSpacing="2"
                    >
                      {c.sub}
                    </text>
                    <g opacity={c.play}>
                      <circle cx="350" cy="250" r="26" fill="none" stroke={c.fg} strokeWidth="3" />
                      <path d="M343 237l18 13-18 13z" fill={c.fg} />
                    </g>
                  </svg>
                )}
              </div>
              <div className="p-body">
                <h3 style={{ fontSize: 18 }}>
                  <button type="button" className="card-open">
                    {c.title}
                  </button>
                </h3>
                <p className="c-desc">
                  <Rich parts={c.sp} />
                </p>
                <div className="p-foot" style={{ borderTop: 0, paddingTop: 0 }}>
                  <span>{c.tools}</span>
                  <span>{c.date}</span>
                </div>
                {c.link && (
                  <a
                    className="link-arrow"
                    href={c.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ alignSelf: 'start' }}
                  >
                    View posted work ↗ <ArrowRight />
                  </a>
                )}
              </div>
            </article>
          )}
        />
      </div>
    </section>
  );
}

/* ---------------- JOURNEY ---------------- */
export function Journey({ s, v, open }: { s: S; v: SiteView; open: Open }) {
  const f = s.journey.fields;
  const [jf, setJf] = useState('All');
  const list = v.journey.filter((j) => jf === 'All' || j.kind === jf);
  return (
    <section className="band tint" id="journey">
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <Filters
          labels={v.filters.journey}
          all={v.journey}
          value={jf}
          test={(j, l) => j.kind === l}
          onPick={setJf}
        />
        <div className="timeline">
          {list.map((j, i) => (
            <div key={j.id} className="t-item">
              <div
                className="t-card md-open"
                style={{ gridColumn: i % 2 === 0 ? '1' : '2' }}
                onClick={cardClick(open, 'jour', j.id)}
              >
                <div className="top">
                  <span className="yr">{j.year}</span>
                  {j.kind && <span className="chip dot">{j.kind}</span>}
                </div>
                <h3>
                  <button type="button" className="card-open">
                    {j.title}
                  </button>
                </h3>
                <p className="org">{j.org}</p>
                <p>
                  <Rich parts={j.sp} />
                </p>
                <div className="tags">
                  {j.tags.map((t) => (
                    <span key={t} className="tag">
                      #{t}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- EVENTS ---------------- */
const LD_ICONS = [
  'M12 3 3 7v6c0 5 4 8 9 8s9-3 9-8V7z',
  'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
  'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.2 13.9 7 22l5-3 5 3-1.2-8.1',
];
export function Events({ s, v, open }: { s: S; v: SiteView; open: Open }) {
  const f = s.events.fields;
  const [ef, setEf] = useState('All');
  const list = v.events.filter((e) => ef === 'All' || e.role === ef);
  return (
    <section className="band" id="events">
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <Filters
          labels={v.filters.events}
          all={v.events}
          value={ef}
          test={(e, l) => e.role === l}
          onPick={setEf}
        />
        <Cube
          items={list}
          per={3}
          resetKey={ef}
          label="events"
          faceClass="ev-face"
          getKey={(e) => e.id}
          render={(e) => (
            <article key={e.id} className="ev md-open" onClick={cardClick(open, 'ev', e.id)}>
              <div className="ev-art" style={{ background: e.bg, color: e.fg }}>
                {e.image ? <Photo src={e.image} alt={e.title} /> : <b>{e.word}</b>}
                <span className="badge">{e.role}</span>
              </div>
              <div className="ev-b">
                {e.date && <span className="ev-date">{e.date}</span>}
                <h3>
                  <button type="button" className="card-open">
                    {e.title}
                  </button>
                </h3>
                {e.place && <small className="ev-place">{e.place}</small>}
                <p>
                  <Rich parts={e.sp} />
                </p>
                <span className="ev-go">
                  View details <ArrowRight />
                </span>
              </div>
            </article>
          )}
        />
        {f.leadership.length > 0 && (
          <>
            <p className="subh">{f.leadTitle}</p>
            <Cube
              items={f.leadership.map((l, i) => ({ ...l, i }))}
              per={3}
              label="leadership roles"
              faceClass="ld-face"
              getKey={(l) => `ld-${l.i}`}
              render={(l) => (
                <div className="ldr">
                  <span className="ld-ic">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={LD_ICONS[l.i % LD_ICONS.length]} />
                    </svg>
                  </span>
                  <div>
                    <h4>{l.title}</h4>
                    {l.org && <small>{l.org}</small>}
                    {l.desc && (
                      <p>
                        <Rich text={l.desc} />
                      </p>
                    )}
                  </div>
                </div>
              )}
            />
          </>
        )}
      </div>
    </section>
  );
}

/* ---------------- CERTIFICATES ---------------- */
export function Certificates({ s, v, open }: { s: S; v: SiteView; open: Open }) {
  const f = s.certificates.fields;
  const [af, setAf] = useState('All');
  const list = v.certs.filter((c) => af === 'All' || c.cat === af);
  return (
    <section className="band" id="certificates" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <Filters
          labels={v.filters.certificates}
          all={v.certs}
          value={af}
          test={(c, l) => c.cat === l}
          onPick={setAf}
        />
        <Cube
          items={list}
          resetKey={af}
          label="certificates & awards"
          getKey={(a) => a.id}
          render={(a) => (
            <article key={a.id} className="a-card md-open" onClick={cardClick(open, 'cert', a.id)}>
              <div className="a-art" style={{ position: 'relative' }}>
                {a.image ? (
                  <Photo src={a.image} alt={`${a.title} certificate`} />
                ) : (
                  <svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                    <rect width="400" height="250" fill="#DFE6E8" />
                    <rect
                      x="30"
                      y="22"
                      width="340"
                      height="206"
                      fill="#F7F9F9"
                      stroke="#BFC9D1"
                      strokeWidth="2"
                    />
                    <rect x="40" y="32" width="320" height="186" fill="none" stroke={a.ink} />
                    <text
                      x="200"
                      y="76"
                      textAnchor="middle"
                      fill="#25343F"
                      fontFamily="Space Grotesk, Inter, sans-serif"
                      fontSize="20"
                      fontWeight="700"
                      letterSpacing="4"
                    >
                      CERTIFICATE
                    </text>
                    <text
                      x="200"
                      y="134"
                      textAnchor="middle"
                      fill="#25343F"
                      fontFamily="Space Grotesk, Inter, sans-serif"
                      fontSize="22"
                      fontWeight="600"
                    >
                      {s.header.fields.name}
                    </text>
                    <rect x="120" y="148" width="160" height="2" fill={a.ink} />
                    <rect x="90" y="166" width="220" height="6" rx="3" fill="#BFC9D1" />
                    <rect x="120" y="180" width="160" height="6" rx="3" fill="#BFC9D1" />
                    <circle cx="330" cy="190" r="20" fill={a.ink} />
                  </svg>
                )}
                <span className="badge" style={{ position: 'absolute', top: 12, left: 12 }}>
                  {a.cat}
                </span>
              </div>
              <div className="a-body">
                <div className="when">
                  <span>{a.date}</span>
                  <span>{a.org}</span>
                </div>
                <h4>
                  <button type="button" className="card-open">
                    {a.title}
                  </button>
                </h4>
                <p className="a-desc">
                  <Rich parts={a.sp} />
                </p>
                <span className="link-arrow" style={{ justifySelf: 'start', marginTop: 6 }}>
                  Certificate details <ArrowRight />
                </span>
              </div>
            </article>
          )}
        />
      </div>
    </section>
  );
}

/* ---------------- PRESS ---------------- */
export function Press({ s }: { s: S }) {
  const f = s.press.fields;
  return (
    <section className="streak" id="press" style={{ padding: '96px 0' }}>
      <div className="streak-bg" aria-hidden="true" />
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} dark />
        <Cube
          items={s.press.items}
          per={3}
          label="press mentions"
          getKey={(p) => p.id}
          render={(p) => (
            <div className="pr">
              <div className="pr-logo">{p.outlet.slice(0, 14).toUpperCase()}</div>
              {p.kind && (
                <span
                  className="chip dot"
                  style={{
                    background: 'rgba(255,255,255,.08)',
                    color: '#EAEFEF',
                    borderColor: 'rgba(191,201,209,.3)',
                  }}
                >
                  {p.kind}
                </span>
              )}
              <h3>{p.title}</h3>
              <p className="src">{[p.outlet, p.date].filter(Boolean).join(' · ')}</p>
              {p.link && (
                <a
                  className="link-arrow"
                  href={p.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#EAEFEF' }}
                >
                  Read the feature <ArrowRight />
                </a>
              )}
            </div>
          )}
        />
      </div>
    </section>
  );
}

/* ---------------- BLOG ---------------- */
export function Blog({ s, v, open }: { s: S; v: SiteView; open: Open }) {
  const f = s.blog.fields;
  return (
    <section className="band" id="blog">
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        <Cube
          items={v.blogs}
          per={3}
          label="articles"
          getKey={(b) => b.id}
          render={(b) => (
            <article key={b.id} className="p-card md-open" onClick={cardClick(open, 'blog', b.id)}>
              <div className="p-thumb" style={{ aspectRatio: '16/9' }}>
                <svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                  <rect width="400" height="225" fill={b.bg} />
                  <circle cx="350" cy="40" r="90" fill={b.fg} opacity=".12" />
                  <text
                    x="28"
                    y="140"
                    fill={b.fg}
                    fontFamily="Space Grotesk, Inter, sans-serif"
                    fontSize="84"
                    fontWeight="700"
                  >
                    {b.word}
                  </text>
                </svg>
              </div>
              <div className="p-body">
                <div className="p-foot" style={{ borderTop: 0, paddingTop: 0, marginTop: 0 }}>
                  {b.cat && <span className="chip dot">{b.cat}</span>}
                  <span>{[b.date, b.read].filter(Boolean).join(' · ')}</span>
                </div>
                <h3 style={{ fontSize: 19 }}>
                  <button type="button" className="card-open">
                    {b.title}
                  </button>
                </h3>
                <p className="c-desc">{b.snippet}</p>
                <div className="tags">
                  {b.tags.map((t) => (
                    <span key={t} className="tag">
                      {t}
                    </span>
                  ))}
                </div>
                <span className="link-arrow" style={{ alignSelf: 'start' }}>
                  Read article <ArrowRight />
                </span>
              </div>
            </article>
          )}
        />
      </div>
    </section>
  );
}

/* ---------------- RESUME ---------------- */
export function Resume({ s, v }: { s: S; v: SiteView }) {
  const f = s.resume.fields;
  const [i, setI] = useState(0);
  const r = v.resumes[i];
  return (
    <section className="band" id="resume" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <Csh kicker={f.kicker} title={f.title} lead={f.lead} />
        {r && (
          <div className="rc">
            <div>
              <p className="kicker">Choose resume type</p>
              <div style={{ display: 'grid', gap: 10, margin: '18px 0 24px' }}>
                {v.resumes.map((x, k) => (
                  <button
                    key={x.id}
                    className="r-opt"
                    type="button"
                    aria-pressed={i === k ? 'true' : 'false'}
                    onClick={() => setI(k)}
                  >
                    <span className="ic">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5" />
                      </svg>
                    </span>
                    <span>
                      <strong>{x.title}</strong>
                      <small>{x.note || x.fileName || 'Available on request'}</small>
                    </span>
                  </button>
                ))}
              </div>
              {r.file ? (
                <Fancy accent href={`/api/v1/resume/${r.id}`} download>
                  Download PDF
                </Fancy>
              ) : (
                <p className="muted">This document will be available soon.</p>
              )}
            </div>
            <div className="mini-paper">
              <h3 style={{ fontFamily: 'var(--display)', fontSize: 26 }}>{s.header.fields.name}</h3>
              <p>
                {r.title}
                {r.fileName ? ` · ${r.fileName}` : ''}
              </p>
              <h5>SUMMARY</h5>
              {r.summary.split(/\n+/).map((p, k) => (
                <p key={k}>{p}</p>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------- CONTACT ---------------- */
const CUBES = (() => {
  const out: Array<{ k: string; hot: boolean; v: Record<string, string> }> = [];
  const faces = [
    [0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0],
    [0, 1, -1, 0, 0],
    [0, 1, 1, 0, 0],
    [0, 0, 0, 1, -1],
    [0, 0, 0, 1, 1],
  ];
  const hot = (x: number, y: number, z: number) =>
    (x === -1 && y === 1 && z === -1) || (x === 0 && y === 0 && z === 1) || (x === 1 && y === -1 && z === 1);
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1])
        for (const [fz, rx, fx, ry, fy] of faces)
          out.push({
            k: `${x}${y}${z}${fz}${rx}${fx}${ry}${fy}`,
            hot: hot(x, y, z),
            v: {
              '--x': `${x}`,
              '--y': `${y}`,
              '--z': `${z}`,
              '--fz': `${fz}`,
              '--rx': `${rx}`,
              '--fx': `${fx}`,
              '--ry': `${ry}`,
              '--fy': `${fy}`,
            },
          });
  return out;
})();

export function Contact({ s, onSent }: { s: S; onSent?: () => void }) {
  const f = s.contact.fields;
  const tel = useMemo(() => f.phone.replace(/[^\d+]/g, ''), [f.phone]);
  return (
    <section className="streak contact-band" id="contact" style={{ padding: '96px 0' }}>
      <div className="streak-bg" aria-hidden="true" />
      <div className="wrap ct">
        <div>
          <p className="kicker" style={{ color: '#BFC9D1' }}>
            {f.kicker}
          </p>
          <h2 style={{ margin: '16px 0 16px' }}>{f.title}</h2>
          <p className="lead">{f.lead}</p>
          <div style={{ display: 'grid', gap: 10, maxWidth: 440, marginTop: 26 }}>
            {f.email && (
              <a className="channel glass" href={`mailto:${f.email}`}>
                <span className="ic">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M3 5h18v14H3zM3 7l9 6 9-6" />
                  </svg>
                </span>
                <span>
                  <small>Email</small>
                  <strong>{f.email}</strong>
                </span>
              </a>
            )}
            {f.phone && (
              <a className="channel glass" href={`tel:${tel}`}>
                <span className="ic">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />
                  </svg>
                </span>
                <span>
                  <small>Phone</small>
                  <strong>{f.phone}</strong>
                </span>
              </a>
            )}
            {f.location && (
              <div className="channel glass">
                <span className="ic">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                  </svg>
                </span>
                <span>
                  <small>Location</small>
                  <strong>{f.location}</strong>
                </span>
              </div>
            )}
          </div>
          {f.avail && <p style={{ color: '#E9C46A', fontSize: 13, margin: '14px 0 0' }}>● {f.avail}</p>}
          {f.links.length > 0 && (
            <>
              <p style={{ color: '#BFC9D1', fontWeight: 600, fontSize: 14, margin: '24px 0 10px' }}>
                Follow &amp; connect
              </p>
              <div className="follow-grid">
                {f.links.map((l) => (
                  <a
                    key={l.label}
                    className={`follow-btn f-${socialKind(l.label, l.url)}`}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer me"
                  >
                    <SocialIcon label={l.label} url={l.url} />
                    <span>{l.label}</span>
                  </a>
                ))}
              </div>
            </>
          )}
          <div
            className="cube-stage"
            style={{ minHeight: 250, justifyItems: 'start', paddingLeft: 110, marginTop: 64, paddingTop: 24 }}
            aria-hidden="true"
          >
            <div className="cubes">
              {CUBES.map((c) => (
                <div key={c.k} className={c.hot ? 'cube hot' : 'cube'} style={c.v as React.CSSProperties} />
              ))}
            </div>
          </div>
        </div>
        <div className="form-panel" style={{ color: 'var(--ink)' }}>
          <ContactForm source="form" onSent={onSent} />
        </div>
      </div>
    </section>
  );
}

/* ---------------- FOOTER ---------------- */
export function Footer({ s, nav, onReplay }: { s: S; nav: SiteView['nav']; onReplay: () => void }) {
  const f = s.footer.fields;
  const ids = new Set(nav.map((n) => n.id));
  const col = (items: Array<[string, string]>) =>
    items
      .filter(([id]) => ids.has(id))
      .map(([id, label]) => (
        <li key={id}>
          <a href={`#${id}`}>{label}</a>
        </li>
      ));
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="top">
          <div>
            <a className="brand" href="#home">
              <Logo size={40} className="brand-logo" />
              <span>{s.header.fields.name}</span>
            </a>
            <p className="muted" style={{ marginTop: 12, maxWidth: '34ch' }}>
              {f.tagline}
            </p>
          </div>
          <div>
            <h4>Explore</h4>
            <ul>
              {col([
                ['about', 'About'],
                ['skills', 'Skills'],
                ['projects', 'Projects'],
                ['creative', 'Creative'],
              ])}
            </ul>
          </div>
          <div>
            <h4>More</h4>
            <ul>
              {col([
                ['journey', 'Journey'],
                ['events', 'Events'],
                ['certificates', 'Certificates'],
                ['blog', 'Blog'],
              ])}
            </ul>
          </div>
          <div>
            <h4>Connect</h4>
            <ul>
              {col([
                ['resume', 'Resume'],
                ['contact', 'Contact'],
                ['press', 'Press'],
              ])}
              <li>
                <button type="button" className="ft-link" onClick={onReplay}>
                  Replay loader
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="bottom">
          <span>
            {f.copy} ·{' '}
            <Link className="foot-privacy" href="/privacy">
              Privacy
            </Link>
          </span>
          <span>{f.credit}</span>
        </div>
      </div>
    </footer>
  );
}
