'use client';
/**
 * Phone notifications for the installed CMS: registers /cms-sw.js, asks for permission and hands
 * the Firebase Cloud Messaging token to the server (POST /admin/push-devices). The service worker
 * draws every notification (public/cms-sw.js).
 */
import { api } from './api';
import { cmsApp } from './firebase';

const VAPID = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY ?? '';
const SENDER = process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '';
const SW = '/cms-sw.js';

export type PushSupport =
  { ok: true } | { ok: false; reason: 'config' | 'browser' | 'ios-install' | 'denied' | 'insecure' };

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Whether this browser can receive the CMS's notifications, and if not, why. */
export function pushSupport(): PushSupport {
  if (!VAPID || !SENDER) return { ok: false, reason: 'config' };
  if (!window.isSecureContext) return { ok: false, reason: 'insecure' };
  // iOS only allows web push for apps added to the Home Screen
  if (isIos() && !isStandalone()) return { ok: false, reason: 'ios-install' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    return { ok: false, reason: 'browser' };
  if (Notification.permission === 'denied') return { ok: false, reason: 'denied' };
  return { ok: true };
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
/** Chrome's "Install app" prompt, kept from page load so the Alerts page can offer a button. */
export const canInstall = () => deferred !== null;
export function onInstallChange(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  await e.prompt();
  const r = await e.userChoice;
  listeners.forEach((f) => f());
  return r.outcome === 'accepted';
}

/** Registers the service worker early so Chrome offers "Install app" for the CMS. */
export function registerCmsWorker(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    listeners.forEach((f) => f());
  });
  if (!window.isSecureContext) return;
  void navigator.serviceWorker.register(SW, { scope: '/cms' }).catch(() => {
    /* installability is a nice-to-have; the CMS works without it */
  });
}

/** A short name for this device, e.g. "Android · Chrome". */
export function deviceLabel(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua)
    ? 'Android'
    : isIos()
      ? 'iPhone/iPad'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X/.test(ua)
          ? 'Mac'
          : /Linux/.test(ua)
            ? 'Linux'
            : 'Device';
  const br = /Edg\//.test(ua)
    ? 'Edge'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : 'Browser';
  return `${os} · ${br}${isStandalone() ? ' (installed)' : ''}`;
}

/** Turns on notifications for this device. Throws with a readable message when it cannot. */
export async function enablePush(label: string): Promise<void> {
  const s = pushSupport();
  if (!s.ok) throw new Error(supportMessage(s.reason));
  const perm = await Notification.requestPermission();
  if (perm !== 'granted')
    throw new Error(
      'Notifications were not allowed. Allow them in the browser’s site settings and try again.',
    );
  const reg = await navigator.serviceWorker.register(SW, { scope: '/cms' });
  await navigator.serviceWorker.ready;
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
  if (!(await isSupported())) throw new Error(supportMessage('browser'));
  const token = await getToken(getMessaging(cmsApp()), { vapidKey: VAPID, serviceWorkerRegistration: reg });
  if (!token) throw new Error('Firebase did not return a notification token. Try again.');
  await api('push-devices', {
    method: 'POST',
    body: { token, label: label.trim().slice(0, 80) || deviceLabel() },
  });
}

export function supportMessage(r: Exclude<PushSupport, { ok: true }>['reason']): string {
  switch (r) {
    case 'config':
      return 'Phone notifications are not set up on the server yet: add NEXT_PUBLIC_FIREBASE_VAPID_KEY and NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID (Firebase → Project settings → Cloud Messaging), then redeploy.';
    case 'insecure':
      return 'Notifications need HTTPS (or localhost).';
    case 'ios-install':
      return 'On iPhone and iPad, first add the CMS to your Home Screen (Share → Add to Home Screen), open it from there, then enable notifications.';
    case 'denied':
      return 'Notifications are blocked for this site. Allow them in the browser’s site settings, then try again.';
    case 'browser':
      return 'This browser cannot receive web push notifications. Use Chrome, Edge, Firefox or Samsung Internet.';
  }
}
