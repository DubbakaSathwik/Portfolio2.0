'use client';
/**
 * Wilder, the desktop guide bot (REQ-012). The design's engine (./engine.js) holds all behaviour;
 * this component supplies it with content from the CMS, renders the design's overlay markup from
 * `renderVals()`, and glues it to the page: scroll position → section, theme, nav, page taps and
 * the real contact endpoint.
 *
 * The stage is portalled into the `.wbhold` sticky slot after the section Wilder stands on (the
 * design moved the DOM node by hand; a portal keeps React in charge). It only mounts on wide
 * screens, because the design hides it below 1101 px.
 */
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';
import type { BotSettings, SiteContent } from '@/lib/content/schema';
import type { NavItem, ResumeView } from '@/lib/site/view';
import { RecaptchaNote, sendContact } from '@/components/site/ContactForm';
import { HUMAN_CHECK_SITE_KEY } from '@/components/site/human-check';
import { configureWilder, WBot, type WilderView } from './engine';
import { buildWilderConfig } from './config';

const WIDE = '(min-width: 1101px)';
const subscribeWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
const useWide = () =>
  useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );

type Props = {
  bot: BotSettings;
  nav: NavItem[];
  dark: boolean;
  setDark: (d: boolean) => void;
  content: SiteContent;
  resumes: ResumeView[];
};

export function BotOverlay(p: Props) {
  const wide = useWide();
  if (!p.bot.enabled || !p.bot.desktop || !wide || p.nav.length === 0) return null;
  return <Wilder {...p} />;
}

function Wilder({ bot, nav, dark, setDark, content, resumes }: Props) {
  const config = useMemo(
    () => buildWilderConfig({ bot, nav, content, resumes }),
    [bot, nav, content, resumes],
  );
  const [wb, setWb] = useState<WBot | null>(null);
  const [, setTick] = useState(0);
  const [hold, setHold] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(1440);
  const [sentTo, setSentTo] = useState('');

  // latest values for the engine's callbacks, which are bound once
  const live = useRef({ dark, setDark, ids: nav.map((n) => n.id) });
  useEffect(() => {
    live.current = { dark, setDark, ids: nav.map((n) => n.id) };
  });

  useEffect(() => {
    configureWilder(config);
    const w = new WBot({ autoplay: false });
    const ids = () => live.current.ids;
    const holdFor = (i: number) => {
      const sec = document.getElementById(ids()[i] ?? '');
      const h = sec?.nextElementSibling;
      return h instanceof HTMLElement && h.classList.contains('wbhold') ? h : null;
    };
    const viewIdx = () => {
      const H = window.innerHeight || 900;
      let a = 0;
      ids().forEach((id, i) => {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= H * 0.88) a = i;
      });
      return a;
    };
    let raf = 0;
    let lock = 0;
    let lastD = false;
    let prevD: boolean | null = null;
    let botD = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const after = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
      return t;
    };
    let tSync: ReturnType<typeof setTimeout> | undefined;
    let tRecall: ReturnType<typeof setTimeout> | undefined;
    let tShow: ReturnType<typeof setTimeout> | undefined;

    // Only Wilder's explicit "lights off" request changes the site theme, and it is undone afterwards.
    const syncDark = () => {
      // the VR party also turns the site dark (and back afterwards): it never runs in light mode
      const want = !!w.state.userDark || !!w.state.vrDark;
      if (want === lastD) return;
      lastD = want;
      const cur = live.current.dark;
      if (want) {
        prevD = cur;
        botD = true;
        if (!cur) live.current.setDark(true);
      } else if (botD) {
        botD = false;
        if (prevD === false) live.current.setDark(false);
      }
    };
    w.onChange = () => {
      syncDark();
      if (raf || w.dead) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        setTick((t) => (t + 1) % 1e6);
      });
    };
    w.hostNav = (i) => {
      const el = document.getElementById(ids()[i] ?? '');
      if (!el) return;
      lock = Date.now() + 1900;
      clearTimeout(tSync);
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // Wilder's stage moves with the page: during the tour he was left on Home (owner report)
      clearTimeout(tShow);
      tShow = after(() => setHold(holdFor(i)), 350);
      after(() => {
        w.silent = true;
        w.hostSync(viewIdx());
        w.silent = false;
      }, 2000);
    };
    w.hostShown = (i, d) => {
      clearTimeout(tShow);
      if (!d) setHold(holdFor(i));
      else tShow = after(() => setHold(holdFor(i)), d);
    };
    w.hostIsDark = () => live.current.dark;
    w.hostSetDark = (d) => live.current.setDark(d);
    w.hostTap = (tx, ty) => {
      const r = document.getElementById('wb-stage')?.getBoundingClientRect();
      const root = document.querySelector('.pg');
      if (!r || !root) return;
      const k = r.width / 1440;
      root.dispatchEvent(
        new MouseEvent('click', { clientX: r.left + tx * k, clientY: r.top + ty * k, bubbles: true }),
      );
    };
    w.hostSend = async (m) => {
      const r = await sendContact({ ...m, source: 'bot' });
      if (r.ok) {
        setSentTo(m.email);
        return { ok: true };
      }
      const field = r.fields ? Object.values(r.fields)[0] : undefined;
      return { ok: false, message: field ?? r.message };
    };

    const onScroll = () => {
      if (Date.now() < lock) return;
      const a = viewIdx();
      clearTimeout(tSync);
      clearTimeout(tRecall);
      w.nextFree = Math.max(w.nextFree || 0, Date.now() + 8000);
      tRecall = after(() => {
        if (viewIdx() === w.viewIdx()) w.scrollRecall();
      }, 220);
      if (a === w.viewIdx()) return;
      tSync = after(() => {
        if (viewIdx() === a) w.hostSync(a);
      }, 160);
    };
    const onMove = (e: MouseEvent) => w.onMove(e);
    const onLeave = () => w.onLeave();
    const onResize = () => {
      setWidth(window.innerWidth);
      w.onChange?.();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('mousemove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', onResize);
    w.componentDidMount();
    setWb(w);
    setWidth(window.innerWidth);
    setHold(holdFor(0));
    const first = viewIdx();
    if (first) w.hostSync(first);
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('mousemove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      w.componentWillUnmount();
      w.onChange = undefined;
      setWb(null);
    };
  }, [config]);

  const stop = useCallback((e: { stopPropagation: () => void }) => e.stopPropagation(), []);
  if (!wb) return null;
  const w: WilderView = wb.renderVals();
  const wrapCls = 'wbx wbin' + (wb.state.reduced ? ' rm' : '') + (wb.state.doodles ? '' : ' nodz');
  const stageStyle: CSSProperties = { transform: `scale(${Math.min(1, width / 1440).toFixed(4)})` };
  // his show/hide button lives in the site header (chrome.tsx)
  const slot = document.getElementById('wb-slot');

  const stage = (
    <div className={wrapCls} id="wb-stage" style={stageStyle} onClick={stop}>
      <div className="wbsite">
        <div className={w.lineCls} onClick={w.lineClick} title="Click the line to call Wilder">
          <span>{w.floorLabel}</span>
        </div>
        {w.tapOn && (
          <>
            <span className={w.tapCls} style={{ left: `${w.tapPos.x}px`, top: `${w.tapPos.y}px` }}></span>
          </>
        )}
        <div className={w.lightsCls}>
          <i></i>
          <i></i>
          <i></i>
          <i></i>
          <b></b>
          <b></b>
          <b></b>
          <b></b>
          <b></b>
          <span className="pl-ball">
            <span className="pl-spots" />
          </span>
          <span className="pl-floor" />
          <span className="pl-strobe" />
        </div>

        <div
          className={w.houseCls}
          style={{
            transform: `translate(${w.house.x}px, 683px) scale(.72)`,
            transitionDuration: `${w.house.dur}s`,
          }}
        >
          <svg viewBox="0 0 220 240" aria-hidden="true">
            <rect
              x="150"
              y="34"
              width="22"
              height="44"
              fill="#8E6140"
              stroke="#25343F"
              strokeWidth="2"
            ></rect>
            <g className="smoke">
              <circle cx="161" cy="26" r="7" fill="#BFC9D1"></circle>
              <circle cx="161" cy="26" r="7" fill="#BFC9D1"></circle>
              <circle cx="161" cy="26" r="7" fill="#BFC9D1"></circle>
            </g>
            <rect
              x="28"
              y="96"
              width="164"
              height="140"
              rx="4"
              fill="#F7F9F9"
              stroke="#25343F"
              strokeWidth="2.5"
            ></rect>
            <path
              d="M8 104L110 22l102 82z"
              fill="#FF9B51"
              stroke="#B85A17"
              strokeWidth="3"
              strokeLinejoin="round"
            ></path>
            <path d="M60 80h100M84 60h52" stroke="#B85A17" strokeWidth="2" opacity=".5"></path>
            <circle cx="110" cy="74" r="9" fill="#FFF3E6" stroke="#B85A17" strokeWidth="2"></circle>
            <rect
              className="win"
              x="128"
              y="122"
              width="46"
              height="42"
              rx="5"
              stroke="#25343F"
              strokeWidth="2.5"
            ></rect>
            <path d="M151 122v42M128 143h46" stroke="#25343F" strokeWidth="2"></path>
            <ellipse className="glowin" cx="151" cy="143" rx="44" ry="34" fill="#FFD58A"></ellipse>
            <rect x="50" y="130" width="60" height="15" rx="4" fill="#25343F"></rect>
            <text
              x="80"
              y="141"
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              letterSpacing="1.5"
              fill="#EAEFEF"
              fontFamily="Inter,sans-serif"
            >
              WILDER
            </text>
            <rect x="54" y="150" width="52" height="86" rx="6" fill="#1B2731"></rect>
            <g className="door">
              <rect
                x="54"
                y="150"
                width="52"
                height="86"
                rx="6"
                fill="#4C6070"
                stroke="#25343F"
                strokeWidth="2.5"
              ></rect>
              <rect
                x="62"
                y="160"
                width="36"
                height="28"
                rx="3"
                fill="none"
                stroke="#25343F"
                strokeWidth="1.5"
                opacity=".5"
              ></rect>
              <circle cx="96" cy="196" r="4" fill="#FF9B51"></circle>
            </g>
            <rect x="46" y="232" width="68" height="6" rx="3" fill="#B85A17"></rect>
            <path d="M170 236h20l-3-22h-14z" fill="#B98559" stroke="#7A5233" strokeWidth="2"></path>
            <g className="leaf">
              <path
                d="M180 214c-10-8-12-20-4-28 6 8 6 20 4 28zM180 214c8-10 18-12 24-6-8 6-16 8-24 6z"
                fill="#5BAF7A"
                stroke="#2F7A4E"
                strokeWidth="1.5"
              ></path>
            </g>
          </svg>
        </div>

        <div
          className={w.bedCls}
          style={{
            transform: `translate(${w.bed.x}px, 742px) scale(.72)`,
            transitionDuration: `${w.bed.dur}s`,
          }}
        >
          <span className="fx zz zzb">
            <i>z</i>
            <i>z</i>
            <i>Z</i>
          </span>
          <span className="fx moon">
            <i>☾</i>
          </span>
          <svg viewBox="0 0 320 160" aria-hidden="true">
            <rect
              x="0"
              y="22"
              width="24"
              height="122"
              rx="8"
              fill="#8E6140"
              stroke="#5E3F27"
              strokeWidth="2"
            ></rect>
            <rect
              x="296"
              y="62"
              width="24"
              height="82"
              rx="8"
              fill="#8E6140"
              stroke="#5E3F27"
              strokeWidth="2"
            ></rect>
            <rect
              x="10"
              y="116"
              width="300"
              height="18"
              rx="5"
              fill="#A47248"
              stroke="#5E3F27"
              strokeWidth="2"
            ></rect>
            <rect x="18" y="134" width="12" height="22" fill="#5E3F27"></rect>
            <rect x="290" y="134" width="12" height="22" fill="#5E3F27"></rect>
            <rect
              x="18"
              y="88"
              width="288"
              height="32"
              rx="10"
              fill="#F7F9F9"
              stroke="#BFC9D1"
              strokeWidth="2"
            ></rect>
            <ellipse
              cx="66"
              cy="84"
              rx="42"
              ry="16"
              fill="#EAEFEF"
              stroke="#BFC9D1"
              strokeWidth="2"
            ></ellipse>
            <g className="flat">
              <rect x="120" y="80" width="182" height="34" rx="10" fill="#25343F"></rect>
              <path d="M150 82v30M190 82v30M230 82v30" stroke="#FF9B51" strokeWidth="3" opacity=".8"></path>
            </g>
            <g className="sleeper">
              <circle cx="72" cy="66" r="25" fill="#C68A5C"></circle>
              <path
                d="M48 62c0-14 10-24 24-24 10 0 18 4 22 12-10-2-20 2-30 6-6 2-12 4-16 6z"
                fill="#1E1A18"
              ></path>
              <path
                d="M48 54c2-20 20-30 38-26 14 4 22 12 30 6-4 14-16 18-30 16-14-2-28 0-38 4z"
                fill="#FF9B51"
                stroke="#B85A17"
                strokeWidth="2"
              ></path>
              <path d="M58 44l40-8M62 52l46-6" stroke="#FFF3E6" strokeWidth="3" opacity=".8"></path>
              <circle
                className="pom"
                cx="118"
                cy="34"
                r="8"
                fill="#FFF3E6"
                stroke="#B85A17"
                strokeWidth="2"
              ></circle>
              <path
                d="M58 70q6 4 12 0M78 70q6 4 12 0"
                fill="none"
                stroke="#1E1A18"
                strokeWidth="2.4"
                strokeLinecap="round"
              ></path>
              <ellipse cx="56" cy="78" rx="5" ry="3" fill="#E86F5A" opacity=".45"></ellipse>
              <ellipse cx="90" cy="78" rx="5" ry="3" fill="#E86F5A" opacity=".45"></ellipse>
              <path
                d="M68 82q5 3 10 0"
                fill="none"
                stroke="#5A2E1E"
                strokeWidth="2.4"
                strokeLinecap="round"
              ></path>
              <g className="blanket">
                <path d="M92 74c36-20 92-18 136-10 38 6 62 12 76 28v24H92z" fill="#25343F"></path>
                <path d="M140 66v48M190 62v52M240 68v46" stroke="#FF9B51" strokeWidth="3" opacity=".8"></path>
                <circle cx="272" cy="96" r="6" fill="#3A4C5A"></circle>
              </g>
              <g transform="translate(232 52)">
                <circle cx="0" cy="0" r="9" fill="#B98559"></circle>
                <circle cx="-7" cy="-7" r="4" fill="#B98559"></circle>
                <circle cx="7" cy="-7" r="4" fill="#B98559"></circle>
                <circle cx="-3" cy="-1" r="1.3" fill="#1E1A18"></circle>
                <circle cx="3" cy="-1" r="1.3" fill="#1E1A18"></circle>
                <ellipse cx="0" cy="3" rx="3" ry="2" fill="#E9C9A4"></ellipse>
              </g>
            </g>
          </svg>
        </div>

        <div
          className={w.deskCls}
          style={{
            transform: `translate(${w.desk.x}px, ${w.desk.y}px) scale(.78)`,
            transitionDuration: `${w.desk.dur}s`,
          }}
        >
          <div className="codefx">
            <i>&lt;/&gt;</i>
            <i>{'{ }'}</i>
            <i>git push</i>
            <i>npm run dev</i>
          </div>
          <svg viewBox="0 0 230 150" aria-hidden="true">
            <path d="M70 26h90l6 34H64z" fill="#3A4C5A" stroke="#25343F" strokeWidth="2"></path>
            <circle cx="115" cy="42" r="6" fill="#FF9B51" className="scr"></circle>
            <rect
              x="6"
              y="58"
              width="218"
              height="12"
              rx="4"
              fill="#B98559"
              stroke="#7A5233"
              strokeWidth="2"
            ></rect>
            <rect
              x="18"
              y="70"
              width="194"
              height="38"
              rx="4"
              fill="#A47248"
              stroke="#7A5233"
              strokeWidth="2"
            ></rect>
            <rect x="132" y="78" width="70" height="10" rx="3" fill="#8E6140"></rect>
            <circle cx="167" cy="83" r="2.5" fill="#EAEFEF"></circle>
            <rect x="22" y="108" width="10" height="40" fill="#7A5233"></rect>
            <rect x="198" y="108" width="10" height="40" fill="#7A5233"></rect>
            <rect
              x="30"
              y="36"
              width="20"
              height="22"
              rx="3"
              fill="#F7F9F9"
              stroke="#25343F"
              strokeWidth="2"
            ></rect>
            <path d="M50 42c7 0 7 10 0 10" fill="none" stroke="#25343F" strokeWidth="2"></path>
          </svg>
        </div>

        <div className="gl">
          {(w.catchItems ?? []).map((c, cI) => (
            <Fragment key={cI}>
              <button
                type="button"
                className={c.cls}
                style={{ transform: `translate(${c.x}px, ${c.y}px)` }}
                onClick={c.hit}
                aria-label="Catch doodle"
              >
                {c.ic}
              </button>
            </Fragment>
          ))}
          {(w.spots ?? []).map((p, pI) => (
            <Fragment key={pI}>
              <span
                className={p.cls}
                style={{ transform: `translate(${p.x}px, 728px)` }}
                onClick={p.hit}
                role="button"
                aria-label="Hiding spot"
              >
                {p.ic}
              </span>
            </Fragment>
          ))}
        </div>
        {w.menuOn && (
          <>
            <div className="bmenu" style={{ transform: `translate(${w.menuPos.x}px, ${w.menuPos.y}px)` }}>
              <div className="bmi" role="menu">
                <div className="bmh">
                  <span>What shall we do?</span>
                  <button type="button" className="bmx" onClick={w.menuClose} aria-label="Close menu">
                    ×
                  </button>
                </div>
                <div className="bml">
                  {(w.menuItems ?? []).map((m, mI) => (
                    <Fragment key={mI}>
                      <button type="button" className={m.cls} role="menuitem" onClick={m.run}>
                        <span className="i">{m.ic}</span>
                        <span className="t">{m.label}</span>
                      </button>
                    </Fragment>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
        <div
          className={w.avCls}
          style={{
            transform: `translate(${w.av.x}px, ${w.av.y}px) scale(.78)`,
            transitionDuration: `${w.av.dur}s`,
            left: '-18px',
            top: '-3px',
            position: 'absolute',
          }}
          onClick={w.poke}
          onMouseEnter={w.petOn}
          onMouseLeave={w.petOff}
          role="button"
          aria-label="Wilder, poke me"
        >
          <div className="v v-pole"></div>
          <svg className="v v-elev" viewBox="0 0 200 250" aria-hidden="true">
            <line x1="100" y1="-720" x2="100" y2="6" stroke="#25343F" strokeWidth="3"></line>
            <rect
              x="4"
              y="6"
              width="192"
              height="240"
              rx="10"
              fill="#4C6070"
              stroke="#25343F"
              strokeWidth="3"
            ></rect>
            <rect x="16" y="34" width="168" height="206" rx="4" fill="#FFF3E6"></rect>
            <rect x="66" y="11" width="68" height="17" rx="4" fill="#1B2731"></rect>
            <text
              x="100"
              y="24"
              textAnchor="middle"
              fontSize="11"
              fill="#FF9B51"
              fontFamily="monospace"
              fontWeight="700"
            >
              {w.floorLabel}
            </text>
            <circle className="lamp" cx="150" cy="20" r="4" fill="#FF9B51"></circle>
            <rect
              className="dl"
              x="16"
              y="34"
              width="84"
              height="206"
              fill="#BFC9D1"
              stroke="#25343F"
              strokeWidth="2"
            ></rect>
            <rect
              className="dr"
              x="100"
              y="34"
              width="84"
              height="206"
              fill="#BFC9D1"
              stroke="#25343F"
              strokeWidth="2"
            ></rect>
          </svg>
          <div className="rig">
            <div className="v v-rope">
              <i></i>
              <i></i>
              <i></i>
            </div>
            <svg className="v v-para" viewBox="0 0 240 300" aria-hidden="true">
              <path
                d="M86 280L12 80M154 280L228 80M100 280L80 80M140 280L160 80"
                stroke="#25343F"
                strokeWidth="1.5"
              ></path>
              <path
                d="M10 80Q120-44 230 80Q202 64 175 80Q148 64 120 80Q92 64 65 80Q38 64 10 80z"
                fill="#FF9B51"
                stroke="#B85A17"
                strokeWidth="3"
              ></path>
              <path
                d="M65 80Q70 10 120 0Q90 20 92 72zM175 80Q170 10 120 0Q150 20 148 72z"
                fill="#FFF3E6"
                opacity=".9"
              ></path>
            </svg>
            <svg className="v v-balloon" viewBox="0 0 170 280" aria-hidden="true">
              <path
                d="M45 82Q60 180 137 268M85 67Q90 180 137 268M125 87Q120 180 137 268"
                stroke="#25343F"
                strokeWidth="1.5"
                fill="none"
              ></path>
              <g className="bl">
                <ellipse cx="45" cy="50" rx="26" ry="32" fill="#FF9B51"></ellipse>
                <ellipse cx="36" cy="38" rx="6" ry="9" fill="#fff" opacity=".5"></ellipse>
              </g>
              <g className="bl" style={{ animationDelay: '-.7s' }}>
                <ellipse cx="85" cy="35" rx="26" ry="32" fill="#5A8BFF"></ellipse>
                <ellipse cx="76" cy="23" rx="6" ry="9" fill="#fff" opacity=".5"></ellipse>
              </g>
              <g className="bl" style={{ animationDelay: '-1.4s' }}>
                <ellipse cx="125" cy="55" rx="26" ry="32" fill="#FF6B8B"></ellipse>
                <ellipse cx="116" cy="43" rx="6" ry="9" fill="#fff" opacity=".5"></ellipse>
              </g>
            </svg>
            <svg className="me" viewBox="0 0 160 220" aria-hidden="true">
              <ellipse
                className="shadow"
                cx="80"
                cy="212"
                rx="40"
                ry="6"
                fill="#25343F"
                opacity=".18"
              ></ellipse>
              <g className="bean">
                <path
                  d="M16 196C8 170 28 146 58 144C70 132 96 132 106 144C136 146 154 168 146 196C140 210 22 210 16 196Z"
                  fill="#5E7384"
                  stroke="#25343F"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                ></path>
                <path
                  d="M30 190C44 170 62 160 80 158C98 160 118 170 132 190"
                  fill="none"
                  stroke="#3A4C5A"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                ></path>
                <path
                  d="M58 146C62 160 64 176 62 202M106 146C102 160 100 176 102 202"
                  fill="none"
                  stroke="#3A4C5A"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                ></path>
                <path
                  d="M34 172q10 6 8 18M128 172q-10 6-8 18"
                  fill="none"
                  stroke="#7F93A3"
                  strokeWidth="2"
                  strokeLinecap="round"
                ></path>
                <rect
                  x="120"
                  y="182"
                  width="18"
                  height="11"
                  rx="2"
                  fill="#EAEFEF"
                  stroke="#25343F"
                  strokeWidth="1.5"
                ></rect>
                <text
                  x="129"
                  y="190.5"
                  textAnchor="middle"
                  fontSize="6.5"
                  fontWeight="800"
                  fill="#25343F"
                  fontFamily="Inter,sans-serif"
                >
                  DS
                </text>
              </g>
              <g className="body">
                <g className="leg-l">
                  <rect x="58" y="160" width="17" height="44" rx="7" fill="#1B2731"></rect>
                  <path
                    d="M52 200h26v7a4 4 0 0 1-4 4H52a6 6 0 0 1 0-11z"
                    fill="#F7F9F9"
                    stroke="#25343F"
                    strokeWidth="2"
                  ></path>
                </g>
                <g className="leg-r">
                  <rect x="85" y="160" width="17" height="44" rx="7" fill="#1B2731"></rect>
                  <path
                    d="M82 200h26a6 6 0 0 1 0 11H86a4 4 0 0 1-4-4z"
                    fill="#F7F9F9"
                    stroke="#25343F"
                    strokeWidth="2"
                  ></path>
                  <rect x="96" y="203" width="8" height="3" rx="1.5" fill="#FF9B51"></rect>
                </g>
                <g className="arm-l">
                  <rect x="30" y="110" width="16" height="50" rx="8" fill="#25343F"></rect>
                  <circle cx="38" cy="160" r="8" fill="#C68A5C"></circle>
                </g>
                <path d="M44 112c0-10 16-16 36-16s36 6 36 16v52H44z" fill="#25343F"></path>
                <path
                  d="M60 100c6 10 34 10 40 0"
                  fill="none"
                  stroke="#3A4C5A"
                  strokeWidth="6"
                  strokeLinecap="round"
                ></path>
                <line
                  x1="72"
                  y1="108"
                  x2="70"
                  y2="128"
                  stroke="#FF9B51"
                  strokeWidth="3"
                  strokeLinecap="round"
                ></line>
                <line
                  x1="88"
                  y1="108"
                  x2="90"
                  y2="128"
                  stroke="#FF9B51"
                  strokeWidth="3"
                  strokeLinecap="round"
                ></line>
                <rect x="60" y="138" width="40" height="14" rx="7" fill="#3A4C5A"></rect>
                <text
                  x="102"
                  y="125"
                  textAnchor="middle"
                  fontSize="7.5"
                  fontWeight="800"
                  fill="#FF9B51"
                  fontFamily="Inter,sans-serif"
                >
                  DS
                </text>
                <g className="phone">
                  <rect x="68" y="126" width="24" height="16" rx="3" fill="#1B2731"></rect>
                  <rect x="71" y="128" width="18" height="12" rx="2" fill="#5A8BFF"></rect>
                  <circle cx="76" cy="134" r="2" fill="#FF9B51"></circle>
                  <rect x="81" y="132" width="6" height="2" fill="#EAEFEF"></rect>
                </g>
                <g className="arm-r">
                  <rect x="114" y="110" width="16" height="50" rx="8" fill="#25343F"></rect>
                  <circle cx="122" cy="160" r="8" fill="#C68A5C"></circle>
                  <g className="mug">
                    <rect
                      x="113"
                      y="150"
                      width="16"
                      height="17"
                      rx="3"
                      fill="#F7F9F9"
                      stroke="#25343F"
                      strokeWidth="2"
                    ></rect>
                    <rect x="113" y="155" width="16" height="4" fill="#FF9B51"></rect>
                    <path d="M129 154c6 0 6 9 0 9" fill="none" stroke="#25343F" strokeWidth="2"></path>
                  </g>
                </g>
                <g className="head" style={{ transform: `rotate(${w.tilt}deg)` }}>
                  <rect x="72" y="88" width="16" height="12" fill="#B57A4F"></rect>
                  <circle cx="45" cy="64" r="7" fill="#C68A5C"></circle>
                  <circle cx="115" cy="64" r="7" fill="#C68A5C"></circle>
                  <ellipse cx="80" cy="60" rx="35" ry="33" fill="#C68A5C"></ellipse>
                  <ellipse
                    className="glowf"
                    cx="80"
                    cy="74"
                    rx="26"
                    ry="16"
                    fill="#5A8BFF"
                    opacity=".25"
                  ></ellipse>
                  <path
                    d="M44 56c-2-22 14-36 36-36 20 0 34 10 36 30-8-6-18-8-26-14-6 8-22 10-34 10-4 2-8 6-12 10z"
                    fill="#1E1A18"
                  ></path>
                  <path className="tuft" d="M78 22c4-8 14-10 18-6-6 0-10 4-12 8z" fill="#1E1A18"></path>
                  <path
                    className="brows"
                    d="M58 52q7-4 13 0M89 52q7-4 13 0"
                    fill="none"
                    stroke="#1E1A18"
                    strokeWidth="3"
                    strokeLinecap="round"
                  ></path>
                  <path
                    className="brows-g"
                    d="M58 48l13 5M102 48l-13 5"
                    fill="none"
                    stroke="#1E1A18"
                    strokeWidth="3"
                    strokeLinecap="round"
                  ></path>
                  <g className="eyes">
                    <ellipse cx="65" cy="62" rx="5.5" ry="6.5" fill="#fff"></ellipse>
                    <ellipse cx="95" cy="62" rx="5.5" ry="6.5" fill="#fff"></ellipse>
                    <g className="pup" style={{ transform: `translate(${w.eye.x}px, ${w.eye.y}px)` }}>
                      <ellipse cx="65" cy="62" rx="3.6" ry="4.4" fill="#1E1A18"></ellipse>
                      <ellipse cx="95" cy="62" rx="3.6" ry="4.4" fill="#1E1A18"></ellipse>
                      <circle cx="66.3" cy="60.4" r="1.3" fill="#fff"></circle>
                      <circle cx="96.3" cy="60.4" r="1.3" fill="#fff"></circle>
                    </g>
                  </g>
                  <path
                    className="closed"
                    d="M59 63q6 4 12 0M89 63q6 4 12 0"
                    fill="none"
                    stroke="#1E1A18"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                  ></path>
                  <path
                    className="h-eyes"
                    d="M59 64q6-7 12 0M89 64q6-7 12 0"
                    fill="none"
                    stroke="#1E1A18"
                    strokeWidth="3"
                    strokeLinecap="round"
                  ></path>
                  <path
                    className="swirl"
                    d="M65 62m-5 0a5 5 0 1 0 5-5a3 3 0 1 0 3 3M95 62m-5 0a5 5 0 1 0 5-5a3 3 0 1 0 3 3"
                    fill="none"
                    stroke="#1E1A18"
                    strokeWidth="2"
                  ></path>
                  <g className="vr">
                    <rect x="48" y="49" width="64" height="24" rx="10" fill="#1B2731"></rect>
                    <rect x="54" y="55" width="52" height="7" rx="3.5" fill="#FF9B51" opacity=".9"></rect>
                    <rect x="40" y="56" width="10" height="5" rx="2" fill="#1B2731"></rect>
                    <rect x="110" y="56" width="10" height="5" rx="2" fill="#1B2731"></rect>
                  </g>
                  <g className="blush">
                    <ellipse cx="56" cy="73" rx="6.5" ry="3.8" fill="#E86F5A"></ellipse>
                    <ellipse cx="104" cy="73" rx="6.5" ry="3.8" fill="#E86F5A"></ellipse>
                  </g>
                  <path
                    className="m-smile"
                    d="M70 76q10 9 20 0"
                    fill="none"
                    stroke="#5A2E1E"
                    strokeWidth="3"
                    strokeLinecap="round"
                  ></path>
                  <ellipse className="m-talk" cx="80" cy="79" rx="6" ry="5" fill="#5A2E1E"></ellipse>
                  <g className="m-grin">
                    <path d="M68 74q12 15 24 0z" fill="#5A2E1E"></path>
                    <path d="M74 81q6 4 12 0" fill="#E86F5A"></path>
                  </g>
                  <ellipse className="m-o" cx="80" cy="80" rx="4" ry="5.5" fill="#5A2E1E"></ellipse>
                  <path
                    className="m-pout"
                    d="M72 81q8-6 16 0"
                    fill="none"
                    stroke="#5A2E1E"
                    strokeWidth="3"
                    strokeLinecap="round"
                  ></path>
                </g>
              </g>
            </svg>
            <svg className="v v-bike" viewBox="0 0 200 100" aria-hidden="true">
              <g className="wh">
                <circle cx="40" cy="70" r="26" fill="none" stroke="#25343F" strokeWidth="5"></circle>
                <path d="M40 44v52M14 70h52M22 52l36 36M58 52l-36 36" stroke="#BFC9D1" strokeWidth="2"></path>
              </g>
              <g className="wh">
                <circle cx="160" cy="70" r="26" fill="none" stroke="#25343F" strokeWidth="5"></circle>
                <path
                  d="M160 44v52M134 70h52M142 52l36 36M178 52l-36 36"
                  stroke="#BFC9D1"
                  strokeWidth="2"
                ></path>
              </g>
              <path
                d="M40 70L82 34L124 70H40M82 34h46l32 36M128 34l-6-16h18"
                fill="none"
                stroke="#FF9B51"
                strokeWidth="6"
                strokeLinejoin="round"
                strokeLinecap="round"
              ></path>
              <rect x="66" y="22" width="30" height="8" rx="4" fill="#25343F"></rect>
              <circle cx="124" cy="70" r="6" fill="#25343F"></circle>
            </svg>
            <svg className="v v-skate" viewBox="0 0 134 30" aria-hidden="true">
              <path
                d="M8 8h118q8 0 6 6l-2 2H4l-2-2q-2-6 6-6z"
                fill="#FF9B51"
                stroke="#B85A17"
                strokeWidth="2"
              ></path>
              <rect x="20" y="16" width="94" height="4" fill="#25343F"></rect>
              <circle
                className="wh"
                cx="28"
                cy="24"
                r="6"
                fill="#F7F9F9"
                stroke="#25343F"
                strokeWidth="2"
              ></circle>
              <circle
                className="wh"
                cx="106"
                cy="24"
                r="6"
                fill="#F7F9F9"
                stroke="#25343F"
                strokeWidth="2"
              ></circle>
            </svg>
            <div className="v v-banner">
              <span>✈ Skipped {w.skipN} sections!</span>
            </div>
            <svg className="v v-plane" viewBox="0 0 380 130" aria-hidden="true">
              <path d="M30 64L10 16h40l26 40z" fill="#FF9B51" stroke="#B85A17" strokeWidth="2.5"></path>
              <path
                d="M20 70Q30 42 120 44L300 46Q366 52 370 72Q360 92 300 96L60 96Q22 92 20 70z"
                fill="#F7F9F9"
                stroke="#25343F"
                strokeWidth="3"
              ></path>
              <path d="M28 78h330" stroke="#FF9B51" strokeWidth="5"></path>
              <circle cx="300" cy="64" r="7" fill="#5A8BFF" stroke="#25343F" strokeWidth="2"></circle>
              <circle cx="326" cy="66" r="6" fill="#5A8BFF" stroke="#25343F" strokeWidth="2"></circle>
              <path
                d="M150 82L236 82L188 126L144 126z"
                fill="#FF9B51"
                stroke="#B85A17"
                strokeWidth="2.5"
              ></path>
              <text x="74" y="92" fontSize="11" fontWeight="800" fill="#25343F" fontFamily="Inter,sans-serif">
                DS AIR
              </text>
              <rect x="368" y="66" width="8" height="12" rx="2" fill="#25343F"></rect>
              <ellipse
                className="prop"
                cx="378"
                cy="72"
                rx="4"
                ry="32"
                fill="#25343F"
                opacity=".75"
              ></ellipse>
            </svg>
          </div>
          <span className="fx zz">
            <i>z</i>
            <i>z</i>
            <i>Z</i>
          </span>
          <span className="fx gfx">
            <i>+10</i>
            <i>★</i>
            <i>+25</i>
          </span>
          <span className="fx stars">
            <i>★</i>
            <i>✦</i>
            <i>★</i>
          </span>
          <span className="fx hearts">
            <i>♥</i>
            <i>♥</i>
            <i>♥</i>
          </span>
          <span className="fx dust">
            <i></i>
            <i></i>
          </span>
        </div>

        <div
          className={w.bubCls}
          style={{
            transform: `translate(${w.bub.x}px, ${w.bub.y}px)`,
            ['--ax' as string]: `${w.bub.ax ?? 0}px`,
          }}
        >
          <div className="who">
            <span>Wilder</span>
            <span>{w.stepLabel}</span>
          </div>
          <div>
            {w.typed}
            {w.typing && (
              <>
                <span className="caret"></span>
              </>
            )}
          </div>
          <div className="acts">
            {(w.acts ?? []).map((a, aI) => (
              <Fragment key={aI}>
                <button type="button" className={a.cls} onClick={a.run}>
                  {a.label}
                </button>
              </Fragment>
            ))}
          </div>
          {w.inTour && (
            <>
              <div className="dots">
                {(w.dots ?? []).map((d, dI) => (
                  <Fragment key={dI}>
                    <i className={d.cls}></i>
                  </Fragment>
                ))}
              </div>
            </>
          )}
        </div>

        {w.inChat && (
          <>
            <div className="chat" role="dialog" aria-label="Ask Wilder">
              <div className="ch">
                <div>
                  <b>Ask Wilder</b>
                  <small>Answers from my portfolio only</small>
                </div>
                <button type="button" aria-label="Close chat" onClick={w.closeChat}>
                  ×
                </button>
              </div>
              <div className="msgs">
                {(w.msgs ?? []).map((m, mI) => (
                  <Fragment key={mI}>
                    <div className={m.cls}>{m.text}</div>
                  </Fragment>
                ))}
                {w.botTyping && (
                  <>
                    <div className="typing">
                      <i></i>
                      <i></i>
                      <i></i>
                    </div>
                  </>
                )}
              </div>
              <div className="qs">
                {(w.qs ?? []).map((q, qI) => (
                  <Fragment key={qI}>
                    <button type="button" className="sb" onClick={q.ask}>
                      {q.label}
                    </button>
                  </Fragment>
                ))}
              </div>
            </div>
          </>
        )}
        {w.inGame && (
          <>
            <div className="hud" role="dialog" aria-label="Game">
              <div className="ht">
                <span>{w.hud.title}</span>
                <div className="sc">
                  <span>{w.hud.a}</span>
                  <span>{w.hud.b}</span>
                </div>
              </div>
              <p className="ln">{w.hud.line}</p>
              {w.hud.showTimer && (
                <>
                  <div className="tm">
                    <i style={{ width: `${w.hud.pct}%` }}></i>
                  </div>
                </>
              )}
              {w.hud.showDance && (
                <>
                  <div className="row">
                    {(w.danceBtns ?? []).map((d, dI) => (
                      <Fragment key={dI}>
                        <button type="button" className={d.cls} onClick={d.run}>
                          {d.label}
                        </button>
                      </Fragment>
                    ))}
                  </div>
                </>
              )}
              <div className="row">
                {(w.hudActs ?? []).map((a, aI) => (
                  <Fragment key={aI}>
                    <button type="button" className={a.cls} onClick={a.run}>
                      {a.label}
                    </button>
                  </Fragment>
                ))}
              </div>
            </div>
          </>
        )}
        {w.xpResume && (
          <>
            <div className="xp" role="dialog" aria-label="Résumé butler">
              <div className="ch">
                <div>
                  <b>📄 Résumé butler</b>
                  <small>Pick the one that fits your role</small>
                </div>
                <button type="button" aria-label="Close" onClick={w.closeXp}>
                  ×
                </button>
              </div>
              <div className="bd">
                {(w.resumes ?? []).map((r, rI) => (
                  <Fragment key={rI}>
                    <button type="button" className={r.cls} onClick={r.run}>
                      <b>{r.title}</b>
                      <span>{r.sub}</span>
                    </button>
                  </Fragment>
                ))}
                <p className="note">{w.resumeNote}</p>
                {w.resumeHref && (
                  <a
                    className="sb pri"
                    href={w.resumeHref}
                    download
                    style={{ alignSelf: 'flex-start', textDecoration: 'none' }}
                  >
                    Download PDF
                  </a>
                )}
              </div>
            </div>
          </>
        )}
        {w.xpMatch && (
          <>
            <div className="xp" role="dialog" aria-label="Match me to a role">
              <div className="ch">
                <div>
                  <b>🧭 Match me to a role</b>
                  <small>Checked against his portfolio only</small>
                </div>
                <button type="button" aria-label="Close" onClick={w.closeXp}>
                  ×
                </button>
              </div>
              <div className="bd">
                <div className="chips">
                  {(w.roles ?? []).map((r, rI) => (
                    <Fragment key={rI}>
                      <button type="button" className={r.cls} onClick={r.run}>
                        {r.label}
                      </button>
                    </Fragment>
                  ))}
                </div>
                <div className="irow">
                  <input
                    className="fi"
                    type="text"
                    placeholder="Or describe the role: React intern with Firebase…"
                    value={w.matchQ}
                    onChange={w.matchInput}
                    onKeyDown={w.matchKey}
                  />
                  <button type="button" className="sb pri" onClick={w.matchGo}>
                    Check
                  </button>
                </div>
                {w.hasMatch && (
                  <>
                    <div className="mres">
                      <div className="pc">
                        <span>
                          {w.matchRes.title} · {w.matchRes.verdict}
                        </span>
                        <em>{w.matchRes.pct}%</em>
                      </div>
                      <div className="bar">
                        <i style={{ width: `${w.matchRes.pct}%` }}></i>
                      </div>
                      {w.matchHasHits && (
                        <>
                          <ul>
                            {(w.matchRes.hits ?? []).map((h, hI) => (
                              <Fragment key={hI}>
                                <li>
                                  ✅ <b>{h.k}</b>: {h.why}
                                </li>
                              </Fragment>
                            ))}
                          </ul>
                        </>
                      )}
                      {w.matchHasGaps && (
                        <>
                          <ul className="gap">
                            {(w.matchRes.gaps ?? []).map((h, hI) => (
                              <Fragment key={hI}>
                                <li>
                                  ➕ <b>{h.k}</b>: not on the portfolio yet
                                </li>
                              </Fragment>
                            ))}
                          </ul>
                        </>
                      )}
                    </div>
                  </>
                )}
                <p className="note">Scored by keyword against the skills and projects on this site.</p>
              </div>
            </div>
          </>
        )}
        {w.xpContact && (
          <>
            <div className="xp" role="dialog" aria-label="Contact helper">
              <div className="ch">
                <div>
                  <b>✉️ Contact helper</b>
                  <small>{w.cf.stepTxt}</small>
                </div>
                <button type="button" aria-label="Close" onClick={w.closeXp}>
                  ×
                </button>
              </div>
              <div className="prog">
                <i style={{ width: `${w.cfBar}%` }}></i>
              </div>
              <div className="bd">
                {w.cfIsField && (
                  <>
                    <label>
                      <b style={{ color: 'var(--ink)' }}>{w.cf.label}</b>
                    </label>
                    {w.cfIsMsg && (
                      <>
                        <textarea
                          className="fi"
                          placeholder={w.cf.ph}
                          value={w.cf.val}
                          onChange={w.cfInput}
                        ></textarea>
                      </>
                    )}
                    {w.cfNotMsg && (
                      <>
                        <input
                          className="fi"
                          type="text"
                          placeholder={w.cf.ph}
                          value={w.cf.val}
                          onChange={w.cfInput}
                          onKeyDown={w.cfKey}
                        />
                      </>
                    )}
                  </>
                )}
                {w.cfIsReason && (
                  <>
                    <b style={{ color: 'var(--ink)' }}>What&apos;s it about, {w.cf.first}?</b>
                    <div className="chips">
                      {(w.reasons ?? []).map((r, rI) => (
                        <Fragment key={rI}>
                          <button type="button" className={r.cls} onClick={r.run}>
                            {r.label}
                          </button>
                        </Fragment>
                      ))}
                    </div>
                  </>
                )}
                {w.cfIsReview && (
                  <>
                    <b style={{ color: 'var(--ink)' }}>Look good?</b>
                    <div className="rev">
                      {(w.cfRows ?? []).map((r, rI) => (
                        <Fragment key={rI}>
                          <b>{r.k}</b>
                          <span>{r.v}</span>
                        </Fragment>
                      ))}
                    </div>
                    {HUMAN_CHECK_SITE_KEY && <RecaptchaNote />}
                  </>
                )}
                {w.cf.hasErr && (
                  <>
                    <span className="err">{w.cf.err}</span>
                  </>
                )}
                {w.cfIsDone && (
                  <>
                    <div className="done">
                      <span className="big">💌</span>
                      <b style={{ color: 'var(--ink)' }}>Sent! Thanks, {w.cf.first}.</b>
                      <p className="note">
                        It&apos;s in his inbox now. He&apos;ll reply to {sentTo || 'your email'}.
                      </p>
                      <button type="button" className="sb" onClick={w.closeXp}>
                        Close
                      </button>
                    </div>
                  </>
                )}
                {w.cfNotDone && (
                  <>
                    <div className="irow" style={{ justifyContent: 'space-between' }}>
                      {w.cfCanBack && (
                        <>
                          <button type="button" className="sb" onClick={w.cfBack}>
                            Back
                          </button>
                        </>
                      )}
                      <span></span>
                      {w.cfIsReview && (
                        <>
                          <button
                            type="button"
                            className="sb acc"
                            onClick={w.cfSend}
                            disabled={w.cf.sending}
                            aria-busy={w.cf.sending}
                          >
                            {w.cf.sending ? 'Sending…' : 'Send message'}
                          </button>
                        </>
                      )}
                      {w.cfNotReview && (
                        <>
                          <button type="button" className="sb pri" onClick={w.cfNext}>
                            Next
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}
        <div className={w.toastCls} role="status">
          {w.toastText}
        </div>
      </div>
    </div>
  );
  return (
    <>
      {hold && createPortal(stage, hold)}
      {slot &&
        createPortal(
          <button
            className="wb-btn"
            type="button"
            disabled={w.homeCls.includes('busy')}
            onClick={w.toggleHome}
          >
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M2 8l6-5 6 5M4 7v6h8V7M7 13v-3h2v3"></path>
            </svg>
            {w.homeOn === 'true' ? 'Hide Wilder' : 'Show Wilder'}
          </button>,
          slot,
        )}
    </>
  );
}
