import type { Metadata } from 'next';
import { CmsApp } from '@/cms/CmsApp';
import '@/styles/design/cms.css';
import '@/styles/overrides/cms.css';

export const metadata: Metadata = {
  title: 'Portfolio CMS',
  robots: { index: false, follow: false },
};

/** The owner-only CMS (REQ-101–119). Everything is client-side behind Google sign-in; every API call is checked on the server. */
export default function CmsPage() {
  return (
    <div className="scr-cms">
      <CmsApp />
    </div>
  );
}
