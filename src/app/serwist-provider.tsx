'use client';
import { useEffect } from 'react';
import { SerwistProvider as BaseSerwistProvider } from '@serwist/turbopack/react';
import { startCleanupRetries } from '@/lib/privacy/pendingCleanup';

/** Registers the worker and keeps sweeping legacy private caches (pending flag + retries). */
export function SerwistProvider(props: React.ComponentProps<typeof BaseSerwistProvider>) {
  useEffect(() => startCleanupRetries(), []);
  return <BaseSerwistProvider {...props} />;
}
