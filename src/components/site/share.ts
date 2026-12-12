import { DEFAULT_SHARE_MESSAGE } from '@/lib/content/schema';

/**
 * Share on WhatsApp (owner request 2026-12-12).
 *
 * WhatsApp's link format (wa.me) only carries text, so an image cannot be attached from a link:
 *  - on phones the browser's share sheet can hand WhatsApp the IMAGE FILE and the message together;
 *  - everywhere else WhatsApp is opened with the message and the site link, and WhatsApp itself then
 *    shows a link preview card with the share image (from the page's og:image tag).
 */

/** The message with {url} replaced by the site address (the link is added at the end if it is missing). */
export function shareText(message: string, url: string): string {
  const base = (message || '').trim() || DEFAULT_SHARE_MESSAGE;
  const text = base.includes('{url}') ? base.split('{url}').join(url) : `${base}\n${url}`;
  return text.slice(0, 1_000);
}

export const whatsappLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;

type Deps = {
  /** a phone or tablet (touch first): the share sheet is the better way there */
  touch: boolean;
  canShare?: (data: ShareData) => boolean;
  share?: (data: ShareData) => Promise<void>;
  open: (url: string) => void;
};

const browserDeps = (): Deps => ({
  touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
  canShare: typeof navigator.canShare === 'function' ? navigator.canShare.bind(navigator) : undefined,
  share: typeof navigator.share === 'function' ? navigator.share.bind(navigator) : undefined,
  open: (u) => void window.open(u, '_blank', 'noopener'),
});

/** Fetches the share image once, as a File (null when it cannot be read, e.g. another website blocks it). */
export async function loadShareImage(src: string, fetchFn: typeof fetch = fetch): Promise<File | null> {
  if (!src) return null;
  try {
    const r = await fetchFn(src);
    if (!r.ok) return null;
    const blob = await r.blob();
    const type = blob.type.startsWith('image/') ? blob.type : 'image/jpeg';
    return new File(
      [blob],
      `share.${type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'}`,
      {
        type,
      },
    );
  } catch {
    return null;
  }
}

/**
 * Shares now. Must run inside the click, so the image is fetched in advance (see Header) and passed in.
 * Returns what happened: 'shared' (phone share sheet), 'opened' (WhatsApp link) or 'cancelled'.
 */
export async function shareToWhatsApp(
  o: { message: string; url: string; image: File | null; title: string },
  deps: Deps = browserDeps(),
): Promise<'shared' | 'opened' | 'cancelled'> {
  const text = shareText(o.message, o.url);
  if (deps.touch && o.image && deps.share && deps.canShare?.({ files: [o.image] })) {
    try {
      await deps.share({ files: [o.image], text, title: o.title });
      return 'shared';
    } catch (e) {
      if ((e as { name?: string })?.name === 'AbortError') return 'cancelled';
      // anything else (permission, unsupported): fall back to the link
    }
  }
  deps.open(whatsappLink(text));
  return 'opened';
}

/** The size WhatsApp, LinkedIn and Facebook expect for the big preview card, and the size WhatsApp can skip above. */
export const SHARE_IMAGE = { width: 1200, height: 630, maxBytes: 300 * 1024 } as const;

/** Open Graph image entry: width and height let WhatsApp pick the large card without fetching the image first. */
export function ogImageEntry(url: string, alt: string) {
  return { url, width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt };
}

/** A plain-language hint when a picked share image is unlikely to give the large card, or '' when it looks right. */
export function shareImageHint(bytes: number, width: number, height: number): string {
  const tips: string[] = [];
  if (bytes > SHARE_IMAGE.maxBytes)
    tips.push(`it is ${Math.round(bytes / 1024)} KB (WhatsApp can skip pictures over about 300 KB)`);
  if (width < 600) tips.push(`it is only ${width} px wide (use about 1200 × 630)`);
  else if (height > 0 && Math.abs(width / height - SHARE_IMAGE.width / SHARE_IMAGE.height) > 0.35)
    tips.push(`its shape is ${width} × ${height} (1200 × 630 shows without cropping)`);
  return tips.length ? `Uploaded, but ${tips.join(' and ')}.` : '';
}
