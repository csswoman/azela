import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import {
  deriveArchetype,
  loadOnboardingAnswers,
  saveOnboardingAnswers,
  type OnboardingAnswers,
} from '@/features/setup/onboarding';
import { pruneOtherAccountKeys, removeLegacyGlobalKeys } from '@/lib/privacy/userStorage';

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

let inflight: { userId: string; promise: Promise<void> } | null = null;

/** Reads the local copy for `userId` (null = guest) and, once per user, the remote one. Safe to call from many components. */
export function ensureProfileLoaded(userId: string | null): Promise<void> {
  const state = useProfileStore.getState();
  if (!state.loaded || state.owner !== userId) {
    // Someone else's keys, and old keys of unknown owner, must not survive into this account's session.
    removeLegacyGlobalKeys();
    // Only when an account is signed in: a signed-out start (offline, expired token) must not erase the account's own unsent edits.
    if (userId) pruneOtherAccountKeys(userId);
    useProfileStore.setState({ answers: loadOnboardingAnswers(userId), loaded: true, owner: userId, fetchedFor: null });
  }
  if (!userId) return Promise.resolve();
  if (inflight?.userId === userId) return inflight.promise;
  const promise = (async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.id !== userId || useProfileStore.getState().fetchedFor === userId) return;
      const { data, error } = await supabase
        .from('cycle_config')
        .select('onboarding_answers')
        .eq('user_id', userId)
        .maybeSingle();
      // The account changed while the answer was on its way: drop it.
      if (error || useProfileStore.getState().owner !== userId) return;
      useProfileStore.setState({ fetchedFor: userId });
      const remote = (data as { onboarding_answers?: OnboardingAnswers | null } | null)?.onboarding_answers;
      if (remote && typeof remote === 'object') {
        saveOnboardingAnswers(userId, remote);
        useProfileStore.setState({ answers: remote });
      }
    } catch {
      // Offline or column missing: keep the local copy.
    } finally {
      if (inflight?.promise === promise) inflight = null;
    }
  })();
  inflight = { userId, promise };
  return promise;
}

/** Forget the loaded profile (e.g. on sign-out) so the next user starts clean. */
export function resetProfile(): void {
  inflight = null;
  useProfileStore.setState({ answers: {}, loaded: false, owner: undefined, fetchedFor: null });
}

/**
 * Saves answers locally (under the signed-in account, or guest), in the store and in `cycle_config`
 * (with the derived archetype). Returns false when the remote save failed; the local copy is kept either way.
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
  try {
    const { error } = await supabase.from('cycle_config').upsert(
      { user_id: userId, archetype: deriveArchetype(answers), onboarding_answers: answers, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' },
    );
    return !error;
  } catch {
    return false;
  }
}
