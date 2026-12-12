import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { metadata } from '@/app/layout';

/**
 * Google's icon crawler wants /favicon.ico and square PNGs in multiples of 48 px. With only an SVG it
 * went on showing the previous site's icon, so the full set of the current logo is checked in.
 */
const pub = (f: string) => readFileSync(path.join(process.cwd(), 'public', f));
const pngSize = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];

describe('favicons', () => {
  it('ship square PNGs of the right sizes', () => {
    for (const [file, px] of [
      ['favicon-48x48.png', 48],
      ['favicon-96x96.png', 96],
      ['favicon-192x192.png', 192],
      ['apple-touch-icon.png', 180],
    ] as const) {
      const b = pub(file);
      expect(b.subarray(1, 4).toString(), file).toBe('PNG');
      expect(pngSize(b), file).toEqual([px, px]);
    }
  });
  it('ship a real favicon.ico (16, 32 and 48 px)', () => {
    const b = pub('favicon.ico');
    expect(b.readUInt16LE(2)).toBe(1); // type: icon
    const n = b.readUInt16LE(4);
    expect(n).toBe(3);
    const sizes = Array.from({ length: n }, (_, i) => b.readUInt8(6 + 16 * i));
    expect(sizes).toEqual([16, 32, 48]);
  });
  it('are declared in the page metadata', () => {
    const icons = JSON.stringify(metadata.icons);
    for (const u of [
      '/favicon.ico',
      '/favicon-48x48.png',
      '/favicon-96x96.png',
      '/favicon-192x192.png',
      '/apple-touch-icon.png',
      '/favicon.svg',
    ])
      expect(icons).toContain(u);
  });
});
