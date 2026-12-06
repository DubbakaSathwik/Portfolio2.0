/**
 * Light ⇄ dark switch as vertical blinds (owner request 2026-12-06): the viewport is cut into 10
 * equal vertical strips; each strip drops from the top down with a rounded, wave-like edge to show
 * the incoming theme, one after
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
const WAVE = 9; // how far (in % of the height) the middle of a strip leads its edges
const CURVE = 8; // segments in each strip's rounded edge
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
    // Each strip drops from the top down (2026-12-06) with a rounded leading edge, so the
    // staggered strips ripple like a wave (owner: "more smooth, like a wave"). The curve is
    // deepest mid-drop and flattens out as the strip lands, so the end is a clean full cover.
    // Strips overlap their neighbours by a hair: edges that only touch can show a seam.
    const l = Math.max(0, i * w - SEAM);
    const r = Math.min(100, (i + 1) * w + SEAM);
    const h = p * 100;
    const depth = WAVE * Math.sin(Math.PI * p); // 0 at the start and at the end
    const edge: string[] = [];
    for (let j = 0; j <= CURVE; j++) {
      const u = j / CURVE;
      const x = l + (r - l) * u;
      const y = Math.min(100, h + depth * Math.sin(Math.PI * u));
      edge.push(`${pct(x)} ${pct(y)}`);
    }
    pts[i] = `${pct(l)} 0%, ${edge.join(', ')}, ${pct(r)} 0%`;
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
