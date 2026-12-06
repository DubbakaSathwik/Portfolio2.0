import { useId } from 'react';

/** The Portfolio CMS logo: the DS monogram with an orange edit line and pen nib (2026-12-06). */
export function CmsLogo({ size = 40, className = '' }: { size?: number; className?: string }) {
  const u = useId().replace(/:/g, '');
  const id = (n: string) => `cl-${n}-${u}`;
  return (
    <svg
      className={'c-logo ' + className}
      width={size}
      height={size}
      viewBox="0 0 512 512"
      role="img"
      aria-label="Portfolio CMS"
    >
      <defs>
        <linearGradient id={id('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2c3d4a" />
          <stop offset="1" stopColor="#16212a" />
        </linearGradient>
        <linearGradient id={id('or')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb57e" />
          <stop offset="1" stopColor="#e85d04" />
        </linearGradient>
        <radialGradient id={id('gl')} cx="0.82" cy="0.82" r="0.6">
          <stop offset="0" stopColor="#ff9b51" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff9b51" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${id('bg')})`} />
      <rect width="512" height="512" rx="116" fill={`url(#${id('gl')})`} />
      <text
        x="236"
        y="318"
        textAnchor="middle"
        fontFamily="Space Grotesk, Inter, Arial, sans-serif"
        fontWeight="700"
        fontSize="200"
        letterSpacing="-8"
        fill="#eaefef"
      >
        DS
      </text>
      <rect x="96" y="352" width="190" height="16" rx="8" fill={`url(#${id('or')})`} />
      <g transform="translate(372 372) rotate(45)">
        <path d="M-22 -62 h44 v80 l-22 34 l-22 -34 z" fill={`url(#${id('or')})`} />
        <path d="M0 18 v22" stroke="#16212a" strokeWidth="6" strokeLinecap="round" />
        <circle cx="0" cy="14" r="6" fill="#16212a" />
        <rect x="-22" y="-84" width="44" height="16" rx="5" fill="#eaefef" />
      </g>
    </svg>
  );
}
