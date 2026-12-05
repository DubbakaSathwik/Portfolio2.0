/** CSV and Markdown exports of the content (CMS → Backup & import → Export). */
import { plainText } from './rich';
import { PAGE_SECTIONS, type SiteContent } from './schema';

const cell = (v: unknown) =>
  '"' +
  String(
    Array.isArray(v) ? v.join('; ') : v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v,
  ).replace(/"/g, '""') +
  '"';

/** One row per item: section, id and every field, with rich text kept as written. */
export function csvExport(c: SiteContent): string {
  const rows: string[][] = [];
  const keys = new Set<string>();
  for (const k of PAGE_SECTIONS)
    for (const it of c.sections[k].items as Array<Record<string, unknown>>)
      for (const f of Object.keys(it)) keys.add(f);
  const cols = ['id', ...[...keys].filter((k) => k !== 'id' && k !== 'seo').sort()];
  rows.push(['section', ...cols]);
  for (const k of PAGE_SECTIONS)
    for (const it of c.sections[k].items as Array<Record<string, unknown>>)
      rows.push([k, ...cols.map((f) => (it[f] === undefined ? '' : (it[f] as string)))]);
  // Spreadsheet formula injection guard: prefix cells that start with = + - @ with an apostrophe.
  return (
    rows
      .map((r) => r.map((v) => cell(typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v)).join(','))
      .join('\r\n') + '\r\n'
  );
}

export function mdExport(c: SiteContent): string {
  const s = c.sections;
  const out: string[] = [`# ${s.header.fields.name}`, '', `> ${plainText(s.hero.fields.tagline)}`, ''];
  for (const k of c.order) {
    const sec = s[k];
    if (!sec.on) continue;
    const f = sec.fields as Record<string, unknown>;
    out.push(`## ${plainText(String(f.title ?? k))}`, '');
    if (typeof f.lead === 'string' && f.lead) out.push(plainText(f.lead), '');
    for (const it of sec.items as Array<Record<string, unknown>>) {
      const title = plainText(String(it.title ?? it.cat ?? it.label ?? ''));
      const body = plainText(String(it.summary ?? it.short ?? it.desc ?? it.snippet ?? it.value ?? ''));
      out.push(`- **${title}**${body ? `: ${body}` : ''}`);
    }
    out.push('');
  }
  return out.join('\n');
}
