'use client';
/**
 * Alerts (Phase 5, owner request 2026-12-05): which events reach Telegram and the phone, the
 * digest, when a visitor counts as worth an alert, a test of every alert design, and the phone
 * setup (install the CMS as an app + enable notifications). Changes apply immediately: no publish.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { ALERT_EVENTS, type AlertEvent, type AlertSettings, type Reminder } from '@/lib/alerts';
import { api, errMsg } from '../api';
import { Switch } from '../fields';
import { useCms } from '../store';
import { fmtWhen, useApi } from '../types';
import { RemindersCard } from './Reminders';
import {
  canInstall,
  deviceLabel,
  enablePush,
  isStandalone,
  onInstallChange,
  promptInstall,
  pushSupport,
  supportMessage,
} from '../push';

type Resp = {
  settings: AlertSettings;
  queued: number;
  telegramConfigured: boolean;
  pushKey: boolean;
  reminderState: Record<string, { at: string; result: string }>;
};
type Device = { id: string; label: string; createdAt: string; lastOkAt: string | null };
type TestState = 'busy' | { ok: boolean; msg: string };

const DIGEST = [
  [0, 'Send each alert at once'],
  [5, 'Group every 5 minutes'],
  [15, 'Group every 15 minutes'],
  [30, 'Group every 30 minutes'],
  [60, 'Group every hour'],
  [120, 'Group every 2 hours'],
] as const;
const RULES = [
  ['daily', 'Once per visitor per day'],
  ['first', 'Only their first visit'],
  ['every', 'Every visit'],
] as const;

export function AlertsPage() {
  const S = useCms();
  const r = useApi<Resp>('alerts');
  const [s, setS] = useState<AlertSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [tests, setTests] = useState<Record<string, TestState>>({});
  const [flushing, setFlushing] = useState(false);

  const cur = s ?? r.data?.settings ?? null;
  const save = async (next: AlertSettings) => {
    const prev = cur;
    setS(next);
    setSaving(true);
    try {
      await api('alerts', { method: 'PUT', body: next });
    } catch (e) {
      setS(prev);
      S.toast('Not saved: ' + errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const change = (fn: (x: AlertSettings) => void) => {
    if (!cur) return;
    const next = structuredClone(cur);
    fn(next);
    void save(next);
  };

  const test = async (event: AlertEvent, channel: 'telegram' | 'push') => {
    const k = `${event}:${channel}`;
    setTests((t) => ({ ...t, [k]: 'busy' }));
    try {
      const x = await api<{ state: string; reason?: string; sent?: number }>('alerts/test', {
        method: 'POST',
        body: { event, channel },
      });
      setTests((t) => ({
        ...t,
        [k]:
          x.state === 'sent'
            ? {
                ok: true,
                msg:
                  channel === 'push'
                    ? `Sent to ${x.sent ?? 1} device${x.sent === 1 ? '' : 's'}`
                    : 'Sent to Telegram',
              }
            : {
                ok: false,
                msg: `${x.state === 'skipped' ? 'Not set up' : 'Failed'}: ${x.reason ?? 'no details'}`,
              },
      }));
    } catch (e) {
      setTests((t) => ({ ...t, [k]: { ok: false, msg: errMsg(e) } }));
    }
  };

  const saveReminders = async (reminders: Reminder[]) => {
    if (!cur) return false;
    const next = { ...cur, reminders };
    try {
      await api('alerts', { method: 'PUT', body: next });
      setS(next);
      S.toast('Reminders saved');
      return true;
    } catch (e) {
      S.toast('Not saved: ' + errMsg(e));
      return false;
    }
  };

  const flush = async () => {
    setFlushing(true);
    try {
      const x = await api<{ sent: number; state: string }>('alerts/flush', { method: 'POST', body: {} });
      S.toast(x.sent ? `Digest sent (${x.sent} alert${x.sent === 1 ? '' : 's'})` : 'Nothing was waiting');
      await r.reload();
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setFlushing(false);
    }
  };

  if (r.err) return <p className="c-err">{r.err}</p>;
  if (!cur || !r.data) return <p className="c-mut">Loading…</p>;
  const d = r.data;

  return (
    <>
      <p className="c-mut">
        Choose what reaches your Telegram and your phone. Changes apply at once{saving ? ' (saving…)' : ''}.
        Every alert has a test button so you can see exactly how it looks.
      </p>
      <div className="c-two">
        <div className="c-card">
          <h3 className="c-h3">Telegram</h3>
          <div className="c-row">
            <span className="c-row-l">
              All Telegram alerts
              <br />
              <small className="c-mut">
                {d.telegramConfigured
                  ? 'Bot connected'
                  : 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID are not set (see System check)'}
              </small>
            </span>
            <Switch
              sm
              on={cur.telegram}
              label="All Telegram alerts"
              toggle={() => change((x) => void (x.telegram = !x.telegram))}
            />
          </div>
          <div className="c-row wrap">
            <span className="c-row-l">
              Grouping
              <br />
              <small className="c-mut">
                Visitors, resume downloads, CMS changes and backups can wait; messages and security never do.
              </small>
            </span>
            <select
              className="c-in sm"
              value={cur.digestMinutes}
              onChange={(e) => change((x) => void (x.digestMinutes = Number(e.target.value)))}
              aria-label="Telegram grouping"
            >
              {DIGEST.map(([m, l]) => (
                <option key={m} value={m}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {(cur.digestMinutes > 0 || d.queued > 0) && (
            <div className="c-row wrap">
              <span className="c-row-l">
                {d.queued} alert{d.queued === 1 ? '' : 's'} waiting
                <br />
                <small className="c-mut">
                  Sent when the next alert arrives after the interval, or by the hourly check.
                </small>
              </span>
              <button
                type="button"
                className="c-btn ghost sm"
                onClick={() => void flush()}
                disabled={flushing || !d.queued}
              >
                {flushing ? <span className="c-spin">Sending…</span> : 'Send digest now'}
              </button>
            </div>
          )}
        </div>
        <div className="c-card">
          <h3 className="c-h3">Phone notifications</h3>
          <div className="c-row">
            <span className="c-row-l">
              All phone notifications
              <br />
              <small className="c-mut">
                {d.pushKey
                  ? 'Firebase Cloud Messaging is set up'
                  : 'Web push keys are not set on the server yet'}
              </small>
            </span>
            <Switch
              sm
              on={cur.push}
              label="All phone notifications"
              toggle={() => change((x) => void (x.push = !x.push))}
            />
          </div>
          <div className="c-row wrap">
            <span className="c-row-l">
              Visitor alerts
              <br />
              <small className="c-mut">
                A genuine visitor is a real browser that scrolled, tapped or typed.
              </small>
            </span>
            <select
              className="c-in sm"
              value={cur.visitRule}
              onChange={(e) =>
                change((x) => void (x.visitRule = e.target.value as AlertSettings['visitRule']))
              }
              aria-label="When to alert about visitors"
            >
              {RULES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <RemindersCard saved={cur.reminders} stamps={d.reminderState ?? {}} onSave={saveReminders} />

      <div className="c-card">
        <h3 className="c-h3">What to send where</h3>
        <div className="c-al-grid" role="table" aria-label="Alerts by channel">
          <div className="c-al-h" role="row">
            <span role="columnheader">Event</span>
            <span role="columnheader">Telegram</span>
            <span role="columnheader">Phone</span>
            <span role="columnheader">Try it</span>
          </div>
          {ALERT_EVENTS.map((e) => {
            const ch = cur.events[e.id];
            const tt = tests[`${e.id}:telegram`];
            const tp = tests[`${e.id}:push`];
            const note = [tt, tp].filter((x): x is Exclude<TestState, 'busy'> => Boolean(x) && x !== 'busy');
            return (
              <div key={e.id} className="c-al-r" role="row">
                <span className="ev" role="cell">
                  <b>{e.label}</b>
                  <small className="c-mut">{e.hint}</small>
                  {note.map((n, i) => (
                    <small key={i} className={n.ok ? 'c-ok-t' : 'c-err-t'}>
                      {n.msg}
                    </small>
                  ))}
                </span>
                <span role="cell" className={'sw' + (cur.telegram ? '' : ' off')}>
                  <small className="m-cap">Telegram</small>
                  <Switch
                    sm
                    on={ch.telegram}
                    label={`${e.label} on Telegram`}
                    toggle={() => change((x) => void (x.events[e.id].telegram = !x.events[e.id].telegram))}
                  />
                </span>
                <span role="cell" className={'sw' + (cur.push ? '' : ' off')}>
                  <small className="m-cap">Phone</small>
                  <Switch
                    sm
                    on={ch.push}
                    label={`${e.label} on the phone`}
                    toggle={() => change((x) => void (x.events[e.id].push = !x.events[e.id].push))}
                  />
                </span>
                <span role="cell" className="try">
                  <button
                    type="button"
                    className="c-btn ghost sm"
                    onClick={() => void test(e.id, 'telegram')}
                    disabled={tt === 'busy'}
                  >
                    {tt === 'busy' ? '…' : 'Telegram'}
                  </button>
                  <button
                    type="button"
                    className="c-btn ghost sm"
                    onClick={() => void test(e.id, 'push')}
                    disabled={tp === 'busy'}
                  >
                    {tp === 'busy' ? '…' : 'Phone'}
                  </button>
                </span>
              </div>
            );
          })}
        </div>
        <p className="c-mut sm">Tests send a realistic sample even when a switch is off, marked “Test”.</p>
      </div>

      <PhoneSetup serverReady={d.pushKey} />
    </>
  );
}

const subscribeInstall = (fn: () => void) => onInstallChange(fn);

/** Install the CMS as an app and register this device for notifications. */
function PhoneSetup({ serverReady }: { serverReady: boolean }) {
  const S = useCms();
  const devices = useApi<{ items: Device[] }>('push-devices');
  const installable = useSyncExternalStore(subscribeInstall, canInstall, () => false);
  const [env, setEnv] = useState<{
    standalone: boolean;
    support: ReturnType<typeof pushSupport>;
    label: string;
  } | null>(null);
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // browser-only facts, read after mount
  useEffect(() => {
    const t = setTimeout(() => {
      const l = deviceLabel();
      setEnv({ standalone: isStandalone(), support: pushSupport(), label: l });
      setLabel((x) => x || l);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const enable = async () => {
    setBusy(true);
    setErr('');
    try {
      await enablePush(label);
      S.toast('Notifications are on for this device');
      await devices.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    try {
      await api(`push-devices/${id}`, { method: 'DELETE' });
      await devices.reload();
    } catch (e) {
      S.toast(errMsg(e));
    }
  };

  const sup = env?.support;
  return (
    <div className="c-two">
      <div className="c-card">
        <h3 className="c-h3">Install the CMS on your phone</h3>
        {env?.standalone ? (
          <p className="c-ok">You are using the installed app.</p>
        ) : installable ? (
          <>
            <p className="c-mut sm">
              Adds “CMS” to your home screen and app list. It opens without the browser bar.
            </p>
            <button
              type="button"
              className="c-btn pri sm"
              onClick={() => void promptInstall().then((ok) => ok && S.toast('Installed'))}
            >
              Install app
            </button>
          </>
        ) : (
          <ul className="c-ul">
            <li>
              <b>Android (Chrome):</b> open this page on the phone, tap ⋮ → <i>Add to Home screen</i> →{' '}
              <i>Install</i>.
            </li>
            <li>
              <b>iPhone (Safari):</b> tap Share → <i>Add to Home Screen</i>, then open the CMS from the new
              icon.
            </li>
            <li>
              <b>Computer (Chrome/Edge):</b> click the install icon at the right of the address bar.
            </li>
          </ul>
        )}
      </div>
      <div className="c-card">
        <h3 className="c-h3">Notifications on this device</h3>
        {!serverReady ? (
          <p className="c-mut sm">{supportMessage('config')}</p>
        ) : sup && !sup.ok ? (
          <p className="c-mut sm">{supportMessage(sup.reason)}</p>
        ) : (
          <>
            <div className="c-row wrap">
              <input
                className="c-in"
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                aria-label="Name for this device"
              />
              <button
                type="button"
                className="c-btn pri sm"
                onClick={() => void enable()}
                disabled={busy || !env}
              >
                {busy ? <span className="c-spin">Enabling…</span> : 'Enable on this device'}
              </button>
            </div>
            {err && <p className="c-err">{err}</p>}
          </>
        )}
        <h4 className="c-lbl c-al-dh">Registered devices</h4>
        {devices.err && <p className="c-err">{devices.err}</p>}
        {devices.data && !devices.data.items.length && <p className="c-mut sm">None yet.</p>}
        {devices.data?.items.map((x) => (
          <div key={x.id} className="c-row">
            <span className="c-row-l">
              {x.label}
              <br />
              <small className="c-mut">
                Added {fmtWhen(x.createdAt)}
                {x.lastOkAt ? ` · last delivered ${fmtWhen(x.lastOkAt)}` : ''}
              </small>
            </span>
            <button type="button" className="c-btn ghost sm" onClick={() => void remove(x.id)}>
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
