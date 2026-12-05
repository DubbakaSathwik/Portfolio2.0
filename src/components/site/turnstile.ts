'use client';
/** Cloudflare Turnstile, shared by the contact form and Wilder's contact helper. */
import { useCallback, useEffect, useRef } from 'react';

export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

type TurnstileApi = {
  render: (
    el: HTMLElement,
    o: { sitekey: string; callback: (t: string) => void; 'expired-callback': () => void; theme?: string },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/**
 * Loads the Turnstile script once and renders a widget into `el` (pass a callback-ref's element,
 * so a re-mounted container gets a fresh widget). Returns a reset function. Does nothing when no
 * site key is configured; the server then skips the check too (see services/guards.ts).
 */
export function useTurnstile(el: HTMLElement | null, onToken: (t: string) => void) {
  const id = useRef<string | null>(null);
  useEffect(() => {
    if (!TURNSTILE_SITE_KEY || !el) return;
    let s: HTMLScriptElement | null = null;
    const mount = () => {
      if (!window.turnstile || id.current) return;
      id.current = window.turnstile.render(el, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: onToken,
        'expired-callback': () => onToken(''),
      });
    };
    if (window.turnstile) mount();
    else {
      s = document.querySelector<HTMLScriptElement>('script[data-turnstile]');
      if (!s) {
        s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.defer = true;
        s.dataset.turnstile = '1';
        document.head.appendChild(s);
      }
      s.addEventListener('load', mount);
    }
    return () => {
      s?.removeEventListener('load', mount);
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
      onToken('');
    };
  }, [el, onToken]);
  return useCallback(() => {
    if (id.current) window.turnstile?.reset(id.current);
  }, []);
}
