'use client';
/**
 * The single-page portfolio (Main.dc.html): theme, scroll-spy navigation with the design's 1.4 s
 * nav lock, section wheel, doodles, effects, detail popup, loader overlay and the Wilder bot.
 */
import { trackVisit } from './visit';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PageSectionKey, SiteContent } from '@/lib/content/schema';
import type { Detail, SiteView } from '@/lib/site/view';
import {
  About,
  Blog,
  Certificates,
  Contact,
  Creative,
  Events,
  Footer,
  Hero,
  Journey,
  Press,
  Projects,
  Resume,
  Skills,
} from './sections';
import { DetailModal, Header, Loader, Wheel, useDoodles } from './chrome';
import { LOADER_KEY, THEME_KEY, useLoaderSkipped, useStoredTheme, writePref } from './prefs';
import { ENTRANCE_MS, startFx } from './fx';
import { blindsSwitch } from './blinds';
import { flushSync } from 'react-dom';
import { BotOverlay } from '@/bot/BotOverlay';
import { SiteChat } from './SiteChat';
import { CursorFx } from './cursor-fx';

/**
 * Runs while the HTML is parsed (before first paint): applies the visitor's saved theme and hides
 * the loader for repeat visits / reduced motion, so neither flashes. Inline scripts are allowed by
 * the Content-Security-Policy; see src/lib/security/csp.ts for why.
 */
export const PRE_PAINT = `(function(){try{var p=document.currentScript.parentElement,t=localStorage.getItem('${THEME_KEY}');if(t==='dark')p.classList.add('dark');else if(t==='light')p.classList.remove('dark');var r=matchMedia('(prefers-reduced-motion: reduce)').matches;if(sessionStorage.getItem('${LOADER_KEY}')||r){p.classList.add('ld-skip');if(!r){var h=document.documentElement;h.classList.add('ds-enter');setTimeout(function(){h.classList.remove('ds-enter')},${ENTRANCE_MS})}}}catch(e){}})();`;

type Kind = Detail['kind'];

export function MainPage({
  content,
  view,
  siteAi = false,
}: {
  content: SiteContent;
  view: SiteView;
  /** show the AI chat (switched on in the CMS and a provider key set) */
  siteAi?: boolean;
}) {
  const s = content.sections;
  const nav = view.nav;
  const stored = useStoredTheme();
  const dark = stored ? stored === 'dark' : content.settings.theme === 'Dark';
  const loaderSkipped = useLoaderSkipped();
  const [active, setActive] = useState(0);
  const [compact, setCompact] = useState(false);
  const [md, setMd] = useState<{ kind: Kind; index: number } | null>(null);
  const [loader, setLoader] = useState<{ done: boolean; run: number }>({ done: false, run: 0 });
  const root = useRef<HTMLDivElement>(null);
  const navLock = useRef<{ to: number; until: number } | null>(null);
  const { layer: doodles, kickAt } = useDoodles(dark);

  // light ⇄ dark behind vertical blinds (blinds.ts); the bot's "lights off" uses the same path.
  // flushSync: the View Transition must see the new theme in the DOM when its callback returns.
  const setDark = useCallback(
    (d: boolean) =>
      blindsSwitch(() => flushSync(() => writePref('local', THEME_KEY, d ? 'dark' : 'light')), d),
    [],
  );

  const endLoader = useCallback(() => {
    setLoader((l) => ({ ...l, done: true }));
    writePref('session', LOADER_KEY, '1');
  }, []);
  const replay = useCallback(() => {
    window.scrollTo({ top: 0 });
    setLoader((l) => ({ done: false, run: l.run + 1 }));
  }, []);
  // A replay always shows the loader, even after it was seen this session.
  const showLoader = !loader.done && (loader.run > 0 || !loaderSkipped);

  // Scroll-spy + compact header (design onScroll), with the 1.4 s lock after a tab click.
  useEffect(() => {
    const onScroll = () => {
      const mark = (window.innerHeight || 800) * 0.4;
      let a = 0;
      nav.forEach((n, i) => {
        const el = document.getElementById(n.id);
        if (el && el.getBoundingClientRect().top <= mark) a = i;
      });
      const lock = navLock.current;
      if (lock) {
        if (Date.now() < lock.until && a !== lock.to) a = lock.to;
        else navLock.current = null;
      }
      setActive(a);
      setCompact((window.scrollY || 0) > 160);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [nav]);

  // Sliding pill under the active tab; on phones the strip keeps the active tab centred.
  useEffect(() => {
    const place = () => {
      const n = root.current?.querySelector<HTMLElement>('.top2');
      const a = n?.querySelector<HTMLElement>('a.on');
      if (!n || !a) return;
      n.style.setProperty('--ix', a.offsetLeft + 'px');
      n.style.setProperty('--iw', a.offsetWidth + 'px');
      n.classList.add('pill-on');
      if (window.innerWidth <= 760)
        n.scrollTo({ left: a.offsetLeft - n.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' });
    };
    const r = requestAnimationFrame(place);
    const t1 = setTimeout(place, 260);
    const t2 = setTimeout(place, 560);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(r);
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', place);
    };
  }, [active, compact]);

  const onNav = useCallback(
    (i: number, e: React.MouseEvent) => {
      const el = document.getElementById(nav[i]!.id);
      if (!el) return;
      e.preventDefault();
      const off = window.innerWidth <= 760 ? 60 : 56;
      navLock.current = { to: i, until: Date.now() + 1400 };
      setActive(i);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({
        top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - off),
        behavior: reduce ? 'auto' : 'smooth',
      });
      history.replaceState(null, '', `#${nav[i]!.id}`);
    },
    [nav],
  );

  // Effects (reveals, tilt, glow …) once the page has mounted.
  useEffect(() => {
    if (!root.current || content.settings.motion === false) return;
    return startFx(root.current);
  }, [content.settings.motion]);

  // Visit analytics (see /privacy): page view + "genuine visitor" engagement.
  useEffect(() => trackVisit('/'), []);

  const lists = useMemo(() => {
    const by: Record<Kind, Detail[]> = { proj: [], cre: [], jour: [], ev: [], cert: [], blog: [] };
    for (const d of view.details) by[d.kind].push(d);
    return by;
  }, [view.details]);
  const open = useCallback(
    (kind: string, id: string) => {
      const list = lists[kind as Kind];
      const index = list.findIndex((d) => d.id === id);
      if (index >= 0) setMd({ kind: kind as Kind, index });
    },
    [lists],
  );
  const closeMd = useCallback(() => setMd(null), []);
  const goMd = useCallback((index: number) => setMd((m) => (m ? { ...m, index } : m)), []);

  const email = s.contact.fields.email;
  const resumeHref = '#resume';
  const sectionEl: Record<PageSectionKey, React.ReactNode> = {
    hero: <Hero s={s} resumeHref={resumeHref} />,
    about: <About s={s} v={view} email={email} resumeHref={resumeHref} />,
    skills: <Skills s={s} />,
    projects: <Projects s={s} v={view} open={open} />,
    creative: <Creative s={s} v={view} open={open} />,
    journey: <Journey s={s} v={view} open={open} />,
    events: <Events s={s} v={view} open={open} />,
    certificates: <Certificates s={s} v={view} open={open} />,
    press: <Press s={s} />,
    blog: <Blog s={s} v={view} open={open} />,
    resume: <Resume s={s} v={view} />,
    contact: <Contact s={s} />,
  };

  const onPageClick = (e: React.MouseEvent) => {
    if (content.settings.doodles) kickAt(e.clientX, e.clientY);
  };

  return (
    <div className="scr-main" ref={root}>
      <div className={`pg${dark ? ' dark' : ''}`} onClick={onPageClick} suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT }} />
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <filter id="unopaq" y="-100%" height="300%" x="-100%" width="300%">
            <feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 5 0" />
          </filter>
          <filter id="unopaq2" y="-100%" height="300%" x="-100%" width="300%">
            <feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 10 0" />
          </filter>
          <filter id="unopaq3" y="-100%" height="300%" x="-100%" width="300%">
            <feColorMatrix values="1 0 0 1 0 0 1 0 1 0 0 0 1 1 0 0 0 0 2 0" />
          </filter>
        </svg>
        {content.settings.doodles && doodles}
        <Wheel nav={nav} active={active} onNav={onNav} />
        <div className="site">
          <Header
            s={s}
            nav={nav}
            active={active}
            compact={compact}
            dark={dark}
            setDark={setDark}
            onNav={onNav}
          />
          <main id="main">
            {nav.map((n) => (
              <div key={n.key} style={{ display: 'contents' }}>
                {sectionEl[n.key]}
                <div className="wbhold" />
              </div>
            ))}
          </main>
          <Footer s={s} nav={nav} onReplay={replay} />
        </div>
        {md && <DetailModal list={lists[md.kind]} index={md.index} onClose={closeMd} onGo={goMd} />}
        {showLoader && (
          <Loader key={loader.run} f={s.loader.fields} name={s.header.fields.name} onDone={endLoader} />
        )}
      </div>
      {siteAi && <SiteChat name={s.header.fields.name} dark={dark} />}
      {content.settings.motion !== false && <CursorFx mode={content.settings.cursor ?? 'doodles'} />}
      <BotOverlay
        bot={content.bot}
        nav={nav}
        dark={dark}
        setDark={setDark}
        content={content}
        resumes={view.resumes}
      />
    </div>
  );
}
