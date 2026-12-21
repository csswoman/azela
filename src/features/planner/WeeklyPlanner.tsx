'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useBodyData } from '@/hooks/useBodyData';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { calculateNutritionTargets } from '@/lib/nutrition/targets';
import { useLanguage } from '@/i18n/LanguageContext';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import { listLibrary } from '@/services/recipesService';
import { samples as CATALOG_RECIPES, photos as CATALOG_ORIGINAL_TITLES } from '@/data/catalogPreview.generated.json';
import { foodImageFor } from '@/lib/planner/foodImage';
import WorkoutPicker from './WorkoutPicker';
import MealPicker from './MealPicker';
import DayDetailDialog from './DayDetailDialog';
import AdaptWorkoutModal from './AdaptWorkoutModal';
import PostWorkoutFeelModal from './PostWorkoutFeelModal';
import type { AdaptiveTarget } from '@/lib/exercise/adaptiveMovement';
import MenuTemplatesDialog from './MenuTemplatesDialog';
import { RealLifePlannerTools } from './RealLifePlannerTools';
import { RecipeDetailModal } from '@/features/health/components/RecipeDetailModal';
import { ingredientName } from '@/lib/planner/fromRecipes';
import type { LibraryRecipe } from '@/types/recipes';
import type { VideoPhase } from '@/types/exercises';
import type { BloomTone } from '@/lib/cycle/bloom';
import { titleKey, isSimilarTitle } from '@/lib/recipes/normalize';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { entriesToNames } from '@/lib/nutrition/foodPreferences';
import { fetchWorkoutVideos } from '@/services/exercisesService';
import type { Routine, WorkoutVideo } from '@/types/exercises';
import { supabase } from '@/lib/supabase';
import { findProgramRoutine, programEntryTitle } from '@/lib/planner/programs';
import { MEAL_SLOTS, addDays, parseISODate, toISODate, weekDays, weekStartOf, type MealSlot } from '@/lib/planner/week';
import { buildGroceryListScaled, formatGroceryQuantity, groceryDepartment, groceryDepartments } from '@/lib/planner/grocery';
import { buildMealColumns, canAddGlucoseFromMeal } from '@/lib/pmos/mealGlucoseEntry';
import { insertMetric, mealColumnsAvailable } from '@/services/mealGlucoseService';
import { parseNum } from '@/features/health/pmos/shared';
import {
    addPantryItem,
    applyGeneratedPlan,
    applyMenuTemplate,
    clearWeek,
    deleteEntry,
    deleteMenuTemplate,
    listMenuTemplates,
    listPantry,
    listGroceryPrices,
    loadHouseholdSettings,
    loadWeek,
    moveWorkoutToDate,
    removePantryItem,
    requestPlan,
    saveMeal,
    saveMenuTemplate,
    saveWorkout,
    setDone,
    setGroceryChecked,
    planMealsFromLibrary,
    type HouseholdSettings,
    type MealEntry,
    type MenuTemplate,
    type PantryItem,
    type WorkoutEntry,
} from '@/services/plannerService';

const TEXT = {
    es: {
        title: 'Plan semanal',
        addGlucose: 'Añadir glucosa',
        glucoseValue: 'Glucosa (mg/dL)',
        oneHour: '1 h después',
        twoHours: '2 h después',
        glucoseSaveError: 'No se pudo guardar la glucosa.',
        glucoseInvalid: 'Escribe un valor de glucosa válido.',
        subtitle: 'Comidas y entrenos de tu semana, en un solo lugar',
        phaseContext: 'Fase actual',
        fromRecipes: 'Con mis recetas',
        fromRecipesBusy: 'Armando plan…',
        fromRecipesNone: 'Ya hay comidas en todos los espacios de esta semana.',
        savedRecipes: (n: number) => `${n} ${n === 1 ? 'receta nueva guardada' : 'recetas nuevas guardadas'} en tu biblioteca.`,
        generateAi: 'Generar con IA',
        generateEmpty: 'Solo los espacios vacíos',
        generate: 'Toda la semana',
        generateMeals: 'Solo comidas',
        generateWorkouts: 'Solo entrenos',
        generating: 'Generando plan…',
        clear: 'Vaciar semana',
        today: 'Hoy',
        slots: { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Merienda', dinner: 'Cena' } as Record<MealSlot, string>,
        slotIcons: { breakfast: 'free_breakfast', lunch: 'restaurant', snack: 'cookie', dinner: 'soup_kitchen' } as Record<MealSlot, string>,
        workout: 'Entreno',
        markDone: (t: string) => `Marcar como hecho: ${t}`,
        removeWorkout: 'Quitar entreno',
        proteinShort: 'proteína',
        doneThisWeek: 'Hecho esta semana',
        of: 'de',
        plannedProtein: 'Proteína planificada',
        perDay: 'g/día',
        proteinGoal: (n: number) => `Tu meta: ${n} g`,
        proteinHelp: 'Promedio diario de la proteína de las recetas de tu semana. Las comidas sin datos nutricionales no suman.',
        grocerySubtitle: 'Ingredientes de las comidas de esta semana',
        hideBought: 'Ocultar lo comprado',
        showBought: 'Mostrar lo comprado',
        exportList: 'Exportar',
        exportTitle: 'Exportar lista',
        close: 'Cerrar',
        share: 'Compartir por WhatsApp',
        copyFailed: 'No se pudo copiar la lista.',
        toBuy: 'Por comprar',
        bought: 'Comprados',
        inPantry: 'Ya en tu despensa',
        allBought: 'Ya compraste todo. ¡Lista completa!',
        items: (n: number) => `${n} ${n === 1 ? 'artículo' : 'artículos'}`,
        pageNav: (d: string) => `Páginas de ${d}`,
        pageRange: (a: number, b: number, n: number) => `${a}–${b} de ${n}`,
        pageN: (n: number) => `Página ${n}`,
        prevPage: 'Página anterior',
        nextPage: 'Página siguiente',
        pantryCount: (n: number) => `${n} ${n === 1 ? 'ingrediente' : 'ingredientes'}`,
        pantryRecipes: 'Sugerir recetas con estos ingredientes',
        gapsTitle: '¿Huecos en tu semana?',
        gapsBody: (n: number) => `${n} ${n === 1 ? 'espacio vacío' : 'espacios vacíos'}. La IA puede llenarlos con tus gustos, tu despensa y tu meta de proteína.`,
        completeWeek: 'Completar mi semana',
        pregnancy: 'Modo embarazo',
        undetermined: 'Fase sin determinar',
        none: 'Sin entreno',
        rest: 'Día de descanso',
        gym: 'Gimnasio / Fuerza',
        mealTitle: 'Nombre del plato',
        mealIngredients: 'Ingredientes (separados por coma)',
        save: 'Guardar',
        cancel: 'Cancelar',
        addMealPrompt: 'Añadir',
        grocery: 'Lista de compras',
        groceryEmpty: 'Agrega comidas con ingredientes a tu semana para consolidar tu lista de compras automáticamente.',
        groceryCompleted: 'comprados',
        groceryCopy: 'Copiar lista',
        groceryCopied: 'Copiada',
        groceryDone: 'Lista completa',
        groceryPending: (n: number) => `${n} por comprar`,
        loadingList: 'Cargando lista…',
        prevWeek: 'Semana anterior',
        nextWeek: 'Semana siguiente',
        deleteMeal: 'Eliminar comida',
        mealRemoved: 'Plato eliminado.',
        undo: 'Deshacer',
        mealsRemoved: (n: number) => `${n} platos eliminados.`,
        aiMenu: 'Más opciones',
        expandAll: 'Expandir todo',
        collapseAll: 'Contraer todo',
        showDay: (d: string) => `Mostrar ${d}`,
        hideDay: (d: string) => `Ocultar ${d}`,
        repeatLastWeek: 'Repetir semana pasada',
        repeatDone: (n: number) => `${n} ${n === 1 ? 'elemento copiado' : 'elementos copiados'} de la semana pasada.`,
        repeatNone: 'No hay nada que copiar: la semana pasada está vacía o esta ya tiene todo.',
        mealCopied: (d: string) => `Plato copiado al ${d}.`,
        copyDay: 'Copiar al día siguiente',
        viewWeek: 'Ver semana',
        backWeek: 'Volver a la semana anterior',
        clearDay: 'Vaciar el día',
        dayCopied: (n: number, d: string) => (n > 0 ? `${n} elementos copiados al ${d}.` : `Nada que copiar: ${d} ya tiene esos platos.`),
        dayProgress: (a: number, b: number) => `${a} de ${b} hechas`,
        retry: 'Reintentar',
        dayN: (n: number) => `día ${n}`,
        pantryEmpty: 'Tu despensa está vacía. Agrega lo que tienes en cocina para que la IA lo use primero.',
        removeItem: (name: string) => `Quitar ${name}`,
        groceryMealsCount: (n: number) => `${n} ${n === 1 ? 'comida' : 'comidas'}`,
        pantry: 'Mi despensa',
        pantryHint: 'Lo que ya tienes en casa. La IA lo usa primero y lo quita de tu lista de compras.',
        pantryAdd: 'Añadir',
        pantryPlaceholder: 'Por ejemplo: avena, arroz integral',
        pantryQuickSuggestions: 'Sugerencias',
        progress: 'Cumplimiento semanal',
        completedText: 'completado',
        error: 'Algo salió mal. Intenta de nuevo.',
        confirmClear: '¿Vaciar todas las comidas y entrenos de esta semana?',
        savedMenus: 'Menús guardados',
        viewDay: (d: string) => `Ver ${d} completo`,
        viewRecipe: (t: string) => `Ver receta: ${t}`,
        changeDish: 'Cambiar plato',
        menuApplied: (n: number, name: string) => (n > 0 ? `Menú «${name}» aplicado: ${n} ${n === 1 ? 'plato' : 'platos'}.` : 'Nada que aplicar: esta semana ya tiene esos espacios ocupados.'),
        menuDefaultName: (range: string) => `Menú ${range}`,
        menuLoadError: 'No se pudieron cargar tus menús.',
    },
    en: {
        title: 'Weekly plan',
        addGlucose: 'Add glucose',
        glucoseValue: 'Glucose (mg/dL)',
        oneHour: '1 h after',
        twoHours: '2 h after',
        glucoseSaveError: 'Could not save the glucose reading.',
        glucoseInvalid: 'Enter a valid glucose value.',
        subtitle: 'Your week of meals and workouts, in one place',
        phaseContext: 'Current phase',
        fromRecipes: 'With my recipes',
        fromRecipesBusy: 'Building plan…',
        fromRecipesNone: 'Every meal slot this week already has a meal.',
        savedRecipes: (n: number) => `${n} new ${n === 1 ? 'recipe' : 'recipes'} saved to your library.`,
        generateAi: 'Generate with AI',
        generateEmpty: 'Only the empty slots',
        generate: 'The whole week',
        generateMeals: 'Meals only',
        generateWorkouts: 'Workouts only',
        generating: 'Generating plan…',
        clear: 'Clear week',
        today: 'Today',
        slots: { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' } as Record<MealSlot, string>,
        slotIcons: { breakfast: 'free_breakfast', lunch: 'restaurant', snack: 'cookie', dinner: 'soup_kitchen' } as Record<MealSlot, string>,
        workout: 'Workout',
        markDone: (t: string) => `Mark as done: ${t}`,
        removeWorkout: 'Remove workout',
        proteinShort: 'protein',
        doneThisWeek: 'Done this week',
        of: 'of',
        plannedProtein: 'Planned protein',
        perDay: 'g/day',
        proteinGoal: (n: number) => `Your goal: ${n} g`,
        proteinHelp: "Daily average of the protein in this week's recipes. Meals without nutrition data are not counted.",
        grocerySubtitle: "Ingredients from this week's meals",
        hideBought: 'Hide purchased',
        showBought: 'Show purchased',
        exportList: 'Export',
        exportTitle: 'Export list',
        close: 'Close',
        share: 'Share on WhatsApp',
        copyFailed: 'Could not copy the list.',
        toBuy: 'To buy',
        bought: 'Purchased',
        inPantry: 'Already in your pantry',
        allBought: 'You bought everything. List complete!',
        items: (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`,
        pageNav: (d: string) => `${d} pages`,
        pageRange: (a: number, b: number, n: number) => `${a}–${b} of ${n}`,
        pageN: (n: number) => `Page ${n}`,
        prevPage: 'Previous page',
        nextPage: 'Next page',
        pantryCount: (n: number) => `${n} ${n === 1 ? 'ingredient' : 'ingredients'}`,
        pantryRecipes: 'Suggest recipes with these ingredients',
        gapsTitle: 'Gaps in your week?',
        gapsBody: (n: number) => `${n} empty ${n === 1 ? 'slot' : 'slots'}. The AI can fill them with your tastes, your pantry and your protein goal.`,
        completeWeek: 'Complete my week',
        pregnancy: 'Pregnancy mode',
        undetermined: 'Phase undetermined',
        none: 'No workout',
        rest: 'Rest day',
        gym: 'Gym / Strength',
        mealTitle: 'Dish name',
        mealIngredients: 'Ingredients (comma separated)',
        save: 'Save',
        cancel: 'Cancel',
        addMealPrompt: 'Add',
        grocery: 'Shopping list',
        groceryEmpty: 'Add meals with ingredients to your week to consolidate your grocery list automatically.',
        groceryCompleted: 'purchased',
        groceryCopy: 'Copy list',
        groceryCopied: 'Copied!',
        groceryDone: 'List complete',
        groceryPending: (n: number) => `${n} left to buy`,
        loadingList: 'Loading list…',
        prevWeek: 'Previous week',
        nextWeek: 'Next week',
        deleteMeal: 'Remove meal',
        mealRemoved: 'Meal removed.',
        undo: 'Undo',
        mealsRemoved: (n: number) => `${n} meals removed.`,
        aiMenu: 'More options',
        expandAll: 'Expand all',
        collapseAll: 'Collapse all',
        showDay: (d: string) => `Show ${d}`,
        hideDay: (d: string) => `Hide ${d}`,
        repeatLastWeek: 'Repeat last week',
        repeatDone: (n: number) => `${n} ${n === 1 ? 'item' : 'items'} copied from last week.`,
        repeatNone: 'Nothing to copy: last week is empty or this one is already full.',
        mealCopied: (d: string) => `Meal copied to ${d}.`,
        copyDay: 'Copy to next day',
        viewWeek: 'View week',
        backWeek: 'Back to previous week',
        clearDay: 'Clear day',
        dayCopied: (n: number, d: string) => (n > 0 ? `${n} items copied to ${d}.` : `Nothing to copy: ${d} already has those meals.`),
        dayProgress: (a: number, b: number) => `${a} of ${b} done`,
        retry: 'Retry',
        dayN: (n: number) => `day ${n}`,
        pantryEmpty: 'Your pantry is empty. Add what you have at home so the AI uses it first.',
        removeItem: (name: string) => `Remove ${name}`,
        groceryMealsCount: (n: number) => `${n} ${n === 1 ? 'meal' : 'meals'}`,
        pantry: 'My pantry',
        pantryHint: 'What you already have at home. The AI uses it first and removes it from your shopping list.',
        pantryAdd: 'Add',
        pantryPlaceholder: 'For example: oats, brown rice',
        pantryQuickSuggestions: 'Suggestions',
        progress: 'Weekly progress',
        completedText: 'completed',
        error: 'Something went wrong. Try again.',
        confirmClear: 'Clear all meals and workouts of this week?',
        savedMenus: 'Saved menus',
        viewDay: (d: string) => `View all of ${d}`,
        viewRecipe: (t: string) => `View recipe: ${t}`,
        changeDish: 'Change dish',
        menuApplied: (n: number, name: string) => (n > 0 ? `Menu "${name}" applied: ${n} ${n === 1 ? 'meal' : 'meals'}.` : 'Nothing to apply: those slots are already taken this week.'),
        menuDefaultName: (range: string) => `Menu ${range}`,
        menuLoadError: 'Could not load your menus.',
    },
};

const PHASE_NAMES: Record<string, { es: string; en: string }> = {
    Menstrual: { es: 'Fase Menstrual', en: 'Menstrual Phase' },
    Follicular: { es: 'Fase Folicular', en: 'Follicular Phase' },
    Ovulation: { es: 'Fase Ovulatoria', en: 'Ovulatory Phase' },
    Luteal: { es: 'Fase Lútea', en: 'Luteal Phase' },
};

const QUICK_PANTRY_SUGGESTIONS = {
    es: ['Avena', 'Huevos', 'Arroz integral', 'Espinacas', 'Semillas de chía', 'Aceite de oliva'],
    en: ['Oatmeal', 'Eggs', 'Brown rice', 'Spinach', 'Chia seeds', 'Olive oil'],
};

// Day label | workout | 4 meal slots. Only applies from xl up; below that each day stacks.
const ROW_COLS = 'xl:grid-cols-[7.5rem_repeat(5,minmax(0,1fr))]';

/** Rounded cell that holds one planned item; turns green once it is done. */
const cellClass = (done: boolean) =>
    `group relative flex items-center gap-1.5 pl-1 pr-0.5 py-1.5 rounded-lg min-h-[4.75rem] transition-colors ${done ? 'bg-verde-soft-alt' : 'bg-muted'}`;
const emptyCellClass =
    'w-full min-h-[4.75rem] px-2 rounded-lg border border-dashed border-border-empty dark:border-muted-foreground/30 hover:border-primary/50 hover:bg-primary/5 text-sm text-muted-foreground hover:text-primary flex items-center justify-center gap-2 transition-colors cursor-pointer';
const pillClass =
    'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full bg-muted hover:bg-rosa-soft text-sm font-semibold text-foreground whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none';
const menuItemClass =
    'min-h-10 px-3 rounded-xl text-sm text-left flex items-center gap-2 hover:bg-muted dark:hover:bg-rosa-soft transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none';

/** Items per page in each shopping-list department. */
const GROCERY_PAGE_SIZE = 5;

const DEPT_STYLE: Record<(typeof groceryDepartments)[number], { icon: string; tone: string }> = {
    protein: { icon: 'restaurant', tone: 'text-vino' },
    produce: { icon: 'eco', tone: 'text-verde-dark' },
    grains: { icon: 'grain', tone: 'text-durazno-ink' },
    dairy: { icon: 'water_drop', tone: 'text-lila-ink' },
    pantry: { icon: 'soup_kitchen', tone: 'text-agua-ink' },
    other: { icon: 'more_horiz', tone: 'text-muted-foreground' },
};

/** Round "done" toggle used by every planned meal and workout. */
const CheckDot: React.FC<{ done: boolean; label: string; onToggle: () => void }> = ({ done, label, onToggle }) => (
    <button
        type="button"
        role="checkbox"
        aria-checked={done}
        aria-label={label}
        onClick={onToggle}
        className="group/check grid size-10 place-items-center shrink-0 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-primary"
    >
        <span
            className={`grid size-7 place-items-center rounded-full transition-colors ${
                done ? 'bg-verde text-card' : 'bg-card border-2 border-border-empty dark:border-muted-foreground/40 group-hover/check:border-verde'
            }`}
        >
            {done && <Icon name="check" size={15} weight="bold" />}
        </span>
    </button>
);

const collectPhotos = (recipes: { title: string; imageUrl?: string | null }[]) =>
    recipes.filter((r) => r.imageUrl).map((r) => ({ title: r.title, key: titleKey(r.title), url: r.imageUrl as string }));

const inputClass =
    'w-full min-h-10 rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-colors placeholder:text-muted-foreground/60';

/** Round photo of a pantry ingredient from the food catalog; a leaf icon when there is none. */
const FoodThumb: React.FC<{ name: string }> = ({ name }) => {
    const url = foodImageFor(name);
    return url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={url}
            alt=""
            loading="lazy"
            className="size-8 rounded-full object-cover shrink-0 bg-muted ring-1 ring-border/60 dark:brightness-90"
        />
    ) : (
        <span className="size-8 rounded-full shrink-0 bg-leaf-soft text-leaf flex items-center justify-center ring-1 ring-border/40">
            <Icon name="plant" size={16} />
        </span>
    );
};

const WeeklyPlanner: React.FC = () => {
    const { language } = useLanguage();
    const isEs = language === 'es';
    const tx = TEXT[isEs ? 'es' : 'en'];
    const { cycleInfo } = useCycleInfo();
    const answers = useOnboardingAnswers();
    const phaseReliable = !!cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) });
    const phase = phaseReliable ? cycleInfo.phase : '';
    const phaseLabel = phase ? (PHASE_NAMES[phase]?.[isEs ? 'es' : 'en'] ?? phase) : tx.undetermined;

    const [weekStart, setWeekStart] = useState(() => weekStartOf());
    const recordsRevision = useRecordsRevision();
    const [meals, setMeals] = useState<MealEntry[]>([]);
    const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [pantry, setPantry] = useState<PantryItem[]>([]);
    const [householdSettings, setHouseholdSettings] = useState<HouseholdSettings>({ defaultServings: 1, weeklyBudget: null, currency: 'USD' });
    const [groceryPrices, setGroceryPrices] = useState<Record<string, number>>({});
    const [videos, setVideos] = useState<WorkoutVideo[]>([]);
    const [routines, setRoutines] = useState<Routine[]>([]);
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [editing, setEditing] = useState<{ date: string; slot: MealSlot } | null>(null);
    const [draft, setDraft] = useState({ title: '', ingredients: '' });
    const [pantryInput, setPantryInput] = useState('');
    const [notice, setNotice] = useState<string | null>(null);
    const [noticeGo, setNoticeGo] = useState<{ text: string; week: string; label: string } | null>(null);
    const [workingDate, setWorkingDate] = useState<string | null>(null);
    useEffect(() => {
        if (!busy) setWorkingDate(null);
    }, [busy]);
    const [confirmClearWeek, setConfirmClearWeek] = useState(false);
    const [showProteinHelp, setShowProteinHelp] = useState(false);
    const foodPrefs = useFoodPreferences();
    const { hideNumbers } = useDisplayPrefs();
    const bodyData = useBodyData();

    const [hideBought, setHideBought] = useState(false);
    const [deptPages, setDeptPages] = useState<Record<string, number>>({});
    useEffect(() => setDeptPages({}), [weekStart, hideBought]);
    const [genMenuOpen, setGenMenuOpen] = useState(false);
    const [recipesBusy, setRecipesBusy] = useState(false);
    const [mealCols, setMealCols] = useState(false);
    const [library, setLibrary] = useState<LibraryRecipe[]>([]);
    const [picking, setPicking] = useState<{ date: string; slot: MealSlot } | null>(null);
    const [recipePhotos, setRecipePhotos] = useState<{ title: string; key: string; url: string }[]>([]);
    const [glucoseFor, setGlucoseFor] = useState<string | null>(null);
    const [glucoseDraft, setGlucoseDraft] = useState<{ value: string; interval: 1 | 2 | null }>({ value: '', interval: null });
    const [glucoseError, setGlucoseError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [copyFailed, setCopyFailed] = useState(false);
    const groceryDialog = useRef<HTMLDialogElement>(null);
    const [aiMenuOpen, setAiMenuOpen] = useState(false);
    const [aiBusy, setAiBusy] = useState(false);
    // Small screens only: which day blocks are open. Wide screens always show every day.
    const [openDays, setOpenDays] = useState<Set<string>>(() => {
        const ds = weekDays(weekStart);
        const t = toISODate(new Date());
        return new Set([ds.includes(t) ? t : ds[0]]);
    });
    const lastGen = useRef<(() => void) | null>(null);
    const [brokenImages, setBrokenImages] = useState<Set<string>>(new Set());
    const [undo, setUndo] = useState<{ date: string; slot: MealSlot; title: string; ingredients: string[] }[] | null>(null);
    const [dayView, setDayView] = useState<string | null>(null);
    const [adaptWorkout, setAdaptWorkout] = useState<WorkoutEntry | null>(null);
    const [feelWorkout, setFeelWorkout] = useState<WorkoutEntry | null>(null);
    /** Recipe opened from a planned meal; `fromDay` reopens the day view when it closes. */
    const [recipeView, setRecipeView] = useState<{ meal: MealEntry; recipe: LibraryRecipe; fromDay: string | null } | null>(null);
    const [menusOpen, setMenusOpen] = useState(false);
    const [templates, setTemplates] = useState<MenuTemplate[] | null>(null);
    const [templatesError, setTemplatesError] = useState<string | null>(null);

    const days = useMemo(() => weekDays(weekStart), [weekStart]);
    const todayISO = toISODate(new Date());
    useEffect(() => {
        setOpenDays(new Set([days.includes(todayISO) ? todayISO : days[0]]));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [weekStart]);
    const allOpen = openDays.size === days.length;
    const toggleDay = (date: string) =>
        setOpenDays((prev) => {
            const next = new Set(prev);
            if (next.has(date)) next.delete(date);
            else next.add(date);
            return next;
        });
    const currentWeekStart = useMemo(() => weekStartOf(), []);
    const isCurrentWeek = weekStart === currentWeekStart;
    /** Projects the cycle phase onto any date; null when the cycle cannot be projected reliably. */
    const phaseOn = (iso: string): BloomTone | null => {
        const ci = cycleInfo;
        if (!ci || !phaseReliable || ci.periodLength == null || ci.ovulationDay == null) return null;
        const diff = Math.round((parseISODate(iso).getTime() - parseISODate(todayISO).getTime()) / 86400000);
        const len = ci.cycleLength;
        const day = ((((ci.cycleDay - 1 + diff) % len) + len) % len) + 1;
        if (day <= ci.periodLength) return 'menstrual';
        if (day < ci.ovulationDay) return 'follicular';
        if (day <= ci.ovulationDay + 1) return 'ovulation';
        return 'luteal';
    };

    const fail = (err: unknown) => {
        console.error('Planner error:', err);
        setError(err instanceof Error && err.message ? err.message : tx.error);
    };

    const refresh = useCallback(async () => {
        try {
            const week = await loadWeek(weekStart);
            setMeals(week.meals);
            setWorkouts(week.workouts);
            setChecked(new Set(week.checked));
            setError(null);
        } catch (err) {
            fail(err);
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [weekStart]);

    useEffect(() => {
        setLoading(true);
        refresh();
    }, [refresh, recordsRevision]);

    useEffect(() => {
        listPantry().then(setPantry).catch(fail);
        loadHouseholdSettings().then(setHouseholdSettings).catch(() => undefined);
        listGroceryPrices().then(setGroceryPrices).catch(() => undefined);
        fetchWorkoutVideos().then(setVideos).catch(() => undefined);
        (async () => {
            try {
                const { data } = await supabase.from('routines').select('*').order('created_at', { ascending: false });
                setRoutines((data as Routine[] | null) ?? []);
            } catch {
                /* routines are optional here */
            }
        })();
        mealColumnsAvailable().then(setMealCols);
        listLibrary()
            .then((lib) => {
                setLibrary(lib);
                setRecipePhotos(collectPhotos([...lib, ...CATALOG_RECIPES, ...CATALOG_ORIGINAL_TITLES]));
            })
            .catch(() => setRecipePhotos(collectPhotos([...CATALOG_RECIPES, ...CATALOG_ORIGINAL_TITLES])));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mealAt = (date: string, slot: MealSlot) => meals.find((m) => m.date === date && m.slot === slot);
    const saveGlucoseReading = async (m: MealEntry, rawValue: string, interval: 1 | 2 | null): Promise<string | null> => {
        const value = parseNum(rawValue);
        if (value == null || value <= 0) return tx.glucoseInvalid;
        const built = buildMealColumns({
            context: 'post_meal',
            selection: { kind: 'planner', slot: m.slot, title: m.title },
            interval,
        });
        if (!built.ok) return tx.glucoseSaveError;
        const res = await insertMetric({
            date: m.date,
            glucose_mg_dl: value,
            glucose_context: 'post_meal',
            ...built.columns,
        });
        if (!res.ok) return tx.glucoseSaveError;
        if (res.mealColumnsMissing) setMealCols(false);
        window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
        return null;
    };
    const saveGlucose = async (m: MealEntry) => {
        const err = await saveGlucoseReading(m, glucoseDraft.value, glucoseDraft.interval);
        if (err) { setGlucoseError(err); return; }
        setGlucoseFor(null);
        setGlucoseError(null);
        setGlucoseDraft({ value: '', interval: null });
    };
    /** Photo of the library recipe a planned meal came from (planner entries only store the title). */
    const imageFor = (title: string): string | null => {
        const key = titleKey(title);
        const exact = recipePhotos.find((r) => r.key === key);
        if (exact) return exact.url;
        return recipePhotos.find((r) => isSimilarTitle(r.title, title))?.url ?? null;
    };
    const workoutAt = (date: string) => workouts.find((w) => w.date === date);

    // Protein per planned meal, from the nutrition of the library recipe it came from (entries only store the title).
    const mealProtein = useMemo(() => {
        const index = library.flatMap((r) => {
            const g = r.nutrition?.protein;
            if (!g || g <= 0) return [];
            const titles = [r.title, r.titleEn].filter((t): t is string => !!t);
            return titles.map((title) => ({ title, key: titleKey(title), g: Math.round(g) }));
        });
        const out = new Map<string, number>();
        for (const m of meals) {
            const key = titleKey(m.title);
            const hit = index.find((r) => r.key === key) ?? index.find((r) => isSimilarTitle(r.title, m.title));
            if (hit) out.set(m.id, hit.g);
        }
        return out;
    }, [library, meals]);
    // Library recipe behind a planned meal, so the planner can open it.
    const recipeIndex = useMemo(
        () =>
            library.flatMap((r) =>
                [r.title, r.titleEn].filter((t): t is string => !!t).map((title) => ({ title, key: titleKey(title), recipe: r })),
            ),
        [library],
    );
    const recipeFor = (title: string): LibraryRecipe | undefined => {
        const key = titleKey(title);
        return (recipeIndex.find((r) => r.key === key) ?? recipeIndex.find((r) => isSimilarTitle(r.title, title)))?.recipe;
    };
    /** Opens the recipe of a planned meal, or the meal picker when the dish has no saved recipe. */
    const openMeal = (m: MealEntry, fromDay: string | null = null) => {
        const recipe = recipeFor(m.title);
        if (recipe) setRecipeView({ meal: m, recipe, fromDay });
        else setPicking({ date: m.date, slot: m.slot });
    };
    const openMenus = () => {
        setMenusOpen(true);
        setTemplatesError(null);
        listMenuTemplates()
            .then(setTemplates)
            .catch((err) => {
                console.error('Menu templates error:', err);
                setTemplates([]);
                setTemplatesError(tx.menuLoadError);
            });
    };
    const applyMenu = (t: MenuTemplate, replace: boolean) => {
        setMenusOpen(false);
        run(async () => {
            const n = await applyMenuTemplate(weekStart, t, meals, replace);
            setNotice(tx.menuApplied(n, t.name));
        });
    };

    const dayProtein = (date: string): number | null => {
        const known = meals.filter((m) => m.date === date && mealProtein.has(m.id));
        return known.length ? known.reduce((sum, m) => sum + (mealProtein.get(m.id) ?? 0), 0) : null;
    };
    const proteinDays = days.map(dayProtein).filter((g): g is number => g != null);
    const avgProtein = proteinDays.length ? Math.round(proteinDays.reduce((a, b) => a + b, 0) / proteinDays.length) : null;
    // Same weight as Nutrition and My progress: the latest one logged.
    const weightKg = bodyData.currentWeight?.value ?? bodyData.profile.startWeightKg ?? null;
    const proteinGoal = weightKg
        ? calculateNutritionTargets(weightKg, bodyData.profile.heightCm).proteinGrams
        : null;

    // Empty slots the AI can fill without touching what is already planned.
    const emptyMealSlots = days.flatMap((d, day) => MEAL_SLOTS.filter((slot) => !mealAt(d, slot)).map((slot) => ({ day, slot })));
    const emptyWorkoutDays = days.flatMap((d, day) => (workoutAt(d) ? [] : [day]));
    const emptyCount = emptyMealSlots.length + emptyWorkoutDays.length;

    const groceryMeals = useMemo(
        () => meals.map((m) => ({
            ingredients: m.ingredients,
            servings: Math.max(m.servings ?? 1, householdSettings.defaultServings),
            isLeftovers: !!m.leftoversFrom,
        })),
        [meals, householdSettings.defaultServings],
    );
    const grocery = useMemo(
        () => buildGroceryListScaled(groceryMeals, pantry.map((p) => p.name)),
        [groceryMeals, pantry],
    );
    const inPantryCount = useMemo(
        () => buildGroceryListScaled(groceryMeals, []).length - grocery.length,
        [groceryMeals, grocery],
    );

    const groceryCheckedCount = useMemo(
        () => grocery.filter((g) => checked.has(g.key)).length,
        [grocery, checked],
    );

    const departmentLabels = isEs
        ? { produce: 'Verduras y frutas', protein: 'Proteínas', grains: 'Granos y legumbres', dairy: 'Lácteos', pantry: 'Despensa', other: 'Otros' }
        : { produce: 'Produce', protein: 'Protein', grains: 'Grains & legumes', dairy: 'Dairy', pantry: 'Pantry', other: 'Other' };
    const groceryGroups = groceryDepartments.map((department) => ({
        department,
        items: grocery.filter((item) => groceryDepartment(item.key) === department),
    })).filter((group) => group.items.length > 0);
    const groceryText = groceryGroups.map(({ department, items }) => [
        departmentLabels[department],
        ...items.map((item) => {
            const quantity = formatGroceryQuantity(item, isEs);
            return (checked.has(item.key) ? '✓ ' : '• ') + item.label + (quantity ? ' — ' + quantity : '');
        }),
    ].join('\n')).join('\n\n');

    const copyGroceryList = async () => {
        setCopyFailed(false);
        try {
            await navigator.clipboard.writeText(groceryText);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopyFailed(true);
        }
    };

    const planned = meals.length + workouts.filter((w) => w.kind !== 'rest').length;
    const completed = meals.filter((m) => m.done).length + workouts.filter((w) => w.kind !== 'rest' && w.done).length;
    const progressPercent = planned > 0 ? Math.round((completed / planned) * 100) : 0;

    const run = async (fn: () => Promise<void>) => {
        setBusy(true);
        try {
            await fn();
            await refresh();
        } catch (err) {
            fail(err);
        } finally {
            setBusy(false);
        }
    };

    const lang = isEs ? 'es' : 'en';
    /** onlySlots / onlyWorkoutDays limit what gets written, so planned items outside them stay untouched. */
    const generate = (includeMeals: boolean, includeWorkouts: boolean, onlySlots?: { day: number; slot: MealSlot }[], onlyWorkoutDays?: number[]) => {
        lastGen.current = () => generate(includeMeals, includeWorkouts, onlySlots, onlyWorkoutDays);
        setAiBusy(true);
        return run(async () => {
            setNotice(null);
            const generated = await requestPlan({
                language: lang,
                phase,
                pantry: pantry.map((p) => p.name),
                avoid: entriesToNames(foodPrefs.prefs.avoid, lang),
                allergies: foodPrefs.prefs.allergies ?? [],
                includeMeals,
                includeWorkouts,
                onlySlots,
            });
            const plan = {
                ...generated,
                meals: onlySlots ? generated.meals.filter((m) => onlySlots.some((o) => o.day === m.day && o.slot === m.slot)) : generated.meals,
                workouts: onlyWorkoutDays ? generated.workouts.filter((w) => onlyWorkoutDays.includes(w.day)) : generated.workouts,
            };
            await applyGeneratedPlan(weekStart, plan, { video: new Map(videos.map((v) => [v.id, v.title])) });
            if (generated.savedRecipes) setNotice(tx.savedRecipes(generated.savedRecipes));
            lastGen.current = null;
        }).finally(() => setAiBusy(false));
    };
    const completeWeek = () =>
        generate(emptyMealSlots.length > 0, emptyWorkoutDays.length > 0, emptyMealSlots, emptyWorkoutDays);
    const planFromRecipes = () => {
        setRecipesBusy(true);
        return run(async () => {
            setNotice(null);
            const taken = new Set(meals.map((m) => `${days.indexOf(m.date)}-${m.slot}`));
            const result = await planMealsFromLibrary(weekStart, {
                language: lang,
                pantry: pantry.map((p) => p.name),
                avoid: [...foodPrefs.prefs.avoid, ...(foodPrefs.prefs.allergies ?? [])],
                likes: foodPrefs.prefs.likes,
                taken,
            });
            if (result.filled === 0 && result.missing.length === 0) setNotice(tx.fromRecipesNone);
        }).finally(() => setRecipesBusy(false));
    };
    const startEdit = (date: string, slot: MealSlot) => {
        const current = mealAt(date, slot);
        setDraft({ title: current?.title ?? '', ingredients: current?.ingredients.join(', ') ?? '' });
        setEditing({ date, slot });
    };

    const pickRecipe = (recipe: LibraryRecipe) => {
        const target = picking;
        setPicking(null);
        if (!target) return;
        run(async () => {
            await saveMeal({
                date: target.date,
                slot: target.slot,
                title: recipe.title,
                ingredients: recipe.ingredients.map(ingredientName),
            });
        });
    };

    const submitMeal = () => {
        if (!editing || !draft.title.trim()) return;
        const ingredients = draft.ingredients.split(',').map((s) => s.trim()).filter(Boolean);
        const target = editing;
        setEditing(null);
        run(async () => {
            await saveMeal({ date: target.date, slot: target.slot, title: draft.title.trim(), ingredients });
        });
    };

    const toggle = (kind: 'meal' | 'workout', entry: MealEntry | WorkoutEntry) => {
        const next = !entry.done;
        if (kind === 'meal') setMeals((prev) => prev.map((m) => (m.id === entry.id ? { ...m, done: next } : m)));
        else setWorkouts((prev) => prev.map((w) => (w.id === entry.id ? { ...w, done: next } : w)));
        setDone(kind, entry.id, next).catch((err) => {
            fail(err);
            refresh();
        });
    };

    const remove = (kind: 'meal' | 'workout', id: string) => run(() => deleteEntry(kind, id));
    const repeatLastWeek = () =>
        run(async () => {
            setNotice(null);
            const prev = await loadWeek(addDays(weekStart, -7));
            let added = 0;
            for (const m of prev.meals) {
                const date = addDays(m.date, 7);
                if (mealAt(date, m.slot)) continue;
                await saveMeal({ date, slot: m.slot, title: m.title, ingredients: m.ingredients });
                added++;
            }
            for (const w of prev.workouts) {
                const date = addDays(w.date, 7);
                if (workoutAt(date)) continue;
                await saveWorkout({ date, kind: w.kind, videoId: w.videoId, title: w.title, durationMinutes: w.durationMinutes });
                added++;
            }
            setNotice(added > 0 ? tx.repeatDone(added) : tx.repeatNone);
        });
    const copyMealTo = (date: string) => {
        const source = picking ? mealAt(picking.date, picking.slot) : undefined;
        setPicking(null);
        if (!source) return;
        run(async () => {
            await saveMeal({ date, slot: source.slot, title: source.title, ingredients: source.ingredients });
            setNotice(tx.mealCopied(dayLabel(date)));
        });
    };
    const copyDayNext = (date: string) => {
        const next = addDays(date, 1);
        setWorkingDate(next);
        run(async () => {
            let n = 0;
            for (const slot of MEAL_SLOTS) {
                const m = mealAt(date, slot);
                if (!m || mealAt(next, slot)) continue;
                await saveMeal({ date: next, slot, title: m.title, ingredients: m.ingredients });
                n++;
            }
            const w = workoutAt(date);
            if (w && !workoutAt(next)) {
                await saveWorkout({ date: next, kind: w.kind, videoId: w.videoId, title: w.title, durationMinutes: w.durationMinutes });
                n++;
            }
            const text = tx.dayCopied(n, dayLabel(next));
            setNotice(text);
            setNoticeGo(n > 0 && !days.includes(next) ? { text, week: next, label: tx.viewWeek } : null);
        });
    };
    const clearDay = (date: string) => {
        const list = MEAL_SLOTS.map((slot) => mealAt(date, slot)).filter((m): m is MealEntry => !!m);
        if (list.length === 0) return;
        setWorkingDate(date);
        setUndo(list.map((m) => ({ date: m.date, slot: m.slot, title: m.title, ingredients: m.ingredients })));
        run(async () => {
            for (const m of list) await deleteEntry('meal', m.id);
        });
    };
    const removeMeal = (m: MealEntry) => {
        setUndo([{ date: m.date, slot: m.slot, title: m.title, ingredients: m.ingredients }]);
        remove('meal', m.id);
    };
    const undoRemove = () => {
        const u = undo;
        setUndo(null);
        if (u) run(async () => { for (const m of u) await saveMeal(m); });
    };
    useEffect(() => {
        if (!undo) return;
        const t = setTimeout(() => setUndo(null), 8000);
        return () => clearTimeout(t);
    }, [undo]);

    const changeWorkout = (date: string, value: string) => {
        const existing = workoutAt(date);
        if (!value) {
            if (existing) remove('workout', existing.id);
            return;
        }
        run(async () => {
            if (value === 'rest') await saveWorkout({ date, kind: 'rest', videoId: null, title: tx.rest, durationMinutes: null });
            else if (value.startsWith('program:')) {
                const found = findProgramRoutine(value.slice('program:'.length));
                if (found) await saveWorkout({ date, kind: 'gym', videoId: null, title: programEntryTitle(found.program, found.routine), durationMinutes: found.routine.minutes });
            } else if (value.startsWith('routine:')) {
                const r = routines.find((x) => x.id === value.slice('routine:'.length));
                if (r) await saveWorkout({ date, kind: 'gym', videoId: null, title: r.name, durationMinutes: null });
            } else if (value === 'gym') await saveWorkout({ date, kind: 'gym', videoId: null, title: tx.gym, durationMinutes: 45 });
            else {
                const v = videos.find((x) => x.id === value);
                if (v) await saveWorkout({ date, kind: 'video', videoId: v.id, title: v.title, durationMinutes: v.durationMinutes });
            }
        });
    };

    const toggleGrocery = (key: string) => {
        const next = !checked.has(key);
        setChecked((prev) => {
            const s = new Set(prev);
            if (next) s.add(key);
            else s.delete(key);
            return s;
        });
        setGroceryChecked(weekStart, key, next).catch(fail);
    };

    const addPantry = async (suggestedName?: string) => {
        const name = (suggestedName || pantryInput).trim();
        if (!name) return;
        if (!suggestedName) setPantryInput('');
        try {
            const item = await addPantryItem(name);
            setPantry((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev, item].sort((a, b) => a.name.localeCompare(b.name))));
        } catch (err) {
            fail(err);
        }
    };

    const locale = isEs ? 'es' : 'en';
    const noDots = (s: string) => s.replace(/\./g, '');
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    const monthShort = (d: Date) => noDots(d.toLocaleDateString(locale, { month: 'short' }));
    const dayLabel = (iso: string) =>
        parseISODate(iso).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    const dayNameShort = (iso: string) => parseISODate(iso).toLocaleDateString(locale, { weekday: 'long' });
    const dayDateNum = (iso: string) => {
        const d = parseISODate(iso);
        return `${d.getDate()} ${monthShort(d)}`;
    };
    useEffect(() => {
        setNotice((cur) => (noticeGo && noticeGo.text === cur ? cur : null));
    }, [weekStart, noticeGo]);

    const rangeLabel = (() => {
        const a = parseISODate(days[0]);
        const b = parseISODate(days[6]);
        const wd = (d: Date) => cap(noDots(d.toLocaleDateString(locale, { weekday: 'short' })));
        const sameMonth = a.getMonth() === b.getMonth();
        return `${wd(a)} ${a.getDate()}${sameMonth ? '' : ` ${monthShort(a)}`} – ${wd(b)} ${b.getDate()} ${monthShort(b)}`;
    })();
    const rangeLabelShort = (() => {
        const a = parseISODate(days[0]);
        const b = parseISODate(days[6]);
        const sameMonth = a.getMonth() === b.getMonth();
        return `${a.getDate()}${sameMonth ? '' : ` ${monthShort(a)}`} – ${b.getDate()} ${monthShort(b)}`;
    })();

    const columns = [
        { key: 'workout', label: tx.workout, icon: 'fitness_center', tone: 'text-lila-ink' },
        ...MEAL_SLOTS.map((slot) => ({ key: slot, label: tx.slots[slot], icon: tx.slotIcons[slot], tone: 'text-vino' })),
    ];
    // Pending items first; each department is paginated so the list never grows past one page.
    const visibleGroups = groceryGroups
        .map((g) => {
            const pending = g.items.filter((item) => !checked.has(item.key));
            const list = hideBought ? pending : [...pending, ...g.items.filter((item) => checked.has(item.key))];
            const pages = Math.max(1, Math.ceil(list.length / GROCERY_PAGE_SIZE));
            const page = Math.min(deptPages[g.department] ?? 0, pages - 1);
            const shown = list.slice(page * GROCERY_PAGE_SIZE, (page + 1) * GROCERY_PAGE_SIZE);
            return { ...g, list, shown, page, pages, pending: pending.length };
        })
        .filter((g) => g.list.length > 0);
    const goToPage = (department: string, page: number) => setDeptPages((prev) => ({ ...prev, [department]: page }));
    const showProtein = !hideNumbers;

    return (
        <div className="flex-1 overflow-y-auto h-full scrollbar-hide">
            <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-5 sm:gap-6 pb-36 md:pb-28">
                {/* HEADER */}
                <header className="flex flex-col gap-1">
                    <div className="flex items-center gap-3 flex-wrap">
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground text-wrap-balance">{tx.title}</h1>
                        <span
                            data-phase={cycleInfo && !cycleInfo.paused && phaseReliable ? cycleInfo.phase.toLowerCase() : undefined}
                            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs sm:text-sm font-semibold shrink-0 ${
                                cycleInfo && !cycleInfo.paused && phaseReliable
                                    ? 'bg-phase-soft text-phase'
                                    : 'bg-card border border-border text-foreground/85'
                            }`}
                        >
                            <Icon name="eco" size={14} className={cycleInfo && !cycleInfo.paused && phaseReliable ? '' : 'text-vino'} />
                            <span>{cycleInfo?.paused ? tx.pregnancy : phaseLabel}</span>
                            {cycleInfo?.cycleDay && !cycleInfo.paused ? <span>· {tx.dayN(cycleInfo.cycleDay)}</span> : null}
                        </span>
                    </div>
                    <p className="text-sm text-muted-foreground text-wrap-pretty">{tx.subtitle}</p>
                </header>

                {/* TOOLBAR + WEEK SUMMARY */}
                <div className="relative z-20 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] gap-4">
                    <div className="rounded-card bg-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
                        <div className="flex items-center gap-2 max-sm:w-full min-w-0">
                            <div className="flex items-center gap-1 rounded-full bg-muted p-1 max-sm:flex-1 min-w-0">
                            <button
                                type="button"
                                onClick={() => setWeekStart(addDays(weekStart, -7))}
                                className="grid size-10 place-items-center rounded-full bg-card dark:bg-white/10 text-foreground hover:text-vino transition-colors cursor-pointer shrink-0"
                                aria-label={tx.prevWeek}
                                title={tx.prevWeek}
                            >
                                <Icon name="chevron_left" size={18} weight="bold" />
                            </button>
                            <span className="flex-1 min-w-0 flex items-center justify-center gap-2 px-2 sm:px-3 text-sm sm:text-base font-semibold text-foreground whitespace-nowrap select-none">
                                <Icon name="calendar" size={17} className="text-vino max-sm:hidden" />
                                <span className="sm:hidden">{rangeLabelShort}</span>
                                <span className="hidden sm:inline truncate">{rangeLabel}</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => setWeekStart(addDays(weekStart, 7))}
                                className="grid size-10 place-items-center rounded-full bg-card dark:bg-white/10 text-foreground hover:text-vino transition-colors cursor-pointer shrink-0"
                                aria-label={tx.nextWeek}
                                title={tx.nextWeek}
                            >
                                <Icon name="chevron_right" size={18} weight="bold" />
                            </button>
                        </div>
                        <button
                            type="button"
                            onClick={() => setWeekStart(currentWeekStart)}
                            aria-current={isCurrentWeek ? 'date' : undefined}
                            className={`${pillClass} ${isCurrentWeek ? '' : 'text-vino ring-1 ring-vino/40'}`}
                        >
                            {tx.today}
                        </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
                            <button type="button" disabled={busy} onClick={planFromRecipes} className={pillClass}>
                                <Icon name="menu_book" size={18} />
                                <span>{recipesBusy ? tx.fromRecipesBusy : tx.fromRecipes}</span>
                            </button>

                            <div className="relative" onKeyDown={(e) => e.key === 'Escape' && setGenMenuOpen(false)}>
                                <button
                                    type="button"
                                    disabled={busy}
                                    aria-haspopup="menu"
                                    aria-expanded={genMenuOpen}
                                    onClick={() => setGenMenuOpen((o) => !o)}
                                    className="inline-flex items-center justify-center gap-2 min-h-11 px-4 sm:px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold whitespace-nowrap hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    <Icon name="auto_awesome" size={18} />
                                    <span>{aiBusy ? tx.generating : tx.generateAi}</span>
                                </button>
                                {aiBusy && <span role="status" className="sr-only">{tx.generating}</span>}
                                {genMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setGenMenuOpen(false)} />
                                        <div role="menu" className="absolute right-0 top-full mt-1.5 z-40 min-w-60 rounded-2xl border border-border bg-card dark:bg-popover p-1.5 flex flex-col">
                                            <button type="button" role="menuitem" disabled={emptyCount === 0} className={menuItemClass} onClick={() => { setGenMenuOpen(false); completeWeek(); }}>
                                                <Icon name="add_circle" size={16} className="text-vino" />
                                                {tx.generateEmpty}
                                            </button>
                                            <div className="my-1 border-t border-border/60" role="separator" />
                                            <button type="button" role="menuitem" className={menuItemClass} onClick={() => { setGenMenuOpen(false); generate(true, true); }}>{tx.generate}</button>
                                            <button type="button" role="menuitem" className={menuItemClass} onClick={() => { setGenMenuOpen(false); generate(true, false); }}>{tx.generateMeals}</button>
                                            <button type="button" role="menuitem" className={menuItemClass} onClick={() => { setGenMenuOpen(false); generate(false, true); }}>{tx.generateWorkouts}</button>
                                        </div>
                                    </>
                                )}
                            </div>

                            <div className="relative" onKeyDown={(e) => e.key === 'Escape' && (setAiMenuOpen(false), setConfirmClearWeek(false))}>
                                <button
                                    type="button"
                                    disabled={busy}
                                    aria-haspopup="menu"
                                    aria-expanded={aiMenuOpen}
                                    aria-label={tx.aiMenu}
                                    title={tx.aiMenu}
                                    onClick={() => { setAiMenuOpen((o) => !o); setConfirmClearWeek(false); }}
                                    className="grid size-11 place-items-center rounded-full bg-muted hover:bg-rosa-soft text-foreground transition-colors cursor-pointer disabled:opacity-50"
                                >
                                    <Icon name="more_horiz" size={20} weight="bold" />
                                </button>
                                {aiMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => { setAiMenuOpen(false); setConfirmClearWeek(false); }} />
                                        <div role="menu" className="absolute right-0 top-full mt-1.5 z-40 min-w-56 rounded-2xl border border-border bg-card dark:bg-popover p-1.5 flex flex-col">
                                            <button type="button" role="menuitem" className={menuItemClass} onClick={() => { setAiMenuOpen(false); setConfirmClearWeek(false); openMenus(); }}>
                                                <Icon name="bookmark" size={16} />
                                                {tx.savedMenus}
                                            </button>
                                            <button type="button" role="menuitem" className={menuItemClass} onClick={() => { setAiMenuOpen(false); setConfirmClearWeek(false); repeatLastWeek(); }}>
                                                <Icon name="history" size={16} />
                                                {tx.repeatLastWeek}
                                            </button>
                                            <div className="my-1 border-t border-border/60" role="separator" />
                                            {confirmClearWeek ? (
                                                <div className="p-2 flex flex-col gap-2">
                                                    <p className="text-xs text-muted-foreground text-pretty">{tx.confirmClear}</p>
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setConfirmClearWeek(false)}
                                                            className="min-h-10 px-3 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                                                        >
                                                            {tx.cancel}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => { setConfirmClearWeek(false); setAiMenuOpen(false); run(() => clearWeek(weekStart)); }}
                                                            className="min-h-10 px-3.5 rounded-full bg-destructive text-destructive-foreground text-xs font-semibold cursor-pointer"
                                                        >
                                                            {tx.clear}
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    disabled={planned === 0}
                                                    className={`${menuItemClass} text-muted-foreground hover:text-destructive`}
                                                    onClick={() => setConfirmClearWeek(true)}
                                                >
                                                    <Icon name="delete" size={16} />
                                                    {tx.clear}
                                                </button>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className={`rounded-card bg-card px-5 py-4 sm:px-6 grid gap-5 items-center ${showProtein ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        <div className="flex flex-col gap-1.5 min-w-0">
                            <span className="text-sm text-muted-foreground">{tx.doneThisWeek}</span>
                            <span className="flex items-baseline gap-1 text-foreground">
                                <span className="text-3xl font-bold tabular-nums leading-none">{completed}</span>
                                <span className="text-sm text-muted-foreground tabular-nums">{tx.of} {planned}</span>
                            </span>
                            <div
                                role="progressbar"
                                aria-label={tx.progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                                aria-valuenow={progressPercent}
                                className="w-full bg-muted rounded-full h-1.5 overflow-hidden mt-1"
                            >
                                <div className="bg-verde h-full rounded-full transition-all duration-500" style={{ width: `${progressPercent}%` }} />
                            </div>
                        </div>
                        {showProtein && (
                            <div className="flex flex-col gap-1 min-w-0">
                                <span className="flex items-center gap-1 text-sm text-muted-foreground">
                                    <span>{tx.plannedProtein}</span>
                                    <button
                                        type="button"
                                        aria-expanded={showProteinHelp}
                                        aria-label={tx.proteinHelp}
                                        onClick={() => setShowProteinHelp((v) => !v)}
                                        className="grid size-10 -my-1 place-items-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                                    >
                                        <Icon name="help" size={16} />
                                    </button>
                                </span>
                                <span className="flex items-baseline gap-1 text-vino">
                                    <span className="text-3xl font-bold tabular-nums leading-none">{avgProtein != null ? `~${avgProtein}` : '—'}</span>
                                    {avgProtein != null && <span className="text-sm">{tx.perDay}</span>}
                                </span>
                                {proteinGoal != null && <span className="text-sm text-muted-foreground tabular-nums">{tx.proteinGoal(proteinGoal)}</span>}
                                {showProteinHelp && <p className="text-xs text-muted-foreground leading-relaxed text-pretty pt-1">{tx.proteinHelp}</p>}
                            </div>
                        )}
                    </div>
                </div>

                <RealLifePlannerTools
                    isEs={isEs}
                    hideNumbers={hideNumbers}
                    today={todayISO}
                    weekStart={weekStart}
                    weekEnd={addDays(weekStart, 6)}
                    meals={meals}
                    pantry={pantry}
                    grocery={grocery}
                    settings={householdSettings}
                    prices={groceryPrices}
                    onSettingsChange={setHouseholdSettings}
                    onPricesChange={setGroceryPrices}
                    onMealsReload={refresh}
                    onPantryChange={setPantry}
                />

                {notice && (
                    <div className="p-3 pl-4 rounded-xl bg-card border border-border text-sm text-muted-foreground flex items-center gap-x-3">
                        <span className="flex-1 min-w-0">{notice}</span>
                        {noticeGo && noticeGo.text === notice && (
                            <button type="button" className="min-h-10 font-semibold text-primary cursor-pointer shrink-0" onClick={() => {
                                const back = weekStart;
                                setWeekStart(weekStartOf(parseISODate(noticeGo.week)));
                                setNotice(tx.backWeek);
                                setNoticeGo(noticeGo.label === tx.backWeek ? null : { text: tx.backWeek, week: back, label: tx.backWeek });
                            }}>
                                {noticeGo.label}
                            </button>
                        )}
                        <button
                            type="button"
                            aria-label={tx.close}
                            onClick={() => { setNotice(null); setNoticeGo(null); }}
                            className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
                        >
                            <Icon name="close" size={18} />
                        </button>
                    </div>
                )}

                {undo && (
                    <div
                        role="status"
                        className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[56] max-w-[calc(100vw-2rem)] pl-4 pr-2 py-2 rounded-2xl border border-sun/50 bg-card flex items-center gap-3 text-sm font-medium text-sun-ink"
                    >
                        <Icon name="delete" size={16} />
                        <span>{undo.length > 1 ? tx.mealsRemoved(undo.length) : tx.mealRemoved}</span>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={undoRemove}
                            className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-sun text-sun-on text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
                        >
                            <Icon name="history" size={16} />
                            {tx.undo}
                        </button>
                    </div>
                )}
                {error && (
                    <div role="alert" className="p-3 rounded-xl bg-destructive/10 border border-destructive/30 text-destructive text-sm flex items-center gap-2">
                        <Icon name="close" size={16} />
                        <span className="flex-1">{error}</span>
                        {lastGen.current && (
                            <button type="button" disabled={busy} onClick={() => lastGen.current?.()} className="min-h-10 px-3 rounded-lg text-sm font-semibold hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-50">
                                {tx.retry}
                            </button>
                        )}
                    </div>
                )}

                {/* WEEK AGENDA: one row per day on wide screens, one block per day on smaller ones */}
                <div className="relative rounded-card bg-card p-3 sm:p-4 lg:p-5">
                    <button
                        type="button"
                        onClick={() => setOpenDays(allOpen ? new Set() : new Set(days))}
                        className="xl:hidden inline-flex items-center gap-1.5 min-h-10 px-2 mb-1 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    >
                        <Icon name={allOpen ? 'expand_less' : 'expand_more'} size={18} />
                        {allOpen ? tx.collapseAll : tx.expandAll}
                    </button>
                    <div aria-busy={busy}>
                        <div className="flex flex-col gap-2.5 xl:gap-2">
                            <div className={`hidden xl:grid ${ROW_COLS} gap-2 px-3 pb-2`}>
                                <span />
                                {columns.map((c) => (
                                    <span key={c.key} className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-foreground/80">
                                        <Icon name={c.icon} size={16} className={c.tone} />
                                        {c.label}
                                    </span>
                                ))}
                            </div>

                            {days.map((date) => {
                                const w = workoutAt(date);
                                const isToday = date === todayISO;
                                const dayMeals = MEAL_SLOTS.map((s) => mealAt(date, s)).filter(Boolean);
                                const tone = phaseOn(date);
                                const toneName = tone ? PHASE_NAMES[tone.charAt(0).toUpperCase() + tone.slice(1)]?.[isEs ? 'es' : 'en'] : undefined;
                                const open = openDays.has(date);
                                const dayPlanned = dayMeals.length + (w && w.kind !== 'rest' ? 1 : 0);
                                const dayDone = dayMeals.filter((m) => m?.done).length + (w && w.kind !== 'rest' && w.done ? 1 : 0);
                                const protein = dayProtein(date);

                                return (
                                    <section
                                        key={date}
                                        aria-label={toneName ? `${dayNameShort(date)}, ${toneName}` : dayNameShort(date)}
                                        data-phase={tone ?? undefined}
                                        className={`group/day relative grid grid-cols-1 ${ROW_COLS} gap-2 items-stretch rounded-xl p-2.5 xl:px-3 xl:py-2 transition-opacity ${
                                            workingDate === date ? 'opacity-60' : ''
                                        } ${isToday ? 'ring-2 ring-rosa/70 bg-rosa-soft/40' : 'max-xl:ring-1 max-xl:ring-border'}`}
                                    >
                                        {/* DAY LABEL */}
                                        <div className="relative flex xl:flex-col items-center xl:items-start justify-between xl:justify-center gap-x-2 gap-y-1 min-w-0">
                                            <div className="flex flex-col min-w-0 pl-1">
                                                <span className="flex items-center gap-2">
                                                    <span className="text-base font-semibold text-foreground capitalize leading-tight">{dayNameShort(date)}</span>
                                                    {isToday && (
                                                        <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">{tx.today}</span>
                                                    )}
                                                </span>
                                                <span className="text-sm text-muted-foreground tabular-nums">
                                                    {dayDateNum(date)}
                                                    {dayPlanned > 0 && (
                                                        <>
                                                            {' · '}
                                                            <span title={tx.dayProgress(dayDone, dayPlanned)} aria-label={tx.dayProgress(dayDone, dayPlanned)}>
                                                                {dayDone}/{dayPlanned}
                                                            </span>
                                                        </>
                                                    )}
                                                </span>
                                                {showProtein && protein != null && (
                                                    <span className="text-sm font-semibold text-vino tabular-nums">~{protein} g {tx.proteinShort}</span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-0.5 xl:-ml-1.5">
                                                {dayMeals.length > 0 && (
                                                    <div className={`${open ? 'flex' : 'max-xl:hidden flex'} relative z-10 items-center gap-0.5 xl:[@media(hover:hover)]:opacity-0 xl:group-hover/day:opacity-100 xl:group-focus-within/day:opacity-100 transition-opacity`}>
                                                        <button type="button" disabled={busy} title={tx.copyDay} aria-label={tx.copyDay} onClick={() => copyDayNext(date)} className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer">
                                                            <Icon name="content_copy" size={16} />
                                                        </button>
                                                        <button type="button" disabled={busy} title={`${tx.clearDay} (${dayMeals.length})`} aria-label={`${tx.clearDay} (${dayMeals.length})`} onClick={() => clearDay(date)} className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer">
                                                            <Icon name="delete" size={16} />
                                                        </button>
                                                    </div>
                                                )}
                                                {(dayMeals.length > 0 || w) && (
                                                    <button
                                                        type="button"
                                                        title={tx.viewDay(dayNameShort(date))}
                                                        aria-label={tx.viewDay(dayNameShort(date))}
                                                        onClick={() => setDayView(date)}
                                                        className="relative z-10 grid size-10 place-items-center rounded-full text-muted-foreground hover:text-primary hover:bg-muted cursor-pointer"
                                                    >
                                                        <Icon name="open_in_full" size={16} />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    aria-expanded={open}
                                                    aria-label={open ? tx.hideDay(dayNameShort(date)) : tx.showDay(dayNameShort(date))}
                                                    onClick={() => toggleDay(date)}
                                                    className="xl:hidden grid size-10 -mr-1 place-items-center rounded-full text-muted-foreground cursor-pointer after:absolute after:inset-0 after:content-['']"
                                                >
                                                    <Icon name={open ? 'expand_less' : 'expand_more'} size={20} />
                                                </button>
                                            </div>
                                        </div>

                                        {!open && dayMeals.length > 0 && (
                                            <ul className="xl:hidden -mt-1 pl-1 flex flex-col gap-0.5 text-sm text-muted-foreground">
                                                {MEAL_SLOTS.map((slot) => {
                                                    const m = mealAt(date, slot);
                                                    return m ? (
                                                        <li key={slot} className="flex items-center gap-1.5 min-w-0">
                                                            <Icon name={m.done ? 'check_circle' : tx.slotIcons[slot]} size={14} className={`shrink-0 ${m.done ? 'text-verde' : 'opacity-70'}`} />
                                                            <span className="truncate">{m.title}</span>
                                                        </li>
                                                    ) : null;
                                                })}
                                            </ul>
                                        )}

                                        {/* WORKOUT */}
                                        <div className={`flex flex-col gap-1.5 min-w-0 ${open ? '' : 'max-xl:hidden'}`}>
                                            <span className="flex xl:sr-only items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                                <Icon name="fitness_center" size={14} className="text-lila-ink" />
                                                {tx.workout}
                                            </span>
                                            {w ? (
                                                <div className={cellClass(w.kind !== 'rest' && w.done)}>
                                                    {w.kind !== 'rest' ? (
                                                        <CheckDot done={w.done} label={tx.markDone(w.title)} onToggle={() => toggle('workout', w)} />
                                                    ) : (
                                                        <span className="w-1.5 shrink-0" />
                                                    )}
                                                    <WorkoutPicker
                                                        isEs={isEs}
                                                        videos={videos}
                                                        routines={routines}
                                                        entry={w}
                                                        phase={phase.toLowerCase() as VideoPhase}
                                                        disabled={busy}
                                                        onChange={(value) => changeWorkout(date, value)}
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={busy}
                                                        aria-label={tx.removeWorkout}
                                                        title={tx.removeWorkout}
                                                        onClick={() => changeWorkout(date, '')}
                                                        className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0 self-center"
                                                    >
                                                        <Icon name="close" size={15} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <WorkoutPicker
                                                    isEs={isEs}
                                                    videos={videos}
                                                    routines={routines}
                                                    entry={undefined}
                                                    phase={phase.toLowerCase() as VideoPhase}
                                                    disabled={busy}
                                                    onChange={(value) => changeWorkout(date, value)}
                                                />
                                            )}
                                        </div>

                                        {/* MEAL SLOTS */}
                                        {MEAL_SLOTS.map((slot) => {
                                            const m = mealAt(date, slot);
                                            const isEditing = editing?.date === date && editing.slot === slot;
                                            const image = m ? imageFor(m.title) : null;
                                            const grams = m ? mealProtein.get(m.id) : undefined;

                                            return (
                                                <div key={slot} className={`flex flex-col gap-1.5 min-w-0 ${open ? '' : 'max-xl:hidden'}`}>
                                                    <span className={`flex xl:sr-only items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground ${!m && !isEditing ? 'max-xl:hidden' : ''}`}>
                                                        <Icon name={tx.slotIcons[slot]} size={14} className="text-vino" />
                                                        {tx.slots[slot]}
                                                    </span>

                                                    {isEditing ? (
                                                        <div className="flex flex-col gap-1.5 p-2 rounded-lg bg-background border border-primary/50">
                                                            <input
                                                                className={inputClass}
                                                                autoFocus
                                                                placeholder={tx.mealTitle}
                                                                value={draft.title}
                                                                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter') submitMeal();
                                                                    else if (e.key === 'Escape') setEditing(null);
                                                                }}
                                                            />
                                                            <input
                                                                className={inputClass}
                                                                placeholder={tx.mealIngredients}
                                                                value={draft.ingredients}
                                                                onChange={(e) => setDraft({ ...draft, ingredients: e.target.value })}
                                                                onKeyDown={(e) => {
                                                                    if (e.key === 'Enter') submitMeal();
                                                                    else if (e.key === 'Escape') setEditing(null);
                                                                }}
                                                            />
                                                            <div className="flex items-center justify-end gap-1.5 pt-1">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setEditing(null)}
                                                                    className="min-h-10 px-3 text-sm font-medium text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
                                                                >
                                                                    {tx.cancel}
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={submitMeal}
                                                                    className="min-h-10 px-4 text-sm font-semibold bg-primary text-primary-foreground rounded-full hover:bg-primary-hover transition-colors cursor-pointer"
                                                                >
                                                                    {tx.save}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ) : m ? (
                                                        <>
                                                            <div className={cellClass(m.done)}>
                                                                <CheckDot done={m.done} label={tx.markDone(m.title)} onToggle={() => toggle('meal', m)} />
                                                                <button
                                                                    type="button"
                                                                    className="flex-1 min-w-0 min-h-10 flex items-center gap-2.5 cursor-pointer text-left"
                                                                    onClick={() => openMeal(m)}
                                                                    aria-label={recipeFor(m.title) ? tx.viewRecipe(m.title) : undefined}
                                                                    title={m.ingredients.length > 0 ? `${m.title}: ${m.ingredients.join(', ')}` : m.title}
                                                                >
                                                                    {image && !brokenImages.has(image) ? (
                                                                        // eslint-disable-next-line @next/next/no-img-element
                                                                        <img
                                                                            src={image}
                                                                            alt=""
                                                                            loading="lazy"
                                                                            className="size-10 xl:hidden 2xl:block rounded-full object-cover shrink-0 bg-card dark:brightness-90 dark:ring-1 dark:ring-white/10"
                                                                            onError={() => setBrokenImages((prev) => new Set(prev).add(image))}
                                                                        />
                                                                    ) : (
                                                                        <span className="size-10 xl:hidden 2xl:flex rounded-full shrink-0 bg-card flex items-center justify-center text-muted-foreground/70">
                                                                            <Icon name={tx.slotIcons[slot]} size={18} />
                                                                        </span>
                                                                    )}
                                                                    <span className="min-w-0 flex flex-col">
                                                                        <span className="text-sm font-semibold leading-tight line-clamp-2 break-words text-foreground group-hover:text-vino transition-colors">
                                                                            {m.title}
                                                                        </span>
                                                                        {showProtein && grams != null && (
                                                                            <span className="text-xs text-muted-foreground tabular-nums mt-0.5">~{grams} g {tx.proteinShort}</span>
                                                                        )}
                                                                    </span>
                                                                </button>
                                                                <div className="flex flex-col items-center justify-center shrink-0 xl:hidden xl:group-hover:flex xl:group-focus-within:flex">
                                                                    {canAddGlucoseFromMeal(m.done, mealCols) && (
                                                                        <button
                                                                            type="button"
                                                                            aria-label={tx.addGlucose}
                                                                            title={tx.addGlucose}
                                                                            className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                                                                            onClick={() => {
                                                                                setGlucoseFor(glucoseFor === m.id ? null : m.id);
                                                                                setGlucoseError(null);
                                                                                setGlucoseDraft({ value: '', interval: null });
                                                                            }}
                                                                        >
                                                                            <Icon name="glucose" size={16} />
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        aria-label={tx.deleteMeal}
                                                                        title={tx.deleteMeal}
                                                                        className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                                                                        onClick={() => removeMeal(m)}
                                                                    >
                                                                        <Icon name="close" size={16} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                            {glucoseFor === m.id && canAddGlucoseFromMeal(m.done, mealCols) && (
                                                                <div className="flex flex-col gap-1.5 p-1.5">
                                                                    <input
                                                                        inputMode="decimal"
                                                                        value={glucoseDraft.value}
                                                                        onChange={(e) => setGlucoseDraft((d) => ({ ...d, value: e.target.value }))}
                                                                        placeholder={tx.glucoseValue}
                                                                        aria-label={tx.glucoseValue}
                                                                        className={inputClass}
                                                                    />
                                                                    <select
                                                                        value={glucoseDraft.interval ?? ''}
                                                                        onChange={(e) => setGlucoseDraft((d) => ({ ...d, interval: e.target.value === '' ? null : (Number(e.target.value) as 1 | 2) }))}
                                                                        className={inputClass}
                                                                    >
                                                                        <option value="">—</option>
                                                                        <option value="1">{tx.oneHour}</option>
                                                                        <option value="2">{tx.twoHours}</option>
                                                                    </select>
                                                                    {glucoseError && <p className="text-xs text-destructive">{glucoseError}</p>}
                                                                    <div className="flex justify-end gap-1.5">
                                                                        <button type="button" onClick={() => setGlucoseFor(null)} className="min-h-10 px-3 text-sm text-muted-foreground cursor-pointer">
                                                                            {tx.cancel}
                                                                        </button>
                                                                        <button type="button" onClick={() => saveGlucose(m)} className="min-h-10 px-4 text-sm font-semibold bg-primary text-primary-foreground rounded-full hover:bg-primary-hover cursor-pointer">
                                                                            {tx.save}
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </>
                                                    ) : (
                                                        <button type="button" className={emptyCellClass} onClick={() => setPicking({ date, slot })}>
                                                            <Icon name="add" size={16} />
                                                            <span><span className="xl:hidden">{tx.slots[slot]} · </span>{tx.addMealPrompt}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </section>
                                );
                            })}
                        </div>
                    </div>
                </div>

                <MealPicker
                    isEs={isEs}
                    target={
                        picking
                            ? {
                                  slot: picking.slot,
                                  slotLabel: tx.slots[picking.slot],
                                  dayLabel: dayLabel(picking.date),
                                  currentTitle: mealAt(picking.date, picking.slot)?.title,
                                  currentIngredients: mealAt(picking.date, picking.slot)?.ingredients,
                              }
                            : null
                    }
                    recipes={library.filter((r) => r.language === lang)}
                    onPick={pickRecipe}
                    onCustom={() => {
                        if (picking) startEdit(picking.date, picking.slot);
                        setPicking(null);
                    }}
                    onRemove={
                        picking && mealAt(picking.date, picking.slot)
                            ? () => {
                                  const m = mealAt(picking.date, picking.slot);
                                  setPicking(null);
                                  if (m) removeMeal(m);
                              }
                            : undefined
                    }
                    copyDays={
                        picking && mealAt(picking.date, picking.slot)
                            ? days
                                  .filter((d) => d !== picking.date)
                                  .map((d) => ({
                                      date: d,
                                      label: parseISODate(d).toLocaleDateString(locale, { weekday: 'short', day: 'numeric' }),
                                      occupied: !!mealAt(d, picking.slot),
                                  }))
                            : undefined
                    }
                    onCopy={copyMealTo}
                    onClose={() => setPicking(null)}
                />

                {dayView && (() => {
                    const date = dayView;
                    const w = workoutAt(date);
                    const dMeals = MEAL_SLOTS.map((s) => mealAt(date, s)).filter((m): m is MealEntry => !!m);
                    const planned = dMeals.length + (w && w.kind !== 'rest' ? 1 : 0);
                    const done = dMeals.filter((m) => m.done).length + (w && w.kind !== 'rest' && w.done ? 1 : 0);
                    return (
                        <DayDetailDialog
                            isEs={isEs}
                            title={dayNameShort(date)}
                            subtitle={`${dayDateNum(date)}${planned > 0 ? ` · ${tx.dayProgress(done, planned)}` : ''}`}
                            isToday={date === todayISO}
                            workout={w}
                            workoutPicker={
                                <WorkoutPicker
                                    isEs={isEs}
                                    videos={videos}
                                    routines={routines}
                                    entry={w}
                                    phase={phase.toLowerCase() as VideoPhase}
                                    disabled={busy}
                                    onChange={(value) => changeWorkout(date, value)}
                                />
                            }
                            showProtein={showProtein}
                            totalProtein={dayProtein(date)}
                            busy={busy}
                            slots={MEAL_SLOTS.map((slot) => {
                                const m = mealAt(date, slot);
                                const image = m ? imageFor(m.title) : null;
                                return {
                                    slot,
                                    label: tx.slots[slot],
                                    icon: tx.slotIcons[slot],
                                    meal: m,
                                    image: image && !brokenImages.has(image) ? image : null,
                                    grams: m ? mealProtein.get(m.id) : undefined,
                                    hasRecipe: !!m && !!recipeFor(m.title),
                                };
                            })}
                            onViewRecipe={(m) => {
                                setDayView(null);
                                openMeal(m, date);
                            }}
                            onChange={(slot) => {
                                setDayView(null);
                                setPicking({ date, slot });
                            }}
                            onToggle={(m) => toggle('meal', m)}
                            onToggleWorkout={(wk) => toggle('workout', wk)}
                            onAdaptWorkout={(wk) => setAdaptWorkout(wk)}
                            onRateWorkout={(wk) => setFeelWorkout(wk)}
                            canGlucose={canAddGlucoseFromMeal(true, mealCols)}
                            onSaveGlucose={saveGlucoseReading}
                            onClose={() => setDayView(null)}
                        />
                    );
                })()}

                {adaptWorkout && (
                    <AdaptWorkoutModal
                        isEs={isEs}
                        workout={adaptWorkout}
                        onApply={async (next: AdaptiveTarget) => {
                            const saved = await saveWorkout({
                                date: adaptWorkout.date,
                                kind: next.kind,
                                videoId: next.videoId,
                                title: next.title,
                                durationMinutes: next.durationMinutes,
                            });
                            setWorkouts((prev) => [...prev.filter((x) => x.date !== saved.date), saved]);
                        }}
                        onMove={async (targetDate: string) => {
                            const { moved, current } = await moveWorkoutToDate(
                                adaptWorkout,
                                targetDate,
                                { title: isEs ? 'Día de descanso' : 'Rest day' },
                            );
                            setWorkouts((prev) => {
                                const filtered = prev.filter((x) => x.date !== adaptWorkout.date && x.date !== moved.date);
                                const nextList = [...filtered, moved];
                                if (current) nextList.push(current);
                                return nextList;
                            });
                        }}
                        onClose={() => setAdaptWorkout(null)}
                    />
                )}
                {feelWorkout && (
                    <PostWorkoutFeelModal
                        isEs={isEs}
                        workout={feelWorkout}
                        onClose={() => setFeelWorkout(null)}
                    />
                )}

                {recipeView && (
                    <RecipeDetailModal
                        recipe={recipeView.recipe}
                        suggestions={[]}
                        onClose={() => {
                            const back = recipeView.fromDay;
                            setRecipeView(null);
                            if (back) setDayView(back);
                        }}
                        actions={
                            <>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                        const m = recipeView.meal;
                                        setRecipeView(null);
                                        setPicking({ date: m.date, slot: m.slot });
                                    }}
                                    className={pillClass}
                                >
                                    <Icon name="swap_horiz" size={17} />
                                    {tx.changeDish}
                                </button>
                                {(() => {
                                    const live = meals.find((x) => x.id === recipeView.meal.id);
                                    if (!live) return null;
                                    return (
                                        <button
                                            type="button"
                                            role="checkbox"
                                            aria-checked={live.done}
                                            onClick={() => toggle('meal', live)}
                                            className={`${pillClass} ${live.done ? '!bg-verde !text-card' : ''}`}
                                        >
                                            <Icon name="check" size={17} weight="bold" />
                                            {live.done ? (isEs ? 'Hecho' : 'Done') : tx.markDone(tx.slots[live.slot].toLowerCase())}
                                        </button>
                                    );
                                })()}
                            </>
                        }
                    />
                )}

                {menusOpen && (
                    <MenuTemplatesDialog
                        isEs={isEs}
                        weekLabel={rangeLabel}
                        weekMealCount={meals.length}
                        defaultName={tx.menuDefaultName(rangeLabel)}
                        templates={templates}
                        loadError={templatesError}
                        busy={busy}
                        slotLabels={tx.slots}
                        slotIcons={tx.slotIcons}
                        dayNames={days.map((d) => noDots(parseISODate(d).toLocaleDateString(locale, { weekday: 'short' })))}
                        onSave={async (name) => {
                            const t = await saveMenuTemplate(name, weekStart, meals);
                            setTemplates((prev) => [t, ...(prev ?? [])]);
                        }}
                        onApply={applyMenu}
                        onDelete={async (t) => {
                            try {
                                await deleteMenuTemplate(t.id);
                                setTemplates((prev) => (prev ?? []).filter((x) => x.id !== t.id));
                            } catch (err) {
                                setTemplatesError(err instanceof Error && err.message ? err.message : tx.error);
                            }
                        }}
                        onClose={() => setMenusOpen(false)}
                    />
                )}

                {/* BOTTOM SECTION: SHOPPING LIST + PANTRY */}
                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] gap-4 items-start">
                    {/* SHOPPING LIST */}
                    <section aria-labelledby="grocery-title" className="rounded-card bg-card p-4 sm:p-6 flex flex-col gap-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h2 id="grocery-title" className="text-lg font-bold text-foreground leading-tight">{tx.grocery}</h2>
                                <p className="text-sm text-muted-foreground mt-0.5">{tx.grocerySubtitle}</p>
                            </div>
                            {grocery.length > 0 && (
                                <div className="flex items-center gap-2 max-sm:w-full">
                                    <button type="button" aria-pressed={hideBought} onClick={() => setHideBought((h) => !h)} className={`${pillClass} max-sm:flex-1`}>
                                        <Icon name={hideBought ? 'visibility' : 'visibility_off'} size={17} />
                                        {hideBought ? tx.showBought : tx.hideBought}
                                    </button>
                                    <button type="button" onClick={() => groceryDialog.current?.showModal()} className={`${pillClass} max-sm:flex-1`}>
                                        <Icon name="export" size={17} />
                                        {tx.exportList}
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-3 gap-2 sm:gap-3">
                            {[
                                { label: tx.toBuy, value: grocery.length - groceryCheckedCount, cls: 'bg-muted', ink: 'text-muted-foreground' },
                                { label: tx.bought, value: groceryCheckedCount, cls: 'bg-verde-soft-alt', ink: 'text-verde-ink' },
                                { label: tx.inPantry, value: inPantryCount, cls: 'bg-agua-soft', ink: 'text-agua-ink' },
                            ].map((t) => (
                                <div key={t.label} className={`rounded-2xl ${t.cls} px-3 py-3 sm:px-5 sm:py-4 flex flex-col gap-1 min-w-0`}>
                                    <span className={`text-xs sm:text-sm ${t.ink} leading-tight`}>{t.label}</span>
                                    <span className={`text-2xl sm:text-3xl font-bold tabular-nums leading-none ${t.cls === 'bg-muted' ? 'text-foreground' : t.ink}`}>{t.value}</span>
                                </div>
                            ))}
                        </div>

                        {loading ? (
                            <p className="text-sm text-muted-foreground py-4 text-center">{tx.loadingList}</p>
                        ) : grocery.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 text-center px-4">
                                <div className="size-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground mb-3">
                                    <Icon name="meal_ideas" size={24} />
                                </div>
                                <p className="text-sm text-muted-foreground max-w-sm text-wrap-pretty leading-relaxed">{tx.groceryEmpty}</p>
                            </div>
                        ) : visibleGroups.length === 0 ? (
                            <p className="text-sm text-verde-ink bg-verde-soft-alt rounded-2xl py-4 px-4 text-center font-medium">{tx.allBought}</p>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
                                {visibleGroups.map(({ department, items, list, shown, page, pages, pending }) => (
                                    <section key={department} aria-labelledby={`dept-${department}`} className="rounded-2xl bg-muted px-4 py-3 flex flex-col">
                                        <div className="flex items-center justify-between gap-2 pb-1">
                                            <h3 id={`dept-${department}`} className="flex items-center gap-2 text-sm font-semibold text-foreground">
                                                <Icon name={DEPT_STYLE[department].icon} size={17} className={DEPT_STYLE[department].tone} />
                                                {departmentLabels[department]}
                                            </h3>
                                            <span className="text-xs text-muted-foreground tabular-nums">
                                                {pending < items.length ? `${pending}/${items.length}` : tx.items(items.length)}
                                            </span>
                                        </div>
                                        <ul
                                            id={`dept-list-${department}`}
                                            aria-live="polite"
                                            className={`divide-y divide-border/70 ${pages > 1 ? 'min-h-[12.5rem]' : ''}`}
                                        >
                                            {shown.map((item) => {
                                                const isChecked = checked.has(item.key);
                                                return (
                                                    <li key={item.key}>
                                                        <label title={item.label} className="flex items-center gap-2.5 min-h-10 cursor-pointer">
                                                            <input type="checkbox" checked={isChecked} onChange={() => toggleGrocery(item.key)} className="peer sr-only" />
                                                            <span
                                                                aria-hidden="true"
                                                                className={`grid size-5 place-items-center rounded-md shrink-0 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${
                                                                    isChecked ? 'bg-verde text-card' : 'bg-card border-2 border-border-empty dark:border-muted-foreground/40'
                                                                }`}
                                                            >
                                                                {isChecked && <Icon name="check" size={13} weight="bold" />}
                                                            </span>
                                                            <span className={`flex-1 min-w-0 truncate text-sm ${isChecked ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{item.label}</span>
                                                            <span className="shrink-0 max-w-[45%] truncate text-xs text-muted-foreground tabular-nums">{formatGroceryQuantity(item, isEs)}</span>
                                                        </label>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                        {pages > 1 && (
                                            <nav
                                                aria-label={tx.pageNav(departmentLabels[department])}
                                                className="mt-2 pt-2 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 min-w-0"
                                            >
                                                <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                                                    {tx.pageRange(page * GROCERY_PAGE_SIZE + 1, Math.min((page + 1) * GROCERY_PAGE_SIZE, list.length), list.length)}
                                                </span>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        type="button"
                                                        disabled={page === 0}
                                                        aria-controls={`dept-list-${department}`}
                                                        aria-label={tx.prevPage}
                                                        title={tx.prevPage}
                                                        onClick={() => goToPage(department, page - 1)}
                                                        className="grid size-10 place-items-center rounded-full bg-card dark:bg-white/10 text-foreground hover:text-vino transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                                                    >
                                                        <Icon name="chevron_left" size={16} weight="bold" />
                                                    </button>
                                                    <span aria-label={tx.pageN(page + 1)} className="min-w-[3.5rem] px-1 text-center text-xs font-semibold tabular-nums text-foreground whitespace-nowrap">
                                                        {page + 1} / {pages}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        disabled={page === pages - 1}
                                                        aria-controls={`dept-list-${department}`}
                                                        aria-label={tx.nextPage}
                                                        title={tx.nextPage}
                                                        onClick={() => goToPage(department, page + 1)}
                                                        className="grid size-10 place-items-center rounded-full bg-card dark:bg-white/10 text-foreground hover:text-vino transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none"
                                                    >
                                                        <Icon name="chevron_right" size={16} weight="bold" />
                                                    </button>
                                                </div>
                                            </nav>
                                        )}
                                    </section>
                                ))}
                            </div>
                        )}

                        {grocery.length > 0 && (
                            <dialog
                                ref={groceryDialog}
                                aria-labelledby="grocery-dialog-title"
                                className="m-auto w-[calc(100%-2rem)] max-w-xl max-h-[85dvh] rounded-card border border-border bg-card text-foreground p-5 overscroll-contain backdrop:bg-black/60"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                    <h2 id="grocery-dialog-title" className="text-lg font-semibold">{tx.exportTitle}</h2>
                                    <form method="dialog">
                                        <button autoFocus className={pillClass}>{tx.close}</button>
                                    </form>
                                </div>
                                <div className="flex flex-wrap gap-2 mb-4">
                                    <button type="button" onClick={copyGroceryList} className={pillClass}>
                                        <Icon name="content_copy" size={16} />
                                        {copied ? tx.groceryCopied : tx.groceryCopy}
                                    </button>
                                    <a href={'https://wa.me/?text=' + encodeURIComponent(groceryText)} target="_blank" rel="noopener noreferrer" className={pillClass}>
                                        <Icon name="send" size={16} />
                                        {tx.share}
                                    </a>
                                </div>
                                {copyFailed && <p role="status" className="text-sm mb-4">{tx.copyFailed}</p>}
                                <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed bg-muted rounded-2xl p-4 max-h-[50dvh] overflow-auto">{groceryText}</pre>
                            </dialog>
                        )}
                    </section>

                    <div className="flex flex-col gap-4">
                        {/* PANTRY */}
                        <section aria-labelledby="pantry-title" className="rounded-card bg-card p-5 sm:p-6 flex flex-col gap-4">
                            <div className="flex items-center justify-between gap-2">
                                <h2 id="pantry-title" className="text-lg font-bold text-foreground">{tx.pantry}</h2>
                                <span className="text-xs font-semibold tabular-nums text-foreground bg-muted px-3 py-1.5 rounded-full">{tx.pantryCount(pantry.length)}</span>
                            </div>
                            <p className="text-sm text-muted-foreground leading-relaxed -mt-2 text-wrap-pretty">{tx.pantryHint}</p>

                            <form
                                className="flex gap-2"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    addPantry();
                                }}
                            >
                                <input
                                    className="flex-1 min-w-0 min-h-12 rounded-full bg-muted px-5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                                    placeholder={tx.pantryPlaceholder}
                                    aria-label={tx.pantry}
                                    value={pantryInput}
                                    onChange={(e) => setPantryInput(e.target.value)}
                                />
                                <button type="submit" className="min-h-12 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold shrink-0 hover:bg-primary-hover transition-colors cursor-pointer">
                                    {tx.pantryAdd}
                                </button>
                            </form>

                            {pantry.length > 0 && (
                                <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
                                    {pantry.map((p) => (
                                        <span key={p.id} className="inline-flex items-center gap-2 rounded-full bg-agua-soft pl-1 pr-1 min-h-10 text-sm font-medium text-foreground">
                                            <FoodThumb name={p.name} />
                                            <span>{p.name}</span>
                                                <button
                                                type="button"
                                                aria-label={tx.removeItem(p.name)}
                                                className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                                                onClick={() =>
                                                    removePantryItem(p.id)
                                                        .then(() => setPantry((prev) => prev.filter((x) => x.id !== p.id)))
                                                        .catch(fail)
                                                }
                                            >
                                                <Icon name="close" size={14} />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                            {pantry.length > 0 && (
                                <Link href="/nutrition?tab=pantry" className="self-start inline-flex items-center gap-1.5 min-h-10 text-sm font-semibold text-vino hover:underline">
                                    {tx.pantryRecipes}
                                    <Icon name="arrow_forward" size={15} />
                                </Link>
                            )}

                            {(() => {
                                const suggestions = QUICK_PANTRY_SUGGESTIONS[isEs ? 'es' : 'en'].filter((s) => !pantry.some((p) => p.name.toLowerCase() === s.toLowerCase()));
                                return suggestions.length > 0 ? (
                                    <div className="flex flex-col gap-2.5">
                                        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{tx.pantryQuickSuggestions}</span>
                                        <div className="flex flex-wrap gap-2">
                                            {suggestions.map((sug) => (
                                                <button
                                                    key={sug}
                                                    type="button"
                                                    onClick={() => addPantry(sug)}
                                                    className="inline-flex items-center gap-2 rounded-full bg-muted hover:bg-rosa-soft px-4 min-h-10 text-sm text-foreground transition-colors cursor-pointer"
                                                >
                                                    <Icon name="add" size={14} />
                                                    {sug}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : null;
                            })()}
                        </section>

                        {/* EMPTY SLOTS → AI */}
                        {!loading && emptyCount > 0 && (
                            <section aria-labelledby="gaps-title" className="rounded-card bg-rosa-soft text-foreground border border-rosa/25 p-5 sm:p-6 flex flex-col gap-3">
                                <h2 id="gaps-title" className="flex items-center gap-2 text-lg font-bold text-vino">
                                    <Icon name="auto_awesome" size={20} className="text-rosa" />
                                    {tx.gapsTitle}
                                </h2>
                                <p className="text-sm leading-relaxed text-foreground/85 text-wrap-pretty">{tx.gapsBody(emptyCount)}</p>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={completeWeek}
                                    className="mt-1 w-full min-h-12 rounded-full bg-primary text-primary-foreground text-sm sm:text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-60"
                                >
                                    {aiBusy ? tx.generating : tx.completeWeek}
                                </button>
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default WeeklyPlanner;
