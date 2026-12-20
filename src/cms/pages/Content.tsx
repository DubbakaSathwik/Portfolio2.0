'use client';
/** Content (REQ-103): section overview with show/hide and order, section editor, item editor, page nav. */
import { useRef, useState } from 'react';
import { PAGE_SECTIONS, type PageSectionKey, type SectionKey, type SiteContent } from '@/lib/content/schema';
import { SECTION_DOM_ID } from '@/lib/site/view';
import { AiFill } from '../AiFill';
import { FieldEditor, Spark } from '../fields';
import { Icon } from '../icons';
import { addItem, deleteItem, duplicateItem, itemsOf, itemTitle, moveItem } from '../items';
import { useNav } from '../nav';
import { SECTIONS_UI, SHELL_KEYS } from '../schema-ui';
import { useCms } from '../store';

const Up = () => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 15 6-6 6 6" />
  </svg>
);
const Down = () => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);
const Back = () => (
  <svg
    viewBox="0 0 24 24"
    width="18"
    height="18"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="m15 18-6-6 6-6" />
  </svg>
);

const countOf = (c: SiteContent, k: SectionKey) => {
  const d = SECTIONS_UI[k];
  const n = c.sections[k].items.length;
  return d.list ? `${n} ${n === 1 ? d.list.one : d.list.label.toLowerCase()}` : `${d.fields.length} fields`;
};
export const siteAnchor = (k: SectionKey) =>
  k === 'loader' || k === 'header'
    ? '/'
    : k === 'footer'
      ? '/#contact'
      : `/#${SECTION_DOM_ID[k as PageSectionKey]}`;

export function ContentArea() {
  const S = useCms();
  const N = useNav();
  const D = S.c!;
  const all: SectionKey[] = ['loader', 'header', ...D.order, 'footer'];

  const tog = (k: SectionKey) => {
    const hide = D.sections[k].on;
    S.edit(`${SECTIONS_UI[k].name} › ${hide ? 'hidden' : 'shown'}`, (d) => {
      d.sections[k].on = !d.sections[k].on;
    });
    // switches change the draft: visitors see it after Publish (owner report: "not affecting the site")
    S.toast(
      `${SECTIONS_UI[k].name} will be ${hide ? 'hidden from' : 'shown on'} the site when you publish.`,
      {
        label: 'Publish',
        run: () => N.go('publish'),
      },
    );
  };
  const move = (k: PageSectionKey, dir: -1 | 1) =>
    S.edit('Section order', (d) => {
      const i = d.order.indexOf(k);
      const j = i + dir;
      if (j < 0 || j >= d.order.length) return;
      [d.order[i], d.order[j]] = [d.order[j]!, d.order[i]!];
    });

  const card = (k: SectionKey, withOrder: boolean, i = 0) => {
    const d = SECTIONS_UI[k];
    const on = D.sections[k].on;
    return (
      <div key={k} className={'c-sec' + (on ? '' : ' off')}>
        <button type="button" className="c-sec-open" onClick={() => N.go('section', { sec: k })}>
          <span className="c-qi">
            <Icon n={d.icon} />
          </span>
          <span className="c-sec-t">
            <b>{d.name}</b>
            <small>{countOf(D, k)}</small>
          </span>
        </button>
        <div className="c-sec-a">
          {withOrder && (
            <>
              <button
                type="button"
                className="c-ib sm"
                onClick={() => move(k as PageSectionKey, -1)}
                disabled={i === 0}
                aria-label={`Move ${d.name} up`}
              >
                <Up />
              </button>
              <button
                type="button"
                className="c-ib sm"
                onClick={() => move(k as PageSectionKey, 1)}
                disabled={i === PAGE_SECTIONS.length - 1}
                aria-label={`Move ${d.name} down`}
              >
                <Down />
              </button>
            </>
          )}
          <button
            type="button"
            className={'c-switch sm' + (on ? ' on' : '')}
            onClick={() => tog(k)}
            aria-pressed={on}
            aria-label={`Show ${d.name}`}
          >
            <i></i>
          </button>
        </div>
      </div>
    );
  };

  const isSection = N.page === 'section';
  return (
    <div className={'c-cwrap' + (isSection && N.item ? ' narrow' : '')}>
      <div className="c-cmain">
        {!isSection && (
          <>
            <p className="c-mut">
              Tap a section to edit its text and items. Use the switch to hide a section and the arrows to
              change its order on the page.
            </p>
            <h3 className="c-h3">Page sections</h3>
            <div className="c-secs">{D.order.map((k, i) => card(k, true, i))}</div>
            <h3 className="c-h3">Site shell</h3>
            <div className="c-secs">{SHELL_KEYS.map((k) => card(k, false))}</div>
          </>
        )}
        {isSection && <SectionEditor sec={N.sec} tog={() => tog(N.sec)} />}
      </div>
      <aside className="c-rnav" aria-label="Pages to edit">
        <p className="c-rn-h">Pages</p>
        <button
          type="button"
          className={'c-rn-i ov' + (!isSection ? ' on' : '')}
          aria-label="All sections Overview & order" // the text is hidden when the rail is narrow
          onClick={() => N.go('content')}
        >
          <span className="c-rn-ic">
            <Icon n="grid" s={18} />
          </span>
          <span className="c-rn-t">
            <b>All sections</b>
            <small>Overview &amp; order</small>
          </span>
        </button>
        {all.map((k) => {
          const on = D.sections[k].on;
          return (
            <button
              key={k}
              type="button"
              className={'c-rn-i' + (isSection && N.sec === k ? ' on' : '') + (on ? '' : ' off')}
              onClick={() => N.go('section', { sec: k })}
              title={SECTIONS_UI[k].name}
            >
              <span className="c-rn-ic">
                <Icon n={SECTIONS_UI[k].icon} s={18} />
              </span>
              <span className="c-rn-t">
                <b>{SECTIONS_UI[k].name}</b>
                <small>{countOf(D, k)}</small>
              </span>
              <i className={on ? 'c-rn-dot on' : 'c-rn-dot'}></i>
            </button>
          );
        })}
      </aside>
    </div>
  );
}

function SectionEditor({ sec, tog }: { sec: SectionKey; tog: () => void }) {
  const S = useCms();
  const N = useNav();
  const D = S.c!;
  const def = SECTIONS_UI[sec];
  const L = def.list;
  const sd = D.sections[sec];
  const fields = sd.fields as Record<string, unknown>;
  const items = itemsOf(D, sec);
  const idx = N.item ? items.findIndex((x) => x.id === N.item) : -1;
  const item = idx >= 0 ? items[idx] : undefined;
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState<string | null>(null); // id of the item whose AI fill panel is open
  const delT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const putField = (k: string, label: string) => (v: unknown) =>
    S.edit(`${def.name} › ${label}`, (d) => {
      (d.sections[sec].fields as Record<string, unknown>)[k] = v;
    });
  const putItem = (id: string, k: string, label: string) => (v: unknown) =>
    S.edit(`${def.name} › ${itemTitle(sec, item) || 'item'} › ${label}`, (d) => {
      const it = itemsOf(d, sec).find((x) => x.id === id);
      if (!it) return;
      // optional text fields are removed when emptied, so they stay optional in the stored document
      if ((k === 'note' || k === 'art') && v === '') delete it[k];
      else it[k] = v;
    });

  const add = () => {
    let id = '';
    S.edit(`${def.name} › added a ${L!.one}`, (d) => {
      id = addItem(d, sec);
    });
    N.set({ item: id });
  };
  const del = () => {
    if (!item) return;
    if (confirmDel !== item.id) {
      setConfirmDel(item.id);
      S.toast('Tap delete again to remove it');
      clearTimeout(delT.current);
      delT.current = setTimeout(() => setConfirmDel(null), 3000);
      return;
    }
    const name = itemTitle(sec, item);
    S.edit(`${def.name} › removed ${name}`, (d) => deleteItem(d, sec, item.id));
    setConfirmDel(null);
    N.set({ item: null });
  };
  const dup = () => {
    if (!item) return;
    let id: string | null = null;
    S.edit(`${def.name} › duplicated`, (d) => {
      id = duplicateItem(d, sec, item.id);
    });
    if (id) N.set({ item: id });
  };

  return (
    <>
      <div className="c-sbar">
        <button type="button" className="c-btn ghost sm" onClick={() => N.go('content')}>
          <Back />
          <span>All sections</span>
        </button>
        <div className="c-sbar-r">
          <span className="c-mut sm hide-m">{sd.on ? 'Visible on the site' : 'Hidden from the site'}</span>
          <button
            type="button"
            className={'c-switch' + (sd.on ? ' on' : '')}
            onClick={tog}
            aria-pressed={sd.on}
            aria-label="Show this section"
          >
            <i></i>
          </button>
          <a className="c-btn ghost sm" href={siteAnchor(sec)} target="_blank" rel="noopener">
            View on site
          </a>
        </div>
      </div>
      <div className="c-split">
        <div className="c-col">
          <div className="c-card">
            <h3 className="c-h3">Section text</h3>
            {def.fields.map((f) => (
              <FieldEditor
                key={sec + f.k}
                f={f}
                value={fields[f.k]}
                set={putField(f.k, f.label)}
                title={def.name}
                context={fields}
                path={`sections.${sec}.fields.${f.k}`}
              />
            ))}
          </div>
          {L && (
            <div className="c-card">
              <div className="c-card-h">
                <h3 className="c-h3">{L.label}</h3>
                <button type="button" className="c-btn pri sm" onClick={add}>
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                  <span>Add {L.one}</span>
                </button>
              </div>
              <div className="c-items">
                {items.map((it, i) => {
                  const sub = it[L.sub];
                  const bad = S.issues.some((x) => x.path.startsWith(`sections.${sec}.items.${i}.`));
                  return (
                    <div key={it.id} className={'c-item' + (it.id === N.item ? ' on' : '')}>
                      <button type="button" className="c-item-open" onClick={() => N.set({ item: it.id })}>
                        <b>
                          {itemTitle(sec, it) || 'Untitled'}
                          {bad && <span className="c-err-t"> · needs fixing</span>}
                        </b>
                        <small>{Array.isArray(sub) ? sub.slice(0, 4).join(' · ') : String(sub ?? '')}</small>
                      </button>
                      <div className="c-sec-a">
                        <button
                          type="button"
                          className="c-ib sm"
                          disabled={i === 0}
                          onClick={() => S.edit(`${def.name} › order`, (d) => moveItem(d, sec, it.id, -1))}
                          aria-label="Move up"
                        >
                          <Up />
                        </button>
                        <button
                          type="button"
                          className="c-ib sm"
                          disabled={i === items.length - 1}
                          onClick={() => S.edit(`${def.name} › order`, (d) => moveItem(d, sec, it.id, 1))}
                          aria-label="Move down"
                        >
                          <Down />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {items.length === 0 && (
                  <p className="c-mut sm">No {L.label.toLowerCase()} yet. Add the first one.</p>
                )}
              </div>
            </div>
          )}
        </div>
        {L && item && (
          <div className="c-editor">
            <div className="c-ed-h">
              <button
                type="button"
                className="c-ib"
                onClick={() => N.set({ item: null })}
                aria-label="Close editor"
              >
                <Back />
              </button>
              <div>
                <small>
                  {L.one} · {idx + 1} of {items.length}
                </small>
                <b>{itemTitle(sec, item) || 'Untitled'}</b>
              </div>
              <button
                type="button"
                className="c-aibtn"
                style={{ marginLeft: 'auto' }}
                aria-pressed={aiOpen === item.id}
                onClick={() => setAiOpen(aiOpen === item.id ? null : item.id)}
              >
                <Spark />
                <span>AI fill</span>
              </button>
            </div>
            <div className="c-ed-b">
              {aiOpen === item.id && (
                <AiFill
                  key={item.id}
                  list={L}
                  item={item}
                  onClose={() => setAiOpen(null)}
                  onApply={(values, notFound) => {
                    for (const f of L.fields) if (f.k in values) putItem(item.id, f.k, f.label)(values[f.k]);
                    setAiOpen(null);
                    const n = Object.keys(values).length;
                    S.toast(
                      `Filled ${n} field${n === 1 ? '' : 's'}.` +
                        (notFound.length ? ` Left alone: ${notFound.join(', ')}.` : '') +
                        ' Publish to show it.',
                    );
                  }}
                />
              )}
              {aiOpen !== item.id &&
                L.fields.map((f) => (
                  <FieldEditor
                    key={item.id + f.k}
                    f={f}
                    value={item[f.k]}
                    set={putItem(item.id, f.k, f.label)}
                    title={`${def.name} › ${itemTitle(sec, item)}`}
                    context={item}
                    path={`sections.${sec}.items.${idx}.${f.k}`}
                  />
                ))}
              {L.shots && (
                <p className="c-mut sm">
                  {(item.shots as string[]).length} screenshot
                  {(item.shots as string[]).length === 1 ? '' : 's'}.{' '}
                  <button type="button" className="c-link" onClick={() => N.go('media')}>
                    Manage them in Media
                  </button>
                </p>
              )}
            </div>
            <div className="c-ed-f">
              <button type="button" className="c-btn ghost sm" onClick={dup}>
                Duplicate
              </button>
              <button type="button" className="c-btn danger sm" onClick={del}>
                {confirmDel === item.id ? 'Tap again to delete' : 'Delete'}
              </button>
              <button
                type="button"
                className="c-btn pri sm grow"
                onClick={() => {
                  void S.flush();
                  N.set({ item: null });
                }}
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
