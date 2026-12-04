import type { ReactNode } from 'react';

// Phase 1 shell. Phase 2 replaces this with the design's layout, fonts and theme script.
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
