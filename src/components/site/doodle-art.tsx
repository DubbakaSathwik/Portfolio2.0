/** Doodle artwork, verbatim from the design (Main.dc.html doodles layer). Generated; do not edit. */
import type { ReactElement } from 'react';

export const DOODLE_ART: Record<string, ReactElement> = {
  atom: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="3">
        <ellipse cx="50" cy="50" rx="42" ry="16"></ellipse>
        <ellipse cx="50" cy="50" rx="42" ry="16" transform="rotate(60 50 50)"></ellipse>
        <ellipse cx="50" cy="50" rx="42" ry="16" transform="rotate(120 50 50)"></ellipse>
      </g>
      <circle cx="50" cy="50" r="9" fill="#FF9B51" stroke="currentColor" strokeWidth="3"></circle>
    </svg>
  ),
  hex: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M50 6 88 28v44L50 94 12 72V28z"
        style={{ fill: 'var(--dw)' }}
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinejoin="round"
      ></path>
      <circle cx="42.2" cy="48" r="3.3800000000000003" fill="currentColor"></circle>
      <circle cx="57.8" cy="48" r="3.3800000000000003" fill="currentColor"></circle>
      <path
        d="M43.5 57.1 q6.5 6.5 13.0 0"
        stroke="currentColor"
        strokeWidth="2.8600000000000003"
        fill="none"
        strokeLinecap="round"
      ></path>
    </svg>
  ),
  braces: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect
        x="8"
        y="14"
        width="84"
        height="72"
        rx="22"
        fill="#FF9B51"
        stroke="currentColor"
        strokeWidth="3.5"
      ></rect>
      <path
        d="M40 32c-8 0-8 4-8 10s-2 8-8 8c6 0 8 2 8 8s0 10 8 10M60 32c8 0 8 4 8 10s2 8 8 8c-6 0-8 2-8 8s0 10-8 10"
        fill="none"
        stroke="#1B2731"
        strokeWidth="5"
        strokeLinecap="round"
      ></path>
    </svg>
  ),
  term: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect x="6" y="16" width="88" height="68" rx="12" fill="#25343F"></rect>
      <rect x="6" y="16" width="88" height="16" rx="8" fill="#3A4C5A"></rect>
      <circle cx="18" cy="24" r="3" fill="#FF9B51"></circle>
      <path d="M20 48l12 9-12 9" stroke="#FF9B51" strokeWidth="4" fill="none" strokeLinecap="round"></path>
      <path d="M40 68h22" stroke="#EAEFEF" strokeWidth="4" strokeLinecap="round"></path>
    </svg>
  ),
  db: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="3.5">
        <path d="M18 24v52c0 7 14 12 32 12s32-5 32-12V24" style={{ fill: 'var(--dg)' }}></path>
        <ellipse cx="50" cy="24" rx="32" ry="12" style={{ fill: 'var(--dw)' }}></ellipse>
      </g>
      <path d="M18 50c0 7 14 12 32 12s32-5 32-12" stroke="currentColor" strokeWidth="3" fill="none"></path>
      <circle cx="44" cy="70" r="2.6" fill="currentColor"></circle>
      <circle cx="56" cy="70" r="2.6" fill="currentColor"></circle>
      <path
        d="M45 77 q5 5 10 0"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      ></path>
    </svg>
  ),
  leaf: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M50 92C20 70 22 30 50 8c28 22 30 62 0 84z"
        fill="#9CC58A"
        stroke="currentColor"
        strokeWidth="3.5"
      ></path>
      <path d="M50 20v66" stroke="currentColor" strokeWidth="3"></path>
    </svg>
  ),
  git: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="4" fill="none" strokeLinecap="round">
        <path d="M30 16v68M30 40c0 14 40 6 40 26"></path>
      </g>
      <circle cx="30" cy="16" r="9" fill="#FF9B51" stroke="currentColor" strokeWidth="3.5"></circle>
      <circle
        cx="30"
        cy="84"
        r="9"
        style={{ fill: 'var(--dw)' }}
        stroke="currentColor"
        strokeWidth="3.5"
      ></circle>
      <circle
        cx="70"
        cy="70"
        r="9"
        style={{ fill: 'var(--dg)' }}
        stroke="currentColor"
        strokeWidth="3.5"
      ></circle>
    </svg>
  ),
  bug: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
        <path d="M22 40l-12-6M22 58H8M24 74l-12 8M78 40l12-6M78 58h14M76 74l12 8M40 22l-6-12M60 22l6-12"></path>
      </g>
      <ellipse
        cx="50"
        cy="56"
        rx="28"
        ry="32"
        fill="#FF9B51"
        stroke="currentColor"
        strokeWidth="3.5"
      ></ellipse>
      <path d="M50 26v62" stroke="currentColor" strokeWidth="3"></path>
      <circle cx="44" cy="44" r="2.6" fill="currentColor"></circle>
      <circle cx="56" cy="44" r="2.6" fill="currentColor"></circle>
      <path
        d="M45 51 q5 5 10 0"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      ></path>
    </svg>
  ),
  cloud: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M26 74h50a18 18 0 0 0 0-36 26 26 0 0 0-50-4 20 20 0 0 0 0 40z"
        style={{ fill: 'var(--dw)' }}
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinejoin="round"
      ></path>
      <circle cx="43.4" cy="54" r="2.8600000000000003" fill="currentColor"></circle>
      <circle cx="56.6" cy="54" r="2.8600000000000003" fill="currentColor"></circle>
      <path
        d="M44.5 61.7 q5.5 5.5 11.0 0"
        stroke="currentColor"
        strokeWidth="2.4200000000000004"
        fill="none"
        strokeLinecap="round"
      ></path>
    </svg>
  ),
  gear: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <g transform="translate(50 50)">
        <path
          d="M-8-44h16l3 12 10 4 10-7 11 11-7 10 4 10 12 3v16l-12 3-4 10 7 10-11 11-10-7-10 4-3 12H-8l-3-12-10-4-10 7-11-11 7-10-4-10-12-3V-8l12-3 4-10-7-10 11-11 10 7 10-4z"
          style={{ fill: 'var(--dg)' }}
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinejoin="round"
        ></path>
        <circle r="12" style={{ fill: 'var(--dw)' }} stroke="currentColor" strokeWidth="3.5"></circle>
      </g>
    </svg>
  ),
  py: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect
        x="12"
        y="12"
        width="76"
        height="76"
        rx="20"
        style={{ fill: 'var(--dw)' }}
        stroke="currentColor"
        strokeWidth="3.5"
      ></rect>
      <path
        d="M34 30h22a10 10 0 0 1 10 10v8H40a10 10 0 0 0-10 10v8"
        stroke="#FF9B51"
        strokeWidth="7"
        fill="none"
        strokeLinecap="round"
      ></path>
      <circle cx="66" cy="68" r="6" fill="currentColor"></circle>
    </svg>
  ),
  rocket: (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M50 8c18 12 24 34 18 58H32C26 42 32 20 50 8z"
        style={{ fill: 'var(--dw)' }}
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinejoin="round"
      ></path>
      <circle
        cx="50"
        cy="38"
        r="9"
        style={{ fill: 'var(--dg)' }}
        stroke="currentColor"
        strokeWidth="3.5"
      ></circle>
      <path
        d="M32 52 18 70l16 2M68 52l14 18-16 2"
        style={{ fill: 'var(--dg)' }}
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinejoin="round"
      ></path>
      <path
        d="M42 70l8 22 8-22"
        fill="#FF9B51"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinejoin="round"
      ></path>
    </svg>
  ),
};
