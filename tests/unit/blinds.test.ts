import { describe, expect, it } from 'vitest';
import { BLINDS, blindsPolygon } from '@/components/site/blinds';

/** [left, right] of each strip, in %, from a polygon string. */
const strips = (poly: string) => {
  const nums = [...poly.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)].map((m) => Number(m[1]));
  const out: Array<[number, number]> = [];
  for (let i = 0; i < nums.length; i += 4) out.push([nums[i]!, nums[i + 2]!]);
  return out;
};

describe('vertical blinds theme transition', () => {
  it('10 strips, 55 ms stagger, about 950 ms', () => {
    expect(BLINDS).toEqual({ strips: 10, stagger: 55, total: 950 });
    expect(strips(blindsPolygon(0))).toHaveLength(10);
  });
  it('starts fully closed and ends fully open with no gaps', () => {
    for (const [l, r] of strips(blindsPolygon(0))) expect(r - l).toBe(0);
    const end = strips(blindsPolygon(BLINDS.total));
    expect(end[0]![0]).toBe(0);
    expect(end.at(-1)![1]).toBe(100);
    // neighbours overlap slightly (no seam), never leave a gap
    for (let i = 1; i < end.length; i++) expect(end[i]![0]).toBeLessThan(end[i - 1]![1]);
    for (const [l, r] of end) expect(r - l).toBeGreaterThanOrEqual(10);
  });
  it('opens strips one after another, from each strip’s centre', () => {
    const mid = strips(blindsPolygon(300));
    const widths = mid.map(([l, r]) => r - l);
    for (let i = 1; i < widths.length; i++) expect(widths[i]!).toBeLessThanOrEqual(widths[i - 1]!);
    expect(widths[0]!).toBeGreaterThan(0);
    expect(widths[9]).toBe(0);
    mid.forEach(([l, r], i) => {
      if (r > l) expect((l + r) / 2).toBeCloseTo(i * 10 + 5, 5);
    });
  });
  it('can run from the right (switching back to light)', () => {
    const w = strips(blindsPolygon(300, true)).map(([l, r]) => r - l);
    expect(w[9]!).toBeGreaterThan(0);
    expect(w[0]).toBe(0);
  });
});
