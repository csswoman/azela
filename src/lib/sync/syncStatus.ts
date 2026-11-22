import { create } from 'zustand';
import type { FlatConflict } from './configSync';

export interface SyncItem {
  unsynced: boolean;
  conflicts: FlatConflict[] | null;
  resolve: (choice: 'local' | 'remote') => void;
}

/** Sync state of each synced value (by storage name), so any screen can show "not synced" or a conflict. */
export const useSyncStatus = create<{ items: Record<string, SyncItem> }>(() => ({ items: {} }));

export const publishSyncStatus = (name: string, item: SyncItem) =>
  useSyncStatus.setState((s) => ({ items: { ...s.items, [name]: item } }));

export const clearSyncStatus = (name: string) =>
  useSyncStatus.setState((s) => {
    const { [name]: _gone, ...items } = s.items;
    return { items };
  });
