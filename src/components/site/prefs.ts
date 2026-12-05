'use client';
/**
 * Visitor preferences kept in browser storage, read with useSyncExternalStore so the server
 * render (defaults) and the client agree without effects or hydration mismatches.
 */
import { useSyncExternalStore } from 'react';

export const THEME_KEY = 'ds-theme';
export const LOADER_KEY = 'ds-loader-seen';
const EVT = 'ds-prefs';

const subscribe = (cb: () => void) => {
  window.addEventListener('storage', cb);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(EVT, cb);
  };
};
const read = (store: 'local' | 'session', key: string): string | null => {
  try {
    return (store === 'local' ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
};
export function writePref(store: 'local' | 'session', key: string, value: string): void {
  try {
    (store === 'local' ? localStorage : sessionStorage).setItem(key, value);
  } catch {
    /* storage unavailable: preference lasts for this page view only */
  }
  window.dispatchEvent(new Event(EVT));
}

/** Any stored preference (null when unset or storage is unavailable). */
export function usePref(store: 'local' | 'session', key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(store, key),
    () => null,
  );
}

/** 'dark' | 'light' | null (no saved choice → site default). */
export function useStoredTheme(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read('local', THEME_KEY),
    () => null,
  );
}

/** True when the loader should not run: already seen this session, or reduced motion. */
export function useLoaderSkipped(): boolean {
  return useSyncExternalStore(
    subscribe,
    () =>
      Boolean(read('session', LOADER_KEY)) || window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
}
