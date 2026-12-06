'use client';
/**
 * Analytics (Phase 5, owner request 2026-12-05): who visits, from where, on what device, how often,
 * and what they read. "Genuine" = a real browser that interacted with the page. Data is kept 180
 * days (privacy notice at /privacy); a visitor can be tagged or erased from their detail view.
 */
import { useEffect, useState } from 'react';
import type { Device, Geo } from '@/lib/visitor';
import { api, errMsg } from '../api';
import { useNav } from '../nav';
import { useCms } from '../store';
import { fmtDate, fmtWhen, useApi } from '../types';

type KV = { key: string; n: number };
type Stats = {
  days: number;
  totals: {
    sessions: number;
    genuine: number;
    bots: number;
    automated: number;
    pageViews: number;
    visitors: number;
    returning: number;
    newVisitors: number;
  };
  daily: Array<{ day: string; sessions: number; genuine: number; visitors: number }>;
  pages: KV[];
  countries: KV[];
  cities: KV[];
  devices: KV[];
  browsers: KV[];
  os: KV[];
  referrers: KV[];
  kinds: KV[];
  points: Array<{ lat: number; lon: number; city: string; country: string; n: number }>;
};
type Dev = Device & { screen: string; viewport: string; lang: string; tz: string };
type Kind = 'human' | 'bot' | 'automated';
type Visitor = {
  id: string;
  firstSeen: string;
  lastSeen: string;
  visits: number;
  pageViews: number;
  kind: Kind;
  engaged: boolean;
  ip: string;
  geo: Geo;
  device: Dev;
  ua: string;
  firstReferrer: string;
  label: string;
};
/** The detail endpoint returns the stored sessions in `visits` (the list returns a count). */
type VisitorDetail = Omit<Visitor, 'visits'> & { visits: Session[] };
type Session = {
  n: number;
  startedAt: string;
  lastAt: string;
  referrer: string;
  ip: string;
  geo: Geo;
  device: Dev;
  kind: Kind;
  reasons: string[];
  engaged: boolean;
  pages: Array<{ path: string; at: string }>;
};

const RANGES = [1, 7, 30, 90, 180] as const;
const KIND_LABEL: Record<string, string> = {
  genuine: 'Genuine',
  human: 'Browsers',
  bot: 'Bots',
  automated: 'Automated',
};

export const place = (g: Geo) =>
  [g.city, g.region, g.country].filter(Boolean).join(', ') || 'Unknown location';
export const deviceLine = (d: Dev) =>
  [
    d.type[0]!.toUpperCase() + d.type.slice(1),
    `${d.browser}${d.browserVersion ? ' ' + d.browserVersion.split('.')[0] : ''}`,
    `${d.os}${d.osVersion ? ' ' + d.osVersion : ''}`,
  ].join(' · ');
const pageName = (p: string) => (p === '/' ? 'Home' : p);
const kindPill = (v: { kind: Kind; engaged: boolean }) =>
  v.kind === 'human' && v.engaged
    ? { cls: 'c-pill ok', t: 'Genuine' }
    : v.kind === 'human'
      ? { cls: 'c-pill', t: 'Browser · no interaction' }
      : v.kind === 'bot'
        ? { cls: 'c-pill warn', t: 'Bot' }
        : { cls: 'c-pill bad', t: 'Automated' };

export function AnalyticsPage() {
  const N = useNav();
  if (N.visitor) return <VisitorView id={N.visitor} back={() => N.set({ visitor: undefined })} />;
  return <Overview open={(id) => N.set({ visitor: id })} />;
}

/* ------------------------------------------------------------------ overview */

function Overview({ open }: { open: (id: string) => void }) {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const stats = useApi<Stats>(`visitors/stats?days=${days}`);
  const s = stats.data;
  return (
    <>
      <div className="c-card-h c-an-top">
        <p className="c-mut">
          Real visitors, where they are, what they use and read. Bots and automated browsers are counted
          separately. Data is kept for 180 days.
        </p>
        <div className="c-seg sm" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              className={'c-seg-i' + (days === r ? ' on' : '')}
              aria-pressed={days === r}
              onClick={() => setDays(r)}
            >
              {r === 1 ? '24 h' : `${r} days`}
            </button>
          ))}
        </div>
      </div>
      {stats.err && <p className="c-err">{stats.err}</p>}
      {!s && !stats.err && <p className="c-mut">Loading…</p>}
      {s && (
        <>
          <div className="c-stats">
            <div className="c-stat dk">
              <b>{s.totals.genuine}</b>
              <small>Genuine visits</small>
            </div>
            <div className="c-stat">
              <b>{s.totals.visitors}</b>
              <small>
                Visitors · {s.totals.newVisitors} new, {s.totals.returning} returning
              </small>
            </div>
            <div className="c-stat">
              <b>{s.totals.pageViews}</b>
              <small>Page views</small>
            </div>
            <div className="c-stat">
              <b>{s.totals.bots + s.totals.automated}</b>
              <small>
                Bots {s.totals.bots} · automated {s.totals.automated}
              </small>
            </div>
          </div>
          <div className="c-card">
            <div className="c-card-h">
              <h3 className="c-h3">Visits per day</h3>
              <span className="c-an-legend">
                <i className="all" /> All visits <i className="gen" /> Genuine
              </span>
            </div>
            <Trend daily={s.daily} days={days} />
          </div>
          <div className="c-card">
            <div className="c-card-h">
              <h3 className="c-h3">Where visitors are</h3>
              <small className="c-mut sm">Approximate, from the IP address</small>
            </div>
            <WorldDots points={s.points} />
          </div>
          <div className="c-an-grid">
            <Top title="Countries" rows={s.countries} />
            <Top title="Cities" rows={s.cities} />
            <Top title="Pages" rows={s.pages} fmt={pageName} />
            <Top title="Came from" rows={s.referrers} fmt={(k) => k || 'Direct / unknown'} />
            <Top title="Devices" rows={s.devices} fmt={(k) => k[0]?.toUpperCase() + k.slice(1)} />
            <Top title="Browsers" rows={s.browsers} />
            <Top title="Operating systems" rows={s.os} />
            <Top title="Visit check" rows={s.kinds} fmt={(k) => KIND_LABEL[k] ?? k} note="All visits" />
          </div>
        </>
      )}
      <VisitorList days={days} open={open} />
    </>
  );
}

/** Daily bars: all visits (light) with genuine visits (accent) in front, same scale. */
function Trend({ daily, days }: { daily: Stats['daily']; days: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = Math.max(days, 1);
  const by = new Map(daily.map((d) => [d.day, d]));
  const today = new Date();
  const rows = Array.from({ length: n }, (_, i) => {
    const d = new Date(today.getTime() - (n - 1 - i) * 864e5);
    const key = d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return by.get(key) ?? { day: key, sessions: 0, genuine: 0, visitors: 0 };
  });
  const max = Math.max(1, ...rows.map((r) => r.sessions));
  const W = 720;
  const H = 160;
  const bw = W / rows.length;
  const y = (v: number) => H - (v / max) * (H - 8);
  const h = hover === null ? null : rows[hover]!;
  if (!daily.length) return <p className="c-mut sm">No visits in this range yet.</p>;
  // Labels are HTML (not SVG text) so they stay readable when the chart stretches to the width.
  return (
    <div className="c-an-trend">
      <div className="plot">
        <div className="yax" aria-hidden="true">
          <span>{max}</span>
          <span>{Math.round(max / 2)}</span>
          <span>0</span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Visits per day">
          {[0, 0.5, 1].map((f) => (
            <line
              key={f}
              x1={0}
              x2={W}
              y1={y(max * f)}
              y2={y(max * f)}
              className="grid"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {rows.map((r, i) => {
            const gap = Math.min(4, bw * 0.3);
            const x = i * bw + gap / 2;
            const w = Math.max(1, bw - gap);
            return (
              <g
                key={r.day}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onClick={() => setHover(i)}
              >
                <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
                <rect x={x} y={y(r.sessions)} width={w} height={H - y(r.sessions)} className="all" />
                <rect x={x} y={y(r.genuine)} width={w} height={H - y(r.genuine)} className="gen" />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="xax" aria-hidden="true">
        <span>{fmtDay(rows[0]!.day)}</span>
        <span>{fmtDay(rows.at(-1)!.day)}</span>
      </div>
      <p className="c-an-tip" aria-live="polite">
        {h
          ? `${fmtDay(h.day)} · ${h.sessions} visit${h.sessions === 1 ? '' : 's'} · ${h.genuine} genuine · ${h.visitors} visitor${h.visitors === 1 ? '' : 's'}`
          : 'Point at or tap a day for its numbers.'}
      </p>
    </div>
  );
}
const fmtDay = (d: string) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString([], { day: 'numeric', month: 'short' });

/** Visitor locations on an equirectangular grid; dot area grows with the number of visitors. */
function WorldDots({ points }: { points: Stats['points'] }) {
  const [hover, setHover] = useState<Stats['points'][number] | null>(null);
  const W = 720;
  const H = 340;
  const px = (lon: number) => ((lon + 180) / 360) * W;
  const py = (lat: number) => ((90 - Math.max(-60, Math.min(84, lat))) / 150) * H;
  const max = Math.max(1, ...points.map((p) => p.n));
  return (
    <div className="c-an-map">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${points.length} visitor locations on a world grid`}
      >
        <rect x={0} y={0} width={W} height={H} rx={14} className="sea" />
        {[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((l) => (
          <line key={'m' + l} x1={px(l)} x2={px(l)} y1={0} y2={H} className={l === 0 ? 'eq' : 'grid'} />
        ))}
        {[60, 30, 0, -30].map((l) => (
          <line key={'p' + l} y1={py(l)} y2={py(l)} x1={0} x2={W} className={l === 0 ? 'eq' : 'grid'} />
        ))}
        {/* India for reference (the owner's home): a soft ring at Hyderabad */}
        <circle cx={px(78.47)} cy={py(17.38)} r={14} className="home" />
        {points.map((p, i) => (
          <circle
            key={i}
            cx={px(p.lon)}
            cy={py(p.lat)}
            r={4 + 10 * Math.sqrt(p.n / max)}
            className={'dot' + (hover === p ? ' on' : '')}
            onMouseEnter={() => setHover(p)}
            onMouseLeave={() => setHover(null)}
          >
            <title>{`${[p.city, p.country].filter(Boolean).join(', ')} · ${p.n}`}</title>
          </circle>
        ))}
      </svg>
      <p className="c-an-tip" aria-live="polite">
        {hover
          ? `${[hover.city, hover.country].filter(Boolean).join(', ') || 'Unknown'} · ${hover.n} visitor${hover.n === 1 ? '' : 's'} · ${hover.lat.toFixed(2)}, ${hover.lon.toFixed(2)}`
          : points.length
            ? `${points.length} place${points.length === 1 ? '' : 's'}. Point at a dot for details. The ring marks Hyderabad.`
            : 'No located visitors yet. Locations appear once the site runs on Netlify (local runs have no location).'}
      </p>
    </div>
  );
}

function Top({
  title,
  rows,
  fmt = (k) => k || 'Unknown',
  note = 'Browser visits',
}: {
  title: string;
  rows: KV[];
  fmt?: (k: string) => string;
  note?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div className="c-card">
      <div className="c-card-h">
        <h3 className="c-h3">{title}</h3>
        <small className="c-mut sm">{note}</small>
      </div>
      {!rows.length && <p className="c-mut sm">Nothing yet.</p>}
      <ul className="c-an-top-l">
        {rows.slice(0, 8).map((r) => (
          <li key={r.key}>
            <span className="t">{fmt(r.key)}</span>
            <b>{r.n}</b>
            <i style={{ width: `${(r.n / max) * 100}%` }} aria-hidden="true" />
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- visitor list */

function VisitorList({ days, open }: { days: number; open: (id: string) => void }) {
  const [kind, setKind] = useState<'genuine' | 'human' | 'bot' | 'automated' | ''>('genuine');
  const [q, setQ] = useState('');
  const [qq, setQq] = useState('');
  const [items, setItems] = useState<Visitor[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => setQq(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const path = (before?: string) => {
    const p = new URLSearchParams({ days: String(days), limit: '30' });
    if (kind) p.set('kind', kind);
    if (qq) p.set('q', qq);
    if (before) p.set('before', before);
    return `visitors?${p}`;
  };
  const listPath = path();
  useEffect(() => {
    let alive = true;
    api<{ items: Visitor[]; next: string | null }>(listPath).then(
      (r) => {
        if (!alive) return;
        setItems(r.items);
        setNext(r.next);
        setErr('');
        setBusy(false);
      },
      (e: unknown) => {
        if (!alive) return;
        setErr(errMsg(e));
        setBusy(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [listPath]);

  const more = async () => {
    if (!next) return;
    setBusy(true);
    try {
      const r = await api<{ items: Visitor[]; next: string | null }>(path(next));
      setItems((x) => [...x, ...r.items]);
      setNext(r.next);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="c-card">
      <div className="c-card-h wrap">
        <h3 className="c-h3">Visitors</h3>
        <div className="c-sec-a">
          <input
            className="c-in sm"
            type="search"
            placeholder="Search city, country, IP, tag…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search visitors"
          />
          <select
            className="c-in sm"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            aria-label="Which visitors"
          >
            <option value="genuine">Genuine</option>
            <option value="human">All browsers</option>
            <option value="bot">Bots</option>
            <option value="automated">Automated</option>
            <option value="">Everything</option>
          </select>
        </div>
      </div>
      {err && <p className="c-err">{err}</p>}
      {!busy && !items.length && !err && <p className="c-mut sm">No visitors match.</p>}
      <div className="c-an-vl">
        {items.map((v) => {
          const k = kindPill(v);
          return (
            <button key={v.id} type="button" className="c-an-v" onClick={() => open(v.id)}>
              <span className="flag" aria-hidden="true">
                {flag(v.geo.countryCode)}
              </span>
              <span className="who">
                <b>{v.label || place(v.geo)}</b>
                <small>
                  {v.label ? place(v.geo) + ' · ' : ''}
                  {deviceLine(v.device)}
                </small>
              </span>
              <span className="nums">
                <b>
                  {v.visits} visit{v.visits === 1 ? '' : 's'}
                </b>
                <small>{fmtWhen(v.lastSeen)}</small>
              </span>
              <span className={k.cls}>{k.t}</span>
            </button>
          );
        })}
      </div>
      {next && (
        <button type="button" className="c-btn ghost sm" onClick={() => void more()} disabled={busy}>
          {busy ? <span className="c-spin">Loading…</span> : 'Show more'}
        </button>
      )}
    </div>
  );
}

/** Country code → flag emoji (regional indicator letters). */
export const flag = (cc: string) =>
  /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐';

/* ------------------------------------------------------------- visitor detail */

function VisitorView({ id, back }: { id: string; back: () => void }) {
  const S = useCms();
  const v = useApi<VisitorDetail>(`visitors/${id}`);
  const [label, setLabel] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const d = v.data;
  const total = d?.visits.length ?? 0;

  const saveLabel = async () => {
    if (label === null) return;
    setSaving(true);
    try {
      await api(`visitors/${id}`, { method: 'PATCH', body: { label } });
      S.toast(label.trim() ? 'Tag saved. It appears in this visitor’s next alerts.' : 'Tag removed');
      await v.reload();
      setLabel(null);
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const erase = async () => {
    try {
      await api(`visitors/${id}`, { method: 'DELETE' });
      S.toast('Visitor and all their visits deleted');
      back();
    } catch (e) {
      S.toast(errMsg(e));
    }
  };

  return (
    <>
      <button type="button" className="c-link" onClick={back}>
        ← All visitors
      </button>
      {v.err && <p className="c-err">{v.err}</p>}
      {!d && !v.err && <p className="c-mut">Loading…</p>}
      {d && (
        <>
          <div className="c-card">
            <div className="c-card-h wrap">
              <div className="c-an-head">
                <span className="flag big" aria-hidden="true">
                  {flag(d.geo.countryCode)}
                </span>
                <div>
                  <h3 className="c-h3">{d.label || place(d.geo)}</h3>
                  <small className="c-mut sm">
                    {d.id} · first seen {fmtDate(d.firstSeen)} · last seen {fmtWhen(d.lastSeen)}
                  </small>
                </div>
              </div>
              <span className={kindPill(d).cls}>{kindPill(d).t}</span>
            </div>
            <div className="c-stats">
              <div className="c-stat">
                <b>{total}</b>
                <small>Visits stored</small>
              </div>
              <div className="c-stat">
                <b>{d.pageViews}</b>
                <small>Page views</small>
              </div>
              <div className="c-stat">
                <b>{d.device.type[0]!.toUpperCase() + d.device.type.slice(1)}</b>
                <small>
                  {d.device.browser} on {d.device.os}
                </small>
              </div>
              <div className="c-stat">
                <b>{d.geo.countryCode || '—'}</b>
                <small>{place(d.geo)}</small>
              </div>
            </div>
            <dl className="c-an-facts">
              <dt>IP address</dt>
              <dd>{d.ip || '—'}</dd>
              <dt>Location</dt>
              <dd>
                {place(d.geo)}
                {d.geo.lat !== null && d.geo.lon !== null && (
                  <>
                    {' · '}
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${d.geo.lat}&mlon=${d.geo.lon}#map=10/${d.geo.lat}/${d.geo.lon}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {d.geo.lat.toFixed(3)}, {d.geo.lon.toFixed(3)} ↗
                    </a>
                  </>
                )}
              </dd>
              <dt>Time zone</dt>
              <dd>{d.device.tz || d.geo.timezone || '—'}</dd>
              <dt>Device</dt>
              <dd>{deviceLine(d.device)}</dd>
              <dt>Screen · window</dt>
              <dd>
                {d.device.screen || '—'} · {d.device.viewport || '—'}
              </dd>
              <dt>Language</dt>
              <dd>{d.device.lang || '—'}</dd>
              <dt>First came from</dt>
              <dd>{d.firstReferrer || 'Direct / unknown'}</dd>
              <dt>Browser string</dt>
              <dd className="mono">{d.ua || '—'}</dd>
            </dl>
            <div className="c-fld">
              <span className="c-lbl">Tag (shown in alerts, e.g. “Recruiter · Acme”)</span>
              <div className="c-row wrap">
                <input
                  className="c-in"
                  maxLength={80}
                  value={label ?? d.label}
                  onChange={(e) => setLabel(e.target.value)}
                  aria-label="Visitor tag"
                />
                <button
                  type="button"
                  className="c-btn pri sm"
                  onClick={() => void saveLabel()}
                  disabled={saving || label === null || label === d.label}
                >
                  {saving ? <span className="c-spin">Saving…</span> : 'Save tag'}
                </button>
              </div>
            </div>
          </div>
          <div className="c-card">
            <h3 className="c-h3">Visits</h3>
            {d.visits.map((s) => (
              <div key={s.n + s.startedAt} className="c-an-sess">
                <div className="c-row wrap">
                  <span className="c-row-l">
                    <b>
                      Visit #{s.n} · {fmtDate(s.startedAt)}
                    </b>
                    <br />
                    <small className="c-mut">
                      {place(s.geo)} · {s.ip || 'no IP'} · {deviceLine(s.device)}
                      {s.referrer ? ` · from ${s.referrer}` : ''}
                    </small>
                    {s.reasons.length > 0 && (
                      <>
                        <br />
                        <small className="c-mut">Check: {s.reasons.join(', ')}</small>
                      </>
                    )}
                  </span>
                  <span className={kindPill(s).cls}>{kindPill(s).t}</span>
                </div>
                <ol className="c-an-pages">
                  {s.pages.map((p, i) => (
                    <li key={i}>
                      <span>{pageName(p.path)}</span>
                      <small>
                        {new Date(p.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </small>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          <div className="c-card">
            <h3 className="c-h3">Erase this visitor</h3>
            <p className="c-mut sm">
              Deletes the visitor and every visit stored for them (for example after a privacy request). It
              cannot be undone. If they come back, they are counted as new.
            </p>
            {confirm ? (
              <div className="c-row wrap">
                <span className="c-row-l">
                  Delete {d.id} and {total} visit{total === 1 ? '' : 's'}?
                </span>
                <button type="button" className="c-btn ghost sm" onClick={() => setConfirm(false)}>
                  Cancel
                </button>
                <button type="button" className="c-btn danger sm" onClick={() => void erase()}>
                  Delete for good
                </button>
              </div>
            ) : (
              <button type="button" className="c-btn ghost sm" onClick={() => setConfirm(true)}>
                Delete visitor…
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
