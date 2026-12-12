import { useId } from 'react';

/**
 * The site logo (owner choice, 2026-12-12: "Code & create"): a dark badge with a white D, an orange
 * S and a cursor line. Drawn as vector paths, so it looks the same everywhere, with no font needed.
 * The same drawing is public/logo.svg and public/favicon.svg.
 */
const D =
  'M150.25 330L78.25 330L78.25 301L101.25 301L101.25 184L78.25 184L78.25 155L150.25 155Q185.50 155 203.88 172.88Q222.25 190.75 222.25 226L222.25 226L222.25 259Q222.25 294.25 203.88 312.13Q185.50 330 150.25 330L150.25 330ZM134.25 185L134.25 300L150.75 300Q170.75 300 180 289.50Q189.25 279 189.25 260L189.25 260L189.25 225Q189.25 205.75 180 195.38Q170.75 185 150.75 185L150.75 185L134.25 185Z';
const S =
  'M351.50 333.50L351.50 333.50Q331.25 333.50 315.75 326.25Q300.25 319 291.50 305.50Q282.75 292 282.75 273L282.75 273L282.75 266L315.25 266L315.25 273Q315.25 288.75 325 296.63Q334.75 304.50 351.50 304.50L351.50 304.50Q368.50 304.50 376.88 297.75Q385.25 291 385.25 280.50L385.25 280.50Q385.25 273.25 381.13 268.75Q377 264.25 369.13 261.38Q361.25 258.50 350 256L350 256L344.25 254.75Q326.25 250.75 313.38 244.63Q300.50 238.50 293.63 228.50Q286.75 218.50 286.75 202.50L286.75 202.50Q286.75 186.50 294.38 175.13Q302 163.75 315.88 157.63Q329.75 151.50 348.50 151.50L348.50 151.50Q367.25 151.50 381.88 157.88Q396.50 164.25 404.88 176.88Q413.25 189.50 413.25 208.50L413.25 208.50L413.25 216L380.75 216L380.75 208.50Q380.75 198.50 376.88 192.38Q373 186.25 365.75 183.38Q358.50 180.50 348.50 180.50L348.50 180.50Q333.50 180.50 326.38 186.13Q319.25 191.75 319.25 201.50L319.25 201.50Q319.25 208 322.63 212.50Q326 217 332.75 220Q339.50 223 350 225.25L350 225.25L355.75 226.50Q374.50 230.50 388.38 236.75Q402.25 243 410 253.25Q417.75 263.50 417.75 279.50L417.75 279.50Q417.75 295.50 409.63 307.63Q401.50 319.75 386.63 326.63Q371.75 333.50 351.50 333.50Z';

export function Logo({ size = 38, className, title }: { size?: number; className?: string; title?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2f4252" />
          <stop offset="1" stopColor="#111a22" />
        </linearGradient>
        <linearGradient id={`${id}or`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb57e" />
          <stop offset="1" stopColor="#ff6a00" />
        </linearGradient>
        <radialGradient id={`${id}gl`} cx=".85" cy=".15" r=".7">
          <stop offset="0" stopColor="#ff9b51" stopOpacity=".35" />
          <stop offset="1" stopColor="#ff9b51" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="16" y="16" width="480" height="480" rx="132" fill={`url(#${id}bg)`} />
      <rect x="16" y="16" width="480" height="480" rx="132" fill={`url(#${id}gl)`} />
      <path d={D} fill="#f5f7f8" />
      <path d={S} fill={`url(#${id}or)`} />
      <rect x="120" y="372" width="272" height="22" rx="11" fill={`url(#${id}or)`} />
    </svg>
  );
}
