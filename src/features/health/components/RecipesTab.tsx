'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import type { LibraryRecipe } from '@/types/recipes';
import { EMPTY_RECIPE_FILTERS, type PmosAxisFilter, type RecipeFilters, type RecipeSortOption, type useRecipes } from '@/hooks/useRecipes';
import { usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { allergensIn, avoidedIn } from '@/lib/nutrition/foodPreferences';
import { tagKey } from '@/lib/nutrition/recipeTags';
import { recipeTitle } from '@/lib/recipes/normalize';
import { countryLabel } from '@/lib/nutrition/countryNames';
import { BUDGET_LABELS, RECIPE_BUDGETS } from '@/lib/nutrition/recipeBudget';
import {
  canonicalIngredientKey,
  isLowEnergyRecipe,
  scorePantryMatch,
  type PantryEntryInput,
} from '@/lib/nutrition/realLife';
import { formatIngredientQty, type RecipeAvailabilityResult } from '@/lib/planner/availability';
import { todayLocal } from '@/features/health/pmos/shared';
import type { FrequentMeal } from '@/services/plannerService';
import type { PantryLoadStatus } from '@/hooks/usePantryData';
import { Icon } from '@/components/ui/Icon';
import { RecipeCard, thumbOf, type RecipeAvailabilityBadge } from './RecipeCard';

type Library = ReturnType<typeof useRecipes>;

interface Props {
  library: Library;
  language: 'es' | 'en';
  isGuest: boolean;
  hideNumbers: boolean;
  likes: string[];
  avoid: string[];
  allergies?: string[];
  /** Daily protein goal in grams. */
  proteinTarget: number;
  /** What was logged today (from saved plate analyses); null when unknown, e.g. for guests. */
  today: { protein: number; kcal: number } | null;
  /** Optional block shown between the highlights and the catalog (phase picks). */
  phaseSection?: React.ReactNode;
  /** Pantry items (with optional expiry dates) for "cook with what you have". */
  pantryItems?: PantryEntryInput[];
  /** Loading status for the pantry items so empty and loading states never collide. */
  pantryStatus?: PantryLoadStatus;
  onRetryPantry?: () => void;
  /** Opens the catalog pre-filtered by the user's pantry (without opening AI). */
  initialPantryOnly?: boolean;
  /** Opens the catalog pre-filtered by specific ingredients (e.g. from Kitchen). */
  initialIngredients?: string[];
  /** Match mode for `initialIngredients` ('all' by default, or 'any'). */
  initialMatchMode?: 'all' | 'any';
  /** Reactive local YYYY-MM-DD date (updates at midnight). */
  todayIso?: string;
  /** True when today's daily check-in reports low energy. */
  lowEnergySuggested?: boolean;
  /** Saved frequent meals for one-tap logging. */
  frequentMeals?: FrequentMeal[];
  onUseFrequentMeal?: (meal: FrequentMeal) => void;
  onDeleteFrequentMeal?: (id: string) => void;
  onOpen: (recipe: LibraryRecipe) => void;
  onGenerate: () => void;
  onNewRecipe: () => void;
}

type PantryFilterMode = 'none' | 'cookable' | 'review' | 'missing_one' | 'use_soon' | 'any_match';

const PAGE = 12;
const TAGS_COLLAPSED = 6;

type MealSlot = 'desayuno' | 'almuerzo' | 'snack' | 'cena';
const MEALS: { id: string; es: string; en: string; icon: string }[] = [
  { id: '', es: 'Todas', en: 'All', icon: 'restaurant' },
  { id: 'desayuno', es: 'Desayuno', en: 'Breakfast', icon: 'free_breakfast' },
  { id: 'almuerzo', es: 'Almuerzo', en: 'Lunch', icon: 'meal_ideas' },
  { id: 'cena', es: 'Cena', en: 'Dinner', icon: 'soup_kitchen' },
  { id: 'snack', es: 'Snacks', en: 'Snacks', icon: 'cookie' },
  { id: 'postre', es: 'Postres', en: 'Desserts', icon: 'local_florist' },
];
const MEAL_KEYS = new Set(MEALS.map((m) => m.id).filter(Boolean).concat('postre fit'));
const SLOT_LABEL: Record<MealSlot, { es: string; en: string }> = {
  desayuno: { es: 'tu desayuno', en: 'your breakfast' },
  almuerzo: { es: 'tu almuerzo', en: 'your lunch' },
  snack: { es: 'tu merienda', en: 'your snack' },
  cena: { es: 'tu cena', en: 'your dinner' },
};
const TAG_ICON: Record<string, string> = {
  'alta proteina': 'auto_awesome',
  proteina: 'auto_awesome',
  'bajo ig': 'show_chart',
  'sin gluten': 'grain',
  'sin lactosa': 'water_drop',
  'sin azucar': 'remove',
  'perder peso': 'trending_up',
  'ganar musculo': 'fitness_center',
  antiinflamatorio: 'eco',
  vegetariano: 'plant',
  fibra: 'grain',
  hierro: 'bolt',
  'omega 3': 'water_drop',
  energia: 'bolt',
};

const slotForNow = (): MealSlot => {
  const h = new Date().getHours();
  return h < 11 ? 'desayuno' : h < 16 ? 'almuerzo' : h < 18 ? 'snack' : 'cena';
};
const keysOf = (r: LibraryRecipe) => [...r.tags, ...r.myTags].map(tagKey);
const protein = (r: LibraryRecipe) => r.nutrition?.protein ?? 0;

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h4 className="text-xs font-semibold tracking-[0.12em] uppercase text-muted-foreground mb-3">{children}</h4>
);

const Chip: React.FC<{ active: boolean; onClick: () => void; icon?: string; children: React.ReactNode }> = ({ active, onClick, icon, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full border text-sm transition-[color,background-color,border-color,transform] duration-200 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95 cursor-pointer ${
      active
        ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold'
        : 'border-border-separator text-foreground hover:bg-secondary'
    }`}
  >
    {icon && <Icon name={icon} size={16} weight={active ? 'fill' : 'regular'} className="transition-transform duration-200" />}
    {children}
  </button>
);

export const RecipesTab: React.FC<Props> = ({
  library,
  language,
  isGuest,
  hideNumbers,
  likes,
  avoid,
  allergies = [],
  proteinTarget,
  today,
  phaseSection,
  pantryItems = [],
  pantryStatus = 'idle',
  onRetryPantry,
  initialPantryOnly = false,
  initialIngredients = [],
  initialMatchMode = 'all',
  todayIso: todayIsoProp,
  lowEnergySuggested = false,
  frequentMeals = [],
  onUseFrequentMeal,
  onDeleteFrequentMeal,
  onOpen,
  onGenerate,
  onNewRecipe,
}) => {
  const isEs = language === 'es';
  const showPmos = usePmosToolsVisible();
  const t = (es: string, en: string) => (isEs ? es : en);
  const { filters, setFilters } = library;
  const set = (patch: Partial<RecipeFilters>) => setFilters({ ...filters, ...patch });

  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [filters]);
  const [showAllTags, setShowAllTags] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [lowEnergyMode, setLowEnergyMode] = useState(false);
  const [pantryFilterMode, setPantryFilterMode] = useState<PantryFilterMode>(initialPantryOnly ? 'any_match' : 'none');
  const [selectedIngredients, setSelectedIngredients] = useState<string[]>(initialIngredients);
  const [ingredientMatchMode, setIngredientMatchMode] = useState<'all' | 'any'>(initialMatchMode);
  const [slot, setSlot] = useState<MealSlot>('desayuno');
  const todayIso = todayIsoProp ?? todayLocal();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const pantryOnlyMode = pantryFilterMode !== 'none';

  useEffect(() => {
    if (initialPantryOnly) setPantryFilterMode((m) => (m === 'none' ? 'any_match' : m));
  }, [initialPantryOnly]);

  useEffect(() => {
    if (initialIngredients.length > 0) setSelectedIngredients(initialIngredients);
  }, [initialIngredients]);

  useEffect(() => {
    setIngredientMatchMode(initialMatchMode);
  }, [initialMatchMode]);

  useEffect(() => {
    setSlot(slotForNow());
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pmosAxes = filters.pmosAxes ?? [];
  const activeFilterCount =
    Number(filters.favoritesOnly) + Number(filters.mineOnly) + Number(filters.skipAvoided) + Number(filters.withLiked)
    + Number(lowEnergyMode) + Number(pantryOnlyMode) + Number(selectedIngredients.length > 0)
    + filters.tags.length + pmosAxes.length + Number(!!filters.category) + Number(!!filters.country)
    + Number(!!filters.maxMinutes) + Number(!!filters.budget);
  const filtersActive = activeFilterCount > 0 || !!filters.text;

  // Meal counts over the whole catalog, like the sidebar of a store.
  const mealCounts = useMemo(() => {
    const counts: Record<string, number> = { '': library.recipes.length };
    for (const r of library.recipes) {
      const keys = new Set(keysOf(r));
      for (const m of MEALS) if (m.id && keys.has(m.id)) counts[m.id] = (counts[m.id] ?? 0) + 1;
    }
    return counts;
  }, [library.recipes]);

  // Goal and diet tags: meal tags already live in the meal list above.
  const goalTags = library.tagOptions.filter((tag) => !MEAL_KEYS.has(tag.key));
  const shownTags = showAllTags ? goalTags : goalTags.filter((tag, i) => i < TAGS_COLLAPSED || filters.tags.includes(tag.key));
  const hiddenTagCount = goalTags.length - shownTags.length;

  // Highlights: one recipe for the coming meal, and three protein-rich ones to close the day's gap.
  const { hero, extras } = useMemo(() => {
    const safe = library.recipes.filter((r) => avoidedIn(r, avoid).length === 0 && allergensIn(r, allergies).length === 0);
    const byProtein = [...safe].sort((a, b) => protein(b) - protein(a));
    const withPhoto = byProtein.filter((r) => r.imageUrl);
    const slotPool = withPhoto.filter((r) => keysOf(r).includes(slot));
    const quickSnackPool = slot === 'snack'
      ? withPhoto.filter((r) => (r.readyInMinutes ?? 99) <= 20 && keysOf(r).some((k) => k === 'snack' || k === 'desayuno' || k === 'postre'))
      : [];
    const heroPick = quickSnackPool[0] ?? slotPool.find((r) => slot !== 'snack' || (r.readyInMinutes ?? 99) <= 25) ?? slotPool[0] ?? withPhoto[0] ?? null;
    return { hero: heroPick, extras: byProtein.filter((r) => r !== heroPick && protein(r) > 0).slice(0, 3) };
  }, [library.recipes, avoid, allergies, slot]);

  const remaining = today ? Math.max(0, Math.round(proteinTarget - today.protein)) : null;
  const fmt = (v: number) => Math.round(v).toLocaleString(isEs ? 'es-CO' : 'en-US');
  const showHighlights = !filtersActive && !library.loading && !!hero;

  const pantryMatchById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof scorePantryMatch>>();
    if (pantryItems.length === 0) return map;
    for (const r of library.recipes) {
      map.set(r.id, scorePantryMatch(r.ingredients, pantryItems, todayIso, { baseServings: r.servings || 1 }));
    }
    return map;
  }, [library.recipes, pantryItems, todayIso]);

  const pantryModeCounts = useMemo(() => {
    let cookable = 0;
    let review = 0;
    let missingOne = 0;
    let useSoon = 0;
    for (const r of library.filtered) {
      const av = pantryMatchById.get(r.id)?.availability;
      if (!av || !av.hasEvaluableIngredients) continue;
      if (av.canCookNow) cookable += 1;
      if (av.hasAllNeedsReview) review += 1;
      if (av.missingOne) missingOne += 1;
      if (av.expiringMatches.length > 0) useSoon += 1;
    }
    return { cookable, review, missingOne, useSoon };
  }, [library.filtered, pantryMatchById]);

  const recipeMatchesSelectedIngredients = (r: LibraryRecipe): boolean => {
    if (selectedIngredients.length === 0) return true;
    const needed = selectedIngredients.map((s) => canonicalIngredientKey(s)).filter(Boolean);
    if (needed.length === 0) return true;
    const recipeKeys = new Set(r.ingredients.map((i) => canonicalIngredientKey(i)).filter(Boolean));
    return ingredientMatchMode === 'all'
      ? needed.every((k) => recipeKeys.has(k))
      : needed.some((k) => recipeKeys.has(k));
  };

  const effectiveFiltered = useMemo(() => {
    let list = library.filtered;
    if (lowEnergyMode) {
      list = list.filter((r) => isLowEnergyRecipe(r, { avoid, allergies, maxMinutes: 15, maxIngredients: 8 }));
    }
    if (selectedIngredients.length > 0) {
      list = list.filter(recipeMatchesSelectedIngredients);
    }
    if (pantryOnlyMode && pantryItems.length > 0) {
      list = list.filter((r) => {
        const av = pantryMatchById.get(r.id)?.availability;
        if (!av || !av.hasEvaluableIngredients) return false;
        if (pantryFilterMode === 'cookable') return av.canCookNow;
        if (pantryFilterMode === 'review') return av.hasAllNeedsReview;
        if (pantryFilterMode === 'missing_one') return av.missingOne;
        if (pantryFilterMode === 'use_soon') return av.expiringMatches.length > 0;
        return av.available.length > 0 || av.toConfirm.length > 0 || av.insufficient.length > 0;
      });
    }
    if (lowEnergyMode || pantryOnlyMode) {
      return [...list].sort((a, b) => {
        const avA = pantryMatchById.get(a.id)?.availability;
        const avB = pantryMatchById.get(b.id)?.availability;
        if (pantryFilterMode === 'use_soon') {
          const missDiff = (avA?.pendingPurchaseCount ?? 99) - (avB?.pendingPurchaseCount ?? 99);
          if (missDiff !== 0) return missDiff;
          const expDiff = (avB?.expiringMatches.length ?? 0) - (avA?.expiringMatches.length ?? 0);
          if (expDiff !== 0) return expDiff;
        }
        const sa = avA?.score ?? 0;
        const sb = avB?.score ?? 0;
        if (sb !== sa) return sb - sa;
        return (a.readyInMinutes ?? 99) - (b.readyInMinutes ?? 99);
      });
    }
    return list;
  }, [library.filtered, lowEnergyMode, selectedIngredients, ingredientMatchMode, pantryOnlyMode, pantryFilterMode, pantryItems.length, pantryMatchById, avoid, allergies]);

  const badgeForRecipe = (av: RecipeAvailabilityResult | undefined): RecipeAvailabilityBadge | null => {
    if (!av || !av.hasEvaluableIngredients) return null;
    if (av.canCookNow) {
      return { label: t('Puedo preparar ahora', 'Ready to cook'), tone: 'ready' };
    }
    if (av.hasAllNeedsReview) {
      return { label: t('Revisar cantidades', 'Check quantities'), tone: 'review' };
    }
    if (av.missingOne) {
      const only = av.missing[0] ?? av.insufficient[0];
      const deficit = only?.deficitQty != null && only.unit ? ` (${formatIngredientQty(only.deficitQty, only.unit, isEs)})` : '';
      return { label: t(`Te falta 1: ${only?.label ?? ''}${deficit}`, `Missing 1: ${only?.label ?? ''}${deficit}`), tone: 'almost' };
    }
    if (av.expiringMatches.length > 0 && pantryFilterMode === 'use_soon') {
      return {
        label: t(`Usa pronto · ${av.pendingPurchaseCount} falta(n)`, `Use soon · ${av.pendingPurchaseCount} missing`),
        tone: 'soon',
      };
    }
    if (av.available.length > 0 || av.toConfirm.length > 0) {
      const covered = av.available.length + av.toConfirm.length;
      return {
        label: t(`${covered}/${av.items.length} en tu cocina`, `${covered}/${av.items.length} in kitchen`),
        tone: 'partial',
      };
    }
    return null;
  };

  const shown = effectiveFiltered.slice(0, limit);

  const secondaryActiveCount = Number(!!filters.country) + Number(!!filters.budget) + filters.tags.length;
  const moreFiltersOpen = showMoreFilters || secondaryActiveCount > 0;

  const PANTRY_MODE_LABEL: Record<Exclude<PantryFilterMode, 'none'>, { es: string; en: string; descEs: string; descEn: string }> = {
    cookable: {
      es: 'Puedo preparar ahora',
      en: 'Ready to cook',
      descEs: 'Todos los ingredientes evaluables están cubiertos en tu cocina.',
      descEn: 'All evaluable ingredients are covered in your kitchen.',
    },
    review: {
      es: 'Tengo los ingredientes · revisar cantidades',
      en: 'Have ingredients · check quantities',
      descEs: 'Tienes todos los ingredientes, pero alguno no tiene cantidad exacta confirmada.',
      descEn: 'You have every ingredient, but at least one needs its quantity confirmed.',
    },
    missing_one: {
      es: 'Me falta uno',
      en: 'Missing one',
      descEs: 'Exactamente un ingrediente pendiente de compra y ninguna cantidad dudosa.',
      descEn: 'Exactly one item pending purchase with no ambiguous quantities.',
    },
    use_soon: {
      es: 'Usar pronto',
      en: 'Use soon',
      descEs: 'Incluye ingredientes que caducan entre hoy y los próximos 3 días (excluye vencidos).',
      descEn: 'Uses items expiring from today through the next 3 days (excludes expired).',
    },
    any_match: {
      es: 'Con mi despensa',
      en: 'With my pantry',
      descEs: 'Recetas que aprovechan al menos un ingrediente disponible en tu cocina.',
      descEn: 'Recipes using at least one available item from your kitchen.',
    },
  };

  const clearAllFilters = () => {
    setFilters({ ...EMPTY_RECIPE_FILTERS, sortBy: filters.sortBy });
    setLowEnergyMode(false);
    setPantryFilterMode('none');
    setSelectedIngredients([]);
  };

  const activeChips: { key: string; label: string; onClear: () => void }[] = [
    ...(lowEnergyMode ? [{ key: 'low-energy', label: t('Poca energía (≤ 15 min)', 'Low energy (≤ 15 min)'), onClear: () => setLowEnergyMode(false) }] : []),
    ...(pantryFilterMode !== 'none'
      ? [{ key: 'pantry-mode', label: PANTRY_MODE_LABEL[pantryFilterMode][language], onClear: () => setPantryFilterMode('none') }]
      : []),
    ...(selectedIngredients.length > 0
      ? [{
          key: 'selected-ingredients',
          label: t(
            `Con: ${selectedIngredients.join(', ')} (${ingredientMatchMode === 'all' ? 'todos' : 'cualquiera'})`,
            `With: ${selectedIngredients.join(', ')} (${ingredientMatchMode === 'all' ? 'all' : 'any'})`,
          ),
          onClear: () => setSelectedIngredients([]),
        }]
      : []),
    ...(filters.text ? [{ key: 'text', label: `"${filters.text}"`, onClear: () => set({ text: '' }) }] : []),
    ...(filters.category
      ? [{ key: 'cat', label: MEALS.find((m) => m.id === filters.category)?.[language] ?? filters.category, onClear: () => set({ category: undefined }) }]
      : []),
    ...(filters.maxMinutes ? [{ key: 'time', label: `≤ ${filters.maxMinutes} min`, onClear: () => set({ maxMinutes: undefined }) }] : []),
    ...(filters.favoritesOnly ? [{ key: 'fav', label: t('Favoritas', 'Favorites'), onClear: () => set({ favoritesOnly: false }) }] : []),
    ...(filters.mineOnly ? [{ key: 'mine', label: t('Mis recetas', 'My recipes'), onClear: () => set({ mineOnly: false }) }] : []),
    ...(filters.skipAvoided ? [{ key: 'avoid', label: t('Sin lo que evito', 'Without what I avoid'), onClear: () => set({ skipAvoided: false }) }] : []),
    ...(filters.withLiked ? [{ key: 'liked', label: t('Con lo que me gusta', 'With foods I like'), onClear: () => set({ withLiked: false }) }] : []),
    ...pmosAxes.map((axis) => ({
      key: `pmos-${axis}`,
      label: axis === 'glucose' ? t('Carga glucémica baja', 'Low glycemic load') : axis === 'inflammation' ? t('Antiinflamatoria', 'Anti-inflammatory') : t('Apoyo hormonal', 'Hormone support'),
      onClear: () => set({ pmosAxes: pmosAxes.filter((k) => k !== axis) }),
    })),
    ...(filters.country ? [{ key: 'country', label: countryLabel(filters.country, language), onClear: () => set({ country: undefined }) }] : []),
    ...(filters.budget ? [{ key: 'budget', label: BUDGET_LABELS[filters.budget][language], onClear: () => set({ budget: undefined }) }] : []),
    ...filters.tags.map((tag) => ({
      key: `tag-${tag}`,
      label: goalTags.find((g) => g.key === tag)?.label ?? tag,
      onClear: () => set({ tags: filters.tags.filter((k) => k !== tag) }),
    })),
  ];

  const filtersPanel = (
    <div className="bg-card rounded-[28px] p-5 sm:p-6 border border-border-separator/60 flex flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-foreground">{t('Filtros', 'Filters')}</h3>
        <button
          type="button"
          onClick={clearAllFilters}
          disabled={!filtersActive}
          className="min-h-10 px-4 rounded-full bg-secondary text-sm font-medium text-foreground hover:bg-accent disabled:opacity-50 transition-[color,background-color,transform,opacity] duration-200 motion-safe:active:scale-95 cursor-pointer disabled:cursor-default"
        >
          {t('Limpiar', 'Clear')}
        </button>
      </div>

      <div>
        <SectionLabel>{t('Comida', 'Meal')}</SectionLabel>
        <ul className="flex flex-col gap-1">
          {MEALS.map((m) => {
            const active = (filters.category || '') === m.id;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => set({ category: m.id || undefined })}
                  aria-pressed={active}
                  className={`group w-full min-h-12 px-4 rounded-2xl flex items-center gap-3 text-left border transition-[color,background-color,border-color,transform] duration-200 ease-out motion-safe:hover:translate-x-0.5 motion-safe:active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold'
                      : 'border-transparent text-foreground hover:bg-secondary'
                  }`}
                >
                  <Icon name={m.icon} size={20} weight={active ? 'bold' : 'regular'} className="transition-transform duration-200 motion-safe:group-hover:scale-110" />
                  <span className="flex-1">{m[language]}</span>
                  <span className={`text-sm tabular-nums ${active ? 'text-vino' : 'text-muted-foreground'}`}>{mealCounts[m.id] ?? 0}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div>
        <SectionLabel>{t('Tiempo de preparación', 'Prep time')}</SectionLabel>
        <div className="flex flex-wrap gap-2">
          {[15, 30, 45].map((mins) => {
            const active = filters.maxMinutes === mins;
            return (
              <Chip
                key={mins}
                active={active}
                icon="schedule"
                onClick={() => set({ maxMinutes: active ? undefined : mins })}
              >
                {t(`≤ ${mins} min`, `≤ ${mins} min`)}
              </Chip>
            );
          })}
        </div>
      </div>

      {!isGuest && (
        <div>
          <SectionLabel>{t('Para ti', 'For you')}</SectionLabel>
          <div className="flex flex-wrap gap-2">
            <Chip active={filters.favoritesOnly} onClick={() => set({ favoritesOnly: !filters.favoritesOnly })} icon="favorite">
              {t('Favoritas', 'Favorites')}
            </Chip>
            <Chip active={filters.mineOnly} onClick={() => set({ mineOnly: !filters.mineOnly })} icon="person">
              {t('Mis recetas', 'My recipes')}
            </Chip>
            {avoid.length > 0 && (
              <Chip active={filters.skipAvoided} onClick={() => set({ skipAvoided: !filters.skipAvoided })} icon="close">
                {t('Sin lo que evito', 'Without what I avoid')}
              </Chip>
            )}
            {likes.length > 0 && (
              <Chip active={filters.withLiked} onClick={() => set({ withLiked: !filters.withLiked })} icon="check_circle">
                {t('Con lo que me gusta', 'With foods I like')}
              </Chip>
            )}
          </div>
        </div>
      )}

      {showPmos && (
        <div>
          <SectionLabel>{t('Perfil nutricional SOMP', 'PMOS nutrition profile')}</SectionLabel>
          <p className="text-xs text-muted-foreground mb-2.5 leading-relaxed">
            {t('Filtra según glucosa estable, inflamación o apoyo hormonal.', 'Filter by steady glucose, inflammation, or hormone support.')}
          </p>
          <div className="flex flex-wrap gap-2">
            {([
              { id: 'glucose', icon: 'bloodtype', es: 'Carga glucémica baja', en: 'Low glycemic load' },
              { id: 'inflammation', icon: 'spa', es: 'Antiinflamatoria', en: 'Anti-inflammatory' },
              { id: 'hormones', icon: 'vital_signs', es: 'Apoyo hormonal', en: 'Hormone support' },
            ] as const satisfies readonly { id: PmosAxisFilter; icon: string; es: string; en: string }[]).map((axis) => {
              const active = pmosAxes.includes(axis.id);
              return (
                <Chip
                  key={axis.id}
                  active={active}
                  icon={axis.icon}
                  onClick={() => set({ pmosAxes: active ? pmosAxes.filter((k) => k !== axis.id) : [...pmosAxes, axis.id] })}
                >
                  {t(axis.es, axis.en)}
                </Chip>
              );
            })}
          </div>
        </div>
      )}

      {(library.countryOptions.length > 0 || goalTags.length > 0 || RECIPE_BUDGETS.length > 0) && (
        <div className="border-t border-border-separator/70 pt-4 flex flex-col gap-5">
          <button
            type="button"
            onClick={() => setShowMoreFilters((v) => !v)}
            aria-expanded={moreFiltersOpen}
            className="flex items-center justify-between gap-2 min-h-10 text-sm font-semibold text-foreground hover:text-vino transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {t('Más filtros', 'More filters')}
              {secondaryActiveCount > 0 && (
                <span className="min-w-5 h-5 px-1.5 rounded-full bg-rosa-soft text-vino text-xs flex items-center justify-center tabular-nums">
                  {secondaryActiveCount}
                </span>
              )}
            </span>
            <Icon name={moreFiltersOpen ? 'expand_less' : 'expand_more'} size={20} />
          </button>

          {moreFiltersOpen && (
            <div className="flex flex-col gap-5">
              {library.countryOptions.length > 0 && (
                <div>
                  <SectionLabel>{t('País', 'Country')}</SectionLabel>
                  <div className="relative">
                    <select
                      value={filters.country ?? ''}
                      onChange={(e) => set({ country: e.target.value || undefined })}
                      aria-label={t('Filtrar por país', 'Filter by country')}
                      className="w-full min-h-12 pl-5 pr-10 rounded-full bg-secondary hover:bg-accent/70 text-foreground transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                    >
                      <option value="">{t('Todos los países', 'All countries')}</option>
                      {library.countryOptions.map((c) => (
                        <option key={c} value={c}>{countryLabel(c, language)}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <SectionLabel>{t('Presupuesto', 'Budget')}</SectionLabel>
                <div className="flex flex-wrap gap-2">
                  {RECIPE_BUDGETS.map((b) => {
                    const active = filters.budget === b;
                    return (
                      <Chip
                        key={b}
                        active={active}
                        onClick={() => set({ budget: active ? undefined : b })}
                      >
                        {BUDGET_LABELS[b][language]}
                      </Chip>
                    );
                  })}
                </div>
              </div>

              {goalTags.length > 0 && (
                <div>
                  <SectionLabel>{t('Objetivo y dieta', 'Goal and diet')}</SectionLabel>
                  <div className="flex flex-wrap gap-2">
                    {shownTags.map((tag) => {
                      const active = filters.tags.includes(tag.key);
                      return (
                        <Chip
                          key={tag.key}
                          active={active}
                          icon={TAG_ICON[tag.key]}
                          onClick={() => set({ tags: active ? filters.tags.filter((k) => k !== tag.key) : [...filters.tags, tag.key] })}
                        >
                          {tag.label}
                        </Chip>
                      );
                    })}
                  </div>
                  {(hiddenTagCount > 0 || showAllTags) && goalTags.length > TAGS_COLLAPSED && (
                    <button
                      type="button"
                      onClick={() => setShowAllTags((v) => !v)}
                      aria-expanded={showAllTags}
                      className="mt-4 min-h-10 text-sm font-semibold text-vino hover:underline underline-offset-4 cursor-pointer"
                    >
                      {showAllTags
                        ? t('Ver menos etiquetas', 'Show fewer tags')
                        : t(`Ver ${hiddenTagCount} etiquetas más`, `See ${hiddenTagCount} more tags`)}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="w-full flex flex-col gap-4 sm:gap-6">
      {/* Toolbar */}
      <div className="bg-card rounded-[28px] p-2.5 sm:p-4 border border-border-separator/60 flex flex-wrap lg:flex-nowrap items-center gap-2 sm:gap-3">
        <div className="relative basis-full lg:basis-auto lg:flex-1 min-w-0">
          <Icon name="search" size={20} className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            ref={searchInputRef}
            type="search"
            value={filters.text}
            onChange={(e) => set({ text: e.target.value })}
            aria-label={t('Buscar recetas o ingredientes', 'Search recipes or ingredients')}
            placeholder={t('Busca recetas o ingredientes (atajo /)', 'Search recipes or ingredients (/)')}
            className="w-full min-h-11 sm:min-h-12 pl-11 sm:pl-[3.25rem] pr-10 rounded-full bg-secondary text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary [&::-webkit-search-cancel-button]:hidden"
          />
          {filters.text && (
            <button
              type="button"
              onClick={() => set({ text: '' })}
              aria-label={t('Borrar búsqueda', 'Clear search')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 size-10 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <Icon name="close" size={16} />
            </button>
          )}
        </div>

        <label className="relative flex-1 lg:flex-none min-w-0 flex items-center gap-2 min-h-11 sm:min-h-12 pl-4 sm:pl-5 pr-2 rounded-full bg-secondary cursor-pointer focus-within:ring-2 focus-within:ring-primary">
          <span className="hidden sm:inline text-muted-foreground shrink-0">{t('Ordenar', 'Sort')}</span>
          <select
            value={filters.sortBy}
            onChange={(e) => set({ sortBy: e.target.value as RecipeSortOption })}
            aria-label={t('Ordenar recetas', 'Sort recipes')}
            className="flex-1 min-w-0 min-h-11 rounded-full bg-transparent pr-9 font-semibold text-foreground focus:outline-none cursor-pointer"
          >
            <option value="recommended">{t('Recomendadas', 'Recommended')}</option>
            <option value="protein">{t('Más proteína', 'Most protein')}</option>
            <option value="time">{t('Más rápidas', 'Quickest')}</option>
            <option value="calories">{t('Menos calorías', 'Lowest kcal')}</option>
            <option value="alphabetical">A - Z</option>
          </select>
        </label>

        <button
          type="button"
          onClick={onGenerate}
          title={t('Crear receta personalizada con IA', 'Generate with AI')}
          className="shrink-0 inline-flex items-center justify-center gap-2 min-h-12 px-4 sm:px-5 rounded-full bg-rosa-soft text-vino font-semibold hover:brightness-95 transition"
        >
          <Icon name="auto_awesome" size={20} />
          <span className="sm:hidden">{t('IA', 'AI')}</span>
          <span className="hidden sm:inline">{t('Generar con IA', 'Generate with AI')}</span>
          {isGuest && <Icon name="lock" size={14} className="opacity-70" />}
        </button>

        {!isGuest && (
          <button
            type="button"
            onClick={onNewRecipe}
            title={t('Nueva receta', 'New recipe')}
            className="shrink-0 inline-flex items-center justify-center gap-2 min-h-12 px-4 sm:px-5 rounded-full bg-vino text-primary-foreground font-semibold hover:opacity-90 transition"
          >
            <Icon name="add" size={18} weight="bold" />
            <span className="max-sm:sr-only">{t('Nueva receta', 'New recipe')}</span>
          </button>
        )}
      </div>

      {/* Highlights */}
      {/* Real-life quick modes: low energy, cook with what you have, frequent meals */}
      {!isGuest && (
        <section
          aria-label={t('Opciones rápidas', 'Quick options')}
          className="bg-card rounded-[28px] p-4 sm:p-5 border border-border-separator/60 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLowEnergyMode((v) => !v)}
              aria-pressed={lowEnergyMode}
              className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full border text-sm font-medium transition-colors cursor-pointer ${
                lowEnergyMode
                  ? 'bg-durazno-soft border-[1.5px] border-durazno text-durazno-ink font-semibold'
                  : lowEnergySuggested
                    ? 'bg-durazno-soft/60 border-durazno/60 text-durazno-ink hover:bg-durazno-soft'
                    : 'bg-secondary border-transparent text-foreground hover:bg-accent'
              }`}
            >
              <Icon name="battery_low" size={18} />
              {t('Hoy no tengo energía para cocinar', "No energy to cook today")}
            </button>

            <button
              type="button"
              onClick={() => setPantryFilterMode((m) => (m === 'any_match' ? 'none' : 'any_match'))}
              aria-pressed={pantryFilterMode === 'any_match'}
              disabled={pantryStatus === 'loading' || pantryStatus === 'idle' || pantryStatus === 'error' || pantryItems.length === 0}
              className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full border text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-default ${
                pantryFilterMode === 'any_match'
                  ? 'bg-verde-soft border-[1.5px] border-verde text-verde-ink font-semibold'
                  : 'bg-secondary border-transparent text-foreground hover:bg-accent'
              }`}
            >
              <Icon
                name={pantryStatus === 'loading' || pantryStatus === 'idle' ? 'progress_activity' : 'kitchen'}
                size={18}
                className={pantryStatus === 'loading' || pantryStatus === 'idle' ? 'animate-spin' : undefined}
              />
              {pantryStatus === 'loading' || pantryStatus === 'idle'
                ? t('Cargando despensa…', 'Loading pantry…')
                : t('Cocina con lo que tienes', 'Cook with what you have')}
              {pantryStatus === 'ready' && pantryItems.length > 0 && (
                <span className="text-xs opacity-80 tabular-nums">({pantryItems.length})</span>
              )}
            </button>

            {pantryStatus === 'ready' && pantryItems.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setPantryFilterMode((m) => (m === 'cookable' ? 'none' : 'cookable'))}
                  aria-pressed={pantryFilterMode === 'cookable'}
                  className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    pantryFilterMode === 'cookable'
                      ? 'bg-verde-soft border-[1.5px] border-verde text-verde-ink font-semibold'
                      : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                  }`}
                >
                  <Icon name="check_circle" size={16} />
                  {t('Puedo preparar ahora', 'Ready to cook')}
                  <span className="text-xs opacity-75 tabular-nums">({pantryModeCounts.cookable})</span>
                </button>

                {pantryModeCounts.review > 0 && (
                  <button
                    type="button"
                    onClick={() => setPantryFilterMode((m) => (m === 'review' ? 'none' : 'review'))}
                    aria-pressed={pantryFilterMode === 'review'}
                    className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      pantryFilterMode === 'review'
                        ? 'bg-agua-soft border-[1.5px] border-agua text-agua-ink font-semibold'
                        : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                    }`}
                  >
                    {t('Tengo los ingredientes · revisar', 'Have ingredients · check')}
                    <span className="text-xs opacity-75 tabular-nums">({pantryModeCounts.review})</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPantryFilterMode((m) => (m === 'missing_one' ? 'none' : 'missing_one'))}
                  aria-pressed={pantryFilterMode === 'missing_one'}
                  className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                    pantryFilterMode === 'missing_one'
                      ? 'bg-durazno-soft border-[1.5px] border-durazno text-durazno-ink font-semibold'
                      : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                  }`}
                >
                  {t('Me falta uno', 'Missing one')}
                  <span className="text-xs opacity-75 tabular-nums">({pantryModeCounts.missingOne})</span>
                </button>

                {pantryModeCounts.useSoon > 0 && (
                  <button
                    type="button"
                    onClick={() => setPantryFilterMode((m) => (m === 'use_soon' ? 'none' : 'use_soon'))}
                    aria-pressed={pantryFilterMode === 'use_soon'}
                    className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                      pantryFilterMode === 'use_soon'
                        ? 'bg-durazno-soft border-[1.5px] border-durazno text-durazno-ink font-semibold'
                        : 'bg-secondary border-transparent text-foreground hover:bg-accent'
                    }`}
                  >
                    <Icon name="schedule" size={16} />
                    {t('Usar pronto', 'Use soon')}
                    <span className="text-xs opacity-75 tabular-nums">({pantryModeCounts.useSoon})</span>
                  </button>
                )}
              </>
            )}
          </div>

          {selectedIngredients.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
              <span className="font-semibold text-muted-foreground">
                {t('Con estos ingredientes:', 'With these ingredients:')}
              </span>
              {selectedIngredients.map((ing) => (
                <button
                  key={ing}
                  type="button"
                  onClick={() => setSelectedIngredients((prev) => prev.filter((x) => x !== ing))}
                  className="inline-flex items-center gap-1 min-h-8 px-2.5 rounded-full bg-rosa-soft text-vino font-semibold cursor-pointer"
                >
                  <span>{ing}</span>
                  <Icon name="close" size={13} />
                </button>
              ))}
              {selectedIngredients.length > 1 && (
                <button
                  type="button"
                  onClick={() => setIngredientMatchMode((m) => (m === 'all' ? 'any' : 'all'))}
                  className="min-h-8 px-2.5 rounded-full border border-border-separator bg-card text-foreground font-semibold hover:bg-secondary cursor-pointer"
                >
                  {ingredientMatchMode === 'all' ? t('Modo: todos', 'Mode: all') : t('Modo: cualquiera', 'Mode: any')}
                </button>
              )}
            </div>
          )}

          {pantryStatus === 'error' && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{t('No se pudo cargar tu despensa.', 'Could not load your pantry.')}</span>
              {onRetryPantry && (
                <button
                  type="button"
                  onClick={onRetryPantry}
                  className="min-h-9 px-3 rounded-full bg-secondary text-foreground font-semibold hover:bg-accent cursor-pointer"
                >
                  {t('Reintentar', 'Retry')}
                </button>
              )}
            </div>
          )}

          {pantryStatus === 'ready' && pantryItems.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {t('Tu despensa está vacía. ', 'Your pantry is empty. ')}
              <Link href="/planner" className="font-semibold text-vino hover:underline underline-offset-4">
                {t('Añade lo que tienes en tu plan semanal', 'Add what you have in your weekly plan')}
              </Link>
              .
            </p>
          )}

          {lowEnergySuggested && !lowEnergyMode && (
            <p className="text-xs text-muted-foreground">
              {t(
                'Tu registro de hoy muestra poca energía. Activa el modo rápido para ver comidas sencillas de 15 min o menos.',
                "Today's check-in shows low energy. Turn on quick mode for simple meals ready in 15 min or less.",
              )}
            </p>
          )}
          {(lowEnergyMode || pantryFilterMode !== 'none') && (
            <p className="text-xs text-muted-foreground">
              {pantryFilterMode !== 'none'
                ? `${PANTRY_MODE_LABEL[pantryFilterMode][isEs ? 'descEs' : 'descEn']} `
                : ''}
              {t(
                `Mostrando ${effectiveFiltered.length} ${effectiveFiltered.length === 1 ? 'opción' : 'opciones'}${allergies.length > 0 ? ' (respetando tus alergias).' : '.'}`,
                `Showing ${effectiveFiltered.length} ${effectiveFiltered.length === 1 ? 'option' : 'options'}${allergies.length > 0 ? ' (respecting your allergies).' : '.'}`,
              )}
            </p>
          )}

          {frequentMeals.length > 0 && onUseFrequentMeal && (
            <div className="pt-2 border-t border-border-separator/60 flex flex-col gap-2">
              <span className="text-xs font-semibold tracking-[0.1em] uppercase text-muted-foreground">
                {t('Comidas habituales', 'Frequent meals')}
              </span>
              <div className="flex flex-wrap gap-2">
                {frequentMeals.slice(0, 6).map((fm) => (
                  <div key={fm.id} className="inline-flex items-center rounded-full bg-secondary overflow-hidden">
                    <button
                      type="button"
                      onClick={() => onUseFrequentMeal(fm)}
                      className="inline-flex items-center gap-1.5 min-h-9 pl-3.5 pr-2.5 text-xs font-medium text-foreground hover:bg-rosa-soft hover:text-vino transition-colors cursor-pointer"
                    >
                      <Icon name="add" size={14} />
                      <span className="truncate max-w-[160px]">{fm.title}</span>
                    </button>
                    {onDeleteFrequentMeal && (
                      <button
                        type="button"
                        onClick={() => onDeleteFrequentMeal(fm.id)}
                        aria-label={t(`Quitar ${fm.title}`, `Remove ${fm.title}`)}
                        className="min-h-9 px-2 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                      >
                        <Icon name="close" size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {showHighlights && hero && (
        <section aria-label={t('Recomendadas para hoy', 'Recommended for today')} className="bg-card rounded-[28px] p-3 sm:p-6 border border-border-separator/60 grid grid-cols-1 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 sm:gap-6">
          <button
            type="button"
            onClick={() => onOpen(hero)}
            className="group relative w-full aspect-[4/3] sm:aspect-[16/10] lg:aspect-auto lg:min-h-[26rem] rounded-2xl overflow-hidden text-left motion-safe:active:scale-[0.99] transition-transform duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={hero.imageUrl!}
              alt=""
              loading="eager"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
            />
            <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col gap-2">
              <span className="self-start text-xs font-semibold tracking-[0.12em] uppercase text-rosa-light bg-black/45 backdrop-blur-sm px-2.5 py-1 rounded-full">
                {t(`Recomendada para ${SLOT_LABEL[slot].es}`, `Recommended for ${SLOT_LABEL[slot].en}`)}
              </span>
              <span className="text-2xl sm:text-3xl font-semibold leading-tight text-white text-balance">{recipeTitle(hero, language)}</span>
              <span className="text-sm sm:text-base text-white/85 tabular-nums">
                {[
                  !hideNumbers && hero.nutrition?.protein != null && t(`${Math.round(hero.nutrition.protein)} g de proteína`, `${Math.round(hero.nutrition.protein)} g protein`),
                  !hideNumbers && hero.nutrition?.calories != null && `${Math.round(hero.nutrition.calories)} kcal`,
                  hero.readyInMinutes && `${hero.readyInMinutes} min`,
                ].filter(Boolean).join(' · ')}
              </span>
            </span>
          </button>

          <div className="flex flex-col gap-4 lg:py-1 min-w-0">
            <div>
              <h3 className="text-xl font-semibold text-foreground">{t('Para completar tu día', 'To round out your day')}</h3>
              <p className="text-sm text-muted-foreground mt-0.5 text-pretty">
                {hideNumbers
                  ? t('Opciones altas en proteína para tu día.', 'High-protein options for your day.')
                  : remaining === null
                    ? <>{t('Meta diaria: ', 'Daily goal: ')}<strong className="font-semibold text-vino">~{proteinTarget} g {t('de proteína', 'protein')}</strong></>
                    : remaining > 0
                      ? <>{t('Te faltan ', 'Remaining: ')}<strong className="font-semibold text-vino">~{remaining} g</strong>{t(` para tu meta de ${proteinTarget} g`, ` of ${proteinTarget} g goal`)}</>
                      : t(`Meta de ${proteinTarget} g cubierta hoy.`, `${proteinTarget} g goal reached today.`)}
              </p>
            </div>

            {!hideNumbers && today && (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-3xl bg-rosa-soft px-4 py-3 sm:px-5 sm:py-4">
                  <p className="text-sm text-vino">{t('Proteína de hoy', "Today's protein")}</p>
                  <p className="text-vino tabular-nums mt-1">
                    <span className="text-3xl sm:text-4xl font-semibold tracking-tight">{fmt(today.protein)}</span>
                    <span className="text-sm ml-0.5">{t(`de ${proteinTarget} g`, `of ${proteinTarget} g`)}</span>
                  </p>
                </div>
                <div className="rounded-3xl bg-durazno-soft px-4 py-3 sm:px-5 sm:py-4">
                  <p className="text-sm text-durazno-ink">{t('Energía de hoy', "Today's energy")}</p>
                  <p className="text-durazno-ink tabular-nums mt-1">
                    <span className="text-3xl sm:text-4xl font-semibold tracking-tight">{fmt(today.kcal)}</span>
                    <span className="text-sm ml-0.5">kcal</span>
                  </p>
                </div>
              </div>
            )}

            {extras.length > 0 && (
              <ul className="flex flex-col gap-3">
                {extras.map((r) => {
                  const img = r.imageUrl ? thumbOf(r.imageUrl) ?? r.imageUrl : null;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(r)}
                        className="group w-full flex items-center gap-4 p-2 pr-4 rounded-3xl bg-secondary hover:bg-accent text-left transition-[transform,background-color] duration-200 ease-out motion-safe:hover:translate-x-1 motion-safe:active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <span className="size-16 sm:size-20 shrink-0 rounded-2xl overflow-hidden bg-card flex items-center justify-center">
                          {img
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={img} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                            : <Icon name="restaurant" size={24} className="text-primary/40" />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block font-semibold text-foreground leading-snug text-balance">{recipeTitle(r, language)}</span>
                          <span className="block text-sm mt-1 tabular-nums">
                            {!hideNumbers && r.nutrition?.protein != null && (
                              <span className="font-semibold text-vino">{t(`${Math.round(r.nutrition.protein)} g de proteína`, `${Math.round(r.nutrition.protein)} g protein`)}</span>
                            )}
                            {!hideNumbers && r.nutrition?.protein != null && r.readyInMinutes ? <span className="text-muted-foreground"> · </span> : null}
                            {r.readyInMinutes ? <span className="text-muted-foreground">{r.readyInMinutes} min</span> : null}
                          </span>
                        </span>
                        <Icon name="chevron_right" size={18} className="shrink-0 text-muted-foreground transition-transform duration-200 motion-safe:group-hover:translate-x-0.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      )}

      {!filtersActive && phaseSection}

      {/* Catalog + filters */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-4 sm:gap-6 items-start">
        <section aria-labelledby="recipes-catalog-title" className="flex flex-col gap-4 min-w-0">
          <div className="flex items-center justify-between gap-3 px-1 pt-1">
            <h2 id="recipes-catalog-title" className="text-xl font-semibold text-foreground">{t('Catálogo', 'Catalog')}</h2>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {effectiveFiltered.length}{' '}
                {effectiveFiltered.length === 1 ? t('receta', 'recipe') : t('recetas', 'recipes')}
              </span>
              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                aria-expanded={showFilters}
                className="lg:hidden inline-flex items-center gap-2 min-h-10 px-4 rounded-full bg-card border border-border-separator/60 text-sm font-semibold text-foreground transition-transform duration-150 motion-safe:active:scale-95 cursor-pointer"
              >
                <Icon name="filter_list" size={16} />
                {t('Filtros', 'Filters')}
                {activeFilterCount > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-vino text-primary-foreground text-xs flex items-center justify-center tabular-nums">{activeFilterCount}</span>
                )}
              </button>
            </div>
          </div>

          {showFilters && <div className="lg:hidden tab-panel-in">{filtersPanel}</div>}

          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-rosa-soft border-[1.5px] border-rosa text-vino text-xs font-semibold hover:brightness-95 transition cursor-pointer"
                >
                  <span>{chip.label}</span>
                  <Icon name="close" size={14} />
                </button>
              ))}
            </div>
          )}

          {library.error && (
            <div role="alert" className="p-4 bg-destructive/10 text-destructive rounded-2xl text-sm flex flex-wrap items-center justify-between gap-3">
              <span>{library.error}</span>
              <button
                type="button"
                onClick={() => void library.refresh()}
                className="min-h-10 px-4 rounded-full bg-card text-foreground font-semibold hover:bg-secondary transition-colors cursor-pointer"
              >
                {t('Reintentar', 'Retry')}
              </button>
            </div>
          )}

          {library.loading ? (
            <p className="text-muted-foreground text-center py-12">{t('Cargando tus recetas...', 'Loading your recipes...')}</p>
          ) : effectiveFiltered.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {shown.map((r, index) => (
                  <RecipeCard
                    key={r.id}
                    recipe={r}
                    eagerImage={index < 3}
                    availabilityBadge={badgeForRecipe(pantryMatchById.get(r.id)?.availability)}
                    onToggleFavorite={isGuest ? undefined : library.toggleFavorite}
                    onOpen={onOpen}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                {effectiveFiltered.length > limit && (
                  <button
                    type="button"
                    onClick={() => setLimit((l) => l + PAGE)}
                    className="min-h-12 px-8 rounded-full bg-card border border-border-separator/70 font-semibold text-foreground hover:bg-secondary motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95 transition-transform duration-200 ease-out cursor-pointer"
                  >
                    {t(`Ver más recetas (${shown.length} de ${effectiveFiltered.length})`, `See more recipes (${shown.length} of ${effectiveFiltered.length})`)}
                  </button>
                )}
                {limit > PAGE && (
                  <button
                    type="button"
                    onClick={() => document.getElementById('recipes-catalog-title')?.scrollIntoView({ behavior: 'smooth' })}
                    className="min-h-12 px-5 rounded-full bg-secondary text-sm font-semibold text-foreground hover:bg-accent transition-colors cursor-pointer"
                  >
                    {t('Volver arriba', 'Back to top')}
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="bg-card rounded-[28px] border border-border-separator/60 text-center py-12 px-6 flex flex-col items-center gap-3">
              <Icon name="bookmark" size={48} className="text-muted-foreground opacity-50" />
              <p className="text-muted-foreground max-w-prose text-pretty">
                {library.recipes.length === 0
                  ? t('Aún no tienes recetas guardadas. Las recetas que busques se guardan aquí, y puedes añadir las tuyas.', 'No saved recipes yet. Recipes you search for are saved here, and you can add your own.')
                  : pantryOnlyMode && (pantryStatus === 'loading' || pantryStatus === 'idle')
                    ? t('Cargando tu despensa para buscar coincidencias…', 'Loading your pantry to find matches…')
                    : pantryOnlyMode && pantryStatus === 'error'
                      ? t('No se pudo cargar tu despensa para filtrar recetas.', 'Could not load your pantry to filter recipes.')
                      : pantryOnlyMode && pantryStatus === 'ready' && pantryItems.length === 0
                        ? t('Tu despensa está vacía. Añade ingredientes en tu plan semanal para filtrar recetas.', 'Your pantry is empty. Add ingredients in your weekly plan to filter recipes.')
                        : pantryOnlyMode && pantryItems.length > 0
                          ? t(
                              `Ninguna receta cumple "${PANTRY_MODE_LABEL[pantryFilterMode][language]}" con los filtros activos${allergies.length > 0 ? ' (las alergias no se relajan)' : ''}.`,
                              `No recipes match "${PANTRY_MODE_LABEL[pantryFilterMode][language]}" with the active filters${allergies.length > 0 ? ' (allergies are always enforced)' : ''}.`,
                            )
                          : activeChips.length > 0
                            ? t(
                                `Ninguna receta coincide con ${activeChips.map((c) => c.label).join(', ')}${allergies.length > 0 ? ' (respetando tus alergias).' : '.'}`,
                                `No recipes match ${activeChips.map((c) => c.label).join(', ')}${allergies.length > 0 ? ' (respecting your allergies).' : '.'}`,
                              )
                            : t('Ninguna receta coincide con tus filtros.', 'No recipes match your filters.')}
              </p>
              {pantryOnlyMode && pantryStatus === 'error' && onRetryPantry && (
                <button
                  type="button"
                  onClick={onRetryPantry}
                  className="min-h-10 px-5 rounded-full bg-rosa-soft text-vino text-sm font-semibold hover:brightness-95 cursor-pointer"
                >
                  {t('Reintentar', 'Retry')}
                </button>
              )}
              {filtersActive && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="min-h-10 px-5 rounded-full bg-secondary text-sm font-semibold text-foreground hover:bg-accent"
                >
                  {t('Limpiar filtros', 'Clear filters')}
                </button>
              )}
            </div>
          )}
        </section>

        <aside aria-label={t('Filtros de recetas', 'Recipe filters')} className="hidden lg:block lg:sticky lg:top-4">
          {filtersPanel}
        </aside>
      </div>
    </div>
  );
};
