'use client';
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_DISPLAY_PREFS, loadDisplayPrefs, parseDisplayPrefs, saveDisplayPrefs, subscribeDisplayPrefs,
  type DisplayPrefs,
} from '@/lib/displayPrefs';
import { removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';
import { useAppStore } from '@/stores/appStore';

// useSyncExternalStore needs a stable snapshot between changes (per account).
let cacheOwner: string | null | undefined;
let cacheRaw = '';
let cacheValue: DisplayPrefs = DEFAULT_DISPLAY_PREFS;
function snapshotFor(userId: string | null): DisplayPrefs {
  const fresh = loadDisplayPrefs(userId);
  const raw = JSON.stringify(fresh);
  if (cacheOwner !== userId || raw !== cacheRaw) { cacheOwner = userId; cacheRaw = raw; cacheValue = fresh; }
  return cacheValue;
}

/** Account whose remote copy was already requested; reset when the account changes or the request fails. */
let remoteLoadedFor: string | null = null;
const stillSignedInAs = (userId: string) => useAppStore.getState().user?.id === userId;

/**
 * Display preferences. The local copy of the current account is returned right away; the copy in
 * `cycle_config.display_prefs` replaces it once it arrives, so a new device keeps the choice.
 * If the column does not exist yet the local copy is used.
 */
export function useDisplayPrefs() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  // Until auth resolves nothing personal is read.
  const owner = authReady ? userId : null;
  const getSnapshot = useMemo(() => () => (authReady ? snapshotFor(owner) : DEFAULT_DISPLAY_PREFS), [authReady, owner]);
  const prefs = useSyncExternalStore(subscribeDisplayPrefs, getSnapshot, () => DEFAULT_DISPLAY_PREFS);

  useEffect(() => {
    if (!authReady) return;
    removeLegacyGlobalKeys();
    if (!userId) { remoteLoadedFor = null; return; }
    if (remoteLoadedFor === userId) return;
    remoteLoadedFor = userId;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user?.id !== userId) { if (remoteLoadedFor === userId) remoteLoadedFor = null; return; }
        const { data, error } = await supabase.from('cycle_config').select('display_prefs').eq('user_id', userId).maybeSingle();
        if (error || !stillSignedInAs(userId)) return;
        const remote = (data as { display_prefs?: unknown } | null)?.display_prefs;
        if (remote && typeof remote === 'object' && Object.keys(remote).length > 0) saveDisplayPrefs(userId, parseDisplayPrefs(remote));
      } catch {
        if (remoteLoadedFor === userId) remoteLoadedFor = null;
      }
    })();
  }, [authReady, userId]);

  const update = useCallback(async (patch: Partial<DisplayPrefs>) => {
    if (!authReady) return;
    const next = { ...loadDisplayPrefs(owner), ...patch };
    saveDisplayPrefs(owner, next);
    if (!owner) return;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id !== owner) return;
      const { error } = await supabase.from('cycle_config').upsert(
        { user_id: owner, display_prefs: next, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' },
      );
      if (error) console.warn('display_prefs not saved remotely:', error.message);
    } catch {
      // Offline: the local copy still applies.
    }
  }, [authReady, owner]);

  return { prefs, hideNumbers: prefs.hideNumbers, update };
}
