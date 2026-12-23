'use client';
/**
 * The Telegram code screen (owner request 2026-12-23): shown after Google sign-in when the server
 * asks for a sign-in code. A code is sent to the owner's Telegram once on arrival (the server
 * refuses a second one within 45 seconds, so reloading cannot flood the chat), and typing it opens
 * this browser's session.
 */
import { useEffect, useRef, useState } from 'react';
import { api, errMsg } from './api';
import { CmsLogo } from './Logo';
import { useCms } from './store';

type Sent = { sent: boolean; resendIn: number; expiresIn: number };

export function CodeGate() {
  const S = useCms();
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0); // seconds until another code may be requested
  const asked = useRef(false);

  const send = async (again: boolean) => {
    setErr('');
    setBusy(true);
    try {
      const r = await api<Sent>('otp/send', { method: 'POST', body: {} });
      setWait(r.resendIn);
      setMsg(
        r.sent
          ? 'A 6-digit code was sent to your Telegram. It works for 5 minutes.'
          : again
            ? `A code was sent a moment ago. You can ask for another in ${r.resendIn} s.`
            : 'A code was already sent to your Telegram a moment ago.',
      );
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  // ask for the first code once, when this screen appears
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void send(false);
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async () => {
    if (!/^\d{6}$/.test(code) || busy) return;
    setErr('');
    setBusy(true);
    try {
      await api('otp/verify', { method: 'POST', body: { code } });
      S.codeDone();
    } catch (e) {
      setErr(errMsg(e));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cms">
      <div className="c-lock">
        <form
          className="c-lock-b"
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <CmsLogo size={72} className="lg" />
          <h2>Check your Telegram</h2>
          <p className="c-mut" role="status">
            {msg || 'Sending a code to your Telegram…'}
          </p>
          <input
            className="c-in lg"
            style={{ textAlign: 'center', letterSpacing: '0.4em', fontSize: 26, maxWidth: 240 }}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]*"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            aria-label="6-digit code from Telegram"
            autoFocus
          />
          <button type="submit" className="c-btn pri lg" disabled={busy || code.length !== 6}>
            <span>{busy ? 'Checking…' : 'Confirm it is me'}</span>
          </button>
          {err && (
            <p className="c-err" role="alert">
              {err}
            </p>
          )}
          <div className="c-row wrap" style={{ justifyContent: 'center' }}>
            <button
              type="button"
              className="c-btn ghost sm"
              disabled={busy || wait > 0}
              onClick={() => void send(true)}
            >
              {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
            </button>
            <button type="button" className="c-btn ghost sm" onClick={() => void S.lock()}>
              Sign out
            </button>
          </div>
          <p className="c-mut sm">
            No Telegram message? Check the bot chat, then ask for a new code. The code is private: never share
            it.
          </p>
        </form>
      </div>
    </div>
  );
}
