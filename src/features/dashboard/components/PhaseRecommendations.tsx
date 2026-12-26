'use client';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/i18n/LanguageContext';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { showsPmosTools, type OnboardingAnswers } from '@/features/setup/onboarding';
import { useRecipes } from '@/hooks/useRecipes';
import { recipeTitle } from '@/lib/recipes/normalize';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { allergensIn, avoidedIn } from '@/lib/nutrition/foodPreferences';
import { toPhaseKey, rankRecipesForPhase, rankRecipesForSymptoms, buildSymptomFoodFocus, FOOD_FOCUS } from '@/lib/cycle/phaseSuggestions';
import { PhaseVideoPicks } from './PhaseVideoPicks';
import { RecipeDetailModal } from '@/features/health/components/RecipeDetailModal';
import { suggestedTags } from '@/services/recipesService';
import { useGuest } from '@/hooks/useGuest';
import { suggestEffort, type Effort } from '@/lib/exercise/weeklyActivity';
import { EFFORT_WHY, NO_PHASE_WHY, pick } from '@/features/health/phaseTabCopy';
import { dashboardText, phaseKey } from '../dashboardText';
import type { CareModuleId } from '@/lib/carePrefs';

interface Props {
    phase: string | null;
    /** The real phase today, without a preview; null when it is not reliable. */
    currentPhase?: string | null;
    answers: OnboardingAnswers;
    todayEnergy?: number | null;
    showMovement?: boolean;
    showFood?: boolean;
    order?: CareModuleId[];
}

type Recipe = ReturnType<typeof useRecipes>['recipes'][number];

const COPY = {
  es: {
    recipes: 'Ver recetas',
    routines: 'Ver videos',
    logSymptoms: 'Registrar síntomas',
    protein: (n: number) => `${n} g de proteína`,
    pmosMove: 'La constancia importa más que la intensidad',
    noPhaseFood: 'Para acompañar tu día',
    moveFallbackTitle: {
      gentle: 'Movimiento suave y movilidad',
      moderate: 'Fuerza moderada y constancia',
      strong: 'Fuerza e intensidad controlada',
    } as Record<Effort, string>,
  },
  en: {
    recipes: 'See recipes',
    routines: 'See videos',
    logSymptoms: 'Log symptoms',
    protein: (n: number) => `${n} g of protein`,
    pmosMove: 'Consistency matters more than intensity',
    noPhaseFood: 'To go with your day',
    moveFallbackTitle: {
      gentle: 'Gentle movement and mobility',
      moderate: 'Moderate strength and consistency',
      strong: 'Controlled strength and intensity',
    } as Record<Effort, string>,
  },
};

/** Three recipes: one large and two in a list. */
export const RecipeTrio: React.FC<{ recipes: Recipe[]; lang: 'es' | 'en'; hideNumbers: boolean; onOpen: (recipe: Recipe) => void }> = ({ recipes, lang, hideNumbers, onOpen }) => {
    const [lead, ...others] = recipes;
    const meta = (r: Recipe) => [
        !hideNumbers && r.readyInMinutes ? `${r.readyInMinutes} min` : '',
        !hideNumbers && r.nutrition?.protein ? COPY[lang].protein(Math.round(r.nutrition.protein)) : '',
    ].filter(Boolean).join(', ');
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button type="button" onClick={() => onOpen(lead)} aria-haspopup="dialog" className="group flex flex-col gap-2.5 min-w-0 text-left cursor-pointer">
                <span className="block h-40 rounded-2xl overflow-hidden bg-muted">
                    {lead.imageUrl && <img src={lead.imageUrl} alt="" loading="lazy" className="size-full object-cover" />}
                </span>
                <span className="min-w-0">
                    <span className="text-base font-semibold text-foreground leading-snug line-clamp-2 group-hover:underline underline-offset-4">{recipeTitle(lead, lang)}</span>
                    <span className="block text-sm text-muted-foreground tabular-nums">{meta(lead)}</span>
                </span>
            </button>
            <ul className="flex flex-col justify-center gap-4">
                {others.map((r) => (
                    <li key={r.id}>
                        <button type="button" onClick={() => onOpen(r)} aria-haspopup="dialog" className="group w-full flex items-center gap-3 text-left cursor-pointer">
                            <span className="block size-16 shrink-0 rounded-xl overflow-hidden bg-muted">
                                {r.imageUrl && <img src={r.imageUrl} alt="" loading="lazy" className="size-full object-cover" />}
                            </span>
                            <span className="min-w-0">
                                <span className="text-base font-semibold text-foreground leading-snug line-clamp-2 group-hover:underline underline-offset-4">{recipeTitle(r, lang)}</span>
                                <span className="block text-sm text-muted-foreground tabular-nums">{meta(r)}</span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
};

/** Movement and food for today, following the phase when it is reliable and symptoms and energy when it is not. */
export const PhaseRecommendations: React.FC<Props> = ({
    phase,
    currentPhase = null,
    answers,
    todayEnergy = null,
    showMovement = true,
    showFood = true,
    order,
}) => {
    const { isGuest } = useGuest();
    const { hideNumbers } = useDisplayPrefs();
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
    const [openRecipeId, setOpenRecipeId] = useState<string | null>(null);
    const openRecipe = library.recipes.find((r) => r.id === openRecipeId);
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
                ? rankRecipesForPhase(safe, key, lang, 3)
                : rankRecipesForSymptoms(safe, symptomFocus, lang, 3);
        },
        [library.recipes, avoid, allergies, key, lang, symptomFocus]
    );

    const pmosGoal = answers.goal === 'pmos' || pmos;
    const moveTitle = copy ? copy.movement.title : extra.moveFallbackTitle[fallbackEffort];
    const moveDesc = copy ? copy.movement.desc : pmosGoal ? extra.pmosMove : energy != null ? pick(EFFORT_WHY[fallbackEffort], lang) : pick(NO_PHASE_WHY, lang);
    const foodTitle = copy ? copy.food.title : symptomFocus.cardTitle;
    const foodDesc = focus ? focus.why[lang] : symptomFocus.hasSymptoms ? symptomFocus.why : extra.noPhaseFood;

    const card = (key: string, title: string, desc: string, link: { href: string; label: string }, body: React.ReactNode) => (
        <section key={key} aria-labelledby={`home-${key}`} className="bg-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-4 min-w-0">
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <h3 id={`home-${key}`} className="text-foreground text-lg sm:text-xl leading-snug tracking-tight">{title}</h3>
                    <p className="text-[15px] text-muted-foreground">{desc}</p>
                </div>
                <Link href={link.href} className="shrink-0 inline-flex items-center min-h-10 -mt-1 text-[15px] font-semibold text-vino underline underline-offset-4">{link.label}</Link>
            </div>
            {body}
        </section>
    );
    const movementCard = showMovement && card('movement', moveTitle, moveDesc, { href: '/routines?tab=videos', label: extra.routines },
        <PhaseVideoPicks phase={key} effort={key ? null : fallbackEffort} lang={lang} lowActivity={answers.activity === 'low'} logPhase={currentPhase ? toPhaseKey(currentPhase) : null} />);
    const foodCard = showFood && card('nutrition', foodTitle, foodDesc, { href: '/nutrition?tab=recipes', label: extra.recipes }, (
        <>
            {picks.length > 0
                ? <RecipeTrio recipes={picks.map((m) => m.recipe)} lang={lang} hideNumbers={hideNumbers} onOpen={(r) => setOpenRecipeId(r.id)} />
                : <p className="text-muted-foreground">{copy?.food.desc ?? symptomFocus.why}</p>}
            {!key && !symptomFocus.hasSymptoms && !isGuest && (
                <Link href="/log#log-card-symptoms" className="self-start inline-flex items-center min-h-10 text-[15px] font-semibold text-vino underline underline-offset-4">{extra.logSymptoms}</Link>
            )}
        </>
    ));
    const nutritionFirst = order ? order.indexOf('nutrition') < order.indexOf('movement') : true;
    return (
        <>
            {nutritionFirst ? <>{foodCard}{movementCard}</> : <>{movementCard}{foodCard}</>}
            {openRecipe && (
                <RecipeDetailModal
                    recipe={openRecipe}
                    onClose={() => setOpenRecipeId(null)}
                    onToggleFavorite={isGuest ? undefined : library.toggleFavorite}
                    onSetTags={isGuest ? undefined : library.setMyTags}
                    suggestions={suggestedTags(language)}
                    avoid={avoid}
                    allergies={allergies}
                />
            )}
        </>
    );
};
