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
  es: { videos: 'Clases sugeridas', meals: 'Comidas sugeridas', forPhase: 'Para tu fase' },
  en: { videos: 'Suggested classes', meals: 'Suggested meals', forPhase: 'For your phase' },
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
    const card = 'relative isolate overflow-hidden bg-card rounded-2xl sm:rounded-3xl border border-border shadow-sm p-4 sm:p-6 flex flex-col gap-4 min-w-0 xl:self-stretch';
    const eyebrow = 'text-xs font-semibold uppercase tracking-wide text-phase';
    const cta = 'mt-auto self-start text-sm font-semibold text-primary flex items-center gap-1 min-h-10 cursor-pointer';
    return (
        <>
            <section data-phase={key} aria-label={`${text.recommendTitle} · ${copy.name}`} className={card}>
                <CardFlowers variant="phase" />
                <div className="flex flex-col gap-1">
                    <p className={eyebrow}>{extra.forPhase} · {copy.name}</p>
                    <h3 className="flex items-center gap-2 text-foreground text-lg sm:text-xl font-semibold tracking-tight text-balance">
                        <Icon name="fitness_center" size={20} className="text-phase shrink-0" />{copy.movement.title}
                    </h3>
                    <p className="max-sm:hidden text-muted-foreground text-sm text-pretty">{copy.movement.desc}</p>
                </div>
                <PhaseVideoPicks phase={key} lang={lang} lowActivity={answers.activity === 'low'} />
                {notes.map((n) => <p key={n} className="max-sm:hidden text-sm text-muted-foreground text-pretty">{n}</p>)}
                <button onClick={() => router.push('/routines?tab=phase')} className={cta}>
                    {text.workoutCta}<Icon name="arrow_forward" size={14} />
                </button>
            </section>
            <section data-phase={key} aria-label={`${extra.meals} · ${copy.name}`} className={card}>
                <div className="flex flex-col gap-1">
                    <p className={eyebrow}>{extra.forPhase} · {copy.name}</p>
                    <h3 className="flex items-center gap-2 text-foreground text-lg sm:text-xl font-semibold tracking-tight text-balance">
                        <Icon name="restaurant" size={20} className="text-phase shrink-0" />{copy.food.title}
                    </h3>
                    {/* Why these nutrients now: a general reason, not a diagnosis. */}
                    <p className="max-sm:hidden text-muted-foreground text-sm text-pretty">{focus.why[lang]}</p>
                </div>
                <ul className="flex flex-wrap gap-1.5">
                    {focus.nutrients.slice(0, 3).map((n) => (
                        <li key={n.en} className="text-sm px-2 py-0.5 rounded-md bg-secondary/60 text-foreground/80">{n[lang]}</li>
                    ))}
                </ul>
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
