import type { CSSProperties, ReactNode } from 'react';
import type { RichPart } from '@/lib/content/rich';
import { parseRich } from '@/lib/content/rich';

/** Rich text as text nodes only (never HTML): `.hl` bold orange, `.bd` bold (design CSS). */
export function Rich({ parts, text }: { parts?: RichPart[]; text?: string }) {
  const p = parts ?? parseRich(text);
  return (
    <>
      {p.map((s, i) => (
        <span key={i} className={s.c}>
          {s.t}
        </span>
      ))}
    </>
  );
}

/** The design's "fancy" button with key corners (anchor or button). */
export function Fancy({
  children,
  href,
  accent,
  sm,
  type,
  onClick,
  className = '',
  ...rest
}: {
  children: ReactNode;
  href?: string;
  accent?: boolean;
  sm?: boolean;
  type?: 'button' | 'submit';
  onClick?: () => void;
  className?: string;
  target?: string;
  rel?: string;
  download?: string | boolean;
  disabled?: boolean;
}) {
  const cls = `fancy ${accent ? 'accent' : ''}${sm ? ' sm' : ''} ${className}`.trim();
  const inner = (
    <>
      <span className="top-key" />
      <span className="text">{children}</span>
      <span className="bottom-key-1" />
      <span className="bottom-key-2" />
    </>
  );
  if (href)
    return (
      <a className={cls} href={href} onClick={onClick} {...rest}>
        {inner}
      </a>
    );
  return (
    <button className={cls} type={type ?? 'button'} onClick={onClick} {...rest}>
      {inner}
    </button>
  );
}

export const ArrowRight = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/** Parses an inline CSS string (as produced by the design's logic) into a React style object. */
export function css(text: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const decl of text.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const k = decl.slice(0, i).trim();
    if (!k) continue;
    const key = k.startsWith('--') ? k : k.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    out[key] = decl.slice(i + 1).trim();
  }
  return out as CSSProperties;
}

/** A real photo for a card / showcase, lazy-loaded; alt text comes from SEO settings or the title. */
export function Photo({ src, alt, className }: { src: string; alt: string; className?: string }) {
  // Plain <img>: images are already sized/compressed uploads; next/image optimisation is disabled
  // (Netlify image CDN not configured) and object-fit cover keeps the design's crop.
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={className ?? 'ph-img'} src={src} alt={alt} loading="lazy" decoding="async" />;
}
