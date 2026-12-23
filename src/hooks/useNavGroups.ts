'use client';
import { useMemo } from 'react';
import { isModuleVisible } from '@/features/setup/onboarding';
import { useOnboardingAnswers, usePmosToolsVisible, useProfileLoaded } from '@/hooks/useOnboardingAnswers';
import { useLanguage } from '@/i18n/LanguageContext';
import { buildNavGroups } from '@/lib/navigation';

/** The app menu for whoever is signed in. */
export function useNavGroups() {
  const { language } = useLanguage();
  const answers = useOnboardingAnswers();
  // Wait for the stored profile so the PMOS link does not flash in and out.
  const profileLoaded = useProfileLoaded();
  const pmosVisible = usePmosToolsVisible();
  return useMemo(() => buildNavGroups({
    es: language === 'es',
    showPmos: profileLoaded && pmosVisible,
    isVisible: (id) => !profileLoaded || isModuleVisible(answers, id),
  }), [language, answers, profileLoaded, pmosVisible]);
}
