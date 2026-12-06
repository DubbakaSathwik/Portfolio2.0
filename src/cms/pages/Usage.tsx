'use client';
/**
 * System check → Usage (owner request 2026-12-05): how much of each service the site uses:
 * database size against the Atlas free limit, stored files, and this month's emails, Telegram
 * messages, phone pushes, AI requests and visit requests. Netlify credits are only shown in
 * Netlify's own dashboard, so that row links there.
 */
import { useState } from 'react';
import { fmtWhen, useApi } from '../types';

type Coll = { name: string; count: number; dataBytes: number; storageBytes: number; indexBytes: number };
type Counters = {
  month: string;
  email: number;
  telegram: number;
  push: number;
  ai: number;
  beacon: number;
  siteai: number;
};
type Report = {
  generatedAt: string;
  database: {
    name: string;
    dataBytes: number;
    storageBytes: number;
    indexBytes: number;
    documents: number;
    usedBytes: number;
    limitBytes: number;
    collections: Coll[];
  };
  files: {
    media: { files: number; bytes: number };
    backups: { files: number; newestKey: string | null; newestBytes: number; estimatedBytes: number };
  };
  month: Counters & { pageViews: number; resumeDownloads: number; messages: number; emailLimit: number };
  history: Counters[];
};

export const fmtBytes = (n: number) =>
  n < 1024
    ? `${n} B`
    : n < 1024 ** 2
      ? `${(n / 1024).toFixed(1)} KB`
      : n < 1024 ** 3
        ? `${(n / 1024 ** 2).toFixed(1)} MB`
        : `${(n / 1024 ** 3).toFixed(2)} GB`;
const pct = (a: number, b: number) => (b ? Math.min(100, (a / b) * 100) : 0);
const monthName = (m: string) =>
  new Date(`${m}-15T12:00:00Z`).toLocaleDateString([], { month: 'long', year: 'numeric' });

function Meter({ value, max, label }: { value: number; max: number; label: string }) {
  const p = pct(value, max);
  return (
    <div
      className={'c-us-meter' + (p >= 90 ? ' bad' : p >= 70 ? ' warn' : '')}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <i style={{ width: `${Math.max(p, value > 0 ? 1 : 0)}%` }} />
    </div>
  );
}

export function UsageCard() {
  const r = useApi<Report>('usage');
  const [all, setAll] = useState(false);
  const u = r.data;
  const db = u?.database;
  const m = u?.month;

  return (
    <div className="c-card">
      <div className="c-card-h">
        <div>
          <h3 className="c-h3">Usage</h3>
          <small className="c-mut sm">
            {u ? (
              `Measured ${fmtWhen(u.generatedAt)}`
            ) : r.loading ? (
              <span className="c-spin">Measuring…</span>
            ) : (
              ''
            )}
          </small>
        </div>
        <button type="button" className="c-btn ghost sm" onClick={() => void r.reload()} disabled={r.loading}>
          {r.loading ? <span className="c-spin">Measuring…</span> : 'Refresh'}
        </button>
      </div>
      {r.err && <p className="c-err">{r.err}</p>}
      {u && db && m && (
        <>
          <div className="c-us-grid">
            <div className="c-us">
              <small className="c-kick">Database · MongoDB Atlas</small>
              <b>
                {fmtBytes(db.usedBytes)} <span>of {fmtBytes(db.limitBytes)}</span>
              </b>
              <Meter value={db.usedBytes} max={db.limitBytes} label="Database space used" />
              <small className="c-mut">
                {pct(db.usedBytes, db.limitBytes).toFixed(1)} % of the free cluster ·{' '}
                {db.documents.toLocaleString()} documents · data {fmtBytes(db.dataBytes)} + indexes{' '}
                {fmtBytes(db.indexBytes)} · on disk {fmtBytes(db.storageBytes)} (compressed)
              </small>
            </div>
            <div className="c-us">
              <small className="c-kick">Files · Netlify Blobs</small>
              <b>{fmtBytes(u.files.media.bytes + u.files.backups.estimatedBytes)}</b>
              <small className="c-mut">
                Media: {u.files.media.files} file{u.files.media.files === 1 ? '' : 's'},{' '}
                {fmtBytes(u.files.media.bytes)}
                <br />
                Weekly backups: {u.files.backups.files}
                {u.files.backups.files > 0 &&
                  `, about ${fmtBytes(u.files.backups.estimatedBytes)} (newest ${fmtBytes(u.files.backups.newestBytes)}; the 26 newest are kept)`}
              </small>
            </div>
            <div className="c-us">
              <small className="c-kick">Emails this month · Resend</small>
              <b>
                {m.email} <span>of {m.emailLimit.toLocaleString()}</span>
              </b>
              <Meter value={m.email} max={m.emailLimit} label="Emails sent this month" />
              <small className="c-mut">Free plan: 3,000 a month, 100 a day</small>
            </div>
            <div className="c-us">
              <small className="c-kick">Netlify credits</small>
              <b className="sm">See Netlify</b>
              <small className="c-mut">
                Netlify shows credits, bandwidth and function time only in its dashboard: your team → Usage
                &amp; billing.{' '}
                <a href="https://app.netlify.com/" target="_blank" rel="noopener noreferrer">
                  Open Netlify ↗
                </a>
              </small>
            </div>
          </div>

          <h4 className="c-lbl c-us-h">{monthName(m.month)}</h4>
          <div className="c-stats c-us-stats">
            {(
              [
                [m.pageViews, 'Page views'],
                [m.beacon, 'Visit requests (server calls)'],
                [m.messages, 'Messages received'],
                [m.resumeDownloads, 'Resume downloads'],
                [m.telegram, 'Telegram messages sent'],
                [m.push, 'Phone notifications delivered'],
                [m.ai, 'AI requests (CMS)'],
                [m.siteai, 'Website AI answers'],
                [m.email, 'Emails sent'],
              ] as const
            ).map(([n, l]) => (
              <div key={l} className="c-stat">
                <b>{n.toLocaleString()}</b>
                <small>{l}</small>
              </div>
            ))}
          </div>

          {u.history.length > 1 && (
            <>
              <h4 className="c-lbl c-us-h">Earlier months</h4>
              <div className="c-us-table" role="table" aria-label="Usage by month">
                <div role="row" className="h">
                  <span role="columnheader">Month</span>
                  <span role="columnheader">Visit requests</span>
                  <span role="columnheader">Telegram</span>
                  <span role="columnheader">Push</span>
                  <span role="columnheader">Emails</span>
                  <span role="columnheader">AI</span>
                </div>
                {u.history.map((h) => (
                  <div key={h.month} role="row">
                    <span role="cell">{monthName(h.month)}</span>
                    <span role="cell">{h.beacon.toLocaleString()}</span>
                    <span role="cell">{h.telegram}</span>
                    <span role="cell">{h.push}</span>
                    <span role="cell">{h.email}</span>
                    <span role="cell">{h.ai}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <h4 className="c-lbl c-us-h">Database by collection</h4>
          <div className="c-us-table" role="table" aria-label="Database size by collection">
            <div role="row" className="h">
              <span role="columnheader">Collection</span>
              <span role="columnheader">Documents</span>
              <span role="columnheader">Data</span>
              <span role="columnheader">Indexes</span>
              <span role="columnheader">Share</span>
            </div>
            {(all ? db.collections : db.collections.slice(0, 6)).map((c) => (
              <div key={c.name} role="row">
                <span role="cell">
                  <code>{c.name}</code>
                </span>
                <span role="cell">{c.count.toLocaleString()}</span>
                <span role="cell">{fmtBytes(c.dataBytes)}</span>
                <span role="cell">{fmtBytes(c.indexBytes)}</span>
                <span role="cell">{pct(c.dataBytes + c.indexBytes, db.usedBytes).toFixed(0)} %</span>
              </div>
            ))}
          </div>
          {db.collections.length > 6 && (
            <button type="button" className="c-link" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${db.collections.length} collections`}
            </button>
          )}
          <p className="c-mut sm">
            Counts start from the day this was added; emails, Telegram messages and pushes are counted only
            when the provider accepted them. Visitor data older than 180 days is deleted automatically, so the
            database stays small.
          </p>
        </>
      )}
    </div>
  );
}
