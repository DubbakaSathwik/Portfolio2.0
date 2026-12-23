'use client';
/** Settings (REQ-113): site title and search text, appearance, AI tone, website AI, a link to Alerts, account. */
import type { SiteContent } from '@/lib/content/schema';
import { AskAi, Switch, Tags } from '../fields';
import { useNav } from '../nav';
import { useCms } from '../store';
import { useState } from 'react';
import { SITE_AI_PER_HOUR, type SiteAiSettings } from '@/lib/siteai';
import { api, errMsg } from '../api';
import { useApi, type Health } from '../types';
import { MaintenanceCard } from './Maintenance';
import { SecurityCard } from './Security';

const TONES = ['Professional', 'Friendly', 'Concise', 'Playful'] as const;
export function SettingsPage() {
  const S = useCms();
  const N = useNav();
  const SS = S.c!.settings;
  const health = useApi<Health>('health');
  const set = (what: string, fn: (s: SiteContent['settings']) => void) =>
    S.edit('Settings › ' + what, (d) => fn(d.settings));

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
            Cursor effect
            <br />
            <small className="c-mut">On computers only (phones have no cursor).</small>
          </span>
          <select
            className="c-in sm"
            value={SS.cursor ?? 'doodles'}
            onChange={(e) =>
              set('Cursor effect', (s) => void (s.cursor = e.target.value as 'none' | 'doodles' | 'trail'))
            }
            aria-label="Cursor effect"
          >
            <option value="doodles">Falling doodles</option>
            <option value="trail">Orange line trail</option>
            <option value="none">None</option>
          </select>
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
                ? 'Connected (Groq → NVIDIA → Gemini)'
                : 'No AI key yet'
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
          The AI keys and models (GROQ_*, NVIDIA_*, GEMINI_*) live on your server, never in this page.{' '}
          <button type="button" className="c-link" onClick={() => N.go('system')}>
            Check or change them in System check
          </button>
        </p>
      </div>
      <SiteAiCard />
      <div className="c-card">
        <h3 className="c-h3">Alerts</h3>
        <p className="c-mut sm">
          Telegram and phone notifications (visitors, messages, security, publishing…) have their own page,
          and changes there apply immediately.
        </p>
        <button type="button" className="c-btn ghost sm" onClick={() => N.go('alerts')}>
          Open Alerts
        </button>
      </div>
      <SecurityCard />
      <MaintenanceCard />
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

type SiteAi = {
  settings: SiteAiSettings;
  providers: Array<{ id: string; label: string; model: string }>;
  answeredToday: number;
};
/** Website AI (owner request 2026-12-05): the visitors' chat box. Applies at once (no publish). */
function SiteAiCard() {
  const S = useCms();
  const N = useNav();
  const r = useApi<SiteAi>('site-ai');
  const [cap, setCap] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (v: SiteAiSettings) => {
    setSaving(true);
    try {
      await api('site-ai', { method: 'PUT', body: v });
      await r.reload();
      setCap(null);
      S.toast(v.enabled ? 'Website AI saved. The site updates in a few seconds.' : 'Website AI is off');
    } catch (e) {
      S.toast(errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const d = r.data;
  return (
    <div className="c-card">
      <h3 className="c-h3">Website AI</h3>
      <p className="c-mut sm">
        A chat box on your site where visitors ask about you. It reads only your published content: it first
        picks the sections a question needs, then answers from them and shows which ones it used.
      </p>
      {r.err && <p className="c-err">{r.err}</p>}
      {d && (
        <>
          <div className="c-row">
            <span className="c-row-l">
              Show the chat on the site
              <br />
              <small className="c-mut">
                {d.providers.length
                  ? `Answers with ${d.providers.map((p) => p.label).join(' → ')}`
                  : 'No AI key on the server yet, so the chat stays hidden'}
              </small>
            </span>
            <Switch
              on={d.settings.enabled}
              label="Show the website AI chat"
              toggle={() => void save({ ...d.settings, enabled: !d.settings.enabled })}
            />
          </div>
          <div className="c-row wrap">
            <span className="c-row-l">
              Questions per day (all visitors)
              <br />
              <small className="c-mut">
                {d.answeredToday} answered today · each visitor can ask {SITE_AI_PER_HOUR} per hour
              </small>
            </span>
            <input
              className="c-in sm num"
              type="number"
              min={0}
              max={5000}
              value={cap ?? String(d.settings.dailyCap)}
              onChange={(e) => setCap(e.target.value)}
              aria-label="Questions per day"
            />
            <button
              type="button"
              className="c-btn ghost sm"
              disabled={saving || cap === null || cap === String(d.settings.dailyCap)}
              onClick={() =>
                void save({
                  ...d.settings,
                  dailyCap: Math.max(0, Math.min(5000, Math.round(Number(cap) || 0))),
                })
              }
            >
              {saving ? <span className="c-spin">Saving…</span> : 'Save'}
            </button>
          </div>
          {!d.providers.length && (
            <button type="button" className="c-link" onClick={() => N.go('system')}>
              See which keys are missing in System check
            </button>
          )}
        </>
      )}
    </div>
  );
}
