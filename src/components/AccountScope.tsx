'use client';
import type { ReactNode } from 'react';
import { useAppStore } from '@/stores/appStore';

/**
 * Renders `children` for the current account only, remounting them when the account changes so no
 * state, ref or timer of the previous account survives. Renders nothing until auth is resolved.
 * `userId` is null for a guest.
 */
export function AccountScope({ children }: { children: (userId: string | null) => ReactNode }) {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  if (!authReady) return null;
  return <AccountBoundary key={userId ?? 'guest'}>{children(userId)}</AccountBoundary>;
}
const AccountBoundary = ({ children }: { children: ReactNode }) => <>{children}</>;
