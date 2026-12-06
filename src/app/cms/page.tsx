import type { Metadata, Viewport } from 'next';
import { CmsApp } from '@/cms/CmsApp';
import '@/styles/design/cms.css';
import '@/styles/overrides/cms.css';

export const metadata: Metadata = {
  title: 'Portfolio CMS',
  robots: { index: false, follow: false },
  // installable on phones and desktops (Chrome "Install app" / iOS "Add to Home Screen")
  manifest: '/cms.webmanifest',
  appleWebApp: { capable: true, title: 'CMS', statusBarStyle: 'black-translucent' },
  icons: { icon: '/cms-icons/icon-192.png', apple: '/cms-icons/apple-180.png' },
};
export const viewport: Viewport = { themeColor: '#0f141a' };

/** The owner-only CMS (REQ-101–119). Everything is client-side behind Google sign-in; every API call is checked on the server. */
export default function CmsPage() {
  return (
    <div className="scr-cms">
      <CmsApp />
    </div>
  );
}
