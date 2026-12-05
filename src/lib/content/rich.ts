/**
 * Rich-text tags used in content (handoff §4.2):
 *   {bold & highlight}text{bold & highlight}  → bold orange text (no highlighter background)
 *   {bold}text{bold}                          → bold text
 * The legacy backup also contains typos such as `{bold &highlight}` and `{highlight}`;
 * these are accepted too. Output is a list of plain-text parts: callers render them as
 * React text nodes, so no HTML from content can ever be injected.
 */
export type RichPart = { t: string; c: 'tx' | 'hl' | 'bd' };

const HL = /\{\s*bold\s*&\s*highlight\s*\}|\{\s*highlight\s*\}/gi;
const BD = /\{\s*bold\s*\}/gi;

export function parseRich(input: string | null | undefined): RichPart[] {
  const s = String(input ?? '')
    .replace(HL, '\u0001')
    .replace(BD, '\u0002');
  const out: RichPart[] = [];
  let cur: RichPart['c'] = 'tx';
  let buf = '';
  for (const ch of s) {
    if (ch === '\u0001' || ch === '\u0002') {
      if (buf) out.push({ t: buf, c: cur });
      buf = '';
      const mk = ch === '\u0001' ? 'hl' : 'bd';
      cur = cur === mk ? 'tx' : mk;
    } else {
      buf += ch;
    }
  }
  if (buf) out.push({ t: buf, c: cur });
  return out;
}

/** Strips all rich-text markers (for meta descriptions, alt text, search). */
export function plainText(input: string | null | undefined): string {
  return String(input ?? '')
    .replace(HL, '')
    .replace(BD, '');
}

export function firstSentence(input: string | null | undefined): string {
  const p = plainText(input).trim();
  const m = p.match(/^(.+?[.!?])(\s|$)/);
  return m?.[1] ?? p;
}

/** Truncates to `max` characters at a word boundary, adding an ellipsis. */
export function clip(input: string, max: number): string {
  const s = input.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, '') + '…';
}

/** Paragraph blocks for long text. `### heading` lines become headings (blog articles). */
export type Block = { kind: 'h' | 'p'; parts: RichPart[]; text: string };
export function toBlocks(input: string | null | undefined): Block[] {
  const out: Block[] = [];
  const paras = String(input ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/);
  for (const para of paras) {
    let buf: string[] = [];
    const flush = () => {
      const t = buf.join(' ').trim();
      if (t) out.push({ kind: 'p', parts: parseRich(t), text: '' });
      buf = [];
    };
    for (const line of para.split('\n')) {
      const h = line.match(/^\s*#{2,4}\s+(.+)$/);
      if (h) {
        flush();
        out.push({ kind: 'h', parts: [], text: plainText(h[1]).trim() });
      } else buf.push(line.trim());
    }
    flush();
  }
  return out;
}
