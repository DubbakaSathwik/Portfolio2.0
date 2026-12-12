import type { Metadata } from 'next';
import Link from 'next/link';
import '@/styles/design/notfound.css';
import { Logo } from '@/components/site/Logo';

export const metadata: Metadata = { title: 'Page not found — Dubbaka Sathwik', robots: { index: false } };

/** 404 (REQ-008), ported from NotFound.dc.html. Static on purpose: it must render even if data is unavailable. */
export default function NotFound() {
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
          <div className="nf-box">
            <div className="nf-num" aria-hidden="true">
              <i className="nf-ring" />4<span>0</span>4
            </div>
            <p className="nf-kick">Page not found</p>
            <h1>This page wandered off.</h1>
            <p>The link may be old, or the page has moved. Everything is still here, just a click away.</p>
            <div className="nf-acts">
              <Link className="nf-btn pri" href="/">
                Back to the homepage
              </Link>
              <Link className="nf-btn" href="/#projects">
                See my projects
              </Link>
            </div>
            <div className="nf-links">
              <Link className="nf-link" href="/#about">
                <small>Who I am</small>
                <b>About</b>
              </Link>
              <Link className="nf-link" href="/#projects">
                <small>What I build</small>
                <b>Projects</b>
              </Link>
              <Link className="nf-link" href="/#creative">
                <small>What I design</small>
                <b>Creative</b>
              </Link>
              <Link className="nf-link" href="/#contact">
                <small>Say hello</small>
                <b>Contact</b>
              </Link>
            </div>
          </div>
        </main>
        <footer className="nf-foot">© {2026} Dubbaka Sathwik</footer>
      </div>
    </div>
  );
}
