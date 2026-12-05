'use client';
/** Settings (REQ-113): site title and search text, appearance, AI tone, Telegram alerts, account. */
import type { SiteContent } from '@/lib/content/schema';
import { AskAi, Switch, Tags } from '../fields';
import { useNav } from '../nav';
import { useCms } from '../store';
import { useApi, type Health } from '../types';

const TONES = ['Professional', 'Friendly', 'Concise', 'Playful'] as const;
type Alerts = SiteContent['settings']['alerts'];
const ALERTS: Array<[keyof Alerts, string, string]> = [
  ['contact', 'New contact message', 'The full message, as soon as it arrives'],
  ['failures', 'Email delivery failed', 'When the email copy of a message could not be sent'],
  ['publish', 'Site published', 'After every publish from the CMS'],
  ['resumeDownloads', 'Resume downloaded', 'Each time a visitor downloads a resume'],
  ['backups', 'Weekly backup', 'The result of the Monday backup'],
];

export function SettingsPage() {
  const S = useCms();
  const N = useNav();
  const SS = S.c!.settings;
  const health = useApi<Health>('health');
  const set = (what: string, fn: (s: SiteContent['settings']) => void) =>
    S.edit('Settings › ' + what, (d) => fn(d.settings));
  const tg = health.data?.integrations.telegram;

  return (
    <div className="c-two">
      <div className="c-card">
        <h3 className="c-h3">Site &amp; search</h3>
        <div className="c-fld">
          <span className="c-lbl">Site title</span>
          <input
            className="c-in"
            type="text"
            maxLength={120}
            value={SS.siteTitle}
            onChange={(e) => set('Site title', (s) => void (s.siteTitle = e.target.value))}
            aria-label="Site title"
          />
        </div>
        <div className="c-fld">
          <div className="c-fld-h">
            <span className="c-lbl">Search description</span>
            <span className={'c-cnt' + (SS.seoDesc.length > 160 ? ' bad' : '')}>
              {SS.seoDesc.length} / 160
            </span>
            <AskAi
              onClick={() =>
                N.openAi({
                  label: 'Search description (max 160 characters)',
                  title: 'Settings',
                  kind: 'text',
                  current: SS.seoDesc,
                  apply: (v) => set('Search description', (s) => void (s.seoDesc = v.slice(0, 320))),
                })
              }
            />
          </div>
          <textarea
            className="c-area sm"
            maxLength={320}
            value={SS.seoDesc}
            onChange={(e) => set('Search description', (s) => void (s.seoDesc = e.target.value))}
            aria-label="Search description"
          ></textarea>
        </div>
        <div className="c-fld">
          <span className="c-lbl">Keywords</span>
          <Tags
            list={SS.keywords}
            set={(v) => set('Keywords', (s) => void (s.keywords = v))}
            label="keywords"
          />
        </div>
      </div>
      <div className="c-card">
        <h3 className="c-h3">Appearance</h3>
        <div className="c-row">
          <span className="c-row-l">
            Default theme
            <br />
            <small className="c-mut">Visitors who pick a theme keep their choice.</small>
          </span>
          <select
            className="c-in sm"
            value={SS.theme}
            onChange={(e) => set('Default theme', (s) => void (s.theme = e.target.value as 'Light' | 'Dark'))}
            aria-label="Default theme"
          >
            <option value="Light">Light</option>
            <option value="Dark">Dark</option>
          </select>
        </div>
        <div className="c-row">
          <span className="c-row-l">Background doodles</span>
          <Switch
            on={SS.doodles}
            label="Background doodles"
            toggle={() => set('Background doodles', (s) => void (s.doodles = !s.doodles))}
          />
        </div>
        <div className="c-row">
          <span className="c-row-l">
            Animations
            <br />
            <small className="c-mut">Visitors who ask for reduced motion never get them.</small>
          </span>
          <Switch
            on={SS.motion}
            label="Animations"
            toggle={() => set('Animations', (s) => void (s.motion = !s.motion))}
          />
        </div>
      </div>
      <div className="c-card">
        <h3 className="c-h3">AI</h3>
        <div className="c-row">
          <span className="c-row-l">Provider</span>
          <span className={'c-pill' + (health.data?.integrations.ai ? ' ok' : '')}>
            {health.data
              ? health.data.integrations.ai
                ? 'Google Gemini · connected'
                : 'Google Gemini · no key yet'
              : 'Checking…'}
          </span>
        </div>
        <div className="c-row">
          <span className="c-row-l">Writing tone</span>
          <select
            className="c-in sm"
            value={SS.aiTone}
            onChange={(e) =>
              set('AI writing tone', (s) => void (s.aiTone = e.target.value as (typeof TONES)[number]))
            }
            aria-label="Writing tone"
          >
            {TONES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <p className="c-mut sm">
          The API key and model (GEMINI_API_KEY, GEMINI_MODEL) live on your server, never in this page.{' '}
          <button type="button" className="c-link" onClick={() => N.go('system')}>
            Check or change them in System check
          </button>
        </p>
      </div>
      <div className="c-card">
        <h3 className="c-h3">Telegram alerts</h3>
        {health.data && !tg && (
          <p className="c-mut sm">
            Telegram is not set up on the server yet, so no alerts are sent.{' '}
            <button type="button" className="c-link" onClick={() => N.go('system')}>
              How to set it up
            </button>
          </p>
        )}
        <div className="c-row">
          <span className="c-row-l">
            <b>All alerts</b>
          </span>
          <Switch
            on={SS.alerts.master}
            label="All Telegram alerts"
            toggle={() => set('Telegram alerts', (s) => void (s.alerts.master = !s.alerts.master))}
          />
        </div>
        {ALERTS.map(([k, t, sub]) => (
          <div key={k} className="c-row">
            <span className="c-row-l">
              {t}
              <br />
              <small className="c-mut">{sub}</small>
            </span>
            <Switch
              on={SS.alerts[k] && SS.alerts.master}
              label={t}
              toggle={() => set('Telegram alerts › ' + t, (s) => void (s.alerts[k] = !s.alerts[k]))}
            />
          </div>
        ))}
        <p className="c-mut sm">Alert switches take effect after you publish.</p>
      </div>
      <div className="c-card">
        <h3 className="c-h3">Account</h3>
        <div className="c-row">
          <span className="c-row-l">
            Signed in with Google
            <br />
            <small className="c-mut">{S.user?.email}</small>
          </span>
          <button type="button" className="c-btn ghost sm" onClick={() => void S.lock()}>
            Lock now
          </button>
        </div>
        <p className="c-mut sm">
          Only Google accounts with the owner role can open this CMS. Locking signs you out on this device.
        </p>
      </div>
    </div>
  );
}
