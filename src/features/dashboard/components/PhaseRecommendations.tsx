'use client';
import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import type { OnboardingAnswers } from '@/features/setup/onboarding';
import { useRecipes } from '@/hooks/useRecipes';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { avoidedIn } from '@/lib/nutrition/foodPreferences';
import { toPhaseKey, rankRecipesForPhase, FOOD_FOCUS } from '@/lib/cycle/phaseSuggestions';
import { PhaseRecipePicks } from '@/features/health/components/PhaseRecipePicks';
import { PhaseVideoPicks } from './PhaseVideoPicks';
import { CardFlowers } from '@/components/ui/CardFlowers';
import { dashboardText, phaseKey } from '../dashboardText';

interface Props { phase: string; answers: OnboardingAnswers }

const COPY = {
  es: { videos: 'Clases sugeridas', meals: 'Comidas sugeridas' },
  en: { videos: 'Suggested classes', meals: 'Suggested meals' },
};

export const PhaseRecommendations: React.FC<Props> = ({ phase, answers }) => {
    const router = useRouter();
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const copy = text.phases[phaseKey(phase)];
    const extra = COPY[lang];
    const key = toPhaseKey(phase);
    const focus = FOOD_FOCUS[key];

    const foodPrefs = useFoodPreferences();
    const library = useRecipes(foodPrefs.prefs);

    const avoid = foodPrefs.prefs.avoid;
    const picks = useMemo(
        () => rankRecipesForPhase(library.recipes.filter((r) => avoidedIn(r, avoid).length === 0), key, lang, 3),
        [library.recipes, avoid, key, lang]
    );

    const notes: string[] = [];
    if (answers.activity === 'low') notes.push(text.lowActivityNote);
    if (answers.goal === 'pmos') notes.push(text.pmosNote);

    // Two cards (movement, food). Phase name and hormones already sit in the explorer above, so they are not repeated here.
    const card = 'relative isolate overflow-hidden bg-card rounded-2xl sm:rounded-3xl border border-border shadow-sm p-4 sm:p-5 flex flex-col gap-3 min-w-0';
    const cta = 'mt-auto self-start text-sm font-semibold text-primary flex items-center gap-1 min-h-10 cursor-pointer';
    return (
        <>
            <section data-phase={key} aria-label={`${text.recommendTitle} · ${copy.name}`} className={card}>
                <CardFlowers variant="phase" />
                <div className="flex items-start gap-2.5">
                    <Icon name="fitness_center" size={20} className="text-phase shrink-0 mt-0.5" />
                    <div className="min-w-0">
                        <h3 className="text-foreground text-base sm:text-lg font-semibold leading-snug text-balance">{copy.movement.title}</h3>
                        <p className="max-sm:hidden text-muted-foreground text-sm text-pretty line-clamp-2">{copy.movement.desc}</p>
                    </div>
                </div>
                <PhaseVideoPicks phase={key} lang={lang} lowActivity={answers.activity === 'low'} />
                {notes.map((n) => <p key={n} className="max-sm:hidden text-sm text-muted-foreground text-pretty">{n}</p>)}
                <button onClick={() => router.push('/routines?tab=phase')} className={cta}>
                    {text.workoutCta}<Icon name="arrow_forward" size={14} />
                </button>
            </section>
            <section data-phase={key} aria-label={`${extra.meals} · ${copy.name}`} className={card}>
                <div className="flex items-start gap-2.5">
                    <Icon name="restaurant" size={20} className="text-phase shrink-0 mt-0.5" />
                    <div className="min-w-0 flex flex-col gap-1.5">
                        <h3 className="text-foreground text-base sm:text-lg font-semibold leading-snug text-balance">{copy.food.title}</h3>
                        <ul className="flex flex-wrap gap-1">
                            {focus.nutrients.slice(0, 3).map((n) => (
                                <li key={n.en} className="text-xs font-semibold px-2 py-0.5 rounded-full bg-phase-soft text-phase">{n[lang]}</li>
                            ))}
                        </ul>
                    </div>
                </div>
                {/* Why these nutrients now: a general reason, not a diagnosis. */}
                <p className="max-sm:hidden text-muted-foreground text-sm text-pretty line-clamp-2">{focus.why[lang]}</p>
                {picks.length > 0
                    ? <PhaseRecipePicks compact matches={picks} onOpen={() => router.push('/nutrition?tab=recipes')} />
                    : <p className="text-muted-foreground text-sm">{copy.food.desc}</p>}
                <button onClick={() => router.push('/nutrition?tab=recipes')} className={cta}>
                    {text.foodCta}<Icon name="arrow_forward" size={14} />
                </button>
            </section>
        </>
    );
};
