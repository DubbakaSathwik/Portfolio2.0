'use client';
/**
 * Security (owner request 2026-12-23): the browsers signed in with a Telegram code, the option to
 * sign any of them out, and the lock-out buttons: every other browser, or everything (this one
 * too, and the Google sign-ins are revoked).
 */
import { useState } from 'react';
import { api, errMsg } from '../api';
import { useCms } from '../store';
import { fmtWhen, useApi } from '../types';

type Item = {
  id: string;
  device: string;
  place: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
};
type Resp = { otp: 'off' | 'required' | 'unavailable'; items: Item[] };

export function SecurityCard() {
  const S = useCms();
  const r = useApi<Resp>('sessions');
  const [ask, setAsk] = useState<string | null>(null); // a button waiting for its second tap
  const [busy, setBusy] = useState(false);

  const tap = (key: string, run: () => Promise<void>) => {
    if (ask !== key) {
      setAsk(key);
      setTimeout(() => setAsk((a) => (a === key ? null : a)), 4000);
      return;
    }
    setAsk(null);
    void (async () => {
      setBusy(true);
      try {
        await run();
      } catch (e) {
        S.toast(errMsg(e));
      } finally {
        setBusy(false);
      }
    })();
  };

  const d = r.data;
  return (
    <div className="c-card" id="security">
      <h3 className="c-h3">Security: Telegram sign-in codes</h3>
      <p className="c-mut sm">
        {!d
          ? 'Loading…'
          : d.otp === 'required'
            ? 'On: every time you sign in, a 6-digit code is sent to your Telegram, and the CMS stays closed until you type it. A signed-in browser stays open for up to 12 hours or until you close it.'
            : d.otp === 'unavailable'
              ? 'Codes are required but Telegram is not set up on the server.'
              : 'Off: Google sign-in alone opens the CMS. Set up Telegram (System check explains how) to get a code at every sign-in.'}
      </p>
      {r.err && <p className="c-err">{r.err}</p>}
      {d && d.items.length > 0 && (
        <ul className="c-fill-list" aria-label="Browsers signed in">
          {d.items.map((s) => (
            <li key={s.id} className="c-fill-row">
              <b>
                {s.device}
                {s.current && <em className="c-mut"> · this browser</em>}
              </b>
              <span>
                {s.place || 'Unknown place'} · signed in {fmtWhen(s.createdAt)} · last active{' '}
                {fmtWhen(s.lastSeenAt)}
              </span>
              <span>
                <button
                  type="button"
                  className="c-btn ghost sm"
                  disabled={busy}
                  onClick={() =>
                    tap('one' + s.id, async () => {
                      await api('sessions/revoke', { method: 'POST', body: { id: s.id } });
                      S.toast(s.current ? 'This browser was signed out.' : 'That browser was signed out.');
                      await r.reload();
                    })
                  }
                >
                  {ask === 'one' + s.id ? 'Tap again to sign it out' : 'Sign it out'}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="c-row wrap">
        <button
          type="button"
          className="c-btn ghost sm"
          disabled={busy}
          onClick={() =>
            tap('others', async () => {
              await api('sessions/lock', { method: 'POST', body: { scope: 'others' } });
              S.toast('Every other browser was signed out. They need a new code.');
              await r.reload();
            })
          }
        >
          {ask === 'others' ? 'Tap again to confirm' : 'Sign out all other browsers'}
        </button>
        <button
          type="button"
          className="c-btn danger sm"
          disabled={busy}
          onClick={() =>
            tap('all', async () => {
              await api('sessions/lock', { method: 'POST', body: { scope: 'all' } });
              await S.lock();
            })
          }
        >
          {ask === 'all' ? 'Tap again: lock everything' : 'Lock out all sessions'}
        </button>
      </div>
      <p className="c-mut sm">
        &quot;Lock out all sessions&quot; signs every browser out, this one included, and cancels every Google
        sign-in; the next sign-in needs Google and a new Telegram code. Use it if you lose a device or see a
        code you did not ask for. If Telegram is ever unreachable, set <code>ADMIN_OTP=off</code> in Netlify
        to get in.
      </p>
    </div>
  );
}
