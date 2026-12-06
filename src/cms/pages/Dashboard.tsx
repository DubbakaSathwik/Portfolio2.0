'use client';
/** Dashboard (REQ-102): stats, quick actions, reminders, needs-attention checks, recent activity, visitors. */
import { SECTION_KEYS, type SiteContent } from '@/lib/content/schema';
import { detailEntries } from '@/lib/seo';
import { Icon } from '../icons';
import { addItem } from '../items';
import { useNav } from '../nav';
import { useCms } from '../store';
import {
  fmtWhen,
  useApi,
  type Activity,
  type AnalyticsRow,
  type Health,
  type Note,
  type Snapshot,
} from '../types';
import { dueLabel, dueState, fmtDue } from './Notes';

const ACTION_LABEL: Record<string, string> = {
  'content.publish': 'Published the site',
  'content.import': 'Imported a backup',
  'content.discard': 'Discarded unpublished changes',
  'content.export': 'Exported content',
  'snapshot.restore': 'Restored a restore point',
  'snapshot.create': 'Saved a restore point',
  'media.upload': 'Uploaded',
  'media.delete': 'Deleted a file',
  'message.delete': 'Deleted a message',
  'backup.run': 'Ran a backup',
  'admin.signin': 'Signed in',
};

export function Dashboard() {
  const S = useCms();
  const N = useNav();
  const D = S.c!;
  const health = useApi<Health>('health');
  const notes = useApi<{ items: Note[] }>('notes');
  const snaps = useApi<{ items: Snapshot[] }>('snapshots');
  const act = useApi<{ items: Activity[] }>('activity?limit=6');
  const stats = useApi<{ rows: AnalyticsRow[] }>('analytics?days=7');

  const hr = new Date().getHours();
  const greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const first = (S.user?.displayName ?? D.sections.header.fields.name).split(' ').at(-1) ?? '';
  const totalItems = SECTION_KEYS.reduce((n, k) => n + D.sections[k].items.length, 0);
  const shown = SECTION_KEYS.filter((k) => D.sections[k].on).length;

  const noShots = D.sections.projects.items.filter((p) => !p.shots.length);
  const noFile = D.sections.resume.items.filter((r) => !r.file);
  const integ = health.data?.integrations;
  const attention = [
    noShots.length
      ? {
          t: `${noShots.length} project${noShots.length > 1 ? 's have' : ' has'} no screenshots yet`,
          a: 'Add screenshots',
          go: () => N.go('media'),
        }
      : null,
    !D.sections.press.items.length
      ? {
          t: 'Features & press has no mentions yet, so it is hidden on the site',
          a: 'Add a mention',
          go: () => N.go('section', { sec: 'press' }),
        }
      : null,
    noFile.length
      ? {
          t: `${noFile.length} resume version${noFile.length > 1 ? 's have' : ' has'} no PDF`,
          a: 'Open Resume',
          go: () => N.go('section', { sec: 'resume' }),
        }
      : null,
    S.unread
      ? {
          t: `${S.unread} new message${S.unread > 1 ? 's' : ''} from the contact form`,
          a: 'Open inbox',
          go: () => N.go('messages'),
        }
      : null,
    snaps.data && !snaps.data.items.length
      ? { t: 'No restore point saved yet', a: 'Back up now', go: () => N.go('backup') }
      : null,
    health.data?.database === 'down'
      ? { t: 'The database is not reachable', a: 'Run system check', go: () => N.go('system') }
      : null,
    integ && !integ.ai
      ? {
          t: 'Ask AI is off: no AI key on the server (Groq, NVIDIA or Gemini)',
          a: 'How to connect',
          go: () => N.go('system'),
        }
      : null,
    integ && (!integ.email || !integ.telegram)
      ? {
          t: `Contact messages are not ${!integ.email && !integ.telegram ? 'emailed or sent to Telegram' : !integ.email ? 'emailed' : 'sent to Telegram'} yet`,
          a: 'Fix in System check',
          go: () => N.go('system'),
        }
      : null,
    integ && !integ.humanCheck
      ? {
          t: 'The contact form has no spam check (Firebase App Check) yet',
          a: 'Fix in System check',
          go: () => N.go('system'),
        }
      : null,
  ].filter((x): x is { t: string; a: string; go: () => void } => x !== null);

  const quick = [
    { t: 'Edit hero text', ic: 'home', go: () => N.go('section', { sec: 'hero' }) },
    {
      t: 'Add a project',
      ic: 'code',
      go: () => {
        let id = '';
        S.edit('Projects › added a project', (d) => {
          id = addItem(d, 'projects');
        });
        N.go('section', { sec: 'projects', item: id });
      },
    },
    { t: 'Change bot tour', ic: 'bot', go: () => N.go('bot', { botTab: 'tour' }) },
    { t: 'Ask AI for a bio', ic: 'spark', go: () => N.go('ai') },
    { t: 'SEO & page links', ic: 'globe', go: () => N.go('seo') },
  ];

  const upcoming = (notes.data?.items ?? [])
    .filter((n) => n.type === 'Reminder' && n.due && !n.done)
    .sort((a, b) => String(a.due).localeCompare(String(b.due)))
    .slice(0, 4);
  const rows = stats.data?.rows ?? [];
  const pages = rows.filter((r) => !r.path.startsWith('resume:'));
  const sum = (k: 'views' | 'uniques' | 'downloads', list = rows) => list.reduce((n, r) => n + r[k], 0);
  const pub = health.data?.content?.publishedAt;

  return (
    <>
      <section className="c-hello">
        <p className="c-kick">
          {greet}
          {first ? `, ${first}` : ''}
        </p>
        <h2>Everything on your portfolio, in one place.</h2>
        <p className="c-mut">
          Edit any text, add projects, steer Wilder the bot and publish when you&apos;re ready. Changes stay
          as drafts until you publish.
        </p>
      </section>
      <div className="c-stats">
        <div className="c-stat">
          <b>{SECTION_KEYS.length}</b>
          <small>Editable sections</small>
        </div>
        <div className="c-stat">
          <b>{totalItems}</b>
          <small>Items across sections</small>
        </div>
        <div className="c-stat">
          <b>{shown}</b>
          <small>Sections visible</small>
        </div>
        <div className="c-stat dk">
          <b>{S.changed.length}</b>
          <small>Unpublished changes</small>
        </div>
      </div>
      <h3 className="c-h3">Quick actions</h3>
      <div className="c-quick">
        {quick.map((k) => (
          <button key={k.t} type="button" className="c-qa" onClick={k.go}>
            <span className="c-qi">
              <Icon n={k.ic} />
            </span>
            <b>{k.t}</b>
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
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        ))}
      </div>
      {upcoming.length > 0 && (
        <div className="c-card">
          <div className="c-card-h">
            <h3 className="c-h3">Coming up</h3>
            <button type="button" className="c-link" onClick={() => N.go('notes')}>
              All notes
            </button>
          </div>
          {upcoming.map((n) => (
            <button key={n.id} type="button" className="c-upc" onClick={() => N.go('notes')}>
              <span className={'c-due ' + dueState(n)}>{dueLabel(n)}</span>
              <b>{n.title || 'Untitled'}</b>
              <small>{fmtDue(n.due)}</small>
            </button>
          ))}
        </div>
      )}
      <div className="c-two">
        <div className="c-card">
          <h3 className="c-h3">Needs attention</h3>
          {health.loading && !health.data && <p className="c-mut sm">Checking…</p>}
          {!health.loading && attention.length === 0 && (
            <p className="c-ok">Nothing needs your attention right now.</p>
          )}
          {attention.map((a) => (
            <div key={a.t} className="c-att">
              <span className="c-dot"></span>
              <p>{a.t}</p>
              <button type="button" className="c-link" onClick={a.go}>
                {a.a}
              </button>
            </div>
          ))}
        </div>
        <div className="c-card">
          <h3 className="c-h3">Recent changes</h3>
          {S.log.slice(0, 3).map((r) => (
            <div key={'l' + r.where} className="c-chg">
              <p>{r.where}</p>
              <small>{r.at}</small>
            </div>
          ))}
          {(act.data?.items ?? []).slice(0, S.log.length ? 3 : 6).map((r, i) => (
            <div key={i} className="c-chg">
              <p>
                {ACTION_LABEL[r.action] ?? r.action}
                {r.detail && r.action === 'media.upload' ? ` ${r.detail}` : ''}
              </p>
              <small>{fmtWhen(r.at)}</small>
            </div>
          ))}
          {act.err && <p className="c-err">{act.err}</p>}
          <p className="c-mut sm">Last published: {pub ? fmtWhen(pub) : 'Not yet'}</p>
        </div>
      </div>
      <div className="c-card">
        <div className="c-card-h">
          <h3 className="c-h3">Visitors, last 7 days</h3>
          <button type="button" className="c-link" onClick={() => N.go('analytics')}>
            Open Analytics
          </button>
        </div>
        {stats.err ? (
          <p className="c-err">{stats.err}</p>
        ) : (
          <div className="c-stats">
            <div className="c-stat">
              <b>{sum('views', pages)}</b>
              <small>Page views</small>
            </div>
            <div className="c-stat">
              <b>{sum('uniques', pages)}</b>
              <small>Unique visitors (per day)</small>
            </div>
            <div className="c-stat">
              <b>{sum('downloads')}</b>
              <small>Resume downloads</small>
            </div>
            <div className="c-stat">
              <b>{topPage(pages, D)}</b>
              <small>Most viewed page</small>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function topPage(rows: AnalyticsRow[], D: SiteContent): string {
  const by = new Map<string, number>();
  for (const r of rows) by.set(r.path, (by.get(r.path) ?? 0) + r.views);
  const top = [...by.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!top) return '—';
  if (top[0] === '/') return 'Home';
  const e = detailEntries(D).find((x) => `/${x.kind}/${x.slug}` === top[0]);
  return e ? e.title : top[0];
}
