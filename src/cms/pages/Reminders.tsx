'use client';
/**
 * Reminders (owner request 2026-12-12): notifications the owner designs (title, message, where a
 * tap opens) and schedules (days, time, time zone) for the phone and Telegram, for example a
 * weekly "update your portfolio" nudge. Edited as a draft and saved with one button; the hourly
 * alert-digest function sends whatever is due.
 */
import { useState } from 'react';
import { DEFAULT_REMINDER, MAX_REMINDERS, REMINDER_DAYS, REMINDER_LINKS, type Reminder } from '@/lib/alerts';
import { api, errMsg } from '../api';
import { Spark, Switch } from '../fields';
import { useNav } from '../nav';

type Stamp = { at: string; result: string };

const ZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney',
];
const newId = () =>
  Math.random()
    .toString(36)
    .replace(/[^a-z0-9]/g, '')
    .slice(2, 10)
    .padEnd(8, 'x');
const browserZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return '';
  }
};

export function RemindersCard({
  saved,
  stamps,
  onSave,
}: {
  saved: Reminder[];
  stamps: Record<string, Stamp>;
  onSave: (r: Reminder[]) => Promise<boolean>;
}) {
  const N = useNav();
  const [draft, setDraft] = useState<Reminder[]>(() => structuredClone(saved));
  const [busy, setBusy] = useState(false);
  const [tests, setTests] = useState<Record<string, string>>({});
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const invalid = draft.some((r) => !r.title.trim() || !r.name.trim() || !r.days.length);
  const here = browserZone();
  const zones = [...new Set([...(here ? [here] : []), ...ZONES, ...draft.map((r) => r.tz)])];

  const edit = (i: number, patch: Partial<Reminder>) =>
    setDraft((d) => d.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const test = async (r: Reminder, channel: 'push' | 'telegram') => {
    const k = `${r.id}:${channel}`;
    setTests((t) => ({ ...t, [k]: '…' }));
    let msg: string;
    try {
      const x = await api<{ state: string; reason?: string }>('alerts/reminder-test', {
        method: 'POST',
        body: { reminder: { id: r.id, title: r.title || 'Reminder', body: r.body, link: r.link }, channel },
      });
      msg =
        x.state === 'sent'
          ? `Sent: check your ${channel === 'push' ? 'phone' : 'Telegram'}`
          : `${x.state === 'skipped' ? 'Not set up' : 'Failed'}: ${x.reason ?? 'no details'}`;
    } catch (e) {
      msg = errMsg(e);
    }
    setTests((t) => ({ ...t, [k]: msg }));
  };

  const save = async () => {
    setBusy(true);
    await onSave(draft);
    setBusy(false);
  };

  return (
    <div className="c-card" id="reminders">
      <div className="c-card-h">
        <h3 className="c-h3">Reminders</h3>
        <button
          type="button"
          className="c-btn ghost sm"
          disabled={draft.length >= MAX_REMINDERS}
          onClick={() =>
            setDraft((d) => [
              ...d,
              {
                ...DEFAULT_REMINDER,
                id: newId(),
                name: 'New reminder',
                title: 'A quick reminder',
                body: '',
                days: [1, 2, 3, 4, 5],
                time: '09:00',
                tz: here || DEFAULT_REMINDER.tz,
              },
            ])
          }
        >
          Add a reminder
        </button>
      </div>
      <p className="c-mut sm">
        Design a notification and choose when it arrives, for example a weekly nudge to update your portfolio.
        It is sent to your phone and/or Telegram. Reminders are checked once an hour, so one can arrive up to
        an hour after the time you set. Nothing changes until you press Save.
      </p>
      {!draft.length && <p className="c-mut">No reminders yet.</p>}
      {draft.map((r, i) => {
        const stamp = stamps[r.id];
        return (
          <div
            key={r.id}
            style={{
              border: '1px solid var(--c-line, #d8e0e3)',
              borderRadius: 14,
              padding: 14,
              marginTop: 12,
            }}
          >
            <div className="c-card-h">
              <input
                className="c-in"
                maxLength={60}
                value={r.name}
                onChange={(e) => edit(i, { name: e.target.value })}
                aria-label={`Reminder ${i + 1} name`}
              />
              <Switch on={r.on} label={`Reminder ${i + 1} on`} toggle={() => edit(i, { on: !r.on })} />
            </div>
            <div className="c-two">
              <div className="c-col">
                <div className="c-fld">
                  <span className="c-lbl">Notification title</span>
                  <input
                    className="c-in"
                    maxLength={80}
                    value={r.title}
                    onChange={(e) => edit(i, { title: e.target.value })}
                    aria-label={`Reminder ${i + 1} title`}
                  />
                </div>
                <div className="c-fld">
                  <div className="c-card-h">
                    <span className="c-lbl">Message</span>
                    <button
                      className="c-aibtn"
                      type="button"
                      onClick={() =>
                        N.openAi({
                          label: 'Reminder message',
                          title: 'Alerts › Reminders',
                          kind: 'text',
                          current: r.body,
                          context:
                            'This is the short text of a phone notification that reminds the portfolio owner to keep the portfolio updated. Keep it friendly and under 160 characters. No links.',
                          apply: (v) => edit(i, { body: v.slice(0, 240) }),
                        })
                      }
                    >
                      <Spark />
                      <span>Ask AI</span>
                    </button>
                  </div>
                  <textarea
                    className="c-area"
                    maxLength={240}
                    value={r.body}
                    onChange={(e) => edit(i, { body: e.target.value })}
                    aria-label={`Reminder ${i + 1} message`}
                  ></textarea>
                  <span className="c-cnt">{r.body.length} / 240</span>
                </div>
                <div className="c-fld">
                  <span className="c-lbl">Tapping it opens</span>
                  <select
                    className="c-in sm"
                    value={r.link}
                    onChange={(e) => edit(i, { link: e.target.value })}
                    aria-label={`Reminder ${i + 1} opens`}
                  >
                    {REMINDER_LINKS.map(([v, l]) => (
                      <option key={v || 'home'} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="c-col">
                <div className="c-fld">
                  <span className="c-lbl">Days</span>
                  <div className="c-chips" role="group" aria-label={`Reminder ${i + 1} days`}>
                    {REMINDER_DAYS.map((d, n) => {
                      const on = r.days.includes(n);
                      return (
                        <button
                          key={d}
                          type="button"
                          className={'c-chip' + (on ? ' on' : '')}
                          aria-pressed={on}
                          onClick={() =>
                            edit(i, {
                              days: (on ? r.days.filter((x) => x !== n) : [...r.days, n]).sort(
                                (a, b) => a - b,
                              ),
                            })
                          }
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="c-row wrap">
                  <div className="c-fld">
                    <span className="c-lbl">Time</span>
                    <input
                      type="time"
                      className="c-in sm"
                      value={r.time}
                      onChange={(e) => e.target.value && edit(i, { time: e.target.value })}
                      aria-label={`Reminder ${i + 1} time`}
                    />
                  </div>
                  <div className="c-fld">
                    <span className="c-lbl">Time zone</span>
                    <select
                      className="c-in sm"
                      value={r.tz}
                      onChange={(e) => edit(i, { tz: e.target.value })}
                      aria-label={`Reminder ${i + 1} time zone`}
                    >
                      {zones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                          {z === here ? ' (this device)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="c-row wrap">
                  <span className="c-lbl">Send to</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span>Phone</span>
                    <Switch
                      sm
                      on={r.push}
                      label={`Reminder ${i + 1} on the phone`}
                      toggle={() => edit(i, { push: !r.push })}
                    />
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span>Telegram</span>
                    <Switch
                      sm
                      on={r.telegram}
                      label={`Reminder ${i + 1} on Telegram`}
                      toggle={() => edit(i, { telegram: !r.telegram })}
                    />
                  </span>
                </div>
                <div
                  aria-label="Notification preview"
                  style={{
                    background: 'var(--c-soft, #eef2f3)',
                    borderRadius: 14,
                    padding: 12,
                    display: 'flex',
                    gap: 10,
                    alignItems: 'flex-start',
                    marginTop: 8,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 9,
                      background: '#1d2a33',
                      color: '#fff',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 700,
                      fontSize: 13,
                      flex: 'none',
                    }}
                  >
                    DS
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <small className="c-mut">Portfolio CMS · now</small>
                    <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{r.title || 'Title'}</div>
                    <div style={{ fontSize: 14, wordBreak: 'break-word' }}>{r.body}</div>
                  </div>
                </div>
                <div className="c-row wrap">
                  <button type="button" className="c-btn ghost sm" onClick={() => void test(r, 'push')}>
                    Test on phone
                  </button>
                  <button type="button" className="c-btn ghost sm" onClick={() => void test(r, 'telegram')}>
                    Test on Telegram
                  </button>
                  <button
                    type="button"
                    className="c-btn ghost sm"
                    onClick={() => setDraft((d) => d.filter((_, j) => j !== i))}
                  >
                    Delete
                  </button>
                </div>
                {(['push', 'telegram'] as const).map((c) =>
                  tests[`${r.id}:${c}`] ? (
                    <small key={c} className="c-mut" role="status">
                      {c === 'push' ? 'Phone' : 'Telegram'}: {tests[`${r.id}:${c}`]}
                    </small>
                  ) : null,
                )}
                <small className="c-mut">
                  {stamp
                    ? `Last sent ${new Date(stamp.at).toLocaleString()} · ${stamp.result}`
                    : 'Not sent yet.'}
                </small>
              </div>
            </div>
          </div>
        );
      })}
      <div className="c-row wrap" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="c-btn pri"
          disabled={!dirty || invalid || busy}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Save reminders'}
        </button>
        {dirty && !busy && <small className="c-mut">Unsaved changes</small>}
        {invalid && (
          <small className="c-err-t">Every reminder needs a name, a title and at least one day.</small>
        )}
      </div>
    </div>
  );
}
