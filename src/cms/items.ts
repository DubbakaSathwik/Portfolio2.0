/** Item helpers for list sections (projects, events, …): create, title, duplicate, reorder. */
import type { SectionKey, SiteContent } from '@/lib/content/schema';
import { emptyValue, SECTIONS_UI } from './schema-ui';

export type AnyItem = Record<string, unknown> & { id: string };

export const itemsOf = (c: SiteContent, sec: SectionKey) => c.sections[sec].items as unknown as AnyItem[];

export function itemTitle(sec: SectionKey, it: AnyItem | undefined): string {
  const L = SECTIONS_UI[sec].list;
  if (!L || !it) return '';
  const v = it[L.title];
  return Array.isArray(v) ? v.join(', ') : String(v ?? '');
}

/** A fresh id that satisfies the schema (lowercase, 2–64 chars) and is unique in the document. */
export function newId(c: SiteContent, base: string): string {
  const used = new Set<string>();
  for (const k of Object.keys(c.sections) as SectionKey[]) for (const it of itemsOf(c, k)) used.add(it.id);
  const stem =
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'item';
  let id = stem.length >= 2 ? stem : `${stem}-item`;
  for (let n = 2; used.has(id); n++) id = `${stem}-${n}`;
  return id;
}

export function newItem(c: SiteContent, sec: SectionKey): AnyItem {
  const L = SECTIONS_UI[sec].list!;
  const it: Record<string, unknown> = {};
  for (const f of L.fields) {
    if (f.k === 'note' || f.k === 'art') continue; // optional fields start absent
    it[f.k] = emptyValue(f);
  }
  it[L.title] = 'New ' + L.one;
  if (L.shots) it.shots = [];
  return { ...it, id: newId(c, `${sec}-new`) } as AnyItem;
}

/** Adds a new item at the top of the list (inside an `edit`) and returns its id. */
export function addItem(d: SiteContent, sec: SectionKey): string {
  const it = newItem(d, sec);
  itemsOf(d, sec).unshift(it);
  return it.id;
}

export function duplicateItem(d: SiteContent, sec: SectionKey, id: string): string | null {
  const list = itemsOf(d, sec);
  const i = list.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const L = SECTIONS_UI[sec].list!;
  const copy = structuredClone(list[i]!);
  delete copy.seo; // a copy must not claim the original's link
  copy[L.title] = itemTitle(sec, copy) + ' (copy)';
  copy.id = newId(d, `${list[i]!.id}-copy`);
  list.splice(i + 1, 0, copy);
  return copy.id;
}

export function moveItem(d: SiteContent, sec: SectionKey, id: string, dir: -1 | 1): void {
  const list = itemsOf(d, sec);
  const i = list.findIndex((x) => x.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  [list[i], list[j]] = [list[j]!, list[i]!];
}

export function deleteItem(d: SiteContent, sec: SectionKey, id: string): void {
  const list = itemsOf(d, sec);
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) list.splice(i, 1);
}
