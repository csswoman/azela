'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { card, field, linkBtn, primaryBtn, softBtn, softPill } from '@/components/ui/classes';
import { mealPicture } from '@/lib/nutrition/dayMeals';
import { foodImageFor } from '@/lib/planner/foodImage';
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
  onOpenKitchen?: () => void;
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
  onOpenKitchen,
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

  // Highlights: one recipe for the coming meal, and four protein-rich ones to close the day's gap.
  const recommended = useMemo(() => {
    const safe = library.recipes.filter((r) => avoidedIn(r, avoid).length === 0 && allergensIn(r, allergies).length === 0);
    const byProtein = [...safe].sort((a, b) => protein(b) - protein(a));
    const withPhoto = byProtein.filter((r) => r.imageUrl);
    const slotPool = withPhoto.filter((r) => keysOf(r).includes(slot));
    const quickSnackPool = slot === 'snack'
      ? withPhoto.filter((r) => (r.readyInMinutes ?? 99) <= 20 && keysOf(r).some((k) => k === 'snack' || k === 'desayuno' || k === 'postre'))
      : [];
    const heroPick = quickSnackPool[0] ?? slotPool.find((r) => slot !== 'snack' || (r.readyInMinutes ?? 99) <= 25) ?? slotPool[0] ?? withPhoto[0] ?? null;
    return { hero: heroPick, extras: byProtein.filter((r) => r !== heroPick && protein(r) > 0).slice(0, 4) };
  }, [library.recipes, avoid, allergies, slot]);

  const remaining = today ? Math.max(0, Math.round(proteinTarget - today.protein)) : null;
  const fmt = (v: number) => Math.round(v).toLocaleString(isEs ? 'es-CO' : 'en-US');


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

  // A quick mode or a search picks its own highlights, in the catalog's order.
  const quickMode = lowEnergyMode || pantryOnlyMode || selectedIngredients.length > 0 || filters.maxMinutes === 20;
  const resetQuickModes = () => {
    setLowEnergyMode(false);
    setPantryFilterMode('none');
    setSelectedIngredients([]);
    if (filters.maxMinutes === 20) set({ maxMinutes: undefined });
  };
  const { hero, extras } = useMemo(() => {
    if (!quickMode && !filters.text) return recommended;
    const safe = effectiveFiltered.filter((r) => avoidedIn(r, avoid).length === 0 && allergensIn(r, allergies).length === 0);
    const first = safe.find((r) => r.imageUrl) ?? null;
    return { hero: first, extras: safe.filter((r) => r !== first).slice(0, 4) };
  }, [quickMode, filters.text, recommended, effectiveFiltered, avoid, allergies]);
  const panelFilterCount = activeFilterCount - Number(lowEnergyMode) - Number(pantryOnlyMode) - Number(selectedIngredients.length > 0) - Number(filters.maxMinutes === 20);
  const showHighlights = panelFilterCount === 0 && !library.loading && !!hero;
  const pantryLoading = pantryStatus === 'loading' || pantryStatus === 'idle';
  const chipRow = '-mx-5 sm:mx-0 px-5 sm:px-0 flex sm:flex-wrap gap-1.5 overflow-x-auto scrollbar-hide';
  const chip = 'shrink-0 whitespace-nowrap';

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
    <div className="w-full flex flex-col gap-4">
      <section aria-label={t('Buscar y elegir recetas', 'Search and pick recipes')} className={`${card} flex flex-col gap-4`}>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-[1_1_16rem] min-w-0">
            <Icon name="search" size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={filters.text}
              onChange={(e) => set({ text: e.target.value })}
              aria-label={t('Buscar recetas o ingredientes', 'Search recipes or ingredients')}
              placeholder={t('Busca recetas o ingredientes', 'Search recipes or ingredients')}
              className={`${field} pl-11 pr-12 [&::-webkit-search-cancel-button]:hidden`}
            />
            {filters.text && (
              <button
                type="button"
                onClick={() => set({ text: '' })}
                aria-label={t('Borrar búsqueda', 'Clear search')}
                className="absolute right-0.5 top-1/2 -translate-y-1/2 size-11 grid place-items-center rounded-full text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <Icon name="close" size={16} />
              </button>
            )}
          </div>
          <button type="button" onClick={onGenerate} className={`${softBtn} min-h-12 max-sm:flex-1 max-sm:!px-2`}>
            <Icon name="auto_awesome" size={18} />
            {t('Generar con IA', 'Generate with AI')}
            {isGuest && <Icon name="lock" size={14} className="opacity-70" />}
          </button>
          {!isGuest && (
            <button type="button" onClick={onNewRecipe} className={`${primaryBtn} min-h-12 max-sm:flex-1 max-sm:!px-2`}>
              <Icon name="add" size={18} />
              {t('Nueva receta', 'New recipe')}
            </button>
          )}
        </div>

        {/* Real-life quick modes: low energy, cook with what you have, short on time */}
        <div role="group" aria-label={t('Opciones rápidas', 'Quick options')} className={chipRow}>
          <button type="button" aria-pressed={!quickMode} onClick={resetQuickModes} className={`${softPill(!quickMode)} ${chip}`}>
            <Icon name="restaurant" size={18} />{t('Recomendadas', 'Recommended')}
          </button>
          <button type="button" aria-pressed={lowEnergyMode} onClick={() => setLowEnergyMode((v) => !v)}
            className={`${softPill(lowEnergyMode)} ${chip} ${lowEnergySuggested && !lowEnergyMode ? '!bg-durazno-soft !text-durazno-ink' : ''}`}>
            <Icon name="battery_low" size={18} />{t('Hoy no tengo energía', 'No energy today')}
          </button>
          {!isGuest && (
            <button type="button" aria-pressed={pantryOnlyMode} disabled={pantryLoading || pantryStatus === 'error' || pantryItems.length === 0}
              onClick={() => setPantryFilterMode((m) => (m === 'none' ? 'any_match' : 'none'))}
              className={`${softPill(pantryOnlyMode)} ${chip} disabled:opacity-50 disabled:cursor-default`}>
              <Icon name={pantryLoading ? 'progress_activity' : 'kitchen'} size={18} className={pantryLoading ? 'animate-spin' : undefined} />
              {pantryLoading ? t('Cargando tu cocina…', 'Loading your kitchen…') : t('Cocina con lo que tienes', 'Cook with what you have')}
            </button>
          )}
          <button type="button" aria-pressed={filters.maxMinutes === 20} onClick={() => set({ maxMinutes: filters.maxMinutes === 20 ? undefined : 20 })} className={`${softPill(filters.maxMinutes === 20)} ${chip}`}>
            <Icon name="schedule" size={18} />{t('20 minutos o menos', '20 minutes or less')}
          </button>
        </div>

        {pantryOnlyMode && pantryStatus === 'ready' && (
          <div role="group" aria-label={t('Según lo que tienes', 'By what you have')} className={chipRow}>
            {([
              { id: 'any_match', label: t('Con algo de tu cocina', 'Uses something you have'), count: null },
              { id: 'cookable', label: t('Puedo preparar ahora', 'Ready to cook'), count: pantryModeCounts.cookable },
              { id: 'review', label: t('Tengo todo, revisar cantidades', 'Have it all, check amounts'), count: pantryModeCounts.review },
              { id: 'missing_one', label: t('Me falta uno', 'Missing one'), count: pantryModeCounts.missingOne },
              { id: 'use_soon', label: t('Usar pronto', 'Use soon'), count: pantryModeCounts.useSoon },
            ] satisfies { id: PantryFilterMode; label: string; count: number | null }[]).filter((m) => m.count !== 0 || m.id === pantryFilterMode).map((m) => (
              <button key={m.id} type="button" aria-pressed={pantryFilterMode === m.id} onClick={() => setPantryFilterMode(m.id)}
                className={`inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${chip} ${pantryFilterMode === m.id ? 'bg-verde-soft text-verde-ink' : 'text-foreground hover:bg-secondary'}`}>
                {pantryFilterMode === m.id && <Icon name="check" size={16} />}
                {m.label}{m.count !== null && <span className="tabular-nums">{m.count}</span>}
              </button>
            ))}
          </div>
        )}

        {selectedIngredients.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t('Con estos ingredientes:', 'With these ingredients:')}</span>
            {selectedIngredients.map((ing) => (
              <button key={ing} type="button" onClick={() => setSelectedIngredients((prev) => prev.filter((x) => x !== ing))} aria-label={t(`Quitar ${ing}`, `Remove ${ing}`)}
                className="inline-flex items-center gap-2 min-h-11 pl-1 pr-3.5 rounded-full bg-rosa-soft text-vino font-semibold cursor-pointer">
                <RoundPhoto src={foodImageFor(ing)} className="size-9" iconSize={18} />
                {ing}
                <Icon name="close" size={14} />
              </button>
            ))}
            {selectedIngredients.length > 1 && (
              <button type="button" onClick={() => setIngredientMatchMode((m) => (m === 'all' ? 'any' : 'all'))} className={softBtn}>
                {ingredientMatchMode === 'all' ? t('Con todos', 'With all') : t('Con cualquiera', 'With any')}
                <Icon name="sync_alt" size={16} />
              </button>
            )}
          </div>
        )}

        {!isGuest && pantryStatus === 'error' && (
          <div role="alert" className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
            {t('No se pudo cargar tu cocina.', 'Could not load your kitchen.')}
            {onRetryPantry && <button type="button" onClick={onRetryPantry} className={linkBtn}>{t('Reintentar', 'Retry')}</button>}
          </div>
        )}
        {!isGuest && pantryStatus === 'ready' && pantryItems.length === 0 && (
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
            {t('Tu cocina está vacía.', 'Your kitchen is empty.')}
            {onOpenKitchen && <button type="button" onClick={onOpenKitchen} className={linkBtn}>{t('Añade lo que tienes', 'Add what you have')}</button>}
          </p>
        )}
        {lowEnergySuggested && !lowEnergyMode && (
          <p className="text-sm text-muted-foreground text-pretty">
            {t(
              'Tu registro de hoy muestra poca energía. «Hoy no tengo energía» reúne comidas sencillas de 15 minutos o menos.',
              "Today's check-in shows low energy. “No energy today” gathers simple meals ready in 15 minutes or less.",
            )}
          </p>
        )}
        {(lowEnergyMode || pantryOnlyMode) && (
          <p role="status" className="text-sm text-muted-foreground text-pretty">
            {pantryFilterMode !== 'none' ? `${PANTRY_MODE_LABEL[pantryFilterMode][isEs ? 'descEs' : 'descEn']} ` : ''}
            {t(
              `Hay ${effectiveFiltered.length} ${effectiveFiltered.length === 1 ? 'opción' : 'opciones'}${allergies.length > 0 ? ' que respetan tus alergias.' : '.'}`,
              `${effectiveFiltered.length} ${effectiveFiltered.length === 1 ? 'option' : 'options'}${allergies.length > 0 ? ' that respect your allergies.' : '.'}`,
            )}
          </p>
        )}

        {!isGuest && frequentMeals.length > 0 && onUseFrequentMeal && (
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">{t('Añade una comida habitual al plan de hoy', "Add a usual meal to today's plan")}</h3>
            <ul className="flex flex-wrap gap-2">
              {frequentMeals.slice(0, 6).map((fm) => (
                <li key={fm.id} className="inline-flex items-center max-w-full rounded-full bg-secondary">
                  <button type="button" onClick={() => onUseFrequentMeal(fm)} className="min-w-0 inline-flex items-center gap-2 min-h-11 pl-1 pr-2 rounded-full text-sm font-medium text-foreground hover:text-vino transition-colors cursor-pointer">
                    <RoundPhoto src={mealPicture(fm, library.recipes)} className="size-9" iconSize={18} />
                    <span className="truncate max-w-[180px]">{fm.title}</span>
                  </button>
                  {onDeleteFrequentMeal && (
                    <button type="button" onClick={() => onDeleteFrequentMeal(fm.id)} aria-label={t(`Quitar ${fm.title}`, `Remove ${fm.title}`)}
                      className="size-11 shrink-0 grid place-items-center rounded-full text-muted-foreground hover:text-destructive transition-colors cursor-pointer">
                      <Icon name="close" size={15} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {showHighlights && hero && (
        <section aria-label={t('Recomendadas para hoy', 'Recommended for today')} className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onOpen(hero)}
            className="group relative w-full min-h-[340px] sm:min-h-[380px] rounded-[30px] overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={hero.imageUrl!} alt="" loading="eager" decoding="async" className="absolute inset-0 w-full h-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 top-[30%] bg-gradient-to-t from-black/90 via-black/55 to-transparent" />
            <span className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col gap-1.5 text-white">
              <span className="text-[15px]">
                {pantryOnlyMode || selectedIngredients.length > 0
                  ? t('La que más aprovecha tu cocina', 'Makes the most of your kitchen')
                  : lowEnergyMode
                    ? t('La más fácil para hoy', 'The easiest for today')
                    : filters.text
                      ? t('Mejor resultado', 'Best match')
                      : t(`Para ${SLOT_LABEL[slot].es}`, `For ${SLOT_LABEL[slot].en}`)}
              </span>
              <span className="max-w-[20ch] text-[28px] font-semibold leading-tight tracking-tight text-balance">{recipeTitle(hero, language)}</span>
              <span className="text-[15px] tabular-nums">
                {[
                  !hideNumbers && hero.nutrition?.protein != null && t(`${Math.round(hero.nutrition.protein)} g de proteína`, `${Math.round(hero.nutrition.protein)} g protein`),
                  !hideNumbers && hero.nutrition?.calories != null && `${Math.round(hero.nutrition.calories)} kcal`,
                  hero.readyInMinutes && `${hero.readyInMinutes} min`,
                ].filter(Boolean).join(', ')}
              </span>
            </span>
          </button>

          <section className={`${card} flex flex-col gap-4 min-w-0`}>
            <div>
              <h2 className="text-xl sm:text-[22px] font-semibold tracking-tight text-foreground text-balance">
                {!hideNumbers && remaining !== null && remaining > 0
                  ? t(`Te faltan ${remaining} g de proteína`, `${remaining} g of protein to go`)
                  : t('Para completar tu día', 'To round out your day')}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground text-pretty tabular-nums">
                {hideNumbers
                  ? t('Ideas que combinan con tu día.', 'Ideas that go well with your day.')
                  : !today
                    ? t(`Tu meta diaria es de ${proteinTarget} g de proteína.`, `Your daily goal is ${proteinTarget} g of protein.`)
                    : remaining
                      ? t(`Llevas ${fmt(today.protein)} de ${proteinTarget} g y ${fmt(today.kcal)} kcal. Estas ayudan a completar tu día.`, `You have had ${fmt(today.protein)} of ${proteinTarget} g and ${fmt(today.kcal)} kcal. These help round out your day.`)
                      : t(`Ya cubriste tu meta de ${proteinTarget} g y llevas ${fmt(today.kcal)} kcal.`, `You reached your ${proteinTarget} g goal and have had ${fmt(today.kcal)} kcal.`)}
              </p>
            </div>
            {extras.length > 0 ? (
              <ul className="flex flex-col gap-2.5">
                {extras.map((r) => {
                  const img = r.imageUrl ? thumbOf(r.imageUrl) ?? r.imageUrl : null;
                  const covered = pantryOnlyMode ? pantryMatchById.get(r.id)?.availability : undefined;
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => onOpen(r)}
                        className="w-full flex items-center gap-3.5 p-2.5 pr-4 rounded-[26px] bg-secondary hover:bg-segmented text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                      >
                        <span className="w-[88px] h-[76px] shrink-0 rounded-[20px] overflow-hidden bg-card grid place-items-center">
                          {img
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={img} alt="" loading="lazy" decoding="async" className="w-full h-full object-cover" />
                            : <Icon name="restaurant" size={24} className="text-muted-foreground" />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-[15px] font-semibold text-foreground leading-snug text-balance">{recipeTitle(r, language)}</span>
                          <span className="mt-0.5 block text-sm text-muted-foreground tabular-nums">
                            {covered
                              ? badgeForRecipe(covered)?.label
                              : [
                                  !hideNumbers && r.nutrition?.protein != null && <span key="p" className="font-semibold text-vino">{t(`${Math.round(r.nutrition.protein)} g de proteína`, `${Math.round(r.nutrition.protein)} g protein`)}</span>,
                                  r.readyInMinutes ? <span key="m">{!hideNumbers && r.nutrition?.protein != null && ', '}{r.readyInMinutes} min</span> : null,
                                ]}
                          </span>
                        </span>
                        <Icon name="chevron_right" size={18} className="shrink-0 text-muted-foreground" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t('No hay más recetas con esta búsqueda.', 'No more recipes for this search.')}</p>
            )}
          </section>
        </section>
      )}

      {!filtersActive && phaseSection}

      {/* Catalog + filters */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-4 sm:gap-6 items-start">
        <section aria-labelledby="recipes-catalog-title" className="flex flex-col gap-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1 pt-1">
            <h2 id="recipes-catalog-title" className="text-xl font-semibold text-foreground">{t('Catálogo', 'Catalog')}</h2>
            <div className="flex flex-wrap items-center sm:justify-end gap-x-2 sm:gap-x-3 gap-y-2">
              <span className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
                {effectiveFiltered.length}{' '}
                {effectiveFiltered.length === 1 ? t('receta', 'recipe') : t('recetas', 'recipes')}
              </span>
              <label className="flex items-center min-h-11 rounded-full bg-card pl-4 pr-1 text-sm focus-within:ring-2 focus-within:ring-primary">
                <span className="max-sm:sr-only text-muted-foreground">{t('Ordenar', 'Sort')}</span>
                <select
                  value={filters.sortBy}
                  onChange={(e) => set({ sortBy: e.target.value as RecipeSortOption })}
                  className="min-h-11 rounded-full bg-transparent sm:pl-2 pr-8 font-semibold text-foreground focus:outline-none cursor-pointer"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 min-[1440px]:grid-cols-3 gap-4 sm:gap-5">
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
