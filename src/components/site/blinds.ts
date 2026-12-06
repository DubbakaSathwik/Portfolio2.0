/**
 * Light ⇄ dark switch as vertical blinds (owner request 2026-12-06): the viewport is cut into 10
 * equal vertical strips; each strip drops from the top down to show the incoming theme, one after
 * another with a 55 ms stagger, finishing in about 950 ms.
 *
 * How: the View Transitions API snapshots the page before and after the theme changes, and the
 * new snapshot is revealed with one animated clip-path polygon (all 10 strips in a single shape,
 * in % so it fits any screen). Only the compositor clips; nothing is laid out again, so there are
 * no layout shifts; open strips overlap their neighbours by a hair, so no gap or seam shows.
 * Without View Transitions support, or with reduced motion, the theme simply changes.
 */
export const BLINDS = { strips: 10, stagger: 55, total: 950 } as const;

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const SEAM = 0.08; // % of the viewport width
const pct = (n: number) => `${Math.round(n * 1000) / 1000}%`;

/** The clip-path of the incoming theme at time `t` (ms). `fromRight` reverses the order. */
export function blindsPolygon(t: number, fromRight = false): string {
  const { strips, stagger, total } = BLINDS;
  const each = total - stagger * (strips - 1); // one strip's own opening time
  const w = 100 / strips;
  const pts: string[] = [];
  for (let k = 0; k < strips; k++) {
    const i = fromRight ? strips - 1 - k : k; // stagger order
    const p = ease(Math.min(1, Math.max(0, (t - k * stagger) / each)));
    // Each strip drops from the top edge down to the bottom (owner request 2026-12-06).
    // Strips overlap their neighbours by a hair: edges that only touch can show a seam.
    const l = Math.max(0, i * w - SEAM);
    const r = Math.min(100, (i + 1) * w + SEAM);
    const h = p * 100;
    pts[i] = `${pct(l)} 0%, ${pct(l)} ${pct(h)}, ${pct(r)} ${pct(h)}, ${pct(r)} 0%`;
  }
  return `polygon(${pts.join(', ')})`;
}

type VT = { ready: Promise<void>; finished: Promise<void> };
type DocVT = Document & { startViewTransition?: (cb: () => void) => VT };

let running = false;
/** Runs `commit` (which must update the DOM synchronously) behind the blinds. */
export function blindsSwitch(commit: () => void, toDark: boolean): void {
  const doc = document as DocVT;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduce || running) {
    commit();
    return;
  }
  running = true;
  const vt = doc.startViewTransition(commit);
  vt.ready
    .then(() => {
      const frames = 48;
      const keyframes = Array.from({ length: frames + 1 }, (_, f) => ({
        clipPath: blindsPolygon((f / frames) * BLINDS.total, !toDark),
      }));
      document.documentElement.animate(keyframes, {
        duration: BLINDS.total,
        easing: 'linear', // the easing is inside each strip's keyframes
        fill: 'both',
        pseudoElement: '::view-transition-new(root)',
      });
    })
    .catch(() => {
      /* the theme still changed; only the animation was skipped */
    });
  vt.finished.finally(() => (running = false));
}
