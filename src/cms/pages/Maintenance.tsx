'use client';
/**
 * Website lock-out (owner request 2026-12-23): switch the public website to the maintenance page.
 * Switching ON asks for a code that is sent to the owner's Telegram; switching back needs none.
 * The CMS itself keeps working while the website is locked.
 */
import { useState } from 'react';
import { MAINTENANCE_LIMITS, type Maintenance } from '@/lib/maintenance';
import { api, errMsg } from '../api';
import { useCms } from '../store';
import { fmtWhen, useApi } from '../types';

type Resp = Maintenance & { codeNeeded: boolean };
type Sent = { sent: boolean; resendIn: number };

export function MaintenanceCard() {
  const S = useCms();
  const r = useApi<Resp>('maintenance');
  const [title, setTitle] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [step, setStep] = useState<'idle' | 'ask' | 'code'>('idle'); // idle → (confirm) → code
  const [code, setCode] = useState('');
  const [info, setInfo] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const d = r.data;
  const t = title ?? d?.title ?? '';
  const m = message ?? d?.message ?? '';
  const textChanged = Boolean(d) && (t !== d!.title || m !== d!.message);

  const run = async (fn: () => Promise<void>) => {
    setErr('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const put = (body: Record<string, unknown>) => api<Resp>('maintenance', { method: 'PUT', body });

  const saveText = () =>
    run(async () => {
      await put({ title: t, message: m });
      setTitle(null);
      setMessage(null);
      await r.reload();
      S.toast('The maintenance text is saved.');
    });
  const askCode = () =>
    run(async () => {
      if (!d?.codeNeeded) {
        setStep('ask'); // no Telegram codes here: a plain confirmation
        return;
      }
      const s = await api<Sent>('maintenance/code', { method: 'POST', body: {} });
      setInfo(
        s.sent
          ? 'A code was sent to your Telegram. It works for 5 minutes.'
          : 'A code was sent a moment ago. Use it, or ask again soon.',
      );
      setStep('code');
    });
  const lockWebsite = () =>
    run(async () => {
      await put({ on: true, title: t, message: m, ...(d?.codeNeeded ? { code } : {}) });
      setStep('idle');
      setCode('');
      setTitle(null);
      setMessage(null);
      await r.reload();
      S.toast('The website now shows the maintenance page.');
    });
  const reopen = () =>
    run(async () => {
      await put({ on: false });
      await r.reload();
      S.toast('The website is back online.');
    });

  return (
    <div className="c-card" id="maintenance">
      <h3 className="c-h3">Website lock-out: maintenance page</h3>
      {r.err && <p className="c-err">{r.err}</p>}
      {d?.on ? (
        <p className="c-fill-sum" role="status">
          <b>The website is locked.</b> Visitors see the maintenance page
          {d.since ? ` (since ${fmtWhen(d.since)}${d.by ? ` by ${d.by}` : ''})` : ''}. The CMS still works.
        </p>
      ) : (
        <p className="c-mut sm">
          {d?.codeNeeded
            ? 'Puts the whole public website on a maintenance page with an animated printing press. You confirm with a code sent to your Telegram. The CMS keeps working, and you can bring the website back with one tap.'
            : 'Puts the whole public website on a maintenance page with an animated printing press. The CMS keeps working, and you can bring the website back with one tap.'}
        </p>
      )}

      <div className="c-fld">
        <span className="c-lbl">Title on the page</span>
        <input
          className="c-in"
          maxLength={MAINTENANCE_LIMITS.title}
          value={t}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Maintenance page title"
        />
      </div>
      <div className="c-fld">
        <span className="c-lbl">Message</span>
        <textarea
          className="c-area sm"
          rows={3}
          maxLength={MAINTENANCE_LIMITS.message}
          value={m}
          onChange={(e) => setMessage(e.target.value)}
          aria-label="Maintenance page message"
        ></textarea>
        <span className="c-cnt">
          {m.length} / {MAINTENANCE_LIMITS.message}
        </span>
      </div>
      <div className="c-row wrap">
        <button
          type="button"
          className="c-btn ghost sm"
          disabled={busy || !textChanged || !t.trim() || !m.trim()}
          onClick={() => void saveText()}
        >
          Save the text
        </button>
        <a className="c-btn ghost sm" href="/maintenance" target="_blank" rel="noopener noreferrer">
          Preview the page
        </a>
      </div>

      {err && (
        <p className="c-err" role="alert">
          {err}
        </p>
      )}
      {d && !d.on && step === 'idle' && (
        <div className="c-row wrap">
          <button type="button" className="c-btn danger sm" disabled={busy} onClick={() => void askCode()}>
            {d.codeNeeded ? 'Send me a code to lock the website' : 'Lock the website'}
          </button>
        </div>
      )}
      {d && !d.on && step === 'ask' && (
        <div className="c-row wrap">
          <button
            type="button"
            className="c-btn danger sm"
            disabled={busy}
            onClick={() => void lockWebsite()}
          >
            Yes, put the website in maintenance
          </button>
          <button type="button" className="c-btn ghost sm" onClick={() => setStep('idle')}>
            Cancel
          </button>
        </div>
      )}
      {d && !d.on && step === 'code' && (
        <form
          className="c-fld"
          onSubmit={(e) => {
            e.preventDefault();
            if (/^\d{6}$/.test(code)) void lockWebsite();
          }}
        >
          <span className="c-lbl">Code from Telegram</span>
          <p className="c-mut sm" role="status">
            {info}
          </p>
          <input
            className="c-in"
            style={{ maxWidth: 200, letterSpacing: '0.3em' }}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-label="6-digit lock-out code from Telegram"
          />
          <div className="c-row wrap">
            <button type="submit" className="c-btn danger sm" disabled={busy || code.length !== 6}>
              Confirm and lock the website
            </button>
            <button type="button" className="c-btn ghost sm" disabled={busy} onClick={() => void askCode()}>
              Send a new code
            </button>
            <button
              type="button"
              className="c-btn ghost sm"
              onClick={() => {
                setStep('idle');
                setCode('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {d?.on && (
        <div className="c-row wrap">
          <button type="button" className="c-btn pri sm" disabled={busy} onClick={() => void reopen()}>
            Bring the website back
          </button>
        </div>
      )}
      <p className="c-mut sm">
        Search engines are told not to index the maintenance page, but a lock-out that lasts days can make
        them drop your pages: keep it short.
      </p>
    </div>
  );
}
