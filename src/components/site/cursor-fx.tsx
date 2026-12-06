'use client';
/**
 * Cursor effects (owner request 2026-12-06), chosen in CMS → Settings → Appearance:
 *  - "doodles": little doodles (stars, hearts, sparkles, squiggles…) fall from the cursor;
 *  - "trail":   a bundle of springy orange lines follows the cursor (after the owner's
 *               useCanvasCursor, rewritten for TypeScript with proper clean-up).
 * Desktop only (fine pointer) and never under reduced motion. One canvas, pointer-events none,
 * paused while the tab is hidden.
 */
import { useEffect } from 'react';

export type CursorMode = 'none' | 'doodles' | 'trail';

export function CursorFx({ mode }: { mode: CursorMode }) {
  useEffect(() => {
    if (mode === 'none' || typeof window === 'undefined') return;
    if (!window.matchMedia('(pointer: fine)').matches) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'cursor-fx';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.remove();
      return;
    }
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(innerWidth * dpr);
      canvas.height = Math.round(innerHeight * dpr);
      canvas.style.width = innerWidth + 'px';
      canvas.style.height = innerHeight + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    const stop = mode === 'doodles' ? doodles(ctx) : trail(ctx);
    window.addEventListener('resize', size);
    return () => {
      stop();
      window.removeEventListener('resize', size);
      canvas.remove();
    };
  }, [mode]);
  return null;
}

/* ---------------- falling doodles ---------------- */
type Doodle = (c: CanvasRenderingContext2D) => void;
const DOODLES: Doodle[] = [
  // star
  (c) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 3 : 7;
      const a = (Math.PI / 5) * i - Math.PI / 2;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.stroke();
  },
  // heart
  (c) => {
    c.beginPath();
    c.moveTo(0, 5);
    c.bezierCurveTo(-8, -1, -4, -8, 0, -3);
    c.bezierCurveTo(4, -8, 8, -1, 0, 5);
    c.stroke();
  },
  // sparkle
  (c) => {
    c.beginPath();
    c.moveTo(0, -7);
    c.quadraticCurveTo(1, -1, 7, 0);
    c.quadraticCurveTo(1, 1, 0, 7);
    c.quadraticCurveTo(-1, 1, -7, 0);
    c.quadraticCurveTo(-1, -1, 0, -7);
    c.stroke();
  },
  // squiggle
  (c) => {
    c.beginPath();
    c.moveTo(-8, 0);
    c.bezierCurveTo(-5, -5, -3, 5, 0, 0);
    c.bezierCurveTo(3, -5, 5, 5, 8, 0);
    c.stroke();
  },
  // circle
  (c) => {
    c.beginPath();
    c.arc(0, 0, 5, 0, Math.PI * 2);
    c.stroke();
  },
  // triangle
  (c) => {
    c.beginPath();
    c.moveTo(0, -6);
    c.lineTo(6, 5);
    c.lineTo(-6, 5);
    c.closePath();
    c.stroke();
  },
  // little cloud
  (c) => {
    c.beginPath();
    c.arc(-3, 1, 3.5, Math.PI * 0.5, Math.PI * 1.5);
    c.arc(1, -2, 4, Math.PI, Math.PI * 2);
    c.arc(4.5, 1, 3, Math.PI * 1.5, Math.PI * 0.5);
    c.closePath();
    c.stroke();
  },
  // code brackets
  (c) => {
    c.beginPath();
    c.moveTo(-3, -6);
    c.lineTo(-7, 0);
    c.lineTo(-3, 6);
    c.moveTo(3, -6);
    c.lineTo(7, 0);
    c.lineTo(3, 6);
    c.stroke();
  },
];
const DOODLE_COLORS = ['#ff9b51', '#e85d04', '#ffb57e', '#f4a261', '#bfc9d1'];

function doodles(ctx: CanvasRenderingContext2D): () => void {
  type P = {
    x: number;
    y: number;
    vx: number;
    vy: number;
    rot: number;
    vr: number;
    life: number;
    max: number;
    d: Doodle;
    col: string;
    s: number;
  };
  const ps: P[] = [];
  let last = 0;
  let raf = 0;
  const onMove = (e: MouseEvent) => {
    const now = performance.now();
    if (now - last < 45 || ps.length > 70) return;
    last = now;
    const max = 70 + Math.random() * 50;
    ps.push({
      x: e.clientX,
      y: e.clientY,
      vx: (Math.random() - 0.5) * 1.2,
      vy: 0.6 + Math.random() * 0.8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.12,
      life: max,
      max,
      d: DOODLES[Math.floor(Math.random() * DOODLES.length)]!,
      col: DOODLE_COLORS[Math.floor(Math.random() * DOODLE_COLORS.length)]!,
      s: 0.9 + Math.random() * 0.7,
    });
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const frame = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i]!;
      p.vy += 0.035; // gravity
      p.vx += (Math.random() - 0.5) * 0.05; // a little flutter
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life--;
      if (p.life <= 0 || p.y > innerHeight + 20) {
        ps.splice(i, 1);
        continue;
      }
      const k = p.life / p.max;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(p.s * (0.6 + 0.4 * k), p.s * (0.6 + 0.4 * k));
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.strokeStyle = p.col;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      p.d(ctx);
      ctx.restore();
    }
    raf = ps.length ? requestAnimationFrame(frame) : 0;
  };
  document.addEventListener('mousemove', onMove, { passive: true });
  return () => {
    document.removeEventListener('mousemove', onMove);
    cancelAnimationFrame(raf);
  };
}

/* ---------------- orange line trail ---------------- */
function trail(ctx: CanvasRenderingContext2D): () => void {
  const E = { friction: 0.5, trails: 20, size: 50, dampening: 0.25, tension: 0.98 };
  type N = { x: number; y: number; vx: number; vy: number };
  const pos = { x: innerWidth / 2, y: innerHeight / 2 };
  // hue drifts gently around orange (owner: "the canvas colour is also orange")
  let phase = Math.random() * Math.PI * 2;
  const hue = () => ((phase += 0.0015), 24 + Math.sin(phase) * 9);
  const lines = Array.from({ length: E.trails }, (_, t) => {
    const spring = 0.4 + (t / E.trails) * 0.025 + 0.1 * Math.random() - 0.02;
    const friction = E.friction + 0.01 * Math.random() - 0.002;
    const nodes: N[] = Array.from({ length: E.size }, () => ({ x: pos.x, y: pos.y, vx: 0, vy: 0 }));
    return { spring, friction, nodes };
  });
  let raf = 0;
  let started = false;
  let idle = 0;
  const step = () => {
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    // "lighter" glows on dark backgrounds but washes out to nothing on light ones
    const dark = !!document.querySelector('.pg.dark');
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    ctx.strokeStyle = `hsla(${Math.round(hue())},100%,${dark ? 55 : 48}%,${dark ? 0.22 : 0.16})`;
    ctx.lineWidth = 1;
    let moving = 0;
    for (const l of lines) {
      let e = l.spring;
      const n0 = l.nodes[0]!;
      n0.vx += (pos.x - n0.x) * e;
      n0.vy += (pos.y - n0.y) * e;
      for (let i = 0; i < l.nodes.length; i++) {
        const t = l.nodes[i]!;
        if (i > 0) {
          const p = l.nodes[i - 1]!;
          t.vx += (p.x - t.x) * e + p.vx * E.dampening;
          t.vy += (p.y - t.y) * e + p.vy * E.dampening;
        }
        t.vx *= l.friction;
        t.vy *= l.friction;
        t.x += t.vx;
        t.y += t.vy;
        moving += Math.abs(t.vx) + Math.abs(t.vy);
        e *= E.tension;
      }
      // smooth curve through the nodes
      let x = l.nodes[0]!.x;
      let y = l.nodes[0]!.y;
      ctx.beginPath();
      ctx.moveTo(x, y);
      let a = 1;
      for (; a < l.nodes.length - 2; a++) {
        const p = l.nodes[a]!;
        const q = l.nodes[a + 1]!;
        x = 0.5 * (p.x + q.x);
        y = 0.5 * (p.y + q.y);
        ctx.quadraticCurveTo(p.x, p.y, x, y);
      }
      const p = l.nodes[a]!;
      const q = l.nodes[a + 1]!;
      ctx.quadraticCurveTo(p.x, p.y, q.x, q.y);
      ctx.stroke();
    }
    // sleep when everything has settled (saves battery); a mouse move wakes it
    idle = moving < 0.5 ? idle + 1 : 0;
    raf = idle > 30 ? 0 : requestAnimationFrame(step);
    if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
  };
  const onMove = (e: MouseEvent) => {
    pos.x = e.clientX;
    pos.y = e.clientY;
    if (!started) {
      started = true;
      for (const l of lines) for (const n of l.nodes) Object.assign(n, { x: pos.x, y: pos.y });
    }
    idle = 0;
    if (!raf && !document.hidden) raf = requestAnimationFrame(step);
  };
  const onVis = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  };
  document.addEventListener('mousemove', onMove, { passive: true });
  document.addEventListener('visibilitychange', onVis);
  return () => {
    document.removeEventListener('mousemove', onMove);
    document.removeEventListener('visibilitychange', onVis);
    cancelAnimationFrame(raf);
  };
}
