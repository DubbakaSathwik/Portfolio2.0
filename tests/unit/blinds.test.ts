import { describe, expect, it } from 'vitest';
import { BLINDS, blindsPolygon } from '@/components/site/blinds';

/** Each strip: its points (x, y in %). Strips are the runs that start and end on the top edge. */
const strips = (poly: string) => {
  const pts = [...poly.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)].map(
    (m) => [Number(m[1]), Number(m[2])] as const,
  );
  const per = pts.length / BLINDS.strips;
  return Array.from({ length: BLINDS.strips }, (_, i) => pts.slice(i * per, (i + 1) * per));
};
const left = (s: ReadonlyArray<readonly [number, number]>) => s[0]![0];
const right = (s: ReadonlyArray<readonly [number, number]>) => s.at(-1)![0];
const low = (s: ReadonlyArray<readonly [number, number]>) => Math.max(...s.map((p) => p[1]));
const edgeY = (s: ReadonlyArray<readonly [number, number]>) => s.slice(1, -1).map((p) => p[1]);

describe('vertical blinds theme transition (wave)', () => {
  it('10 strips, 55 ms stagger, about 950 ms', () => {
    expect(BLINDS).toEqual({ strips: 10, stagger: 55, total: 950 });
    expect(strips(blindsPolygon(0))).toHaveLength(10);
  });
  it('strips drop from the top: closed at the start, full height and flat at the end', () => {
    for (const s of strips(blindsPolygon(0))) expect(low(s)).toBe(0);
    for (const s of strips(blindsPolygon(BLINDS.total))) expect(edgeY(s).every((y) => y === 100)).toBe(true);
    expect(blindsPolygon(300)).toMatch(/^polygon\([\d.]+% 0%/);
  });
  it('mid-drop, each strip has a rounded edge: its middle leads its sides (the wave)', () => {
    const s = strips(blindsPolygon(250))[0]!;
    const ys = edgeY(s);
    const mid = ys[Math.floor(ys.length / 2)]!;
    expect(mid).toBeGreaterThan(ys[0]!);
    expect(mid).toBeGreaterThan(ys.at(-1)!);
  });
  it('strips cover the full width with no gaps (neighbours overlap slightly)', () => {
    const s = strips(blindsPolygon(BLINDS.total));
    expect(left(s[0]!)).toBe(0);
    expect(right(s.at(-1)!)).toBe(100);
    for (let i = 1; i < s.length; i++) expect(left(s[i]!)).toBeLessThan(right(s[i - 1]!));
  });
  it('drops one strip after another, left to right, and can run from the right', () => {
    const h = strips(blindsPolygon(300)).map(low);
    for (let i = 1; i < h.length; i++) expect(h[i]!).toBeLessThanOrEqual(h[i - 1]!);
    expect(h[0]!).toBeGreaterThan(0);
    expect(h[9]).toBe(0);
    const r = strips(blindsPolygon(300, true)).map(low);
    expect(r[9]!).toBeGreaterThan(0);
    expect(r[0]).toBe(0);
  });
});
