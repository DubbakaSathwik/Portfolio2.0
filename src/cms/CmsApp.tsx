'use client';
/**
 * The Portfolio CMS (/cms): the design's Cms.dc.html shell, on real data. Pages live in
 * ./pages; they read the draft from the store and change it with `edit()`, which autosaves.
 */
import Link from 'next/link';
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
} from 'react';
import { parseRich } from '@/lib/content/rich';
import { CodeGate } from './CodeGate';
import { SECTION_KEYS, type SectionKey } from '@/lib/content/schema';
import { THEME_KEY, usePref, writePref } from '@/components/site/prefs';
import { api, busyNow, busySubscribe, errMsg } from './api';
import { Icon } from './icons';
import { CmsLogo } from './Logo';
import { NAV, Nav, parseHash, toHash, type AiTarget, type NavState, type Page } from './nav';
import { SECTIONS_UI } from './schema-ui';
import { CmsProvider, useCms } from './store';
import { usingEmulator } from './firebase';
import { registerCmsWorker } from './push';
import { Dashboard } from './pages/Dashboard';
import { ContentArea } from './pages/Content';
import { BotStudio } from './pages/Bot';
import { MediaPage } from './pages/Media';
import { NotesPage } from './pages/Notes';
import { MessagesPage } from './pages/Messages';
import { BackupPage } from './pages/Backup';
import { SeoPage } from './pages/Seo';
import { AiPage } from './pages/Ai';
import { SettingsPage } from './pages/Settings';
import { SystemPage } from './pages/System';
import { PublishPage } from './pages/Publish';
import { AnalyticsPage } from './pages/Analytics';
import { AlertsPage } from './pages/Alerts';

const CMS_DARK = 'ds-cms-dark';
const isSection = (k: string): k is SectionKey => (SECTION_KEYS as readonly string[]).includes(k);

export function CmsApp() {
  return (
    <CmsProvider>
      <Shell />
    </CmsProvider>
  );
}

function Shell() {
  const S = useCms();
  const darkPref = usePref('local', CMS_DARK);
  const siteTheme = usePref('local', THEME_KEY);
  const dark = darkPref ? darkPref === '1' : siteTheme === 'dark';
  const [nav, setNav] = useState<NavState>({
    page: 'dash',
    sec: 'projects',
    item: null,
    botTab: 'overview',
    seoTab: 'pages',
  });
  const [q, setQ] = useState('');
  const [more, setMore] = useState(false);
  const [ai, setAi] = useState<AiTarget | null>(null);

  // installable CMS (service worker); also lets Chrome offer "Install app"
  useEffect(() => registerCmsWorker(), []);

  // deep links: #section/projects/<id>, #bot/tour …
  useEffect(() => {
    const read = () => {
      const p = parseHash(window.location.hash);
      if (p.sec && !isSection(p.sec)) delete p.sec;
      if (p.page) setNav((n) => ({ ...n, ...p }));
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const apply = useCallback((n: NavState) => {
    setNav(n);
    const h = toHash(n);
    if (window.location.hash !== h) window.history.replaceState(null, '', h);
  }, []);
  const go = useCallback(
    (page: Page, extra: Partial<NavState> = {}) => {
      setMore(false);
      setAi(null);
      setQ('');
      apply({ ...nav, item: null, aiq: undefined, visitor: undefined, ...extra, page });
      document.querySelector('.c-main')?.scrollTo(0, 0);
      window.scrollTo(0, 0);
    },
    [apply, nav],
  );
  const navCtx = useMemo(
    () => ({ ...nav, go, set: (extra: Partial<NavState>) => apply({ ...nav, ...extra }), openAi: setAi }),
    [nav, go, apply],
  );

  if (S.auth === 'code') return <CodeGate />;
  if (S.auth !== 'in') return <Lock />;

  const D = S.c;
  const pageOf = nav.page === 'section' ? 'content' : nav.page;
  const changes = S.changed.length;
  const changesLbl = changes ? `${changes} unpublished` : 'All published';
  const navItems = NAV.map((n) => ({
    ...n,
    cls: 'c-nav-i' + (pageOf === n.id ? ' on' : ''),
    go: () => go(n.id),
    badge: n.id === 'publish' ? String(changes) : n.id === 'messages' ? String(S.unread) : '',
    hasBadge: (n.id === 'publish' && changes > 0) || (n.id === 'messages' && S.unread > 0),
  }));
  const tabs = (['dash', 'content', 'bot', 'notes'] as const).map((id) => {
    const n = NAV.find((x) => x.id === id)!;
    return { ...n, cls: 'c-tab' + (pageOf === id ? ' on' : ''), go: () => go(id), short: n.short ?? n.label };
  });
  const moreOn = [
    'media',
    'messages',
    'analytics',
    'alerts',
    'backup',
    'ai',
    'seo',
    'settings',
    'system',
    'publish',
  ].includes(pageOf);
  const pageTitle =
    nav.page === 'section' ? SECTIONS_UI[nav.sec].name : (NAV.find((n) => n.id === nav.page)?.label ?? '');

  // search across sections, items and pages
  const ql = q.trim().toLowerCase();
  const results: Array<{ t: string; s: string; go: () => void }> =
    ql && D
      ? [
          ...SECTION_KEYS.filter((k) => SECTIONS_UI[k].name.toLowerCase().includes(ql)).map((k) => ({
            t: SECTIONS_UI[k].name,
            s: 'Section',
            go: () => go('section', { sec: k }),
          })),
          ...SECTION_KEYS.flatMap((k) => {
            const L = SECTIONS_UI[k].list;
            if (!L) return [];
            return (D.sections[k].items as Array<Record<string, unknown> & { id: string }>)
              .filter((it) =>
                String(it[L.title] ?? '')
                  .toLowerCase()
                  .includes(ql),
              )
              .map((it) => ({
                t: String(it[L.title]),
                s: SECTIONS_UI[k].name,
                go: () => go('section', { sec: k, item: it.id }),
              }));
          }),
          ...NAV.filter((n) => n.label.toLowerCase().includes(ql)).map((n) => ({
            t: n.label,
            s: 'Page',
            go: () => go(n.id),
          })),
          ...[
            { t: 'robots.txt', tab: 'robots' },
            { t: 'sitemap.xml', tab: 'sitemap' },
            { t: 'llms.txt', tab: 'llms' },
          ]
            .filter((x) => x.t.includes(ql))
            .map((x) => ({ t: x.t, s: 'SEO', go: () => go('seo', { seoTab: x.tab }) })),
        ].slice(0, 8)
      : [];

  const togDark = () => writePref('local', CMS_DARK, dark ? '0' : '1');
  const darkLbl = dark ? 'Light mode' : 'Dark mode';
  const lock = () => void S.lock();

  return (
    <Nav.Provider value={navCtx}>
      <div className={'cms' + (dark ? ' dark' : '')}>
        <ActivityBar saving={S.save === 'saving'} />
        <aside className="c-side">
          <Link className="c-brand" href="/">
            <CmsLogo size={40} />
            <span>
              <b>Portfolio CMS</b>
              <small>{D ? D.seo.domain.replace(/^https?:\/\//, '') : ''}</small>
            </span>
          </Link>
          <nav className="c-nav" aria-label="CMS">
            {navItems.map((n) => (
              <button key={n.id} type="button" className={n.cls} onClick={n.go}>
                <Icon n={n.ic} />
                <span>{n.label}</span>
                {n.hasBadge && <em className="c-badge">{n.badge}</em>}
              </button>
            ))}
          </nav>
          <div className="c-side-card">
            <small>Draft status</small>
            <b>{changesLbl}</b>
            <SaveLine />
            <button type="button" className="c-btn pri sm" onClick={() => go('publish')}>
              Review &amp; publish
            </button>
          </div>
          <div className="c-side-foot">
            <span className="c-ava">{initials(S.user?.displayName ?? S.user?.email ?? 'DS')}</span>
            <span>
              <b>{S.user?.displayName ?? 'Owner'}</b>
              <small>{S.user?.email ?? 'Owner'}</small>
            </span>
            <button type="button" className="c-ib" onClick={lock} aria-label="Lock the CMS">
              <LockIcon />
            </button>
          </div>
        </aside>
        <div className="c-main">
          <header className="c-top">
            <div className="c-top-l">
              <CmsLogo size={34} className="sm" />
              <h1>{pageTitle}</h1>
            </div>
            <div className="c-search">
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
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                placeholder="Search sections, projects, posts…"
                value={q}
                onChange={(e: ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
                aria-label="Search the CMS"
              />
              {results.length > 0 && (
                <div className="c-results">
                  {results.map((r, i) => (
                    <button key={i} type="button" onClick={r.go}>
                      <b>{r.t}</b>
                      <small>{r.s}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="c-top-r">
              <button type="button" className="c-btn ai" aria-label="AI assistant" onClick={() => go('ai')}>
                <Icon n="spark" s={16} />
                <span>AI</span>
              </button>
              <button type="button" className="c-ib" onClick={togDark} aria-label={darkLbl}>
                <MoonIcon />
              </button>
              <a className="c-btn ghost hide-m" href="/" target="_blank" rel="noopener">
                View site
              </a>
              <button type="button" className="c-btn pri" onClick={() => go('publish')}>
                <Icon n="up" s={16} />
                <span className="hide-m">Publish</span>
                {changes > 0 && <em className="c-badge">{changes}</em>}
              </button>
            </div>
          </header>
          <div className="c-page">
            <SaveBanner />
            {/* System check works without content, so it can diagnose why content won't load */}
            {nav.page === 'system' ? (
              <SystemPage />
            ) : !D ? (
              <Loading openSystem={() => go('system')} />
            ) : (
              <>
                {nav.page === 'dash' && <Dashboard />}
                {(nav.page === 'content' || nav.page === 'section') && <ContentArea />}
                {nav.page === 'bot' && <BotStudio />}
                {nav.page === 'media' && <MediaPage />}
                {nav.page === 'notes' && <NotesPage />}
                {nav.page === 'messages' && <MessagesPage />}
                {nav.page === 'analytics' && <AnalyticsPage />}
                {nav.page === 'alerts' && <AlertsPage />}
                {nav.page === 'backup' && <BackupPage />}
                {nav.page === 'seo' && <SeoPage />}
                {nav.page === 'ai' && <AiPage />}
                {nav.page === 'settings' && <SettingsPage />}
                {nav.page === 'publish' && <PublishPage />}
              </>
            )}
          </div>
        </div>

        <nav className="c-tabbar" aria-label="CMS sections">
          {tabs.map((n) => (
            <button key={n.id} type="button" className={n.cls} onClick={n.go}>
              <Icon n={n.ic} />
              <span>{n.short}</span>
            </button>
          ))}
          <button type="button" className={'c-tab' + (moreOn ? ' on' : '')} onClick={() => setMore(!more)}>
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
              <circle cx="5" cy="12" r="1.6" />
              <circle cx="12" cy="12" r="1.6" />
              <circle cx="19" cy="12" r="1.6" />
            </svg>
            <span>More</span>
            {changes > 0 && <em className="c-badge">{changes}</em>}
          </button>
        </nav>

        {more && (
          <div className="c-sheet-wrap">
            <button
              type="button"
              className="c-scrim"
              onClick={() => setMore(false)}
              aria-label="Close menu"
            ></button>
            <div className="c-sheet">
              <span className="c-grab"></span>
              {(
                [
                  ['media', 'image', 'Media'],
                  ['messages', 'inbox', 'Messages'],
                  ['analytics', 'chart', 'Analytics'],
                  ['alerts', 'bell', 'Alerts'],
                  ['backup', 'archive', 'Backup & import'],
                  ['ai', 'spark', 'AI assistant'],
                  ['seo', 'globe', 'SEO & discovery'],
                  ['settings', 'gear', 'Settings'],
                  ['system', 'pulse', 'System check'],
                ] as const
              ).map(([id, ic, l]) => (
                <button key={id} type="button" className="c-mi" onClick={() => go(id)}>
                  <Icon n={ic} s={18} />
                  <span>{l}</span>
                </button>
              ))}
              <button type="button" className="c-mi" onClick={() => go('publish')}>
                <Icon n="up" s={18} />
                <span>Publish</span>
                <em className="c-pill">{changesLbl}</em>
              </button>
              <button type="button" className="c-mi" onClick={togDark}>
                <MoonIcon s={18} />
                <span>{darkLbl}</span>
              </button>
              <a className="c-mi" href="/" target="_blank" rel="noopener">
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
                  <path d="M14 4h6v6M10 14 20 4M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
                </svg>
                <span>View the website</span>
              </a>
              <button type="button" className="c-mi" onClick={lock}>
                <LockIcon />
                <span>Lock the CMS</span>
              </button>
            </div>
          </div>
        )}

        {ai && <AiDrawer t={ai} close={() => setAi(null)} tone={D?.settings.aiTone ?? 'Professional'} />}
        {S.toastMsg && (
          <div className="c-toast" role="status">
            <span>{S.toastMsg}</span>
            {S.toastAction && (
              <button type="button" className="c-toast-act" onClick={S.toastAction.run}>
                {S.toastAction.label}
              </button>
            )}
          </div>
        )}
      </div>
    </Nav.Provider>
  );
}

/** A thin bar across the top while anything is loading or saving (owner request: feedback). */
function ActivityBar({ saving }: { saving: boolean }) {
  const busy = useSyncExternalStore(busySubscribe, busyNow, () => false);
  return <div className={'c-actbar' + (busy || saving ? ' on' : '')} aria-hidden="true" />;
}

const initials = (s: string) =>
  s
    .replace(/@.*/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || 'DS';

function LockIcon() {
  return (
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
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
function MoonIcon({ s = 18 }: { s?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={s}
      height={s}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

/** One line under "Draft status": saving / saved / needs attention. */
function SaveLine() {
  const { save, saveMsg } = useCms();
  const txt =
    save === 'saving'
      ? 'Saving…'
      : save === 'dirty'
        ? 'Unsaved edits…'
        : save === 'saved'
          ? saveMsg
          : save === 'idle'
            ? 'Draft is up to date'
            : 'Not saved: see the note above the page';
  return (
    <small aria-live="polite" className={save === 'saving' ? 'c-spin' : undefined}>
      {txt}
    </small>
  );
}

/** Shown above every page while the draft cannot be saved, with the way out. */
function SaveBanner() {
  const { save, saveMsg, issues, flush, reload } = useCms();
  if (save !== 'invalid' && save !== 'error' && save !== 'conflict') return null;
  return (
    <div className="c-card c-ainote c-banner" role="alert">
      <div style={{ display: 'grid', gap: 8 }}>
        <b>
          {save === 'conflict'
            ? 'Edited somewhere else'
            : save === 'invalid'
              ? 'Some fields need fixing'
              : 'Could not save'}
        </b>
        <span className="c-mut sm">{saveMsg}</span>
        {issues.length > 0 && (
          <ul className="c-ul">
            {issues.map((i, k) => (
              <li key={k}>
                <code>{i.path || 'content'}</code>: {i.message}
              </li>
            ))}
          </ul>
        )}
        <div className="c-step-f">
          {save === 'conflict' ? (
            <button type="button" className="c-btn pri sm" onClick={() => void reload()}>
              Load the latest version
            </button>
          ) : (
            <button type="button" className="c-btn pri sm" onClick={() => void flush()}>
              Try saving again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Loading({ openSystem }: { openSystem: () => void }) {
  const { loadErr, reload } = useCms();
  return (
    <div className="c-card">
      {loadErr ? (
        <>
          <h3 className="c-h3">Could not load your content</h3>
          <p className="c-err">{loadErr}</p>
          <p className="c-mut sm">
            The{' '}
            <button type="button" className="c-link" onClick={openSystem}>
              System check
            </button>{' '}
            page shows which service is failing.
          </p>
          <button type="button" className="c-btn pri sm" onClick={() => void reload()}>
            Try again
          </button>
        </>
      ) : (
        <p className="c-mut">Loading your content…</p>
      )}
    </div>
  );
}

function Lock() {
  const S = useCms();
  const busy = S.auth === 'loading';
  return (
    <div className="cms">
      <div className="c-lock">
        <div className="c-lock-b">
          <CmsLogo size={72} className="lg" />
          <h2>Portfolio CMS</h2>
          <p className="c-mut">{busy ? 'Checking your sign-in…' : 'Sign in to edit your portfolio'}</p>
          {!busy && (
            <button
              type="button"
              className="c-btn pri lg"
              onClick={() => (S.auth === 'denied' ? void S.lock().then(() => S.signIn()) : void S.signIn())}
            >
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
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v8M8 12h8" />
              </svg>
              <span>{S.auth === 'denied' ? 'Use another Google account' : 'Continue with Google'}</span>
            </button>
          )}
          {!busy && usingEmulator && <EmulatorSignIn />}
          {S.authMsg ? (
            <p className="c-err" role="alert">
              {S.authMsg}
            </p>
          ) : (
            <p className="c-mut sm">Only the site owner&apos;s Google account can sign in.</p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Development only (Auth emulator): sign in as any email without Google's popup script. */
function EmulatorSignIn() {
  const S = useCms();
  const [email, setEmail] = useState('owner@example.com');
  return (
    <form
      className="c-row wrap"
      onSubmit={(e) => {
        e.preventDefault();
        void S.lock().then(() => S.signIn(email));
      }}
    >
      <input
        className="c-in"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-label="Emulator email"
      />
      <button type="submit" className="c-btn ghost sm">
        Emulator sign-in
      </button>
    </form>
  );
}

/* ---------- Ask AI drawer (REQ-112): three options from the AI (Groq → NVIDIA → Gemini), applied with one tap ---------- */
const AI_MODES: Record<AiTarget['kind'], string[]> = {
  text: ['Improve', 'Shorten', 'More professional', 'Write for me'],
  rich: ['Improve', 'Add highlights', 'Shorten', 'More professional', 'Write for me'],
  area: ['Improve', 'Shorten', 'More professional', 'Write for me'],
  tags: ['Suggest tags'],
};
const AI_INSTRUCTION: Record<string, string> = {
  Improve: 'Improve the wording and flow. Keep every fact.',
  Shorten: 'Make it noticeably shorter. Keep the key facts.',
  'More professional': 'Rewrite in a more professional, recruiter-friendly tone.',
  'Write for me': 'Write it from scratch from the context. Use [BRACKETS] for facts you do not know.',
  'Add highlights': 'Keep the text; wrap the 1–3 most impressive phrases in ##…## (highlight).',
  'Suggest tags': 'Suggest short, relevant tags (technologies, tools or skills).',
};

function AiDrawer({ t, close, tone }: { t: AiTarget; close: () => void; tone: string }) {
  const { toast } = useCms();
  const [mode, setMode] = useState('');
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const run = async (m: string) => {
    setMode(m);
    setBusy(true);
    setErr('');
    setOut([]);
    try {
      const r = await api<{ options: string[] }>('ai/suggest', {
        method: 'POST',
        body: {
          field: t.label,
          section: t.title,
          current: t.current.slice(0, 6000),
          context: (t.context ?? '').slice(0, 4000),
          instruction: AI_INSTRUCTION[m] ?? m,
          tone,
          kind: t.kind,
        },
      });
      setOut(r.options);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="c-sheet-wrap ai">
      <button type="button" className="c-scrim" onClick={close} aria-label="Close AI"></button>
      <div className="c-sheet c-aid" role="dialog" aria-label="AI suggestions">
        <div className="c-card-h">
          <div>
            <small className="c-kick">AI · {t.title}</small>
            <b className="c-mt">{t.label}</b>
          </div>
          <button type="button" className="c-ib" onClick={close} aria-label="Close">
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
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="c-chips">
          {AI_MODES[t.kind].map((m) => (
            <button
              key={m}
              type="button"
              className={'c-chip' + (mode === m ? ' on' : '')}
              onClick={() => void run(m)}
              disabled={busy}
            >
              {m}
            </button>
          ))}
        </div>
        {!mode && (
          <p className="c-mut sm">Pick what you want and you&apos;ll get three options to choose from.</p>
        )}
        {busy && (
          <>
            <div className="c-prog">
              <i></i>
            </div>
            <p className="c-mut sm">Asking the AI…</p>
          </>
        )}
        {err && <p className="c-err">{err}</p>}
        <div className="c-outs">
          {out.map((o, i) => {
            const tags =
              t.kind === 'tags'
                ? o
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                : [];
            return (
              <div key={i} className="c-out">
                <small className="c-kick">Option {i + 1}</small>
                {t.kind === 'tags' ? (
                  <div className="c-chips">
                    {tags.map((x) => (
                      <span key={x} className="c-tag">
                        {x}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p>
                    {parseRich(o).map((s, k) => (
                      <Fragment key={k}>
                        <span className={s.c}>{s.t}</span>
                      </Fragment>
                    ))}
                  </p>
                )}
                <button
                  type="button"
                  className="c-btn pri sm"
                  onClick={() => {
                    t.apply(o);
                    toast('Applied to ' + t.label);
                    close();
                  }}
                >
                  Use this
                </button>
              </div>
            );
          })}
        </div>
        <p className="c-mut sm">
          Suggestions from the AI. Words in [BRACKETS] are for you to fill in. Check facts before publishing.
        </p>
      </div>
    </div>
  );
}
