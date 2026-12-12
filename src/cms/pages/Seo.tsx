'use client';
/**
 * SEO & discovery (REQ-111). Every preview here is produced by the same functions that serve
 * /sitemap.xml, /robots.txt, /llms.txt and the pages' JSON-LD, run on the draft, so what you see
 * is exactly what goes live after Publish.
 */
import { useState } from 'react';
import { shareImageHint, shareText, shareToWhatsApp } from '@/components/site/share';
import { AI_BOTS, DEFAULT_SHARE_MESSAGE, type SiteContent } from '@/lib/content/schema';
import { DETAIL_KINDS, slugify } from '@/lib/content/slug';
import {
  buildLlms,
  buildRobots,
  buildSitemap,
  detailEntries,
  itemJsonLd,
  personJsonLd,
  type DetailEntry,
} from '@/lib/seo';
import { errMsg, uploadFile } from '../api';
import { AskAi, Spark, Switch, Tags } from '../fields';
import { itemsOf } from '../items';
import { useNav } from '../nav';
import { useCms } from '../store';

const TABS: Array<[string, string]> = [
  ['pages', 'Page links'],
  ['profile', 'About me (Google & AI)'],
  ['images', 'Images'],
  ['robots', 'robots.txt'],
  ['sitemap', 'sitemap.xml'],
  ['llms', 'llms.txt'],
  ['share', 'Share'],
  ['google', 'Google setup'],
];
type SeoKey = 'slug' | 'title' | 'desc' | 'alt';

export function SeoPage() {
  const S = useCms();
  const N = useNav();
  const D = S.c!;
  const SEO = D.seo;
  const tab = TABS.some(([id]) => id === N.seoTab) ? N.seoTab : 'pages';
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [shareBusy, setShareBusy] = useState(false);
  const entries = detailEntries(D);
  const setSeo = (what: string, fn: (s: SiteContent['seo']) => void) =>
    S.edit('SEO › ' + what, (d) => fn(d.seo));

  /** Uploads the share image (stored like every CMS upload) and fills in its address. */
  const imageSize = async (f: File) => {
    const b = await createImageBitmap(f);
    const d = { width: b.width, height: b.height };
    b.close();
    return d;
  };

  const uploadShare = async (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) {
      S.toast('Use a JPG, PNG, WebP or GIF image.');
      return;
    }
    setShareBusy(true);
    try {
      const r = await uploadFile(f, 'Share image');
      setSeo('share image', (x) => void (x.ogImage = r.url));
      const hint = await imageSize(f)
        .then((d) => shareImageHint(f.size, d.width, d.height))
        .catch(() => '');
      S.toast(hint || 'Share image uploaded. Publish to make it live.');
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setShareBusy(false);
    }
  };

  /** Writes one per-item override; an empty value removes it so the automatic one is used again. */
  const override = (e: DetailEntry, k: SeoKey, v: string, what: string) =>
    S.edit(`${e.title} › ${what}`, (d) => {
      const it = itemsOf(d, DETAIL_KINDS[e.kind].section).find((x) => x.id === e.id);
      if (!it) return;
      const seo = { ...((it.seo as Record<string, string> | undefined) ?? {}) };
      const val = k === 'slug' ? slugify(v) : v;
      if (val) seo[k] = val;
      else delete seo[k];
      if (Object.keys(seo).length) it.seo = seo;
      else delete it.seo;
    });
  const ownSeo = (e: DetailEntry) =>
    (itemsOf(D, DETAIL_KINDS[e.kind].section).find((x) => x.id === e.id)?.seo as
      Partial<Record<SeoKey, string>> | undefined) ?? {};
  const ai = (label: string, title: string, current: string, apply: (v: string) => void, context = '') =>
    N.openAi({ label, title: 'SEO › ' + title, kind: 'text', current, context, apply });

  const cur = entries.find((e) => `${e.kind}/${e.id}` === openKey);
  const withImg = entries.filter((e) => DETAIL_KINDS[e.kind].img);
  const altDone = withImg.filter((e) => ownSeo(e).alt).length;
  const P = SEO.person;
  const pf = (k: 'name' | 'alt' | 'job' | 'school' | 'city' | 'email', label: string) => (
    <div key={k} className="c-fld">
      <span className="c-lbl">{label}</span>
      <input
        className="c-in"
        type={k === 'email' ? 'email' : 'text'}
        value={P[k]}
        onChange={(e) => setSeo('Profile › ' + label, (s) => void (s.person[k] = e.target.value))}
        aria-label={label}
      />
    </div>
  );
  const checks = [
    {
      t: 'Every project, event, creative piece, certificate and article has its own link',
      ok: entries.length > 0,
    },
    { t: `sitemap.xml lists ${entries.length + 1} pages and their photos`, ok: true },
    { t: 'robots.txt points Google to the sitemap', ok: true },
    { t: 'About-me profile (Person schema) on the home page', ok: Boolean(P.name && P.job) },
    { t: 'Google Search Console verified', ok: Boolean(SEO.verify.trim()) },
    { t: `Photo alt text written by you (${altDone} of ${withImg.length})`, ok: altDone === withImg.length },
    { t: 'Default share image set', ok: Boolean(SEO.ogImage) },
  ];

  return (
    <>
      <p className="c-mut">
        Give every project, event, creative piece, certificate and article its own link, so Google and AI
        tools can find, read and show them. Everything here is built from your content and updates when you
        publish.
      </p>
      <div className="c-seg">
        {TABS.map(([id, lb]) => (
          <button
            key={id}
            type="button"
            className={'c-seg-i' + (tab === id ? ' on' : '')}
            onClick={() => N.set({ seoTab: id })}
          >
            {lb}
          </button>
        ))}
      </div>

      {tab === 'pages' && (
        <>
          <div className="c-card">
            <div className="c-row wrap">
              <span className="c-row-l">
                <b>Your domain</b>
                <br />
                <small className="c-mut">{entries.length} pages, plus the home page</small>
              </span>
              <input
                className="c-in"
                style={{ maxWidth: '320px' }}
                type="url"
                value={SEO.domain}
                onChange={(e) =>
                  setSeo('domain', (s) => void (s.domain = e.target.value.trim().replace(/\/+$/, '')))
                }
                aria-label="Domain"
              />
            </div>
          </div>
          <div className="c-split">
            <div className="c-card">
              <h3 className="c-h3">Pages</h3>
              <div className="c-items">
                {entries.map((e) => {
                  const k = `${e.kind}/${e.id}`;
                  const own = ownSeo(e);
                  return (
                    <div key={k} className={'c-item' + (openKey === k ? ' on' : '')}>
                      <button type="button" className="c-item-open" onClick={() => setOpenKey(k)}>
                        <b>{e.title}</b>
                        <small>
                          {DETAIL_KINDS[e.kind].label} · /{e.kind}/{e.slug}
                        </small>
                      </button>
                      <span className={'c-pill' + (own.title || own.desc ? ' ok' : '')}>
                        {own.title || own.desc ? 'Customised' : 'Automatic'}
                      </span>
                    </div>
                  );
                })}
                {!entries.length && (
                  <p className="c-mut sm">
                    No pages yet: add projects, events, creative pieces, certificates or articles.
                  </p>
                )}
              </div>
            </div>
            {cur && (
              <div className="c-editor">
                <div className="c-ed-h">
                  <button type="button" className="c-ib" onClick={() => setOpenKey(null)} aria-label="Close">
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
                  </button>
                  <div>
                    <small>{DETAIL_KINDS[cur.kind].label} page</small>
                    <b>{cur.title}</b>
                  </div>
                </div>
                <div className="c-ed-b">
                  <div className="c-gprev">
                    <small className="c-prev-l">Google preview</small>
                    <span className="c-g-url">{cur.url}</span>
                    <b className="c-g-t">{cur.seoTitle}</b>
                    <p className="c-g-d">{cur.desc}</p>
                  </div>
                  <div className="c-fld">
                    <span className="c-lbl">Page link</span>
                    <div className="c-url">
                      <span>/{cur.kind}/</span>
                      <input
                        className="c-in"
                        type="text"
                        value={ownSeo(cur).slug ?? cur.slug}
                        onChange={(e) => override(cur, 'slug', e.target.value, 'link')}
                        aria-label="Page link"
                      />
                    </div>
                    <small className="c-mut sm">
                      Changing a link breaks old links to this page. Leave it empty to use the title.
                    </small>
                  </div>
                  <div className="c-fld">
                    <div className="c-fld-h">
                      <span className="c-lbl">Search title</span>
                      <span className={'c-cnt' + (cur.seoTitle.length > 60 ? ' bad' : '')}>
                        {cur.seoTitle.length} / 60
                      </span>
                      <AskAi
                        onClick={() =>
                          ai('Search title (max 60 characters)', cur.title, cur.seoTitle, (v) =>
                            override(cur, 'title', v.slice(0, 120), 'search title'),
                          )
                        }
                      />
                    </div>
                    <input
                      className="c-in"
                      type="text"
                      maxLength={120}
                      placeholder={cur.seoTitle}
                      value={ownSeo(cur).title ?? ''}
                      onChange={(e) => override(cur, 'title', e.target.value, 'search title')}
                      aria-label="Search title"
                    />
                  </div>
                  <div className="c-fld">
                    <div className="c-fld-h">
                      <span className="c-lbl">Search description</span>
                      <span className={'c-cnt' + (cur.desc.length > 160 ? ' bad' : '')}>
                        {cur.desc.length} / 160
                      </span>
                      <AskAi
                        onClick={() =>
                          ai('Search description (max 160 characters)', cur.title, cur.desc, (v) =>
                            override(cur, 'desc', v.slice(0, 320), 'search description'),
                          )
                        }
                      />
                    </div>
                    <textarea
                      className="c-area sm"
                      maxLength={320}
                      placeholder={cur.desc}
                      value={ownSeo(cur).desc ?? ''}
                      onChange={(e) => override(cur, 'desc', e.target.value, 'search description')}
                      aria-label="Search description"
                    ></textarea>
                  </div>
                  {DETAIL_KINDS[cur.kind].img && (
                    <div className="c-fld">
                      <div className="c-fld-h">
                        <span className="c-lbl">Photo alt text (Google Images)</span>
                        <AskAi
                          onClick={() =>
                            ai('Alt text describing the main screenshot', cur.title, cur.alt, (v) =>
                              override(cur, 'alt', v.slice(0, 240), 'image alt text'),
                            )
                          }
                        />
                      </div>
                      <input
                        className="c-in"
                        type="text"
                        maxLength={240}
                        placeholder={cur.alt}
                        value={ownSeo(cur).alt ?? ''}
                        onChange={(e) => override(cur, 'alt', e.target.value, 'image alt text')}
                        aria-label="Alt text"
                      />
                    </div>
                  )}
                  <p className="c-mut sm">Empty boxes use the automatic text shown in grey.</p>
                  <div className="c-fld">
                    <span className="c-lbl">
                      Structured data ({DETAIL_KINDS[cur.kind].schema}) · what Google and AI read
                    </span>
                    <pre className="c-code">{JSON.stringify(itemJsonLd(D, cur), null, 2)}</pre>
                  </div>
                </div>
                <div className="c-ed-f">
                  <a
                    className="c-btn ghost sm"
                    href={`/${cur.kind}/${cur.slug}`}
                    target="_blank"
                    rel="noopener"
                  >
                    See it on the site
                  </a>
                  <span className="grow"></span>
                  <button type="button" className="c-btn pri sm" onClick={() => setOpenKey(null)}>
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'profile' && (
        <div className="c-two">
          <div className="c-card">
            <h3 className="c-h3">Who you are</h3>
            {pf('name', 'Name')}
            {pf('alt', 'Also known as')}
            {pf('job', 'Job title')}
            {pf('school', 'College')}
            {pf('city', 'City')}
            {pf('email', 'Contact email')}
            <div className="c-fld">
              <span className="c-lbl">Your profiles (GitHub, LinkedIn…)</span>
              <Tags
                list={P.same}
                set={(v) => setSeo('Profile › links', (s) => void (s.person.same = v.slice(0, 12)))}
                label="profile links"
                placeholder="Paste a link and press Enter"
              />
            </div>
            <div className="c-fld">
              <span className="c-lbl">Known for</span>
              <Tags
                list={P.knows}
                set={(v) => setSeo('Profile › known for', (s) => void (s.person.knows = v))}
                label="known for"
              />
            </div>
          </div>
          <div className="c-col">
            <div className="c-card">
              <div className="c-card-h">
                <h3 className="c-h3">About me, for AI answers</h3>
                <button
                  className="c-aibtn"
                  type="button"
                  onClick={() =>
                    N.openAi({
                      label: 'About me, for AI answers',
                      title: 'SEO',
                      kind: 'area',
                      current: SEO.aiAbout,
                      apply: (v) => setSeo('About me for AI', (s) => void (s.aiAbout = v.slice(0, 2000))),
                    })
                  }
                >
                  <Spark />
                  <span>Polish</span>
                </button>
              </div>
              <p className="c-mut sm">
                When someone asks ChatGPT, Claude, Gemini or Google &quot;who is {P.name}?&quot;, this is the
                summary they read first.
              </p>
              <textarea
                className="c-area"
                maxLength={2000}
                value={SEO.aiAbout}
                onChange={(e) => setSeo('About me for AI', (s) => void (s.aiAbout = e.target.value))}
                aria-label="About me for AI"
              ></textarea>
              <span className="c-cnt">{SEO.aiAbout.length} chars</span>
            </div>
            <div className="c-card">
              <h3 className="c-h3">Person schema on your home page</h3>
              <pre className="c-code">{JSON.stringify(personJsonLd(D), null, 2)}</pre>
            </div>
          </div>
        </div>
      )}

      {tab === 'images' && (
        <>
          <div className="c-card c-ainote">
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
              <rect x="3" y="4" width="18" height="16" rx="2.5" />
              <circle cx="9" cy="10" r="2" />
              <path d="m21 16-5-5-9 9" />
            </svg>
            <p>
              <b>
                {withImg.length ? Math.round((altDone / withImg.length) * 100) : 0}% of photos have your own
                alt text.
              </b>{' '}
              Google Images reads each photo&apos;s alt text, file name and the page around it. Your
              screenshots are listed in the image sitemap so they can show up in Google Images.
            </p>
          </div>
          <div className="c-card">
            {withImg.map((e) => (
              <div key={`${e.kind}/${e.id}`} className="c-fld">
                <div className="c-fld-h">
                  <span className="c-lbl">
                    {e.title} · {DETAIL_KINDS[e.kind].label}
                    {!e.image && ' · no screenshot yet'}
                  </span>
                  <AskAi
                    onClick={() =>
                      ai('Alt text describing the main screenshot', e.title, e.alt, (v) =>
                        override(e, 'alt', v.slice(0, 240), 'image alt text'),
                      )
                    }
                  />
                </div>
                <input
                  className="c-in"
                  type="text"
                  maxLength={240}
                  placeholder={e.alt}
                  value={ownSeo(e).alt ?? ''}
                  onChange={(x) => override(e, 'alt', x.target.value, 'image alt text')}
                  aria-label={`Alt text for ${e.title}`}
                />
              </div>
            ))}
          </div>
        </>
      )}

      {tab === 'robots' && (
        <div className="c-two">
          <div className="c-card">
            <h3 className="c-h3">Who may read your site</h3>
            {AI_BOTS.map(([id, who]) => {
              const on = SEO.bots[id] !== false;
              return (
                <div key={id} className="c-row">
                  <span className="c-row-l">
                    <b>{who}</b>
                    <br />
                    <small className="c-mut">{id}</small>
                  </span>
                  <Switch
                    on={on}
                    label={who}
                    onTxt="Allowed"
                    offTxt="Blocked"
                    toggle={() => setSeo('robots › ' + id, (s) => void (s.bots[id] = !on))}
                  />
                </div>
              );
            })}
            <div className="c-fld">
              <span className="c-lbl">Extra rules</span>
              <textarea
                className="c-area sm mono"
                maxLength={2000}
                value={SEO.extraRobots}
                onChange={(e) => setSeo('robots rules', (s) => void (s.extraRobots = e.target.value))}
                aria-label="Extra robots rules"
              ></textarea>
              <small className="c-mut sm">/cms and /api are always blocked, whatever you write here.</small>
            </div>
          </div>
          <div className="c-card">
            <h3 className="c-h3">robots.txt</h3>
            <pre className="c-code">{buildRobots(D)}</pre>
          </div>
        </div>
      )}

      {tab === 'sitemap' && (
        <div className="c-card">
          <div className="c-card-h">
            <h3 className="c-h3">sitemap.xml</h3>
            <span className="c-pill ok">{entries.length} pages + home</span>
          </div>
          <p className="c-mut sm">
            Built automatically from every visible section&apos;s items, with the first photo of each page for
            Google Images. Hidden sections are left out.
          </p>
          <pre className="c-code">{buildSitemap(D)}</pre>
        </div>
      )}

      {tab === 'llms' && (
        <div className="c-card">
          <div className="c-card-h">
            <h3 className="c-h3">llms.txt</h3>
            <span className="c-pill">For AI assistants</span>
          </div>
          <p className="c-mut sm">
            A plain summary of you plus links to your pages, written for AI tools. Built from &quot;About me,
            for AI answers&quot; and your page descriptions.
          </p>
          <pre className="c-code">{buildLlms(D)}</pre>
        </div>
      )}

      {tab === 'share' && (
        <div className="c-two">
          <div className="c-col">
            <div className="c-card">
              <div className="c-card-h">
                <h3 className="c-h3">Share button (WhatsApp)</h3>
                <Switch
                  on={SEO.share.on}
                  label="Show the share button"
                  toggle={() => setSeo('share button', (x) => void (x.share.on = !x.share.on))}
                />
              </div>
              <p className="c-mut sm">
                Shows a small share button next to &quot;Hire me&quot; on your website. On a phone it opens
                the share sheet with your share image and the message below, ready to send on WhatsApp. On a
                computer it opens WhatsApp with the message and your link, and WhatsApp shows the image as a
                preview card.
              </p>
              <div className="c-fld">
                <div className="c-card-h">
                  <span className="c-lbl">Message</span>
                  <button
                    className="c-aibtn"
                    type="button"
                    onClick={() =>
                      N.openAi({
                        label: 'WhatsApp share message',
                        title: 'SEO › Share',
                        kind: 'text',
                        current: SEO.share.message,
                        context:
                          'This is the message people send on WhatsApp when they share the portfolio website. Keep the placeholder {url} in it exactly once, where the link goes. Short and friendly: one or two sentences, no hashtags, no markdown.',
                        apply: (v) =>
                          setSeo('share message', (x) => void (x.share.message = v.slice(0, 500))),
                      })
                    }
                  >
                    <Spark />
                    <span>Ask AI</span>
                  </button>
                </div>
                <textarea
                  className="c-area"
                  maxLength={500}
                  value={SEO.share.message}
                  onChange={(e) => setSeo('share message', (x) => void (x.share.message = e.target.value))}
                  aria-label="Share message"
                ></textarea>
                <span className="c-cnt">{SEO.share.message.length} / 500</span>
                <small className="c-mut sm">
                  Write <code>{'{url}'}</code> where your link should go. If you leave it out, the link is
                  added at the end.
                </small>
                <div className="c-row wrap">
                  <button
                    type="button"
                    className="c-btn ghost sm"
                    onClick={() =>
                      setSeo('share message', (x) => void (x.share.message = DEFAULT_SHARE_MESSAGE))
                    }
                  >
                    Use the standard message
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="c-col">
            <div className="c-card">
              <h3 className="c-h3">What people receive</h3>
              <div
                style={{
                  background: 'var(--c-soft, #eef2f3)',
                  borderRadius: 14,
                  padding: 12,
                  maxWidth: 360,
                }}
              >
                {SEO.ogImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={SEO.ogImage}
                    alt="Share image preview"
                    style={{ width: '100%', borderRadius: 10, display: 'block', marginBottom: 8 }}
                  />
                ) : (
                  <p className="c-mut sm" style={{ marginBottom: 8 }}>
                    No share image yet: add one under Google setup, so people see a picture.
                  </p>
                )}
                <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 14 }}>
                  {shareText(SEO.share.message, SEO.domain)}
                </div>
              </div>
              <div className="c-row wrap" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="c-btn ghost sm"
                  onClick={() =>
                    void shareToWhatsApp(
                      { message: SEO.share.message, url: SEO.domain, image: null, title: P.name },
                      {
                        touch: false,
                        open: (u) => void window.open(u, '_blank', 'noopener'),
                      },
                    )
                  }
                >
                  Try it on WhatsApp
                </button>
              </div>
              <small className="c-mut sm">
                The preview shows the saved draft. Publish to change the button on your website. Tip: keep the
                share image under about 300 KB, because WhatsApp can skip larger pictures.
              </small>
            </div>
          </div>
        </div>
      )}

      {tab === 'google' && (
        <div className="c-two">
          <div className="c-card">
            <h3 className="c-h3">Checklist</h3>
            {checks.map((c) => (
              <div key={c.t} className={'c-chk' + (c.ok ? ' ok' : '')}>
                <i></i>
                <span>{c.t}</span>
              </div>
            ))}
          </div>
          <div className="c-card">
            <h3 className="c-h3">Connect Google</h3>
            <div className="c-fld">
              <span className="c-lbl">Search Console verification code</span>
              <input
                className="c-in mono"
                type="text"
                placeholder="google-site-verification=…"
                value={SEO.verify}
                onChange={(e) => {
                  // accept the whole <meta> tag or "google-site-verification=…" and keep only the code
                  const raw = e.target.value.trim();
                  const code = (
                    /content="([^"]+)"/.exec(raw)?.[1] ?? raw.replace(/^google-site-verification=/, '')
                  ).replace(/[^A-Za-z0-9_-]/g, '');
                  setSeo('Search Console code', (s) => void (s.verify = code.slice(0, 200)));
                }}
                aria-label="Verification code"
              />
              <small className="c-mut sm">
                In Google Search Console, add your domain, choose the HTML tag method and paste the tag or
                code here. It&apos;s added to your home page when you publish.
              </small>
            </div>
            <div className="c-fld">
              <span className="c-lbl">Default share image</span>
              <div className="c-row wrap">
                <input
                  className="c-in"
                  type="text"
                  placeholder="/media/… or https://…"
                  value={SEO.ogImage}
                  onChange={(e) => setSeo('share image', (x) => void (x.ogImage = e.target.value.trim()))}
                  aria-label="Share image"
                />
                <label className="c-btn ghost sm" aria-disabled={shareBusy}>
                  <span>{shareBusy ? 'Uploading…' : 'Upload image'}</span>
                  <input
                    className="c-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    aria-label="Upload share image"
                    disabled={shareBusy}
                    onChange={(e) => {
                      void uploadShare(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {SEO.ogImage && (
                  <button
                    type="button"
                    className="c-btn ghost sm"
                    onClick={() => setSeo('share image', (x) => void (x.ogImage = ''))}
                  >
                    Remove
                  </button>
                )}
              </div>
              {SEO.ogImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={SEO.ogImage}
                  alt="Share image preview"
                  style={{ marginTop: 10, width: 320, maxWidth: '100%', borderRadius: 12 }}
                />
              )}
              <small className="c-mut sm">
                Shown when a link is shared on WhatsApp, LinkedIn or X. Best size: 1200 × 630 pixels (JPG,
                PNG, WebP or GIF, up to 4 MB). Each item&apos;s own page uses its first screenshot.
              </small>
            </div>
            <p className="c-mut sm">
              After publishing, submit {SEO.domain}/sitemap.xml in Search Console once. Google re-reads it by
              itself after that.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
