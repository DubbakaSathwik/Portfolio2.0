'use client';
/**
 * System check (REQ-119, owner request 2026-12-05): one click tests every key and service the
 * site depends on and says, in plain words, what is wrong and where to get or fix each key.
 * Also hosts the link checker (REQ-117) and the activity log (REQ-116).
 */
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../api';
import { useCms } from '../store';
import { fmtDate, fmtWhen, useApi, type Activity } from '../types';
import { DiagnoseCard } from './Diagnose';
import { UsageCard } from './Usage';

type Status = 'ok' | 'warn' | 'fail' | 'skip';
type Result = {
  id: string;
  group: string;
  label: string;
  status: Status;
  detail: string;
  fix: string[];
  link?: { label: string; href: string };
  ms: number;
};
type Report = { ranAt: string; summary: Record<Status, number>; results: Result[] };
type TestResult = {
  channel: 'email' | 'telegram';
  state: 'sent' | 'failed' | 'skipped';
  reason?: string;
  to?: string;
};
type LinkResult = { url: string; ok: boolean; status: number | null; note?: string };

const STATUS: Record<Status, { label: string; cls: string }> = {
  ok: { label: 'OK', cls: 'c-pill ok' },
  warn: { label: 'Warning', cls: 'c-pill warn' },
  fail: { label: 'Problem', cls: 'c-pill bad' },
  skip: { label: 'Not set up', cls: 'c-pill' },
};
const ORDER: Status[] = ['fail', 'warn', 'skip', 'ok'];

export function SystemPage() {
  const S = useCms();
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState<string | null>('all');
  const [err, setErr] = useState('');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [links, setLinks] = useState<LinkResult[] | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [tests, setTests] = useState<Record<'email' | 'telegram', TestResult | 'busy' | undefined>>({
    email: undefined,
    telegram: undefined,
  });

  const sendTest = async (channel: 'email' | 'telegram') => {
    setTests((t) => ({ ...t, [channel]: 'busy' }));
    try {
      const r = await api<TestResult>('system-check/test', { method: 'POST', body: { channel } });
      setTests((t) => ({ ...t, [channel]: r }));
    } catch (e) {
      setTests((t) => ({ ...t, [channel]: { channel, state: 'failed', reason: errMsg(e) } }));
    }
  };
  const act = useApi<{ items: Activity[] }>('activity?limit=30');

  const run = useCallback(async (only?: string) => {
    setBusy(only ?? 'all');
    setErr('');
    try {
      const r = await api<Report>('system-check', { method: 'POST', body: only ? { checks: [only] } : {} });
      setReport((cur) => {
        if (!only || !cur) return r;
        const results = cur.results.map((x) => r.results.find((y) => y.id === x.id) ?? x);
        const summary = { ok: 0, warn: 0, fail: 0, skip: 0 };
        for (const x of results) summary[x.status]++;
        return { ranAt: r.ranAt, summary, results };
      });
      if (!only) {
        // open every problem so the fix steps are visible at once
        setOpen(
          Object.fromEntries(
            r.results.filter((x) => x.status === 'fail' || x.status === 'warn').map((x) => [x.id, true]),
          ),
        );
      }
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(null);
    }
  }, []);
  // first run when the page opens
  useEffect(() => {
    let alive = true;
    api<Report>('system-check', { method: 'POST', body: {} }).then(
      (r) => {
        if (!alive) return;
        setReport(r);
        setOpen(
          Object.fromEntries(
            r.results.filter((x) => x.status === 'fail' || x.status === 'warn').map((x) => [x.id, true]),
          ),
        );
        setBusy(null);
      },
      (e: unknown) => {
        if (!alive) return;
        setErr(errMsg(e));
        setBusy(null);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const checkLinks = async () => {
    setLinkBusy(true);
    try {
      setLinks((await api<{ results: LinkResult[] }>('links/check', { method: 'POST', body: {} })).results);
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setLinkBusy(false);
    }
  };

  const copyReport = () => {
    if (!report) return;
    const txt = [
      `Portfolio system check · ${fmtDate(report.ranAt)}`,
      `OK ${report.summary.ok} · warnings ${report.summary.warn} · problems ${report.summary.fail} · not set up ${report.summary.skip}`,
      '',
      ...report.results.map(
        (r) =>
          `[${STATUS[r.status].label}] ${r.group} › ${r.label}: ${r.detail}${r.fix.length ? '\n  - ' + r.fix.join('\n  - ') : ''}`,
      ),
    ].join('\n');
    navigator.clipboard.writeText(txt).then(
      () => S.toast('Report copied (it contains no keys)'),
      () => S.toast('Copy is blocked here'),
    );
  };

  const groups = report ? [...new Set(report.results.map((r) => r.group))] : [];
  const sum = report?.summary;
  const headline = !report
    ? 'Checking every key and service…'
    : sum!.fail
      ? `${sum!.fail} problem${sum!.fail > 1 ? 's' : ''} to fix`
      : sum!.warn
        ? `Working, with ${sum!.warn} warning${sum!.warn > 1 ? 's' : ''}`
        : 'Everything is working';
  const badLinks = links?.filter((l) => !l.ok) ?? [];

  return (
    <>
      <p className="c-mut">
        Live tests of everything the site needs: database, sign-in, storage, email, Telegram, the bot check,
        the AI services, backups and your content. Each problem says what is wrong and exactly where to get or
        change the key. Key values are never shown.
      </p>
      <div className="c-card">
        <div className="c-card-h">
          <div>
            <h3 className="c-h3">{headline}</h3>
            <small className="c-mut sm">
              {report ? (
                `Last run ${fmtWhen(report.ranAt)}`
              ) : busy ? (
                <span className="c-spin">Running…</span>
              ) : (
                ''
              )}
            </small>
          </div>
          <div className="c-sec-a">
            <button type="button" className="c-btn ghost sm" onClick={copyReport} disabled={!report}>
              Copy report
            </button>
            <button
              type="button"
              className="c-btn pri sm"
              onClick={() => void run()}
              disabled={busy !== null}
            >
              {busy === 'all' ? <span className="c-spin">Checking…</span> : 'Run all checks'}
            </button>
          </div>
        </div>
        {busy === 'all' && (
          <div className="c-prog">
            <i></i>
          </div>
        )}
        {err && <p className="c-err">{err}</p>}
        {sum && (
          <div className="c-stats">
            {ORDER.map((s) => (
              <div key={s} className={'c-stat' + (s === 'fail' && sum.fail ? ' dk' : '')}>
                <b>{sum[s]}</b>
                <small>{STATUS[s].label}</small>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="c-card">
        <h3 className="c-h3">Send a test notification</h3>
        <p className="c-mut sm">
          Sends a real message right now, the same way a contact-form message is delivered, and shows what the
          provider answered.
        </p>
        {(
          [
            ['email', 'Send test email', 'Goes to MAIL_TO through Resend'],
            ['telegram', 'Send test Telegram message', 'Goes to your Telegram chat through your bot'],
          ] as const
        ).map(([ch, label, sub]) => {
          const t = tests[ch];
          return (
            <div key={ch} className="c-row wrap">
              <span className="c-row-l">
                <b>{label}</b>
                <br />
                <small className="c-mut">{sub}</small>
                {t && t !== 'busy' && (
                  <>
                    <br />
                    <small className={t.state === 'sent' ? 'c-mut' : 'c-err-t'}>
                      {t.state === 'sent'
                        ? `Sent${t.to ? ` to ${t.to}` : ''}. Check your ${ch === 'email' ? 'inbox (and spam folder)' : 'Telegram'}.`
                        : `${t.state === 'skipped' ? 'Not set up' : 'Failed'}: ${t.reason ?? 'no details'}`}
                    </small>
                  </>
                )}
              </span>
              {t && t !== 'busy' && (
                <span
                  className={STATUS[t.state === 'sent' ? 'ok' : t.state === 'skipped' ? 'skip' : 'fail'].cls}
                >
                  {t.state === 'sent' ? 'Sent' : t.state === 'skipped' ? 'Not set up' : 'Failed'}
                </span>
              )}
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() => void sendTest(ch)}
                disabled={t === 'busy'}
              >
                {t === 'busy' ? <span className="c-spin">Sending…</span> : 'Send'}
              </button>
            </div>
          );
        })}
      </div>

      {groups.map((g) => (
        <div key={g} className="c-card">
          <h3 className="c-h3">{g}</h3>
          {report!.results
            .filter((r) => r.group === g)
            .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
            .map((r) => (
              <div key={r.id} className="c-fld">
                <div className="c-row wrap">
                  <span className="c-row-l">
                    <b>{r.label}</b>
                    <br />
                    <small className="c-mut">{r.detail}</small>
                  </span>
                  <span className={STATUS[r.status].cls}>{STATUS[r.status].label}</span>
                  {r.fix.length > 0 && (
                    <button
                      type="button"
                      className="c-link"
                      onClick={() => setOpen((o) => ({ ...o, [r.id]: !o[r.id] }))}
                      aria-expanded={Boolean(open[r.id])}
                    >
                      {open[r.id] ? 'Hide fix' : 'How to fix'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="c-btn ghost sm"
                    onClick={() => void run(r.id)}
                    disabled={busy !== null}
                  >
                    {busy === r.id ? <span className="c-spin">Checking…</span> : 'Re-check'}
                  </button>
                </div>
                {open[r.id] && r.fix.length > 0 && (
                  <div className="c-impbox">
                    <ol className="c-ul">
                      {r.fix.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ol>
                    {r.link && (
                      <a
                        className="c-btn ghost sm"
                        href={r.link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {r.link.label} ↗
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
        </div>
      ))}

      <DiagnoseCard />
      <UsageCard />

      <div className="c-two">
        <div className="c-card">
          <div className="c-card-h">
            <h3 className="c-h3">Links on your site</h3>
            <button
              type="button"
              className="c-btn ghost sm"
              onClick={() => void checkLinks()}
              disabled={linkBusy}
            >
              {linkBusy ? (
                <span className="c-spin">Checking…</span>
              ) : links ? (
                'Check again'
              ) : (
                'Check all links'
              )}
            </button>
          </div>
          <p className="c-mut sm">
            Opens every demo, GitHub, credential and posted-work link in your draft and reports the ones that
            are broken.
          </p>
          {links && !badLinks.length && <p className="c-ok">All {links.length} links work.</p>}
          {badLinks.map((l) => (
            <div key={l.url} className="c-chg">
              <p>
                <a href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.url}
                </a>
              </p>
              <small className="c-err-t">{l.status ? `HTTP ${l.status}` : (l.note ?? 'Not reachable')}</small>
            </div>
          ))}
        </div>
        <div className="c-card">
          <h3 className="c-h3">Activity log</h3>
          {act.err && <p className="c-err">{act.err}</p>}
          {(act.data?.items ?? []).map((a, i) => (
            <div key={i} className="c-chg">
              <p>
                {a.action}
                {a.detail ? ` · ${a.detail}` : ''}
              </p>
              <small>
                {fmtWhen(a.at)} · {a.actor}
              </small>
            </div>
          ))}
          {act.data && !act.data.items.length && <p className="c-mut sm">Nothing recorded yet.</p>}
        </div>
      </div>
    </>
  );
}
