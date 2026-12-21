'use client';
import { useEffect } from 'react';
import {
  cycleProfile,
  getEffectiveFocusAreas,
  getLoggingMode,
  isModuleVisible,
  showsPmosTools,
  type AppModuleId,
  type CycleProfile,
  type FocusArea,
  type LoggingMode,
  type OnboardingAnswers,
} from '@/features/setup/onboarding';
import { ensureProfileLoaded, useProfileStore } from '@/stores/profileStore';
import { useAppStore } from '@/stores/appStore';

/** Loads the profile of whoever is signed in, once auth is resolved, and again if the account changes. */
function useEnsureProfile() {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  useEffect(() => { if (authReady) void ensureProfileLoaded(userId); }, [authReady, userId]);
}

const EMPTY_ANSWERS: OnboardingAnswers = {};

/**
 * Questionnaire answers from the shared profile store: the local copy right away, replaced by
 * `cycle_config.onboarding_answers` once it arrives. Loaded once for the whole app.
 */
export function useOnboardingAnswers(): OnboardingAnswers {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const owner = useProfileStore((s) => s.owner);
  const answers = useProfileStore((s) => s.answers);
  useEnsureProfile();
  // Never hand out another account's answers while this one's are still being read.
  return owner === userId ? answers : EMPTY_ANSWERS;
}

/** True once the local copy of the answers has been read, to avoid showing then hiding things. */
export function useProfileLoaded(): boolean {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const loaded = useProfileStore((s) => s.loaded && s.owner === userId);
  useEnsureProfile();
  return authReady && loaded;
}

export function useCycleProfile(): CycleProfile {
  return cycleProfile(useOnboardingAnswers());
}

/** Whether PMOS-specific sections should be shown to this user (see `showsPmosTools`). */
export function usePmosToolsVisible(): boolean {
  return showsPmosTools(useOnboardingAnswers());
}

/** Active focus areas chosen by the user (or all applicable modules for legacy profiles). */
export function useFocusAreas(): FocusArea[] {
  return getEffectiveFocusAreas(useOnboardingAnswers());
}

/** Preferred daily logging depth ('essential' or 'detailed'). */
export function useLoggingMode(): LoggingMode {
  return getLoggingMode(useOnboardingAnswers());
}

/** Whether a module is prioritized in the user's current personalization. */
export function useModuleVisible(moduleId: AppModuleId): boolean {
  return isModuleVisible(useOnboardingAnswers(), moduleId);
}
