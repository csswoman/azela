export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import AppLayoutClient from './AppLayoutClient';

// Personal health pages: keep them out of search results.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppLayoutClient>{children}</AppLayoutClient>;
}
