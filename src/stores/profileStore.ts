import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import {
  deriveArchetype,
  loadOnboardingAnswers,
  saveOnboardingAnswers,
  type OnboardingAnswers,
} from '@/features/setup/onboarding';
import { pruneOtherAccountKeys, removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';
import { createConfigSync, listenForRetry } from '@/lib/sync/configSync';
import { clearSyncStatus, publishSyncStatus } from '@/lib/sync/syncStatus';
import { fetchConfigRow, saveConfigRow } from '@/services/cycleConfigService';

interface ProfileState {
  answers: OnboardingAnswers;
  /** True once the local copy of `owner` has been read (the remote one may still be on its way). */
  loaded: boolean;
  /** Account (or null = guest) the answers on screen belong to; undefined before the first read. */
  owner: string | null | undefined;
  /** User whose remote answers were fetched; null for guests or before the first fetch. */
  fetchedFor: string | null;
  setAnswers: (answers: OnboardingAnswers) => void;
}

/**
 * Questionnaire answers shared by the whole app. The local copy of the current account is read once
 * auth is resolved, then replaced by `cycle_config.onboarding_answers` (fetched once per signed-in user),
 * so every screen sees the same profile without each one querying Supabase. If the account changes
 * (with or without a sign-out event) the previous account's answers are dropped before anything is shown.
 */
export const useProfileStore = create<ProfileState>((set) => ({
  answers: {},
  loaded: false,
  owner: undefined,
  fetchedFor: null,
  setAnswers: (answers) => set({ answers }),
}));

const SYNC_NAME = 'onboarding_answers';
// The answers depend on each other, so they sync as ONE value: any change on both sides is a conflict.
type Wrapped = { answers: OnboardingAnswers };
let engine: { userId: string; s: ReturnType<typeof createConfigSync<Wrapped>>; stopRetry: () => void } | null = null;

function stopEngine() {
  if (!engine) return;
  engine.stopRetry();
  engine.s.dispose();
  engine = null;
  clearSyncStatus(SYNC_NAME);
}

function startEngine(userId: string) {
  if (engine?.userId === userId) return engine;
  stopEngine();
  const s: ReturnType<typeof createConfigSync<Wrapped>> = createConfigSync<Wrapped>({
    userId,
    name: SYNC_NAME,
    empty: { answers: {} },
    getLocal: () => ({ answers: useProfileStore.getState().answers }),
    setLocal: (v) => {
      saveOnboardingAnswers(userId, v.answers);
      useProfileStore.setState({ answers: v.answers });
    },
    fetch: async () => {
      const r = await fetchConfigRow(userId, 'onboarding_answers');
      if (!r) return null;
      const remote = r.row.onboarding_answers;
      return { value: { answers: remote && typeof remote === 'object' ? (remote as OnboardingAnswers) : {} }, updatedAt: r.updatedAt };
    },
    push: ({ answers }, baseAt) => saveConfigRow(userId, { archetype: deriveArchetype(answers), onboarding_answers: answers }, baseAt),
    isLive: () => useProfileStore.getState().owner === userId,
    debounceMs: 0,
    onState: (st) => publishSyncStatus(SYNC_NAME, { ...st, resolve: (c) => s.resolve(c) }),
  });
  engine = { userId, s, stopRetry: listenForRetry(() => void s.sync()) };
  return engine;
}

/** Reads the local copy for `userId` (null = guest) and, once per user, syncs it with the remote one. Safe to call from many components. */
export function ensureProfileLoaded(userId: string | null): Promise<void> {
  const state = useProfileStore.getState();
  if (!state.loaded || state.owner !== userId) {
    // Someone else's keys, and old keys of unknown owner, must not survive into this account's session.
    removeLegacyGlobalKeys();
    // Only when an account is signed in: a signed-out start (offline, expired token) must not erase the account's own unsent edits.
    if (userId) pruneOtherAccountKeys(userId);
    stopEngine();
    useProfileStore.setState({ answers: loadOnboardingAnswers(userId), loaded: true, owner: userId, fetchedFor: null });
  }
  if (!userId || useProfileStore.getState().fetchedFor === userId) return Promise.resolve();
  useProfileStore.setState({ fetchedFor: userId });
  return startEngine(userId).s.sync();
}

/** Forget the loaded profile (e.g. on sign-out) so the next user starts clean. */
export function resetProfile(): void {
  stopEngine();
  useProfileStore.setState({ answers: {}, loaded: false, owner: undefined, fetchedFor: null });
}

/**
 * Saves answers locally (under the signed-in account, or guest), in the store and in `cycle_config`
 * (with the derived archetype). The local copy is always kept; if the upload fails the answers stay
 * "unsynced" and are retried. Returns false only when no signed-in account could take them.
 */
export async function persistOnboardingAnswers(answers: OnboardingAnswers): Promise<boolean> {
  let userId: string | null = useProfileStore.getState().owner ?? null;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    userId = session?.user?.id ?? null;
  } catch {
    // Keep the owner already on screen.
  }
  saveOnboardingAnswers(userId, answers);
  useProfileStore.setState({ answers, loaded: true, owner: userId });
  if (!userId) return true;
  const e = startEngine(userId);
  e.s.edited();
  e.s.flush();
  return true;
}
