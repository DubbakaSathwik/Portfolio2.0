'use client';
/**
 * "Type in" for the About cards (owner request 2026-12-06): the card first appears blank, then
 * its text types itself in quickly (about 1.2 s). Only the first time per visit. The full text is
 * in the HTML from the server (search engines and screen readers get it at once); this only
 * empties and refills the text nodes in the browser. Card heights are held, so nothing jumps.
 * Off under reduced motion. Buttons keep their labels.
 */
import { useEffect, type RefObject } from 'react';

const SEEN = 'ds-typed-';
const DURATION = 1200;

export function useTypeIn(ref: RefObject<HTMLElement | null>, key: string): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
      if (sessionStorage.getItem(SEEN + key)) return;
    } catch {
      return;
    }
    if (!('IntersectionObserver' in window)) return;

    // collect the text, then blank it (keeping the card's height)
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) =>
        n.parentElement?.closest('button, svg') || !n.nodeValue?.trim()
          ? NodeFilter.FILTER_REJECT
          : NodeFilter.FILTER_ACCEPT,
    });
    const nodes: Array<{ n: Text; full: string }> = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode())
      nodes.push({ n: n as Text, full: n.nodeValue ?? '' });
    if (!nodes.length) return;
    const total = nodes.reduce((a, x) => a + x.full.length, 0);
    const minH = el.style.minHeight;
    el.style.minHeight = `${el.offsetHeight}px`;
    nodes.forEach((x) => (x.n.nodeValue = ''));
    el.classList.add('ti-wait');
    el.setAttribute('aria-busy', 'true');

    let raf = 0;
    let t0 = 0;
    const finish = () => {
      nodes.forEach((x) => (x.n.nodeValue = x.full));
      el.classList.remove('ti-wait', 'ti-on');
      el.removeAttribute('aria-busy');
      el.style.minHeight = minH;
    };
    const step = (now: number) => {
      if (!t0) t0 = now;
      const k = Math.min(1, (now - t0) / DURATION);
      let left = Math.round(total * (1 - Math.pow(1 - k, 1.6)));
      for (const x of nodes) {
        const take = Math.min(x.full.length, left);
        x.n.nodeValue = x.full.slice(0, take);
        left -= take;
      }
      if (k < 1) raf = requestAnimationFrame(step);
      else finish();
    };
    let wait: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      (es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        io.disconnect();
        try {
          sessionStorage.setItem(SEEN + key, '1');
        } catch {
          /* ignore */
        }
        // the card shows blank first, then types
        wait = setTimeout(() => {
          el.classList.add('ti-on');
          raf = requestAnimationFrame(step);
        }, 550);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(wait);
      cancelAnimationFrame(raf);
      finish();
    };
  }, [ref, key]);
}
