import { Logo } from '@/components/site/Logo';
import type { Maintenance } from '@/lib/maintenance';
import '@/styles/overrides/maintenance.css';

/**
 * The maintenance page (owner request 2026-12-23): shown for the whole public website while the
 * switch in the CMS is on, and at /maintenance as a preview. The printing-press animation is pure CSS
 * (adapted from a Uiverse.io design by preet_7613) in the site's colours.
 */
export function MaintenancePage({ m }: { m: Pick<Maintenance, 'title' | 'message'> }) {
  return (
    <div className="mt">
      <main className="mt-in">
        <section className="mt-copy">
          <div className="mt-brand">
            <Logo size={44} className="mt-logo" />
            <span>Dubbaka Sathwik</span>
          </div>
          <p className="mt-kick">Scheduled maintenance</p>
          <h1>{m.title}</h1>
          <p className="mt-msg">{m.message}</p>
          <p className="mt-live">
            <i aria-hidden="true" />
            The press is running while we work on the site.
          </p>
        </section>
        <div className="mt-panel" aria-hidden="true">
          <div className="mt-press">
            <div className="sheet"></div>
            <div className="roll"></div>
            <div className="sheet"></div>
            <div className="roll"></div>
            <div className="sheet"></div>
            <div className="roll"></div>
            <div className="sheet"></div>
            <div className="sheet"></div>
            <div className="sheet"></div>
            <div className="sheet"></div>
            <div className="sheet"></div>
            <div className="roll"></div>
          </div>
        </div>
      </main>
      <footer className="mt-foot">© Dubbaka Sathwik</footer>
    </div>
  );
}
