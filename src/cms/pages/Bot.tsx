'use client';
/** Bot studio (REQ-107): Wilder's switches, per-section arrival and activities, tour, activity mix, lines, FAQ. */
import { useEffect, useState } from 'react';
import {
  BOT_ACTS,
  PAGE_SECTIONS,
  VEHICLES,
  type BotSettings,
  type PageSectionKey,
} from '@/lib/content/schema';
import { SECTION_LABEL } from '@/lib/site/view';
import { Spark, Switch } from '../fields';
import { useNav } from '../nav';
import { useCms } from '../store';

const ACT_NAME: Record<(typeof BOT_ACTS)[number], string> = {
  code: 'Codes at his desk',
  game: 'Plays a mobile game',
  coffee: 'Coffee break',
  peek: 'Peeks from below',
  stroll: 'Strolls along the line',
  tap: 'Taps around the page',
  vr: 'VR party (dims his own scene)',
  sleep: 'Falls asleep when idle',
};
const ACTIONS = [
  'Wave',
  'Point at card',
  'Open first popup',
  'Walk the timeline',
  'Tap around',
  'Jump',
  'Thumbs up',
];
const LINE_GROUPS: Array<[keyof BotSettings['lines'], string]> = [
  ['greet', 'Greetings'],
  ['idle', 'While idle'],
  ['travel', 'Arriving in a section'],
  ['poke', 'When poked'],
  ['sleep', 'Waking up'],
];
const TABS: Array<[string, string]> = [
  ['overview', 'Behaviour'],
  ['sections', 'Sections'],
  ['tour', 'Tour'],
  ['acts', 'Activities'],
  ['lines', 'Lines'],
  ['chat', 'Chat answers'],
];
const Btn = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button className="c-aibtn" type="button" onClick={onClick}>
    <Spark />
    <span>{label}</span>
  </button>
);
const Arrow = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

/** 75 → "1:15", for the idle timeline summary. */
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

export function BotStudio() {
  const S = useCms();
  const N = useNav();
  const B = S.c!.bot;
  const tab = TABS.some(([id]) => id === N.botTab) ? N.botTab : 'overview';
  const setBot = (what: string, fn: (b: BotSettings) => void) => S.edit('Bot › ' + what, (d) => fn(d.bot));
  const sw = (
    k: 'enabled' | 'desktop' | 'sound' | 'travelDown' | 'travelUp' | 'recall' | 'themeAsk',
    label: string,
  ) => (
    <div className="c-row">
      <span className="c-row-l">{label}</span>
      <Switch on={B[k]} label={label} toggle={() => setBot(label, (b) => void (b[k] = !b[k]))} />
    </div>
  );
  const ai = (
    label: string,
    title: string,
    current: string,
    apply: (v: string) => void,
    kind: 'text' | 'area' = 'text',
  ) =>
    N.openAi({
      label,
      title: 'Bot studio › ' + title,
      kind,
      current,
      context: 'Wilder is the cartoon guide bot on the portfolio; lines are short, friendly and playful.',
      apply,
    });

  // tour preview: steps every 2.6 s, like the real tour's autoplay
  const [tourAt, setTourAt] = useState(-1);
  useEffect(() => {
    if (tourAt < 0) return;
    const t = setTimeout(() => setTourAt((n) => (n + 1 >= B.tour.length ? -1 : n + 1)), 2600);
    return () => clearTimeout(t);
  }, [tourAt, B.tour.length]);
  const live = tourAt >= 0 ? B.tour[tourAt] : undefined;

  return (
    <>
      <p className="c-mut">
        Control where Wilder appears, how he travels, what he does in each section, his guided tour and
        everything he says.
      </p>
      <div className="c-seg">
        {TABS.map(([id, l]) => (
          <button
            key={id}
            type="button"
            className={'c-seg-i' + (tab === id ? ' on' : '')}
            onClick={() => N.set({ botTab: id })}
          >
            {l}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="c-two">
          <div className="c-card">
            <h3 className="c-h3">Where he shows up</h3>
            {sw('enabled', 'Bot on the website')}
            {sw('desktop', 'Show on laptops and desktops')}
            <div className="c-row">
              <span className="c-row-l">
                Show on phones
                <br />
                <small className="c-mut">
                  Wilder is designed for wide screens (over 1100 px), so he never appears on phones or
                  tablets.
                </small>
              </span>
              <button
                type="button"
                className="c-switch"
                disabled
                aria-disabled="true"
                aria-label="Off: show on phones (not available)"
              >
                <i></i>
                <span>Off</span>
              </button>
            </div>
            {sw('sound', 'Sound effects')}
          </div>
          <div className="c-card">
            <h3 className="c-h3">How he behaves</h3>
            {sw('travelDown', 'Travel animation when scrolling down')}
            {sw('travelUp', 'Travel animation when scrolling up')}
            {sw('recall', 'Return to his line after each scroll')}
            {sw('themeAsk', 'Let visitors switch the theme from his menu')}
            <div className="c-row">
              <span className="c-row-l">A new activity about every (seconds)</span>
              <input
                className="c-in num sm"
                type="number"
                min={3}
                max={120}
                value={B.playAfter}
                onChange={(e) =>
                  setBot('Play after', (b) => void (b.playAfter = Math.round(Number(e.target.value) || 0)))
                }
                aria-label="A new activity about every seconds"
              />
            </div>
            <p className="c-mut sm">
              Between 3 and 120 seconds. While he is free to wander he picks a new activity (coding, a game, a
              coffee, a stroll…) about this often.
            </p>
          </div>
          <div className="c-card">
            <h3 className="c-h3">When nobody is around: his idle timeline</h3>
            <p className="c-mut sm">
              Counted from the last time a visitor did something on the page (scrolled, moved the mouse or
              tapped). Each step is measured from the one before it.
            </p>
            {(
              [
                ['doodleAfter', 'Plays with the doodles after (seconds idle)', 10, 1800],
                ['partyAfter', 'VR party starts this many seconds after the doodles start', 10, 1800],
                ['sleepAfterParty', 'Falls asleep this many seconds after the VR party starts', 10, 3600],
              ] as const
            ).map(([k, label, min, max]) => (
              <div className="c-row" key={k}>
                <span className="c-row-l">{label}</span>
                <input
                  className="c-in num sm"
                  type="number"
                  min={min}
                  max={max}
                  value={B[k]}
                  onChange={(e) =>
                    setBot(label, (b) => void (b[k] = Math.round(Number(e.target.value) || 0)))
                  }
                  aria-label={label}
                />
              </div>
            ))}
            <p className="c-mut sm" role="status" data-testid="idle-timeline">
              Timeline: doodles at {clock(B.doodleAfter)} → VR party at {clock(B.doodleAfter + B.partyAfter)}{' '}
              → asleep at {clock(B.doodleAfter + B.partyAfter + B.sleepAfterParty)} of idle time.
            </p>
            <p className="c-mut sm">
              Allowed: doodles 10–1800 s, VR party 10–1800 s, sleep 10–3600 s. A step that is switched off in
              the Activities tab is skipped, but the following steps keep their time.
            </p>
          </div>
        </div>
      )}

      {tab === 'sections' && (
        <div className="c-bsecs">
          {B.sections.map((s, i) => {
            const name = SECTION_LABEL[s.id];
            return (
              <div key={s.id} className={'c-bsec' + (s.on ? '' : ' off')}>
                <div className="c-card-h">
                  <h3 className="c-h3">{name}</h3>
                  <Switch
                    sm
                    on={s.on}
                    label={`Bot in ${name}`}
                    toggle={() =>
                      setBot(name + ' presence', (b) => void (b.sections[i]!.on = !b.sections[i]!.on))
                    }
                  />
                </div>
                <div className="c-fld">
                  <span className="c-lbl">Arrives by</span>
                  <select
                    className="c-in"
                    value={s.arrival}
                    onChange={(e) =>
                      setBot(
                        name + ' arrival',
                        (b) => void (b.sections[i]!.arrival = e.target.value as (typeof VEHICLES)[number]),
                      )
                    }
                    aria-label={`Arrival in ${name}`}
                  >
                    {VEHICLES.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="c-fld">
                  <span className="c-lbl">Allowed activities here</span>
                  <div className="c-chips">
                    {BOT_ACTS.map((a) => {
                      const on = s.acts.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          className={'c-chip' + (on ? ' on' : '')}
                          aria-pressed={on}
                          onClick={() =>
                            setBot(name + ' activities', (b) => {
                              const L = b.sections[i]!.acts;
                              const k = L.indexOf(a);
                              if (k >= 0) L.splice(k, 1);
                              else L.push(a);
                            })
                          }
                        >
                          {ACT_NAME[a].split(' (')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="c-fld">
                  <div className="c-fld-h">
                    <span className="c-lbl">What he says on arrival</span>
                    <Btn
                      label="Suggest"
                      onClick={() =>
                        ai(`Arrival line in ${name}`, name, s.line, (v) =>
                          setBot(name + ' line', (b) => void (b.sections[i]!.line = v.slice(0, 160))),
                        )
                      }
                    />
                  </div>
                  <input
                    className="c-in"
                    type="text"
                    maxLength={160}
                    placeholder="Leave empty for his usual lines"
                    value={s.line}
                    onChange={(e) =>
                      setBot(name + ' line', (b) => void (b.sections[i]!.line = e.target.value))
                    }
                    aria-label={`Arrival line for ${name}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'tour' && (
        <div className="c-tour">
          <div className="c-col">
            {B.tour.map((t, i) => (
              <div key={i} className={'c-step' + (tourAt === i ? ' live' : '')}>
                <div className="c-step-h">
                  <span className="c-num">{i + 1}</span>
                  <select
                    className="c-in sm"
                    value={t.sec}
                    onChange={(e) =>
                      setBot(
                        `Tour step ${i + 1}`,
                        (b) => void (b.tour[i]!.sec = e.target.value as PageSectionKey),
                      )
                    }
                    aria-label={`Section for step ${i + 1}`}
                  >
                    {PAGE_SECTIONS.map((id) => (
                      <option key={id} value={id}>
                        {SECTION_LABEL[id]}
                      </option>
                    ))}
                  </select>
                  <select
                    className="c-in sm"
                    value={t.action}
                    onChange={(e) =>
                      setBot(`Tour step ${i + 1}`, (b) => void (b.tour[i]!.action = e.target.value))
                    }
                    aria-label={`Action for step ${i + 1}`}
                  >
                    {(ACTIONS.includes(t.action) ? ACTIONS : [t.action, ...ACTIONS]).map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  className="c-area sm"
                  maxLength={300}
                  value={t.msg}
                  onChange={(e) =>
                    setBot(`Tour step ${i + 1}`, (b) => void (b.tour[i]!.msg = e.target.value))
                  }
                  aria-label={`Message for step ${i + 1}`}
                ></textarea>
                <div className="c-step-f">
                  <Btn
                    label="Polish"
                    onClick={() =>
                      ai(
                        `Tour step ${i + 1}`,
                        'Tour',
                        t.msg,
                        (v) => setBot(`Tour step ${i + 1}`, (b) => void (b.tour[i]!.msg = v.slice(0, 300))),
                        'area',
                      )
                    }
                  />
                  <span className="grow"></span>
                  <button
                    type="button"
                    className="c-ib sm"
                    disabled={i === 0}
                    onClick={() =>
                      setBot(
                        'Tour order',
                        (b) => void ([b.tour[i - 1], b.tour[i]] = [b.tour[i]!, b.tour[i - 1]!]),
                      )
                    }
                    aria-label="Move step up"
                  >
                    <Arrow d="m6 15 6-6 6 6" />
                  </button>
                  <button
                    type="button"
                    className="c-ib sm"
                    disabled={i === B.tour.length - 1}
                    onClick={() =>
                      setBot(
                        'Tour order',
                        (b) => void ([b.tour[i], b.tour[i + 1]] = [b.tour[i + 1]!, b.tour[i]!]),
                      )
                    }
                    aria-label="Move step down"
                  >
                    <Arrow d="m6 9 6 6 6-6" />
                  </button>
                  <button
                    type="button"
                    className="c-ib sm"
                    onClick={() => setBot('Tour step removed', (b) => void b.tour.splice(i, 1))}
                    aria-label="Remove step"
                  >
                    <Arrow d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
                  </button>
                </div>
              </div>
            ))}
            {B.tour.length < 20 && (
              <button
                type="button"
                className="c-btn ghost"
                onClick={() =>
                  setBot(
                    'Tour step added',
                    (b) => void b.tour.push({ sec: 'about', msg: 'New tour stop.', action: 'Wave' }),
                  )
                }
              >
                <Arrow d="M12 5v14M5 12h14" />
                <span>Add a tour stop</span>
              </button>
            )}
          </div>
          <div className="c-card c-stage">
            <div className="c-stage-top">
              <b>Tour preview</b>
              <small>{live ? `${tourAt + 1} / ${B.tour.length}` : `${B.tour.length} stops`}</small>
            </div>
            <div className="c-scr">
              <span className="c-scr-sec">{live ? SECTION_LABEL[live.sec] : 'Home'}</span>
              <div className="c-bub">{live ? live.msg : 'Press Play to preview the tour.'}</div>
              <div className="c-wil" aria-hidden="true">
                <i className="c-w-h"></i>
                <i className="c-w-b"></i>
              </div>
              <span className="c-act">{live ? live.action : 'Idle'}</span>
              <span className="c-line"></span>
            </div>
            {tourAt >= 0 ? (
              <button type="button" className="c-btn ghost" onClick={() => setTourAt(-1)}>
                Stop preview
              </button>
            ) : (
              <button
                type="button"
                className="c-btn pri"
                onClick={() => setTourAt(0)}
                disabled={!B.tour.length}
              >
                Play the tour
              </button>
            )}
          </div>
        </div>
      )}

      {tab === 'acts' && (
        <div className="c-card">
          {B.acts.map((a, i) => (
            <div key={a.id} className="c-row wrap">
              <span className="c-row-l">{ACT_NAME[a.id]}</span>
              <div className="c-seg sm">
                {(['Rarely', 'Sometimes', 'Often'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={'c-seg-i' + (a.freq === f ? ' on' : '')}
                    onClick={() => setBot('Activity frequency', (b) => void (b.acts[i]!.freq = f))}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <Switch
                on={a.on}
                label={ACT_NAME[a.id]}
                toggle={() => setBot('Activity', (b) => void (b.acts[i]!.on = !b.acts[i]!.on))}
              />
            </div>
          ))}
        </div>
      )}

      {tab === 'lines' && (
        <div className="c-two">
          {LINE_GROUPS.map(([g, label]) => (
            <div key={g} className="c-card">
              <div className="c-card-h">
                <h3 className="c-h3">{label}</h3>
                <Btn
                  label="Suggest lines"
                  onClick={() =>
                    ai(`${label} line`, 'Lines', B.lines[g].join('\n'), (v) =>
                      setBot('Lines › ' + label, (b) => {
                        if (b.lines[g].length < 20) b.lines[g].push(v.slice(0, 160));
                      }),
                    )
                  }
                />
              </div>
              {B.lines[g].map((t, i) => (
                <div key={i} className="c-lrow">
                  <input
                    className="c-in"
                    type="text"
                    maxLength={160}
                    value={t}
                    onChange={(e) => setBot('Lines › ' + label, (b) => void (b.lines[g][i] = e.target.value))}
                    aria-label="Line"
                  />
                  <button
                    type="button"
                    className="c-ib sm"
                    onClick={() => setBot('Lines › ' + label, (b) => void b.lines[g].splice(i, 1))}
                    aria-label="Remove line"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}
              {B.lines[g].length < 20 && (
                <button
                  type="button"
                  className="c-link"
                  onClick={() => setBot('Lines › ' + label, (b) => void b.lines[g].push(''))}
                >
                  + Add a line
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'chat' && (
        <>
          <p className="c-mut">
            Ready answers Wilder gives in the &quot;Ask Wilder&quot; chat. Visitors pick a question; the
            answer is exactly what you write here.
          </p>
          <div className="c-two">
            {B.faq.map((f, i) => (
              <div key={i} className="c-card">
                <div className="c-fld">
                  <span className="c-lbl">Visitor asks</span>
                  <input
                    className="c-in"
                    type="text"
                    maxLength={200}
                    value={f.q}
                    onChange={(e) => setBot('Chat answer', (b) => void (b.faq[i]!.q = e.target.value))}
                    aria-label="Question"
                  />
                </div>
                <div className="c-fld">
                  <div className="c-fld-h">
                    <span className="c-lbl">Wilder answers</span>
                    <Btn
                      label="Polish"
                      onClick={() =>
                        ai(
                          `Answer to "${f.q}"`,
                          'Chat answers',
                          f.a,
                          (v) => setBot('Chat answer', (b) => void (b.faq[i]!.a = v.slice(0, 1000))),
                          'area',
                        )
                      }
                    />
                  </div>
                  <textarea
                    className="c-area sm"
                    maxLength={1000}
                    value={f.a}
                    onChange={(e) => setBot('Chat answer', (b) => void (b.faq[i]!.a = e.target.value))}
                    aria-label="Answer"
                  ></textarea>
                </div>
                <button
                  type="button"
                  className="c-link danger"
                  onClick={() => setBot('Chat answer removed', (b) => void b.faq.splice(i, 1))}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
          {B.faq.length < 40 && (
            <button
              type="button"
              className="c-btn ghost"
              onClick={() =>
                setBot('Chat answer added', (b) => void b.faq.push({ q: 'New question', a: '' }))
              }
            >
              + Add an answer
            </button>
          )}
        </>
      )}
    </>
  );
}
