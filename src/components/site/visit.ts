'use client';
/**
 * Visit beacon (owner choice: full visitor detail with a privacy notice, see /privacy).
 * - a visitor id kept in this browser (localStorage) so return visits can be counted;
 * - a session id (sessionStorage) to group one visit's pages;
 * - one "engaged" signal per session on the first real interaction (scroll, tap, key, pointer),
 *   which is what makes a visit "genuine" and may notify the owner.
 * Nothing here blocks or slows the page; failures are ignored.
 */
const VID = 'ds-vid';
const SID = 'ds-sid';
const ENG = 'ds-engaged';
const DAY = 'ds-seen-day';

const rand = (n: number) => {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
};
function id(store: Storage, key: string, prefix: string, len: number) {
  let v = store.getItem(key);
  if (!v || !new RegExp(`^${prefix}-[a-z0-9]{${len}}$`).test(v)) {
    v = `${prefix}-${rand(len)}`;
    store.setItem(key, v);
  }
  return v;
}
function send(body: Record<string, unknown>): Promise<unknown> {
  return fetch('/api/v1/analytics/visit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

/** Call once per page view with the page's path ("/" or "/projects/<slug>"). Returns a cleanup. */
export function trackVisit(path: string): () => void {
  let visitorId: string;
  let sessionId: string;
  let unique = false;
  try {
    visitorId = id(localStorage, VID, 'v', 20);
    sessionId = id(sessionStorage, SID, 's', 16);
    const day = new Date().toISOString().slice(0, 10);
    unique = localStorage.getItem(DAY) !== day;
    if (unique) localStorage.setItem(DAY, day);
  } catch {
    return () => {}; // storage blocked (private mode settings): nothing is recorded
  }
  const base = {
    visitorId,
    sessionId,
    path,
    screen: `${screen.width}x${screen.height}`,
    viewport: `${innerWidth}x${innerHeight}`,
    lang: (navigator.language || '').slice(0, 35),
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone?.slice(0, 60) ?? '',
    webdriver: navigator.webdriver === true,
    languages: navigator.languages?.length ?? 0,
  };
  // "engaged" waits for the view to be stored: a fast first scroll must not arrive before the visit exists
  const viewed = send({ ...base, event: 'view', referrer: document.referrer.slice(0, 500), unique });

  if (sessionStorage.getItem(ENG) === sessionId) return () => {};
  const events = ['pointerdown', 'keydown', 'scroll', 'wheel', 'touchstart', 'mousemove'] as const;
  let moves = 0;
  const onAny = (e: Event) => {
    if (e.type === 'mousemove' && ++moves < 5) return; // a few real moves, not one synthetic event
    stop();
    try {
      sessionStorage.setItem(ENG, sessionId);
    } catch {
      /* ignore */
    }
    void viewed.then(() => send({ ...base, event: 'engaged' }));
  };
  // capture: scrolls inside an inner scroller do not bubble up to window
  const stop = () => events.forEach((t) => removeEventListener(t, onAny, { capture: true }));
  events.forEach((t) => addEventListener(t, onAny, { passive: true, capture: true }));
  return stop;
}
