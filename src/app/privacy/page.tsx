import type { Metadata } from 'next';
import Link from 'next/link';
import '@/styles/design/notfound.css';
import '@/styles/overrides/privacy.css';
import { Logo } from '@/components/site/Logo';

export const metadata: Metadata = {
  title: 'Privacy — Dubbaka Sathwik',
  description: 'What this portfolio records about visits, why, and how long it is kept.',
};

/** Privacy notice (owner choice 2026-12-05: full visitor analytics with a clear notice). */
export default function Privacy() {
  return (
    <div className="scr-nf">
      <div className="nf">
        <header className="nf-top">
          <Link className="nf-brand" href="/">
            <Logo size={40} className="nf-logo" />
            <span>Dubbaka Sathwik</span>
          </Link>
          <Link className="nf-btn" href="/#contact">
            Contact
          </Link>
        </header>
        <main className="nf-main">
          <article className="nf-box privacy" style={{ textAlign: 'left', maxWidth: 720 }}>
            <p className="nf-kick">Privacy</p>
            <h1>What this site records</h1>
            <p>
              This is a personal portfolio. To understand who visits and to keep the contact form free of
              spam, it records some information about each visit. It is used only by me, never sold or shared,
              and deleted automatically after 180 days.
            </p>
            <h2>On every visit</h2>
            <ul>
              <li>
                A random visitor ID stored in your browser, so return visits can be counted. No cookies are
                used.
              </li>
              <li>Your IP address and the approximate location it suggests (city, region, country).</li>
              <li>Device type, browser, operating system, screen size, language and time zone.</li>
              <li>The pages you open, when, and the site that linked you here (without its query string).</li>
              <li>Whether the visit looks like a real person or an automated program.</li>
            </ul>
            <h2>When you send a message</h2>
            <ul>
              <li>
                Your name, email, optional phone number and message, kept in my inbox and emailed and sent to
                me on Telegram.
              </li>
              <li>
                A spam check by Google reCAPTCHA (through Firebase App Check), loaded only when you send.
                Google’s{' '}
                <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">
                  Privacy Policy
                </a>{' '}
                and{' '}
                <a href="https://policies.google.com/terms" target="_blank" rel="noopener noreferrer">
                  Terms
                </a>{' '}
                apply to it.
              </li>
            </ul>
            <h2>Your choices</h2>
            <ul>
              <li>
                Clearing this site’s data in your browser removes the visitor ID; you will then be counted as
                a new visitor.
              </li>
              <li>
                To see or delete what was recorded about you, use the{' '}
                <Link href="/#contact">contact form</Link> and I will remove it.
              </li>
            </ul>
            <div className="nf-acts">
              <Link className="nf-btn pri" href="/">
                Back to the portfolio
              </Link>
            </div>
          </article>
        </main>
      </div>
    </div>
  );
}
