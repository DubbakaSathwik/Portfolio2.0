import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@/styles/fonts.css';
import '@/styles/tailwind.css';
import '@/styles/base.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL ?? 'https://dubbakasathwik.in'),
  icons: { icon: '/favicon.svg' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#EAEFEF' },
    { media: '(prefers-color-scheme: dark)', color: '#25343F' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
