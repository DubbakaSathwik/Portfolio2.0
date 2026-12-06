import { describe, expect, it } from 'vitest';
import { BLINDS, blindsPolygon } from '@/components/site/blinds';

/** [left, right, height] of each strip, in %, from a polygon string. */
const strips = (poly: string) => {
  const pts = [...poly.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const out: Array<[number, number, number]> = [];
  for (let i = 0; i < pts.length; i += 4) out.push([pts[i]![0]!, pts[i + 2]![0]!, pts[i + 1]![1]!]);
  return out;
};

describe('vertical blinds theme transition', () => {
  it('10 strips, 55 ms stagger, about 950 ms', () => {
    expect(BLINDS).toEqual({ strips: 10, stagger: 55, total: 950 });
    expect(strips(blindsPolygon(0))).toHaveLength(10);
  });
  it('strips drop from the top: closed at the start, full height at the end', () => {
    for (const [, , h] of strips(blindsPolygon(0))) expect(h).toBe(0);
    for (const [, , h] of strips(blindsPolygon(BLINDS.total))) expect(h).toBe(100);
    // every point of every strip starts at the top edge
    expect(blindsPolygon(300)).toMatch(/^polygon\([\d.]+% 0%/);
  });
  it('strips cover the full width with no gaps (neighbours overlap slightly)', () => {
    const s = strips(blindsPolygon(BLINDS.total));
    expect(s[0]![0]).toBe(0);
    expect(s.at(-1)![1]).toBe(100);
    for (let i = 1; i < s.length; i++) expect(s[i]![0]).toBeLessThan(s[i - 1]![1]);
  });
  it('drops one strip after another, left to right', () => {
    const h = strips(blindsPolygon(300)).map(([, , y]) => y);
    for (let i = 1; i < h.length; i++) expect(h[i]!).toBeLessThanOrEqual(h[i - 1]!);
    expect(h[0]!).toBeGreaterThan(0);
    expect(h[9]).toBe(0);
  });
  it('can run from the right (switching back to light)', () => {
    const h = strips(blindsPolygon(300, true)).map(([, , y]) => y);
    expect(h[9]!).toBeGreaterThan(0);
    expect(h[0]).toBe(0);
  });
});
