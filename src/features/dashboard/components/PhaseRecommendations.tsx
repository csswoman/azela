'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { showsPmosTools, type OnboardingAnswers } from '@/features/setup/onboarding';
import { useRecipes } from '@/hooks/useRecipes';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { allergensIn, avoidedIn } from '@/lib/nutrition/foodPreferences';
import { toPhaseKey, rankRecipesForPhase, rankRecipesForSymptoms, buildSymptomFoodFocus, FOOD_FOCUS } from '@/lib/cycle/phaseSuggestions';
import { PhaseRecipePicks } from '@/features/health/components/PhaseRecipePicks';
import { PhaseVideoPicks } from './PhaseVideoPicks';
import { Rings } from './TodayRings';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { useGuest } from '@/hooks/useGuest';
import { suggestEffort, summarizeWeek, STRENGTH_DAYS_GOAL, WEEKLY_MINUTES_GOAL, type Effort } from '@/lib/exercise/weeklyActivity';
import { EFFORT_WHY, NO_PHASE_WHY, pick } from '@/features/health/phaseTabCopy';
import { dashboardText, phaseKey } from '../dashboardText';
import type { CareModuleId, SuggestionMode } from '@/lib/carePrefs';

interface Props {
    phase: string | null;
    answers: OnboardingAnswers;
    todayEnergy?: number | null;
    showMovement?: boolean;
    showFood?: boolean;
    suggestionMode?: SuggestionMode;
    order?: CareModuleId[];
}

const COPY = {
  es: {
    videos: 'Clases sugeridas',
    meals: 'Comidas sugeridas',
    forPhase: 'Para tu fase',
    byEnergy: 'Según tu energía de hoy',
    bySchedule: 'Según tu horario',
    byManual: 'Elección manual',
    noPhaseMove: 'Para tu bienestar hoy',
    bySymptoms: 'Según tus síntomas',
    noPhaseFood: 'Para equilibrar tu energía',
    logSymptoms: 'Registrar síntomas',
    weekMin: 'Actividad moderada',
    weekStrength: 'Fuerza',
    days: 'días',
    more: 'Más ideas',
    prioritize: 'Prioriza hoy',
    moveFallbackTitle: {
      gentle: 'Movimiento suave y movilidad',
      moderate: 'Fuerza moderada y constancia',
      strong: 'Fuerza e intensidad controlada',
    } as Record<Effort, string>,
  },
  en: {
    videos: 'Suggested classes',
    meals: 'Suggested meals',
    forPhase: 'For your phase',
    byEnergy: 'Based on today’s energy',
    bySchedule: 'Based on your schedule',
    byManual: 'Manual choice',
    noPhaseMove: 'For your wellbeing today',
    bySymptoms: 'Based on your symptoms',
    noPhaseFood: 'To steady your energy',
    logSymptoms: 'Log symptoms',
    weekMin: 'Moderate activity',
    weekStrength: 'Strength',
    days: 'days',
    more: 'More ideas',
    prioritize: 'Prioritize today',
    moveFallbackTitle: {
      gentle: 'Gentle movement and mobility',
      moderate: 'Moderate strength and consistency',
      strong: 'Controlled strength and intensity',
    } as Record<Effort, string>,
  },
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
export const PhaseRecommendations: React.FC<Props> = ({
    phase,
    answers,
    todayEnergy = null,
    showMovement = true,
    showFood = true,
    suggestionMode,
    order,
}) => {
    const { isGuest } = useGuest();
    const router = useRouter();
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const extra = COPY[lang];
    const hasPhase = !!phase;
    const copy = hasPhase ? text.phases[phaseKey(phase)] : null;
    const key = hasPhase ? toPhaseKey(phase) : null;
    const focus = key ? FOOD_FOCUS[key] : null;

    const foodPrefs = useFoodPreferences();
    const library = useRecipes(foodPrefs.prefs);
    const { entries: symptomEntries } = usePMOSSymptoms(14);
    const checkin = useTodayCheckin();

    const pmos = showsPmosTools(answers);
    const energy = todayEnergy ?? checkin.log.energyLevel ?? null;
    const suggestion = suggestEffort('', energy);
    const fallbackEffort: Effort = answers.activity === 'low' && energy == null ? 'gentle' : suggestion.effort;
    const symptomFocus = useMemo(
        () => buildSymptomFoodFocus({ entries: symptomEntries, checkin: checkin.checkin, lang, showPmos: pmos }),
        [symptomEntries, checkin.checkin, lang, pmos]
    );

    const avoid = foodPrefs.prefs.avoid;
    const allergies = foodPrefs.prefs.allergies ?? [];
    const picks = useMemo(
        () => {
            const safe = library.recipes.filter((r) => avoidedIn(r, avoid).length === 0 && allergensIn(r, allergies).length === 0);
            return key
                ? rankRecipesForPhase(safe, key, lang, 5)
                : rankRecipesForSymptoms(safe, symptomFocus, lang, 5);
        },
        [library.recipes, avoid, allergies, key, lang, symptomFocus]
    );

    // One tip at most: PMOS (weekly consistency) wins, since it sits with the weekly goals.
    const pmosGoal = answers.goal === 'pmos' || pmos;
    const showGoals = pmosGoal && !isGuest;
    const note = pmosGoal ? text.pmosNote : answers.activity === 'low' ? text.lowActivityNote : null;

    const fallbackEyebrow = suggestionMode === 'schedule'
        ? extra.bySchedule
        : suggestionMode === 'manual'
            ? extra.byManual
            : energy != null ? extra.byEnergy : extra.noPhaseMove;
    const moveEyebrow = copy ? `${extra.forPhase} · ${copy.name}` : fallbackEyebrow;
    const moveTitle = copy ? copy.movement.title : extra.moveFallbackTitle[fallbackEffort];
    const moveDesc = copy ? copy.movement.desc : energy != null ? pick(EFFORT_WHY[fallbackEffort], lang) : pick(NO_PHASE_WHY, lang);
    const foodEyebrow = copy
        ? `${extra.forPhase} · ${copy.name}`
        : suggestionMode === 'schedule'
            ? extra.bySchedule
            : suggestionMode === 'manual'
                ? extra.byManual
                : symptomFocus.hasSymptoms ? extra.bySymptoms : extra.noPhaseFood;
    const foodTitle = copy ? copy.food.title : symptomFocus.cardTitle;
    const foodDesc = focus ? focus.why[lang] : symptomFocus.why;
    const uncertaintyHint = !copy && suggestionMode !== 'schedule' && suggestionMode !== 'manual'
        ? (lang === 'es'
            ? 'Sin una fase estimada confiable, estas ideas se organizan según tus síntomas y energía.'
            : 'Without a reliable estimated phase, these ideas follow your symptoms and energy.')
        : null;

    // Two cards (movement, food). Phase name and hormones already sit in the explorer/hero, so they are not repeated here.
    const card = 'relative isolate overflow-hidden bg-card rounded-[28px] p-5 sm:p-6 flex flex-col gap-4 min-w-0 lg:self-stretch';
    const eyebrow = 'text-xs font-semibold uppercase tracking-wider text-verde-ink min-w-0 truncate';
    const cta = 'shrink-0 text-xs sm:text-sm font-semibold text-vino-light flex items-center gap-1 min-h-11 sm:min-h-10 cursor-pointer hover:underline whitespace-nowrap';
    const movementCard = showMovement ? (
        <section key="movement" data-phase={key ?? undefined} aria-label={copy ? `${text.recommendTitle} · ${copy.name}` : moveEyebrow} className={card}>
            <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                    <p className={eyebrow}>{moveEyebrow}</p>
                    <button onClick={() => router.push('/routines?tab=phase')} className={cta}>{text.workoutCta}<Icon name="arrow_forward" size={14} /></button>
                </div>
                <h3 className="text-foreground text-[17px] sm:text-[18px] font-semibold tracking-tight text-balance">{moveTitle}</h3>
                <p className="text-xs text-muted-foreground leading-snug text-pretty">{moveDesc}</p>
                {uncertaintyHint && <p className="text-xs text-durazno-ink leading-snug text-pretty">{uncertaintyHint}</p>}
            </div>
            <PhaseVideoPicks phase={key} effort={key ? null : fallbackEffort} lang={lang} lowActivity={answers.activity === 'low'} count={3} carousel />
            {showGoals
                ? <div className="mt-auto"><WeekGoals lang={lang} note={note ?? undefined} /></div>
                : note && <div className="mt-auto rounded-2xl bg-muted px-4 py-3"><Tip text={note} /></div>}
        </section>
    ) : null;
    const foodCard = showFood ? (
        <section key="nutrition" data-phase={key ?? undefined} aria-label={copy ? `${extra.meals} · ${copy.name}` : foodEyebrow} className={card}>
            <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                    <p className={eyebrow}>{foodEyebrow}</p>
                    <button onClick={() => router.push('/nutrition?tab=recipes')} className={cta}>{text.foodCta}<Icon name="arrow_forward" size={14} /></button>
                </div>
                <h3 className="text-foreground text-[17px] sm:text-[18px] font-semibold tracking-tight text-balance">{foodTitle}</h3>
                <p className="text-xs text-muted-foreground leading-snug text-pretty">{foodDesc}</p>
                {!key && !symptomFocus.hasSymptoms && !isGuest && (
                    <Link href="/log#log-card-symptoms" className="self-start inline-flex items-center gap-1 min-h-10 text-xs font-semibold text-vino-light hover:underline">
                        <Icon name="monitor_heart" size={14} />
                        {extra.logSymptoms}
                    </Link>
                )}
            </div>
            {picks.length > 0
                ? <PhaseRecipePicks compact carousel matches={picks.slice(0, 3)} onOpen={() => router.push('/nutrition?tab=recipes')} />
                : <p className="text-muted-foreground text-sm">{copy?.food.desc ?? symptomFocus.why}</p>}
        </section>
    ) : null;
    const nutritionFirst = order ? order.indexOf('nutrition') < order.indexOf('movement') : false;
    return (
        <>
            {nutritionFirst ? foodCard : movementCard}
            {nutritionFirst ? movementCard : foodCard}
        </>
    );
};
