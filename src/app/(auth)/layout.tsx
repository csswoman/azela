import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Tu cuenta',
  robots: { index: false, follow: true },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
