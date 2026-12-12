import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SHARE_MESSAGE, seoSchema } from '@/lib/content/schema';
import { DEFAULT_SEO } from '@/lib/content/defaults';
import { upgradeContent } from '@/lib/content/upgrade';
import {
  loadShareImage,
  ogImageEntry,
  SHARE_IMAGE,
  shareImageHint,
  shareText,
  shareToWhatsApp,
  whatsappLink,
} from '@/components/site/share';

const URL_ = 'https://dubbakasathwik.in';
const png = () => new File([new Uint8Array([1, 2, 3])], 'share.png', { type: 'image/png' });

describe('shareText', () => {
  it('puts the address where {url} is, every time it appears', () => {
    expect(shareText('Look: {url} and again {url}', URL_)).toBe(`Look: ${URL_} and again ${URL_}`);
  });
  it('adds the address at the end when the message forgot it', () => {
    expect(shareText('Hello there', URL_)).toBe(`Hello there\n${URL_}`);
  });
  it('falls back to the default message when it is empty, and caps the length', () => {
    expect(shareText('   ', URL_)).toBe(DEFAULT_SHARE_MESSAGE.replace('{url}', URL_));
    expect(shareText('x'.repeat(2_000), URL_).length).toBe(1_000);
  });
});

describe('whatsappLink', () => {
  it('encodes the message so line breaks and symbols survive', () => {
    const l = whatsappLink('Hi & bye\nhttps://x.in/?a=1');
    expect(l.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(l.split('text=')[1]!)).toBe('Hi & bye\nhttps://x.in/?a=1');
  });
});

describe('shareToWhatsApp', () => {
  const base = { message: 'Hi {url}', url: URL_, title: 'Portfolio' };
  it('phone: shares the image file and the message through the share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const open = vi.fn();
    const img = png();
    const r = await shareToWhatsApp(
      { ...base, image: img },
      { touch: true, canShare: () => true, share, open },
    );
    expect(r).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [img], text: `Hi ${URL_}`, title: 'Portfolio' });
    expect(open).not.toHaveBeenCalled();
  });
  it('computer: opens WhatsApp with the message and the link (WhatsApp shows the preview card)', async () => {
    const open = vi.fn();
    const share = vi.fn();
    const r = await shareToWhatsApp(
      { ...base, image: png() },
      { touch: false, canShare: () => true, share, open },
    );
    expect(r).toBe('opened');
    expect(share).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith(whatsappLink(`Hi ${URL_}`));
  });
  it('phone without file sharing, or without an image: falls back to the link', async () => {
    const open = vi.fn();
    await shareToWhatsApp(
      { ...base, image: png() },
      { touch: true, canShare: () => false, share: vi.fn(), open },
    );
    await shareToWhatsApp(
      { ...base, image: null },
      { touch: true, canShare: () => true, share: vi.fn(), open },
    );
    expect(open).toHaveBeenCalledTimes(2);
  });
  it('closing the share sheet is not an error and opens nothing; other failures use the link', async () => {
    const open = vi.fn();
    const abort = Object.assign(new Error('closed'), { name: 'AbortError' });
    expect(
      await shareToWhatsApp(
        { ...base, image: png() },
        { touch: true, canShare: () => true, share: vi.fn().mockRejectedValue(abort), open },
      ),
    ).toBe('cancelled');
    expect(open).not.toHaveBeenCalled();
    expect(
      await shareToWhatsApp(
        { ...base, image: png() },
        { touch: true, canShare: () => true, share: vi.fn().mockRejectedValue(new Error('x')), open },
      ),
    ).toBe('opened');
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('loadShareImage', () => {
  it('returns the image as a File, or null when it cannot be read', async () => {
    const ok = vi
      .fn()
      .mockResolvedValue(new Response(new Blob([new Uint8Array([1])], { type: 'image/png' })));
    const f = await loadShareImage('/media/img/2026/12/a.png', ok as unknown as typeof fetch);
    expect(f?.type).toBe('image/png');
    expect(f?.name).toBe('share.png');
    expect(await loadShareImage('', ok as unknown as typeof fetch)).toBeNull();
    expect(
      await loadShareImage(
        '/x',
        vi.fn().mockResolvedValue(new Response('no', { status: 404 })) as unknown as typeof fetch,
      ),
    ).toBeNull();
    expect(
      await loadShareImage('/x', vi.fn().mockRejectedValue(new Error('cors')) as unknown as typeof fetch),
    ).toBeNull();
  });
});

describe('share settings in the content', () => {
  it('an older document without `share` still parses and gets the default (no migration needed)', () => {
    const { share: _drop, ...old } = DEFAULT_SEO;
    void _drop;
    const parsed = seoSchema.parse(old);
    expect(parsed.share).toEqual({ on: true, message: DEFAULT_SHARE_MESSAGE });
  });
  it('rejects unknown keys and an over-long message', () => {
    expect(() =>
      seoSchema.parse({ ...DEFAULT_SEO, share: { on: true, message: 'x'.repeat(501) } }),
    ).toThrow();
    expect(() => seoSchema.parse({ ...DEFAULT_SEO, share: { on: true, message: 'x', extra: 1 } })).toThrow();
  });
});

describe('upgradeContent adds the share settings to older documents', () => {
  it('fills them in once, keeps an existing choice, and never changes other fields', () => {
    const old = { seo: { domain: 'https://x.in', ogImage: '' }, sections: {}, settings: {} };
    const up = upgradeContent(old) as { seo: { share?: unknown; domain: string } };
    expect(up.seo.share).toEqual({ on: true, message: DEFAULT_SHARE_MESSAGE });
    expect(up.seo.domain).toBe('https://x.in');
    expect(upgradeContent(up)).toEqual(up); // idempotent
    const mine = { seo: { share: { on: false, message: 'Mine {url}' } }, sections: {}, settings: {} };
    expect((upgradeContent(mine) as typeof mine).seo.share).toEqual({ on: false, message: 'Mine {url}' });
  });
});

describe('the default message', () => {
  it('has several lines, the link once, and keeps its line breaks in the WhatsApp link', () => {
    expect(DEFAULT_SHARE_MESSAGE.split('\n').length).toBeGreaterThan(3);
    expect(DEFAULT_SHARE_MESSAGE.match(/\{url\}/g)).toHaveLength(1);
    expect(DEFAULT_SHARE_MESSAGE.length).toBeLessThanOrEqual(500); // the CMS limit
    const link = whatsappLink(shareText(DEFAULT_SHARE_MESSAGE, URL_));
    expect(link).toContain('%0A'); // newlines survive
    expect(decodeURIComponent(link.split('text=')[1]!)).toContain(`\n${URL_}`);
  });
});

describe('share image details for the big preview card', () => {
  it('declares the size WhatsApp expects and keeps the title as the alt text', () => {
    expect(ogImageEntry('/media/img/a.jpg', 'My site')).toEqual({
      url: '/media/img/a.jpg',
      width: SHARE_IMAGE.width,
      height: SHARE_IMAGE.height,
      alt: 'My site',
    });
  });
  it('says nothing for a good image, and says why for a heavy, small or oddly shaped one', () => {
    expect(shareImageHint(71 * 1024, 1200, 630)).toBe('');
    expect(shareImageHint(384 * 1024, 1200, 630)).toMatch(/384 KB.*300 KB/);
    expect(shareImageHint(20 * 1024, 400, 210)).toMatch(/400 px wide/);
    expect(shareImageHint(100 * 1024, 1000, 1000)).toMatch(/1000 × 1000/);
    expect(shareImageHint(500 * 1024, 300, 300)).toMatch(/KB.*and.*px wide/);
  });
});
