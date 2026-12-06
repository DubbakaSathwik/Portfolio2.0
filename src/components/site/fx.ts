/**
 * Light ⇄ dark switch in stages (owner request 2026-12-05): 2–3 big elements change first, then
 * about half of what is on screen, then the whole page, each step faster than the one before.
 * `commit` applies the real theme at the end. Reduced motion: instant.
 */
let shifting = false;
/**
 * Chrome keeps the old colours of gradient-clipped text (the hero name) until something visibly
 * changes, so the gradient is dropped for two frames and put back.
 */
const repaintText = (el: HTMLElement) => {
  const hs = [...el.querySelectorAll<HTMLElement>('h1')];
  hs.forEach((h) => (h.style.backgroundImage = 'none'));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => hs.forEach((h) => h.style.removeProperty('background-image'))),
  );
};
export function themeShift(root: HTMLElement | null, toDark: boolean, commit: () => void): void {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!root || reduce || shifting) {
    commit();
    return;
  }
  shifting = true;
  const cls = toDark ? 'dark' : 'ds-lt';
  const vis = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  };
  const big = [
    ...root.querySelectorAll<HTMLElement>(
      '.hdr, .hero2 .row > div, .cube-cell > *, .t-card, .gh-wrap, .form-panel, .story2 > .box, .pf2, .skill-cat',
    ),
  ].filter(vis);
  const small = [
    ...root.querySelectorAll<HTMLElement>('.csh, .filters, .channel, .wheel, .cube-nav, .pf-f, .hs-c, .ldr'),
  ].filter(vis);
  const shuffle = <T>(a: T[]) =>
    a
      .map((x) => [Math.random(), x] as const)
      .sort((x, y) => x[0] - y[0])
      .map((x) => x[1]);
  const touched: HTMLElement[] = [];
  const turn = (els: HTMLElement[], ms: number) =>
    els.forEach((el) => {
      if (el.classList.contains(cls)) return;
      el.style.setProperty('--dsd', ms + 'ms');
      el.classList.add(cls, 'ds-shift');
      touched.push(el);
      repaintText(el);
    });
  // .site keeps a constant React className, so classes added here survive the re-render
  const site = root.querySelector<HTMLElement>('.site');
  // 1) a few big pieces, slowly
  turn(shuffle(big).slice(0, Math.min(3, Math.max(2, Math.ceil(big.length / 3)))), 700);
  // 2) about half of everything on screen, faster
  setTimeout(() => {
    const rest = shuffle([...big, ...small].filter((el) => !touched.includes(el)));
    turn(rest.slice(0, Math.ceil(rest.length / 2)), 420);
  }, 900);
  // 3) everything, fastest
  setTimeout(() => {
    commit();
    site?.classList.add('ds-final');
    setTimeout(() => {
      touched.forEach((el) => {
        el.classList.remove(cls, 'ds-shift');
        el.style.removeProperty('--dsd');
      });
      repaintText(root);
      setTimeout(() => {
        site?.classList.remove('ds-final');
        shifting = false;
      }, 300);
    }, 60);
  }, 1350);
}

/** How long the page entrance runs (see fx.css, `html.ds-enter`). */
export const ENTRANCE_MS = 2600;
/**
 * The page entrance after the loader (owner request): header, hero and side wheel arrive in a
 * staggered rise instead of appearing all at once. Repeat visits without the loader get the same
 * entrance from PRE_PAINT (MainPage). Skipped under reduced motion.
 */
export function startEntrance(): void {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const h = document.documentElement;
  h.classList.remove('ds-enter');
  void h.offsetWidth; // restart the animations on a replay
  h.classList.add('ds-enter');
  setTimeout(() => h.classList.remove('ds-enter'), ENTRANCE_MS);
}

/**
 * Site-wide motion (REQ-010), ported from the design's `fxInit()` (Main.dc.html):
 * scroll progress bar, cursor glow, reveal-on-enter with stagger, count-up numbers, the journey
 * reading line, 3D card tilt, magnetic buttons and click ripples. Imperative DOM work on purpose:
 * it decorates server-rendered markup without re-rendering React. Everything is skipped under
 * `prefers-reduced-motion` (reveals then show immediately) and tilt/glow are pointer-only.
 * Returns a cleanup function.
 */
export function startFx(root: HTMLElement): () => void {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const fine = window.matchMedia?.('(pointer: fine)').matches ?? true;
  const cleanups: Array<() => void> = [];
  const on = <K extends keyof WindowEventMap>(
    t: Window,
    ev: K,
    fn: (e: WindowEventMap[K]) => void,
    o?: AddEventListenerOptions,
  ) => {
    t.addEventListener(ev, fn as EventListener, o);
    cleanups.push(() => t.removeEventListener(ev, fn as EventListener, o));
  };
  const onDoc = <K extends keyof DocumentEventMap>(
    ev: K,
    fn: (e: DocumentEventMap[K]) => void,
    o?: AddEventListenerOptions | boolean,
  ) => {
    document.addEventListener(ev, fn as EventListener, o);
    cleanups.push(() => document.removeEventListener(ev, fn as EventListener, o));
  };

  // Fixed overlays live inside the scoped root so the scoped design CSS applies to them.
  const bar = document.createElement('div');
  bar.className = 'fx-progress';
  const glow = document.createElement('div');
  glow.className = 'fx-glow';
  root.append(bar, glow);
  cleanups.push(() => {
    bar.remove();
    glow.remove();
  });

  const onSc = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.setProperty('--fxp', String(h > 0 ? Math.min(1, scrollY / h) : 0));
  };
  on(window, 'scroll', onSc, { passive: true });
  onSc();

  // Journey reading line: fills to 55 % of the viewport; passed dots are "read", the current one "now".
  const tl = () => {
    const t = root.querySelector<HTMLElement>('.timeline');
    if (!t) return;
    // marks that the reading line runs, so the journey blur (fx.css) never hides cards without it
    if (!t.hasAttribute('data-tl')) t.setAttribute('data-tl', '1');
    const r = t.getBoundingClientRect();
    const mark = innerHeight * 0.55;
    const pr = Math.max(0, Math.min(1, (mark - r.top) / Math.max(1, r.height)));
    t.style.setProperty('--tp', pr.toFixed(4));
    let cur: Element | null = null;
    t.querySelectorAll('.t-item').forEach((it) => {
      const y = it.getBoundingClientRect().top + 30;
      if (y < mark) {
        cur = it;
        if (it.getAttribute('data-read') !== '1') it.setAttribute('data-read', '1');
      } else if (it.hasAttribute('data-read')) it.removeAttribute('data-read');
    });
    if (cur && pr < 1) (cur as Element).setAttribute('data-read', 'now');
  };
  on(window, 'scroll', tl, { passive: true });
  const tlT = setInterval(tl, 700);
  cleanups.push(() => clearInterval(tlT));
  tl();

  // Streak bands (contact, press): the design's rotated background was ~4x the section in each
  // direction (24 M px), too big for the GPU, so Chrome showed white/black tiles while scrolling.
  // Size it to just cover the section, and pause it off screen.
  const streaks = [...root.querySelectorAll<HTMLElement>('.streak')];
  const sizeStreaks = () =>
    streaks.forEach((st) => {
      const d = Math.ceil((st.offsetWidth + st.offsetHeight) / Math.SQRT2) + 60;
      st.style.setProperty('--sd', d + 'px');
      st.setAttribute('data-sd', '1');
    });
  sizeStreaks();
  on(window, 'resize', sizeStreaks, { passive: true });
  if ('IntersectionObserver' in window) {
    const so = new IntersectionObserver((es) =>
      es.forEach((e) => e.target.classList.toggle('paused', !e.isIntersecting)),
    );
    streaks.forEach((st) => so.observe(st));
    cleanups.push(() => so.disconnect());
  }

  const skip = (el: Element) => el.closest('.wbx,.hdr,.wbhold,.md-wrap,.ld-overlay');
  const REV =
    '.hs-c,.csh,.grid>*,.cube-cell,.skill-cat,.story2>.box,.pf2,.pf-f,.pf-stats>a,.pf-side>*,.channel,.field,.xp,.filters,.chips>*,.pf-tags>span';
  const count = (el: Element | null) => {
    if (!el || reduce) return;
    const t = (el.textContent ?? '').trim();
    const m = /^(\d+)(\D{0,3})$/.exec(t);
    if (!m) return;
    const end = Number(m[1]);
    const suf = m[2] ?? '';
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 1200);
      el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))) + suf;
      if (k < 1) requestAnimationFrame(step);
      else el.textContent = t;
    };
    requestAnimationFrame(step);
  };
  const io =
    'IntersectionObserver' in window && !reduce
      ? new IntersectionObserver(
          (es) =>
            es.forEach((e) => {
              if (!e.isIntersecting) return;
              const el = e.target;
              io!.unobserve(el);
              el.setAttribute('data-rv', '1');
              el.querySelectorAll('.pf-stats b,.pm-int b,.hs-n').forEach(count);
              if (el.matches('.pf-stats>a')) count(el.querySelector('b'));
            }),
          { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
        )
      : null;
  if (io) cleanups.push(() => io.disconnect());
  const tag = () => {
    if (io) {
      root.querySelectorAll<HTMLElement>(REV).forEach((el) => {
        if (el.hasAttribute('data-rv') || skip(el)) return;
        if (el.closest('.cube-anim')) {
          el.setAttribute('data-rv', '1');
          return;
        }
        const sib = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
        el.style.setProperty('--rvd', Math.min(sib, 8) * 70 + 'ms');
        if (el.matches('.story2>.box')) el.classList.add(sib % 2 ? 'fx-r' : 'fx-l');
        el.setAttribute('data-rv', '0');
        io.observe(el);
      });
    }
    if (!fine || reduce) return;
    root
      .querySelectorAll('.p-card,.skill-cat,.pf-f,.pf-stats>a,.story2>.box,.gh-row,.channel,.xp')
      .forEach((el) => {
        if (!skip(el)) el.classList.add('fx-tilt');
      });
    root.querySelectorAll('.btn,.fancy,.pf-b,.filter').forEach((el) => {
      if (!skip(el)) el.classList.add('fx-mag');
    });
  };
  tag();
  // Safety net: anything still hidden but on screen appears after 1.5 s (handoff §6).
  const safe = setInterval(
    () =>
      root.querySelectorAll('[data-rv="0"]').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width && r.top < innerHeight && r.bottom > 0) el.setAttribute('data-rv', '1');
      }),
    1500,
  );
  cleanups.push(() => clearInterval(safe));
  let mt: ReturnType<typeof setTimeout> | undefined;
  const mo = new MutationObserver(() => {
    clearTimeout(mt);
    mt = setTimeout(tag, 120);
  });
  mo.observe(root, { childList: true, subtree: true });
  cleanups.push(() => {
    mo.disconnect();
    clearTimeout(mt);
  });

  if (!reduce && fine) {
    let raf = 0;
    let lx = -999;
    let ly = -999;
    let card: HTMLElement | null = null;
    let mag: HTMLElement | null = null;
    onDoc(
      'mousemove',
      (e) => {
        lx = e.clientX;
        ly = e.clientY;
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          glow.classList.add('on');
          glow.style.setProperty('--gx', lx + 'px');
          glow.style.setProperty('--gy', ly + 'px');
          const t = document.elementFromPoint(lx, ly);
          const c = (t?.closest('.fx-tilt') as HTMLElement | null) ?? null;
          if (card && card !== c) {
            card.classList.remove('fx-on');
            card.style.setProperty('--rx', '0deg');
            card.style.setProperty('--ry', '0deg');
          }
          card = c;
          if (c) {
            const r = c.getBoundingClientRect();
            const px = (lx - r.left) / r.width;
            const py = (ly - r.top) / r.height;
            const amt = r.width > 600 ? 3 : 7;
            c.classList.add('fx-on');
            c.style.setProperty('--ry', ((px - 0.5) * amt * 2).toFixed(2) + 'deg');
            c.style.setProperty('--rx', ((0.5 - py) * amt * 2).toFixed(2) + 'deg');
            c.style.setProperty('--px', (px * 100).toFixed(1) + '%');
            c.style.setProperty('--py', (py * 100).toFixed(1) + '%');
          }
          const m = (t?.closest('.fx-mag') as HTMLElement | null) ?? null;
          if (mag && mag !== m) {
            mag.style.setProperty('--mx', '0px');
            mag.style.setProperty('--my', '0px');
          }
          mag = m;
          if (m) {
            const r = m.getBoundingClientRect();
            m.style.setProperty('--mx', ((lx - r.left - r.width / 2) * 0.25).toFixed(1) + 'px');
            m.style.setProperty('--my', ((ly - r.top - r.height / 2) * 0.35).toFixed(1) + 'px');
          }
        });
      },
      { passive: true },
    );
    onDoc('mouseleave', () => glow.classList.remove('on'));
    cleanups.push(() => cancelAnimationFrame(raf));
  }
  if (!reduce) {
    onDoc(
      'click',
      (e) => {
        const t = e.target as Element | null;
        if (!t?.closest || !t.closest('a,button,.chip,.pf-b,.btn') || t.closest('.wbx')) return;
        const r = document.createElement('span');
        r.className = 'fx-rip';
        r.style.left = e.clientX + 'px';
        r.style.top = e.clientY + 'px';
        root.appendChild(r);
        setTimeout(() => r.remove(), 750);
      },
      true,
    );
  }
  return () => cleanups.forEach((f) => f());
}
