'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { SYNC_STATE_COPY, type VisualSyncState } from '@/lib/sync/syncState';

interface SyncStateBadgeProps {
  state: VisualSyncState;
  language: 'es' | 'en';
  pendingCount?: number;
  compact?: boolean;
  className?: string;
}

/**
 * Flat pill badge distinguishing the three storage states:
 * saved on device, synced, and pending sync.
 */
export const SyncStateBadge: React.FC<SyncStateBadgeProps> = ({
  state,
  language,
  pendingCount,
  compact = false,
  className = '',
}) => {
  const meta = SYNC_STATE_COPY[state];
  const label = compact
    ? (language === 'es' ? meta.shortEs : meta.shortEn)
    : (language === 'es' ? meta.es : meta.en);
  const countSuffix = state === 'pending' && pendingCount && pendingCount > 0 ? ` (${pendingCount})` : '';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${meta.toneClass} ${className}`}
    >
      <Icon name={meta.icon} size={14} weight={state === 'synced' ? 'fill' : 'regular'} />
      <span>{`${label}${countSuffix}`}</span>
    </span>
  );
};
