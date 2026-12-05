'use client';
/**
 * The design's contact form, wired to POST /api/v1/contact (REQ-014): client checks mirror the
 * server's Zod rules, the server's field errors are shown next to each field, Cloudflare
 * Turnstile runs when a site key is configured, and success is only shown after the server
 * stored the message.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Fancy } from './ui';

const TYPES = ['Internship opportunity', 'Web development', 'AI tool', 'Poster or creative design', 'Video editing', 'College event'] as const;
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';

type TurnstileApi = {
  render: (el: HTMLElement, o: { sitekey: string; callback: (t: string) => void; 'expired-callback': () => void; theme?: string }) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Loads the Turnstile script once and renders a widget into `ref`; returns a reset function. */
function useTurnstile(ref: React.RefObject<HTMLDivElement | null>, onToken: (t: string) => void) {
  const id = useRef<string | null>(null);
  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    const el = ref.current;
    const mount = () => {
      if (!window.turnstile || id.current) return;
      id.current = window.turnstile.render(el, { sitekey: SITE_KEY, callback: onToken, 'expired-callback': () => onToken('') });
    };
    if (window.turnstile) mount();
    else {
      let s = document.querySelector<HTMLScriptElement>('script[data-turnstile]');
      if (!s) {
        s = document.createElement('script');
        s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        s.async = true;
        s.defer = true;
        s.dataset.turnstile = '1';
        document.head.appendChild(s);
      }
      s.addEventListener('load', mount);
    }
    return () => {
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [onToken, ref]);
  return useCallback(() => {
    if (id.current) window.turnstile?.reset(id.current);
  }, []);
}

export type ContactPayload = { name: string; email: string; phone?: string; reason: string; message: string; source: 'form' | 'bot'; turnstileToken?: string };
export type ContactResult = { ok: true; delivered: boolean } | { ok: false; message: string; fields?: Record<string, string> };

/** Shared by the form and Wilder's chat flow. */
export async function sendContact(p: ContactPayload): Promise<ContactResult> {
  try {
    const r = await fetch('/api/v1/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p) });
    const j = (await r.json().catch(() => ({}))) as { delivered?: boolean; error?: { message?: string; fields?: Record<string, string> } };
    if (r.ok) return { ok: true, delivered: Boolean(j.delivered) };
    return { ok: false, message: j.error?.message ?? 'Something went wrong. Please try again.', ...(j.error?.fields ? { fields: j.error.fields } : {}) };
  } catch {
    return { ok: false, message: 'You seem to be offline. Check your connection and try again.' };
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactForm({ source, onSent }: { source: 'form' | 'bot'; onSent?: () => void }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [err, setErr] = useState<{ message?: string; fields: Record<string, string> }>({ fields: {} });
  const [token, setToken] = useState('');
  const tsRef = useRef<HTMLDivElement>(null);
  const resetTs = useTurnstile(tsRef, setToken);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? '').trim();
    const p: ContactPayload = { name: v('name'), email: v('email'), phone: v('phone'), reason: v('reason'), message: v('message'), source, website: v('website') } as ContactPayload & { website: string };
    const fields: Record<string, string> = {};
    if (p.name.length < 2) fields.name = 'Please enter your name.';
    if (!EMAIL.test(p.email)) fields.email = 'Please enter a valid email address.';
    if (p.message.length < 10) fields.message = 'Please write at least a sentence.';
    if (p.phone && !/^[+\d\s()-]*$/.test(p.phone)) fields.phone = 'Use digits, spaces, + ( ) or - only.';
    if (SITE_KEY && !token) fields._ = 'Please complete the human check below.';
    if (Object.keys(fields).length) {
      setErr({ fields, message: fields._ });
      return;
    }
    setState('sending');
    setErr({ fields: {} });
    const r = await sendContact({ ...p, ...(token ? { turnstileToken: token } : {}) });
    if (r.ok) {
      setState('sent');
      onSent?.();
    } else {
      setState('idle');
      setErr({ message: r.message, fields: r.fields ?? {} });
      setToken('');
      resetTs();
    }
  }

  if (state === 'sent')
    return (
      <div style={{ display: 'grid', gap: 14, justifyItems: 'start', padding: '24px 0' }} role="status">
        <span className="avatar" style={{ width: 56, height: 56 }} aria-hidden="true">
          ✓
        </span>
        <h3 style={{ fontSize: 26 }}>Message sent</h3>
        <p className="muted">Thanks! Your message is in Sathwik&apos;s inbox and he&apos;ll reply by email.</p>
        <button className="btn" type="button" onClick={() => setState('idle')}>
          Write another message
        </button>
      </div>
    );

  const fe = (k: string) =>
    err.fields[k] ? (
      <span className="f-err" id={`f-${k}-err`} role="alert">
        {err.fields[k]}
      </span>
    ) : null;
  const inv = (k: string) => (err.fields[k] ? { 'aria-invalid': true, 'aria-describedby': `f-${k}-err` } : {});

  return (
    <form className="form" onSubmit={submit} noValidate>
      <h3 style={{ fontSize: 24 }}>Send a direct message</h3>
      <div className="row2">
        <div className="field">
          <label htmlFor="f-name">
            Full name <span className="req">*</span>
          </label>
          <input className="input" id="f-name" name="name" autoComplete="name" placeholder="e.g. Priya Sharma" maxLength={120} required {...inv('name')} />
          {fe('name')}
        </div>
        <div className="field">
          <label htmlFor="f-email">
            Email address <span className="req">*</span>
          </label>
          <input className="input" id="f-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" maxLength={254} required {...inv('email')} />
          {fe('email')}
        </div>
      </div>
      <div className="row2">
        <div className="field">
          <label htmlFor="f-phone">Phone (optional)</label>
          <input className="input" id="f-phone" name="phone" type="tel" autoComplete="tel" placeholder="+91" maxLength={40} {...inv('phone')} />
          {fe('phone')}
        </div>
        <div className="field">
          <label htmlFor="f-type">Subject / inquiry type</label>
          <select className="input" id="f-type" name="reason" defaultValue={TYPES[0]}>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="f-msg">
          Project details <span className="req">*</span>
        </label>
        <textarea className="input" id="f-msg" name="message" placeholder="Goals, timeline and anything I should know" maxLength={5000} required {...inv('message')} />
        {fe('message')}
      </div>
      {/* Honeypot: hidden from people and assistive tech; bots that fill it are dropped server-side. */}
      <div className="hp" aria-hidden="true">
        <label htmlFor="f-web">Website</label>
        <input id="f-web" name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {SITE_KEY && <div ref={tsRef} className="ts-box" />}
      {err.message && (
        <p className="f-err" role="alert">
          {err.message}
        </p>
      )}
      <Fancy accent type="submit" disabled={state === 'sending'}>
        {state === 'sending' ? 'Sending…' : 'Send message'}
      </Fancy>
    </form>
  );
}
