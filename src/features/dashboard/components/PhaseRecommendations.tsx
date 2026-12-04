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
import { Rings } from './TodayRings';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { useGuest } from '@/hooks/useGuest';
import { summarizeWeek, STRENGTH_DAYS_GOAL, WEEKLY_MINUTES_GOAL } from '@/lib/exercise/weeklyActivity';
import { dashboardText, phaseKey } from '../dashboardText';

interface Props { phase: string; answers: OnboardingAnswers }

const COPY = {
  es: { videos: 'Clases sugeridas', meals: 'Comidas sugeridas', forPhase: 'Para tu fase', weekMin: 'Actividad moderada', weekStrength: 'Fuerza', days: 'días', more: 'Más ideas', prioritize: 'Prioriza hoy' },
  en: { videos: 'Suggested classes', meals: 'Suggested meals', forPhase: 'For your phase', weekMin: 'Moderate activity', weekStrength: 'Strength', days: 'days', more: 'More ideas', prioritize: 'Prioritize today' },
};

/** One weekly target as a small ring with its count beside it. */
const GoalRing: React.FC<{ icon: string; label: string; value: number; goal: number; unit: string; color: string }> = ({ icon, label, value, goal, unit, color }) => (
    <div className="flex items-center gap-3 min-w-0" role="group" aria-label={`${label}: ${value} / ${goal} ${unit}`}>
        <div className="size-11 shrink-0">
            <Rings rings={[{ value: goal ? value / goal : 0, color }]} size={44} stroke={5}>
                <Icon name={icon} size={18} style={{ color }} />
            </Rings>
        </div>
        <div className="min-w-0" aria-hidden>
            <p className="text-xs text-muted-foreground truncate">{label}</p>
            <p className="text-foreground font-semibold text-lg leading-tight tabular-nums">
                {value}<span className="ml-1 text-xs font-normal text-muted-foreground">/ {goal} {unit}</span>
            </p>
        </div>
    </div>
);

/** The weekly targets (150 moderate min, 2 strength days) as two rings in one row, with an optional tip below. */
const WeekGoals: React.FC<{ lang: 'es' | 'en'; note?: string }> = ({ lang, note }) => {
    const { logs } = useWorkoutLogs();
    const week = useMemo(() => summarizeWeek(logs), [logs]);
    const c = COPY[lang];
    return (
        <div className="rounded-2xl bg-muted px-4 py-3.5 flex flex-col gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <GoalRing icon="schedule" label={c.weekMin} value={week.minutes} goal={WEEKLY_MINUTES_GOAL} unit="min" color="var(--verde)" />
                <GoalRing icon="fitness_center" label={c.weekStrength} value={week.strengthDays} goal={STRENGTH_DAYS_GOAL} unit={c.days} color="var(--verde)" />
            </div>
            {note && <Tip text={note} />}
        </div>
    );
};

const Tip: React.FC<{ text: string }> = ({ text }) => (
    <p className="flex items-start gap-2 text-[13px] text-muted-foreground text-pretty">
        <Icon name="lightbulb" size={16} className="shrink-0 mt-0.5 text-verde-ink" />{text}
    </p>
);
export const PhaseRecommendations: React.FC<Props> = ({ phase, answers }) => {
    const { isGuest } = useGuest();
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
        () => rankRecipesForPhase(library.recipes.filter((r) => avoidedIn(r, avoid).length === 0), key, lang, 5),
        [library.recipes, avoid, key, lang]
    );

    // One tip at most: PMOS (weekly consistency) wins, since it sits with the weekly goals.
    const pmos = answers.goal === 'pmos';
    const showGoals = pmos && !isGuest;
    const note = pmos ? text.pmosNote : answers.activity === 'low' ? text.lowActivityNote : null;

    // Two cards (movement, food). Phase name and hormones already sit in the explorer above, so they are not repeated here.
    const card = 'relative isolate overflow-hidden bg-card rounded-[28px] p-5 sm:p-6 flex flex-col gap-4 min-w-0 lg:self-stretch';
    const eyebrow = 'text-xs font-semibold uppercase tracking-wider text-verde-ink';
    const cta = 'shrink-0 text-sm font-semibold text-vino-light flex items-center gap-1 min-h-11 sm:min-h-10 cursor-pointer hover:underline';
    return (
        <>
            <section data-phase={key} aria-label={`${text.recommendTitle} · ${copy.name}`} className={card}>
                <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <p className={eyebrow}>{extra.forPhase} · {copy.name}</p>
                        <button onClick={() => router.push('/routines?tab=phase')} className={cta}>{text.workoutCta}<Icon name="arrow_forward" size={14} /></button>
                    </div>
                    <h3 className="text-foreground text-[17px] sm:text-[18px] font-semibold tracking-tight text-balance">{copy.movement.title}</h3>
                    <p className="text-xs text-muted-foreground leading-snug text-pretty">{copy.movement.desc}</p>
                </div>
                <PhaseVideoPicks phase={key} lang={lang} lowActivity={answers.activity === 'low'} count={3} carousel />
                {showGoals
                    ? <div className="mt-auto"><WeekGoals lang={lang} note={note ?? undefined} /></div>
                    : note && <div className="mt-auto rounded-2xl bg-muted px-4 py-3"><Tip text={note} /></div>}
            </section>
            <section data-phase={key} aria-label={`${extra.meals} · ${copy.name}`} className={card}>
                <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <p className={eyebrow}>{extra.forPhase} · {copy.name}</p>
                        <button onClick={() => router.push('/nutrition?tab=recipes')} className={cta}>{text.foodCta}<Icon name="arrow_forward" size={14} /></button>
                    </div>
                    <h3 className="text-foreground text-[17px] sm:text-[18px] font-semibold tracking-tight text-balance">{copy.food.title}</h3>
                    <p className="text-xs text-muted-foreground leading-snug text-pretty">{focus.why[lang]}</p>
                </div>
                {picks.length > 0
                    ? <PhaseRecipePicks compact carousel matches={picks.slice(0, 3)} onOpen={() => router.push('/nutrition?tab=recipes')} />
                    : <p className="text-muted-foreground text-sm">{copy.food.desc}</p>}
                {picks.length > 3 && (
                    <div className="hidden sm:flex flex-col gap-2">
                        <p className="text-sm font-semibold text-foreground">{extra.more}</p>
                        <PhaseRecipePicks twoCols matches={picks.slice(3)} onOpen={() => router.push('/nutrition?tab=recipes')} />
                    </div>
                )}
            </section>
        </>
    );
};
