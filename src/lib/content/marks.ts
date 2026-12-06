/**
 * The text marks the site understands (src/lib/content/rich.ts), as told to every AI prompt
 * (owner request 2026-12-06: "at every prompt to AI tell it to use them").
 */
export const MARKS_RULE =
  'Formatting: use **text** for bold, ##text## for a highlight (glowing orange, for the 1–3 most important phrases only) and __text__ for underline. No other markdown (no #, *, _ or ` on their own).';
