import 'server-only';
import { istTime } from '@/lib/visitor';

/**
 * Telegram message designs (HTML parse mode). EVERY dynamic value goes through esc(): visitors
 * control names, messages, user agents and referrers, and must not be able to inject tags or links.
 * Push notifications reuse the same facts in a short title/body form.
 */
export const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const cut = (v: unknown, n: number) => {
  const s = String(v ?? '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};
const row = (label: string, value: unknown) =>
  value === '' || value == null ? '' : `<b>${label}</b>  ${esc(value)}\n`;

export type Rich = { telegram: string; push: { title: string; body: string; url: string; tag?: string } };

function card(icon: string, title: string, lines: string, footer = '') {
  return `${icon} <b>${esc(title)}</b>\n━━━━━━━━━━━━━━\n${lines}${footer ? `\n${footer}` : ''}\n<i>${esc(istTime())}</i>`;
}

export type VisitFacts = {
  visitorId: string;
  visitNo: number;
  firstVisit: boolean;
  label: string;
  city: string;
  region: string;
  country: string;
  ip: string;
  device: string; // "Mobile · Chrome 131 · Android 14"
  screen: string;
  lang: string;
  page: string;
  referrer: string;
  kind: string;
};

export function visitAlert(v: VisitFacts, cmsUrl: string): Rich {
  const place = [v.city, v.region, v.country].filter(Boolean).join(', ') || 'Unknown location';
  const who = v.label ? `${v.label} (${v.visitorId})` : v.visitorId;
  const lines =
    row('Visitor', who) +
    row('Visit', v.firstVisit ? 'First visit' : `Returning · visit #${v.visitNo}`) +
    row('From', place) +
    row('IP', v.ip) +
    row('Device', v.device) +
    row('Screen', v.screen) +
    row('Language', v.lang) +
    row('Page', v.page) +
    row('Came from', v.referrer || 'Direct') +
    row('Check', v.kind);
  return {
    telegram: card(
      v.firstVisit ? '🟢' : '🔁',
      v.firstVisit ? 'New visitor' : 'Returning visitor',
      lines,
      `<a href="${esc(cmsUrl)}">Open in Analytics</a>`,
    ),
    push: {
      title: `${v.firstVisit ? 'New visitor' : `Returning visitor · #${v.visitNo}`}${v.label ? ` · ${cut(v.label, 30)}` : ''}`,
      body: `${place} · ${v.device}${v.referrer ? ` · via ${cut(v.referrer, 40)}` : ''}`,
      url: cmsUrl,
      tag: `visit-${v.visitorId}`,
    },
  };
}

export function messageAlert(
  m: { name: string; email: string; phone?: string; reason: string; message: string; source: 'form' | 'bot' },
  cmsUrl: string,
): Rich {
  const lines =
    row('From', m.name) +
    row('Email', m.email) +
    row('Phone', m.phone ?? '') +
    row('About', m.reason) +
    row('Via', m.source === 'bot' ? 'Wilder (contact helper)' : 'Contact form') +
    `\n<blockquote>${esc(cut(m.message, 3000))}</blockquote>\n`;
  return {
    telegram: card('📩', 'New message', lines, `<a href="${esc(cmsUrl)}">Open inbox</a>`),
    push: {
      title: `New message · ${cut(m.name, 40)}`,
      body: `${cut(m.reason, 40)}: ${cut(m.message, 120)}`,
      url: cmsUrl,
      tag: 'message',
    },
  };
}

export function securityAlert(
  s: { title: string; detail: string; ip: string; place: string; extra?: string },
  cmsUrl: string,
): Rich {
  const lines =
    row('What', s.detail) + row('IP', s.ip) + row('From', s.place) + row('Details', s.extra ?? '');
  return {
    telegram: card('🛡️', s.title, lines, `<a href="${esc(cmsUrl)}">Open System check</a>`),
    push: {
      title: `Security · ${s.title}`,
      body: `${s.detail}${s.place ? ` · ${s.place}` : ''}`,
      url: cmsUrl,
      tag: `security-${s.title}`,
    },
  };
}

export function simpleAlert(icon: string, title: string, body: string, url: string, tag?: string): Rich {
  return {
    telegram: card(icon, title, `${esc(body)}\n`),
    push: { title, body: cut(body, 160), url, ...(tag ? { tag } : {}) },
  };
}

/** One Telegram message for several queued alerts. */
export function digest(items: Array<{ text: string }>, minutes: number): string {
  const head = `🗂 <b>Digest</b> · ${items.length} alert${items.length === 1 ? '' : 's'} in the last ${minutes} min\n━━━━━━━━━━━━━━\n`;
  let out = head;
  for (const [i, it] of items.entries()) {
    const block = `\n<b>${i + 1}.</b> ${it.text}\n`;
    if (out.length + block.length > 3900) {
      out += `\n…and ${items.length - i} more (see the CMS).`;
      break;
    }
    out += block;
  }
  return out;
}
