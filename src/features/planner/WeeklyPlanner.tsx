'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { TitleSprig, WeekSprouts } from '@/components/ui/Botanical';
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
import { buildGroceryList, formatGroceryQuantity, groceryDepartment, groceryDepartments } from '@/lib/planner/grocery';
import { buildMealColumns, canAddGlucoseFromMeal } from '@/lib/pmos/mealGlucoseEntry';
import { insertMetric, mealColumnsAvailable } from '@/services/mealGlucoseService';
import { parseNum } from '@/features/health/pmos/shared';
import {
    addPantryItem,
    applyGeneratedPlan,
    clearWeek,
    deleteEntry,
    listPantry,
    loadWeek,
    removePantryItem,
    requestPlan,
    saveMeal,
    saveWorkout,
    setDone,
    setGroceryChecked,
    planMealsFromLibrary,
    type MealEntry,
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
        subtitle: 'Menús y entrenamientos sincronizados con la fisiología de tu ciclo menstrual.',
        phaseContext: 'Fase actual',
        fromRecipes: 'Planear con mis recetas',
        fromRecipesBusy: 'Armando plan…',
        fromRecipesNone: 'Ya hay comidas en todos los espacios de esta semana.',
        gapNotice: (n: number) => `${n} ${n === 1 ? 'espacio quedó' : 'espacios quedaron'} sin receta que encaje. La IA puede completarlos.`,
        completeWithAi: 'Completar con IA',
        aiLabel: 'Con IA:',
        savedRecipes: (n: number) => `${n} ${n === 1 ? 'receta nueva guardada' : 'recetas nuevas guardadas'} en tu biblioteca.`,
        generate: 'Todo con IA',
        generateMeals: 'Comidas con IA',
        generateWorkouts: 'Entrenos con IA',
        generating: 'Generando plan…',
        clear: 'Vaciar semana',
        today: 'Hoy',
        slots: { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Snack', dinner: 'Cena' } as Record<MealSlot, string>,
        slotIcons: { breakfast: 'meal_ideas', lunch: 'restaurant', snack: 'plant', dinner: 'nutrition' } as Record<MealSlot, string>,
        workout: 'Entrenamiento',
        none: 'Sin entreno',
        rest: 'Día de descanso',
        gym: 'Gimnasio / Fuerza',
        mealTitle: 'Nombre del plato',
        mealIngredients: 'Ingredientes (separados por coma)',
        save: 'Guardar',
        cancel: 'Cancelar',
        addMealPrompt: 'Agregar plato',
        grocery: 'Lista del súper',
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
        dayN: (n: number) => `Día ${n}`,
        pantryEmpty: 'Tu despensa está vacía. Agrega lo que tienes en cocina para que la IA lo use primero.',
        removeItem: (name: string) => `Quitar ${name}`,
        groceryMealsCount: (n: number) => `${n} ${n === 1 ? 'comida' : 'comidas'}`,
        pantry: 'Mi despensa',
        pantryHint: 'Ingredientes que ya tienes en casa. La IA los prioriza y se omiten de tu lista del súper.',
        pantryAdd: 'Agregar',
        pantryPlaceholder: 'Ej. avena, arroz integral, chía...',
        pantryQuickSuggestions: 'Sugerencias frecuentes:',
        progress: 'Cumplimiento semanal',
        completedText: 'completado',
        error: 'Algo salió mal. Intenta de nuevo.',
        confirmClear: '¿Vaciar todas las comidas y entrenos de esta semana?',
    },
    en: {
        title: 'Weekly plan',
        addGlucose: 'Add glucose',
        glucoseValue: 'Glucose (mg/dL)',
        oneHour: '1 h after',
        twoHours: '2 h after',
        glucoseSaveError: 'Could not save the glucose reading.',
        glucoseInvalid: 'Enter a valid glucose value.',
        subtitle: 'Meals and workouts synchronized with your menstrual cycle physiology.',
        phaseContext: 'Current phase',
        fromRecipes: 'Plan with my recipes',
        fromRecipesBusy: 'Building plan…',
        fromRecipesNone: 'Every meal slot this week already has a meal.',
        gapNotice: (n: number) => `${n} ${n === 1 ? 'slot has' : 'slots have'} no matching recipe. The AI can fill them.`,
        completeWithAi: 'Complete with AI',
        aiLabel: 'With AI:',
        savedRecipes: (n: number) => `${n} new ${n === 1 ? 'recipe' : 'recipes'} saved to your library.`,
        generate: 'Everything with AI',
        generateMeals: 'Meals with AI',
        generateWorkouts: 'Workouts with AI',
        generating: 'Generating plan…',
        clear: 'Clear week',
        today: 'Today',
        slots: { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' } as Record<MealSlot, string>,
        slotIcons: { breakfast: 'meal_ideas', lunch: 'restaurant', snack: 'plant', dinner: 'nutrition' } as Record<MealSlot, string>,
        workout: 'Workout',
        none: 'No workout',
        rest: 'Rest day',
        gym: 'Gym / Strength',
        mealTitle: 'Dish name',
        mealIngredients: 'Ingredients (comma separated)',
        save: 'Save',
        cancel: 'Cancel',
        addMealPrompt: 'Add dish',
        grocery: 'Grocery list',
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
        dayN: (n: number) => `Day ${n}`,
        pantryEmpty: 'Your pantry is empty. Add what you have at home so the AI uses it first.',
        removeItem: (name: string) => `Remove ${name}`,
        groceryMealsCount: (n: number) => `${n} ${n === 1 ? 'meal' : 'meals'}`,
        pantry: 'My pantry',
        pantryHint: 'Ingredients already in your kitchen. AI prioritizes them and leaves them off your shopping list.',
        pantryAdd: 'Add',
        pantryPlaceholder: 'e.g. oats, brown rice, chia seeds...',
        pantryQuickSuggestions: 'Common suggestions:',
        progress: 'Weekly progress',
        completedText: 'completed',
        error: 'Something went wrong. Try again.',
        confirmClear: 'Clear all meals and workouts of this week?',
    },
};

const PHASE_NAMES: Record<string, { es: string; en: string }> = {
    Menstrual: { es: 'Fase Menstrual', en: 'Menstrual Phase' },
    Follicular: { es: 'Fase Folicular', en: 'Follicular Phase' },
    Ovulation: { es: 'Fase Ovulatoria', en: 'Ovulatory Phase' },
    Luteal: { es: 'Fase Lútea', en: 'Luteal Phase' },
};

const QUICK_PANTRY_SUGGESTIONS = ['Avena', 'Huevos', 'Arroz integral', 'Espinacas', 'Semillas de chía', 'Aceite de oliva'];

// Day label | workout | 4 meal slots. Only applies from lg up; below that each day stacks.
const ROW_COLS = 'lg:grid-cols-[7rem_8rem_repeat(4,minmax(12rem,1fr))]';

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
            className="size-8 rounded-full object-cover shrink-0 bg-muted ring-1 ring-border/60 shadow-2xs"
        />
    ) : (
        <span className="size-8 rounded-full shrink-0 bg-leaf-soft text-leaf flex items-center justify-center ring-1 ring-border/40 shadow-2xs">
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
    const phaseLabel = phase ? (PHASE_NAMES[phase]?.[isEs ? 'es' : 'en'] ?? phase) : (isEs ? 'Fase sin determinar' : 'Phase undetermined');

    const [weekStart, setWeekStart] = useState(() => weekStartOf());
    const [meals, setMeals] = useState<MealEntry[]>([]);
    const [workouts, setWorkouts] = useState<WorkoutEntry[]>([]);
    const [checked, setChecked] = useState<Set<string>>(new Set());
    const [pantry, setPantry] = useState<PantryItem[]>([]);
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
    const scrollRef = useRef<HTMLDivElement>(null);
    const [moreRight, setMoreRight] = useState(false);
    const updateMore = useCallback(() => {
        const el = scrollRef.current;
        setMoreRight(!!el && el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
    }, []);
    useEffect(() => {
        updateMore();
        const el = scrollRef.current;
        const ro = typeof ResizeObserver !== 'undefined' && el ? new ResizeObserver(updateMore) : null;
        if (el && ro) {
            ro.observe(el);
            if (el.firstElementChild) ro.observe(el.firstElementChild);
        }
        window.addEventListener('resize', updateMore);
        return () => {
            ro?.disconnect();
            window.removeEventListener('resize', updateMore);
        };
    }, [updateMore, weekStart]);
    const [gaps, setGaps] = useState<{ day: number; slot: MealSlot }[]>([]);
    const foodPrefs = useFoodPreferences();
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
    }, [refresh]);

    useEffect(() => {
        listPantry().then(setPantry).catch(fail);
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
    const saveGlucose = async (m: MealEntry) => {
        const value = parseNum(glucoseDraft.value);
        if (value == null || value <= 0) { setGlucoseError(tx.glucoseInvalid); return; }
        const built = buildMealColumns({
            context: 'post_meal',
            selection: { kind: 'planner', slot: m.slot, title: m.title },
            interval: glucoseDraft.interval,
        });
        if (!built.ok) { setGlucoseError(tx.glucoseSaveError); return; }
        const res = await insertMetric({
            date: m.date,
            glucose_mg_dl: value,
            glucose_context: 'post_meal',
            ...built.columns,
        });
        if (!res.ok) { setGlucoseError(tx.glucoseSaveError); return; }
        if (res.mealColumnsMissing) setMealCols(false);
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

    const grocery = useMemo(
        () => buildGroceryList(meals.map((m) => m.ingredients), pantry.map((p) => p.name)),
        [meals, pantry],
    );

    const groceryCheckedCount = useMemo(
        () => grocery.filter((g) => checked.has(g.key)).length,
        [grocery, checked],
    );

    const departmentLabels = isEs
        ? { produce: 'Frutas y verduras', protein: 'Proteínas', dairy: 'Lácteos', pantry: 'Despensa', other: 'Otros' }
        : { produce: 'Produce', protein: 'Protein', dairy: 'Dairy', pantry: 'Pantry', other: 'Other' };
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
    const generate = (includeMeals: boolean, includeWorkouts: boolean, onlySlots?: { day: number; slot: MealSlot }[]) => {
        lastGen.current = () => generate(includeMeals, includeWorkouts, onlySlots);
        setAiBusy(true);
        return run(async () => {
            setNotice(null);
            setGaps([]);
            const plan = await requestPlan({
                language: lang,
                phase,
                pantry: pantry.map((p) => p.name),
                avoid: entriesToNames(foodPrefs.prefs.avoid, lang),
                includeMeals,
                includeWorkouts,
                onlySlots,
            });
            await applyGeneratedPlan(weekStart, plan, { video: new Map(videos.map((v) => [v.id, v.title])) });
            if (plan.savedRecipes) setNotice(tx.savedRecipes(plan.savedRecipes));
            lastGen.current = null;
        }).finally(() => setAiBusy(false));
    };
    const planFromRecipes = () =>
        run(async () => {
            setNotice(null);
            const taken = new Set(meals.map((m) => `${days.indexOf(m.date)}-${m.slot}`));
            const result = await planMealsFromLibrary(weekStart, {
                language: lang,
                pantry: pantry.map((p) => p.name),
                avoid: foodPrefs.prefs.avoid,
                likes: foodPrefs.prefs.likes,
                taken,
            });
            setGaps(result.missing);
            if (result.filled === 0 && result.missing.length === 0) setNotice(tx.fromRecipesNone);
        });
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

    const dayLabel = (iso: string) =>
        parseISODate(iso).toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'short', day: 'numeric', month: 'short' });
    const dayNameShort = (iso: string) =>
        parseISODate(iso).toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'long' });
    const dayDateNum = (iso: string) =>
        parseISODate(iso).toLocaleDateString(isEs ? 'es' : 'en', { day: 'numeric', month: 'short' });

    const rangeLabel = `${dayLabel(days[0])} – ${dayLabel(days[6])}`;

    return (
        <div className="flex-1 overflow-y-auto h-full scrollbar-hide">
            <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 sm:gap-8 pb-36 md:pb-28">
                {/* HERO HEADER */}
                <header className="relative overflow-hidden rounded-2xl garden-wash border border-border/80 shadow-sm px-4 py-3 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-5">
                    <div className="relative flex flex-col gap-1">
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground text-wrap-balance">
                                <TitleSprig />{tx.title}
                            </h1>
                            <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-semibold shrink-0">
                                <Icon name="sparkles" size={13} weight="bold" />
                                <span>{cycleInfo?.paused ? (isEs ? 'Modo embarazo' : 'Pregnancy mode') : phaseLabel}</span>
                                {cycleInfo?.cycleDay && !cycleInfo.paused && <span className="opacity-75">• {tx.dayN(cycleInfo.cycleDay)}</span>}
                            </div>
                        </div>
                        <p className="text-muted-foreground text-sm leading-snug text-wrap-pretty max-w-2xl">
                            {tx.subtitle}
                        </p>
                    </div>

                    {/* One sprout per day; they bloom as the planned items get done. */}
                    <div className="relative flex items-center gap-4 md:shrink-0 max-md:w-full">
                    <WeekSprouts
                        bloomed={planned > 0 ? Math.round((completed / planned) * 7) : 0}
                        className="hidden sm:block h-12"
                    />
                    {/* WEEKLY PROGRESS METRIC */}
                    {planned > 0 && (
                        <div className="flex items-center gap-3 bg-card/80 backdrop-blur-sm border border-border/70 rounded-xl px-3 py-2 shadow-xs md:shrink-0 max-md:w-full">
                            <div className="flex items-center justify-center size-8 rounded-lg bg-primary/10 text-primary shrink-0">
                                <Icon name="task_alt" size={16} weight="bold" />
                            </div>
                            <div className="flex flex-col gap-1 max-md:flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-3 text-xs">
                                    <span className="font-semibold text-muted-foreground">{tx.progress}</span>
                                    <span className="font-bold text-foreground tabular-nums">
                                        {completed} / {planned} <span className="text-xs font-normal text-muted-foreground">({progressPercent}%)</span>
                                    </span>
                                </div>
                                <div className="w-full md:w-44 bg-muted rounded-full h-1.5 overflow-hidden">
                                    <div
                                        className="bg-garden h-full rounded-full transition-all duration-500"
                                        style={{ width: `${progressPercent}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    )}
                    </div>
                </header>

                {/* CONTROLS & ACTION TOOLBAR */}
                <div className="relative z-20 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3.5 bg-card/60 backdrop-blur-sm border border-border/70 rounded-2xl p-3 sm:p-4 shadow-xs">
                    {/* Date Navigation */}
                    <div className="flex items-center gap-2">
                        <div className="flex flex-1 lg:flex-none min-w-0 items-center bg-background rounded-xl border border-border/80 shadow-xs p-0.5">
                            <button
                                type="button"
                                onClick={() => setWeekStart(addDays(weekStart, -7))}
                                className="grid size-10 place-items-center hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer"
                                aria-label={tx.prevWeek}
                                title={tx.prevWeek}
                            >
                                <Icon name="chevron_left" size={18} weight="bold" />
                            </button>
                            <div className="flex items-center gap-1.5 px-1 sm:px-3 py-1 text-sm font-semibold text-foreground flex-1 sm:min-w-[13rem] min-w-0 whitespace-nowrap justify-center capitalize select-none">
                                <Icon name="calendar" size={15} className="text-primary/80 max-sm:hidden" />
                                <span>{rangeLabel}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setWeekStart(addDays(weekStart, 7))}
                                className="grid size-10 place-items-center hover:bg-muted text-muted-foreground hover:text-foreground rounded-lg transition-colors cursor-pointer shrink-0"
                                aria-label={tx.nextWeek}
                                title={tx.nextWeek}
                            >
                                <Icon name="chevron_right" size={18} weight="bold" />
                            </button>
                        </div>

                        <Button
                            variant={isCurrentWeek ? 'secondary' : 'primary'}
                            size="sm"
                            onClick={() => setWeekStart(currentWeekStart)}
                            className="text-xs shrink-0"
                        >
                            {tx.today}
                        </Button>
                    </div>

                    {/* AI Actions & Clear */}
                    <div className="flex items-center gap-2 flex-wrap lg:justify-end">
                        <Button
                            size="sm"
                            icon="menu_book"
                            disabled={busy}
                            onClick={planFromRecipes}
                            className="shadow-sm max-sm:flex-1 max-sm:min-w-[12rem]"
                        >
                            {busy ? tx.fromRecipesBusy : tx.fromRecipes}
                        </Button>
                        <div className="relative max-sm:flex-1" onKeyDown={(e) => e.key === 'Escape' && setAiMenuOpen(false)}>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="max-sm:w-full"
                                icon={aiBusy ? 'auto_awesome' : 'more_horiz'}
                                disabled={busy}
                                aria-haspopup="menu"
                                aria-expanded={aiMenuOpen}
                                onClick={() => setAiMenuOpen((o) => !o)}
                            >
                                {aiBusy ? tx.generating : tx.aiMenu}
                            </Button>
                            {aiBusy && <span role="status" className="sr-only">{tx.generating}</span>}
                            {aiMenuOpen && (
                                <>
                                    <div className="fixed inset-0 z-30" aria-hidden="true" onClick={() => setAiMenuOpen(false)} />
                                    <div role="menu" className="absolute right-0 top-full mt-1.5 z-40 min-w-56 rounded-2xl border border-border bg-card p-1.5 shadow-[var(--shadow-med)] flex flex-col">
                                        <button type="button" role="menuitem" className="min-h-10 px-3 rounded-xl text-sm text-left flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer" onClick={() => { setAiMenuOpen(false); repeatLastWeek(); }}>{tx.repeatLastWeek}</button>
                                        <div className="my-1 border-t border-border/60" role="separator" />
                                        <button type="button" role="menuitem" className="min-h-10 px-3 rounded-xl text-sm text-left flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer" onClick={() => { setAiMenuOpen(false); generate(true, true); }}>{tx.generate}</button>
                                        <button type="button" role="menuitem" className="min-h-10 px-3 rounded-xl text-sm text-left flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer" onClick={() => { setAiMenuOpen(false); generate(true, false); }}>{tx.generateMeals}</button>
                                        <button type="button" role="menuitem" className="min-h-10 px-3 rounded-xl text-sm text-left flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer" onClick={() => { setAiMenuOpen(false); generate(false, true); }}>{tx.generateWorkouts}</button>
                                        <div className="my-1 border-t border-border/60" role="separator" />
                                        <button
                                            type="button"
                                            role="menuitem"
                                            disabled={planned === 0}
                                            className="min-h-10 px-3 rounded-xl text-sm text-left flex items-center gap-2 hover:bg-muted transition-colors cursor-pointer text-muted-foreground hover:text-destructive disabled:opacity-50 disabled:pointer-events-none"
                                            onClick={() => { setAiMenuOpen(false); if (window.confirm(tx.confirmClear)) run(() => clearWeek(weekStart)); }}
                                        >
                                            <Icon name="delete" size={16} />
                                            {tx.clear}
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {gaps.length > 0 && (
                    <div className="p-3 rounded-xl bg-primary/10 border border-primary/30 text-sm flex items-center justify-between gap-3 flex-wrap">
                        <span>{tx.gapNotice(gaps.length)}</span>
                        <Button size="sm" icon="auto_awesome" disabled={busy} onClick={() => generate(true, false, gaps)} className="text-xs">
                            {tx.completeWithAi}
                        </Button>
                    </div>
                )}
                {notice && (
                    <div className="p-3 rounded-xl bg-muted/50 border border-border text-sm text-muted-foreground flex flex-wrap items-center gap-x-3">
                        {notice}
                        {noticeGo && noticeGo.text === notice && (
                            <button type="button" className="min-h-10 font-semibold text-primary cursor-pointer" onClick={() => {
                                const back = weekStart;
                                setWeekStart(weekStartOf(parseISODate(noticeGo.week)));
                                setNotice(tx.backWeek);
                                setNoticeGo(noticeGo.label === tx.backWeek ? null : { text: tx.backWeek, week: back, label: tx.backWeek });
                            }}>
                                {noticeGo.label}
                            </button>
                        )}
                    </div>
                )}

                {undo && (
                    <div
                        role="status"
                        className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[56] max-w-[calc(100vw-2rem)] pl-4 pr-2 py-2 rounded-2xl border border-sun/50 bg-card shadow-[var(--shadow-med)] flex items-center gap-3 text-sm font-medium text-sun-ink"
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

                {/* WEEK AGENDA: one row per day on wide screens, one block per day on small ones */}
                <div className="relative">
                <div ref={scrollRef} onScroll={updateMore} aria-busy={busy} className={`flex flex-col gap-3 lg:overflow-x-auto lg:pb-3 `}>
                    <button
                        type="button"
                        onClick={() => setOpenDays(allOpen ? new Set() : new Set(days))}
                        className="lg:hidden self-start -ml-3 inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                    >
                        <Icon name={allOpen ? 'expand_less' : 'expand_more'} size={18} />
                        {allOpen ? tx.collapseAll : tx.expandAll}
                    </button>
                    <div className="flex flex-col gap-3 lg:min-w-[68rem]">
                    <div className={`hidden lg:grid ${ROW_COLS} gap-3 px-4 text-xs font-semibold text-muted-foreground`}>
                        <span />
                        <span>{tx.workout}</span>
                        {MEAL_SLOTS.map((slot) => (
                            <span key={slot} className="flex items-center gap-1.5">
                                <Icon name={tx.slotIcons[slot]} size={13} className="opacity-70" />
                                {tx.slots[slot]}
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

                        return (
                            <section
                                key={date}
                                aria-label={toneName ? `${dayNameShort(date)}, ${toneName}` : dayNameShort(date)}
                                data-phase={tone ?? undefined}
                                className={`group/day relative transition-opacity ${workingDate === date ? 'opacity-60' : ''} overflow-clip rounded-2xl border bg-card p-3.5 sm:p-4 grid grid-cols-1 ${ROW_COLS} gap-x-3 gap-y-3 items-start shadow-xs ${
                                    isToday ? 'ring-2 ring-primary/60 border-primary/40' : 'border-border/80'
                                }`}
                            >
                                {/* DAY LABEL */}
                                <div className="relative lg:col-span-1 flex max-lg:flex-wrap lg:flex-col items-center lg:items-start justify-between lg:justify-start gap-x-2 gap-y-1 lg:pt-2 lg:sticky lg:left-2 lg:z-10 lg:bg-card lg:pr-2">
                                    <div className="flex lg:flex-col items-baseline lg:items-start gap-2 lg:gap-0 whitespace-nowrap">
                                        <span className="text-base font-semibold text-foreground capitalize leading-tight">
                                            {dayNameShort(date)}
                                        </span>
                                        <span className="text-sm text-muted-foreground capitalize">{dayDateNum(date)}</span>
                                    </div>
                                    <div className="flex max-lg:flex-nowrap flex-wrap items-center gap-1.5 lg:mt-1.5">
                                        {isToday && (
                                            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-primary text-primary-foreground">
                                                {tx.today}
                                            </span>
                                        )}
                                        {dayPlanned > 0 && (
                                            <span title={tx.dayProgress(dayDone, dayPlanned)} aria-label={tx.dayProgress(dayDone, dayPlanned)} className="text-xs font-semibold tabular-nums text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
                                                {dayDone}/{dayPlanned}
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            aria-expanded={open}
                                            aria-label={open ? tx.hideDay(dayNameShort(date)) : tx.showDay(dayNameShort(date))}
                                            onClick={() => toggleDay(date)}
                                            className="lg:hidden grid size-10 -mr-2 place-items-center rounded-full text-muted-foreground cursor-pointer after:absolute after:inset-0 after:content-['']"
                                        >
                                            <Icon name={open ? 'expand_less' : 'expand_more'} size={20} />
                                        </button>
                                    </div>
                                    {dayMeals.length > 0 && (
                                        <div className={`${open ? "flex" : "max-lg:hidden flex"} items-center gap-0.5 -ml-2.5 max-lg:w-full max-lg:ml-0 max-lg:gap-2 lg:[@media(hover:hover)]:opacity-0 lg:group-hover/day:opacity-100 lg:group-focus-within/day:opacity-100 transition-opacity`}>
                                            {<button type="button" disabled={busy} title={tx.copyDay} aria-label={tx.copyDay} onClick={() => copyDayNext(date)} className="grid max-lg:grid-flow-col max-lg:gap-2 max-lg:px-3 max-lg:rounded-xl max-lg:border max-lg:border-border size-10 max-lg:w-auto place-items-center rounded-full text-muted-foreground hover:text-primary cursor-pointer">
                                                <Icon name="content_copy" size={16} />
                                                <span className="lg:hidden text-sm font-medium">{tx.copyDay}</span>
                                            </button>}
                                            <button type="button" disabled={busy} title={`${tx.clearDay} (${dayMeals.length})`} aria-label={`${tx.clearDay} (${dayMeals.length})`} onClick={() => clearDay(date)} className="lg:ml-1 grid max-lg:grid-flow-col max-lg:gap-2 max-lg:px-3 max-lg:rounded-xl max-lg:border max-lg:border-border size-10 max-lg:w-auto place-items-center rounded-full text-muted-foreground hover:text-destructive cursor-pointer">
                                                <Icon name="delete" size={16} />
                                                <span className="lg:hidden text-sm font-medium">{tx.clearDay}</span>
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {!open && dayMeals.length > 0 && (
                                    <ul className="lg:hidden -mt-1 flex flex-col gap-0.5 text-sm text-muted-foreground">
                                        {MEAL_SLOTS.map((slot) => {
                                            const m = mealAt(date, slot);
                                            return m ? (
                                                <li key={slot} className="flex items-center gap-1.5 min-w-0">
                                                    <Icon name={tx.slotIcons[slot]} size={13} className="opacity-70 shrink-0" />
                                                    <span className={`truncate ${m.done ? "line-through" : ""}`}>{m.title}</span>
                                                </li>
                                            ) : null;
                                        })}
                                    </ul>
                                )}

                                {/* WORKOUT */}
                                <div className={`flex flex-col gap-1.5 min-w-0 ${open ? '' : 'max-lg:hidden'}`}>
                                    <span className="flex lg:sr-only items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                                        <Icon name="fitness_center" size={13} className="text-primary" />
                                        {tx.workout}
                                        {w && w.durationMinutes ? <span className="font-normal tabular-nums">· {w.durationMinutes}′</span> : null}
                                    </span>
                                    <div className="flex items-center gap-2 min-h-10">
                                        {w && w.kind !== 'rest' && (
                                            <label className="grid size-10 -mx-2.5 place-items-center cursor-pointer shrink-0">
                                                <input
                                                    type="checkbox"
                                                    checked={w.done}
                                                    onChange={() => toggle('workout', w)}
                                                    aria-label={tx.workout}
                                                    className="size-5 rounded border-border text-primary focus:ring-primary/40 cursor-pointer accent-primary"
                                                />
                                            </label>
                                        )}
                                        <WorkoutPicker
                                            videos={videos}
                                            routines={routines}
                                            entry={w}
                                            phase={phase.toLowerCase() as VideoPhase}
                                            disabled={busy}
                                            onChange={(value) => changeWorkout(date, value)}
                                        />
                                    </div>
                                </div>

                                {/* MEAL SLOTS */}
                                {MEAL_SLOTS.map((slot) => {
                                    const m = mealAt(date, slot);
                                    const isEditing = editing?.date === date && editing.slot === slot;
                                    const image = m ? imageFor(m.title) : null;

                                    return (
                                        <div key={slot} className={`flex flex-col gap-1.5 min-w-0 ${open ? '' : 'max-lg:hidden'}`}>
                                            <span className={`flex lg:sr-only items-center gap-1.5 text-xs font-semibold text-muted-foreground ${!m && !isEditing ? 'max-lg:hidden' : ''}`}>
                                                <Icon name={tx.slotIcons[slot]} size={13} className="opacity-70" />
                                                {tx.slots[slot]}
                                            </span>

                                            {isEditing ? (
                                                <div className="flex flex-col gap-1.5 p-2 rounded-xl bg-background border border-primary/50 shadow-xs">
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
                                                            className="min-h-10 px-4 text-sm font-semibold bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                                                        >
                                                            {tx.save}
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : m ? (
                                                <>
                                                    <div className="group relative flex items-center gap-2 p-1.5 rounded-xl bg-muted/30 hover:bg-muted/50 transition-colors min-h-[4.5rem]">
                                                        <label className="grid size-10 -mx-2.5 place-items-center cursor-pointer shrink-0">
                                                            <input
                                                                type="checkbox"
                                                                checked={m.done}
                                                                onChange={() => toggle('meal', m)}
                                                                aria-label={m.title}
                                                                className="size-5 rounded border-border text-primary focus:ring-primary/40 cursor-pointer accent-primary"
                                                            />
                                                        </label>
                                                        <button
                                                            type="button"
                                                            className="relative flex-1 min-w-0 min-h-10 flex items-center gap-2 cursor-pointer text-left"
                                                            onClick={() => setPicking({ date, slot })}
                                                            title={m.ingredients.length > 0 ? `${m.title}: ${m.ingredients.join(', ')}` : m.title}
                                                        >
                                                            {image && !brokenImages.has(image) ? (
                                                                // eslint-disable-next-line @next/next/no-img-element
                                                                <>
                                                                <span aria-hidden="true" className="absolute -left-1 -top-1 z-10 hidden lg:grid size-5 place-items-center rounded-full bg-card shadow-xs text-muted-foreground">
                                                                    <Icon name={tx.slotIcons[slot]} size={11} />
                                                                </span>
                                                                <img
                                                                    src={image}
                                                                    alt=""
                                                                    loading="lazy"
                                                                    className={`size-10 rounded-xl object-cover shrink-0 bg-muted`}
                                                                    onError={() => setBrokenImages((prev) => new Set(prev).add(image))}
                                                                />
                                                                </>
                                                            ) : (
                                                                <span className="size-10 rounded-xl shrink-0 bg-muted flex items-center justify-center text-muted-foreground/70">
                                                                    <Icon name={tx.slotIcons[slot]} size={22} />
                                                                </span>
                                                            )}
                                                            <span
                                                                className={`block text-sm font-medium leading-snug line-clamp-3 break-words transition-colors group-hover:text-primary ${
                                                                    m.done ? 'line-through text-muted-foreground' : 'text-foreground'
                                                                }`}
                                                            >
                                                                {m.title}
                                                            </span>
                                                        </button>
                                                        {canAddGlucoseFromMeal(m.done, mealCols) && (
                                                            <button
                                                                type="button"
                                                                aria-label={tx.addGlucose}
                                                                title={tx.addGlucose}
                                                                className="grid size-10 -mx-2 place-items-center text-muted-foreground hover:text-primary transition-colors cursor-pointer shrink-0 lg:absolute lg:top-1 lg:m-0 lg:rounded-full lg:bg-card/90 lg:shadow-xs lg:[@media(hover:hover)]:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 lg:right-11"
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
                                                            className="grid size-10 -mx-2 place-items-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0 lg:absolute lg:top-1 lg:m-0 lg:rounded-full lg:bg-card/90 lg:shadow-xs lg:[@media(hover:hover)]:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100 lg:right-1"
                                                            onClick={() => removeMeal(m)}
                                                        >
                                                            <Icon name="close" size={16} />
                                                        </button>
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
                                                                <button type="button" onClick={() => saveGlucose(m)} className="min-h-10 px-4 text-sm font-semibold bg-primary text-primary-foreground rounded-lg hover:opacity-90 cursor-pointer">
                                                                    {tx.save}
                                                                </button>
                                                            </div>
                                                        </div>
                                                    )}
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="w-full min-h-14 px-2 rounded-xl border border-dashed border-border/50 hover:border-primary/50 hover:bg-primary/5 text-muted-foreground hover:text-primary text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer group"
                                                    onClick={() => setPicking({ date, slot })}
                                                >
                                                    <Icon name={tx.slotIcons[slot]} size={14} className="opacity-70" />
                                                    <span><span className="lg:hidden">{tx.slots[slot]} · </span>{tx.addMealPrompt}</span>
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
                {moreRight && <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden lg:block w-6 bg-gradient-to-l from-background to-transparent" />}
                </div>

                <MealPicker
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
                                      label: parseISODate(d).toLocaleDateString(isEs ? 'es' : 'en', { weekday: 'short', day: 'numeric' }),
                                      occupied: !!mealAt(d, picking.slot),
                                  }))
                            : undefined
                    }
                    onCopy={copyMealTo}
                    onClose={() => setPicking(null)}
                />

                {/* BOTTOM SECTION: GROCERY & PANTRY */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-2">
                    {/* GROCERY LIST CARD */}
                    <Card hoverable={false} className="p-5 flex flex-col gap-4 border border-border/70 shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 pb-3 border-b border-border/60">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="flex items-center justify-center size-8 rounded-xl bg-primary/10 text-primary shrink-0">
                                    <Icon name="task_alt" size={17} weight="bold" />
                                </div>
                                <div>
                                    <h2 className="text-base font-bold text-foreground leading-tight whitespace-nowrap">{tx.grocery}</h2>
                                    {grocery.length > 0 && (
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                            {groceryCheckedCount === grocery.length
                                                ? tx.groceryDone
                                                : tx.groceryPending(grocery.length - groceryCheckedCount)}
                                        </p>
                                    )}
                                </div>
                            </div>
                            <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
                                {grocery.length > 0 && (
                                    <button type="button" onClick={() => groceryDialog.current?.showModal()}
                                        className="min-h-11 px-4 rounded-xl border border-border font-medium text-sm">
                                        {isEs ? 'Abrir lista' : 'Open list'}
                                    </button>
                                )}
                            </div>
                        </div>

                        {grocery.length > 0 && (
                            <div className="w-full bg-muted/60 h-1.5 rounded-full overflow-hidden -mt-1">
                                <div
                                    className="bg-primary h-full transition-all duration-300 rounded-full"
                                    style={{ width: `${(groceryCheckedCount / grocery.length) * 100}%` }}
                                />
                            </div>
                        )}

                        {loading ? (
                            <p className="text-sm text-muted-foreground py-4 text-center">{tx.loadingList}</p>
                        ) : grocery.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 text-center px-4">
                                <div className="size-12 rounded-2xl bg-muted/60 flex items-center justify-center text-muted-foreground mb-3">
                                    <Icon name="meal_ideas" size={24} />
                                </div>
                                <p className="text-sm text-muted-foreground max-w-sm text-wrap-pretty leading-relaxed">
                                    {tx.groceryEmpty}
                                </p>
                            </div>
                        ) : (
                            <dialog ref={groceryDialog} aria-labelledby="grocery-dialog-title"
                                className="m-auto w-[calc(100%-2rem)] max-w-xl max-h-[85dvh] rounded-2xl border border-border bg-card text-foreground p-5 overscroll-contain backdrop:bg-black/60 backdrop:overflow-hidden backdrop:overscroll-contain">
                                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                    <h2 id="grocery-dialog-title" className="text-lg font-semibold">{tx.grocery}</h2>
                                    <form method="dialog">
                                        <button autoFocus className="min-h-11 px-3 rounded-xl border border-border">{isEs ? 'Cerrar' : 'Close'}</button>
                                    </form>
                                </div>
                                <div className="flex flex-wrap gap-2 mb-4">
                                    <button type="button" onClick={copyGroceryList} className="min-h-11 px-3 rounded-xl border border-border">
                                        {copied ? tx.groceryCopied : tx.groceryCopy}
                                    </button>
                                    <a href={'https://wa.me/?text=' + encodeURIComponent(groceryText)} target="_blank" rel="noopener noreferrer"
                                        className="min-h-11 px-3 rounded-xl border border-border inline-flex items-center">
                                        {isEs ? 'Compartir por WhatsApp' : 'Share on WhatsApp'}
                                    </a>
                                </div>
                                {copyFailed && <p role="status" className="text-sm mb-4">{isEs ? 'No se pudo copiar la lista.' : 'Could not copy the list.'}</p>}
                                {groceryGroups.map(({ department, items }) => (
                                    <section key={department} className="mb-4">
                                        <h3 className="font-semibold mb-1">{departmentLabels[department]}</h3>
                                        <ul className="divide-y divide-border">
                                            {items.map((item) => (
                                                <li key={item.key}>
                                                    <label className="flex items-center gap-3 min-h-11 cursor-pointer">
                                                        <input type="checkbox" checked={checked.has(item.key)} onChange={() => toggleGrocery(item.key)} className="size-4 accent-primary" />
                                                        <span className={checked.has(item.key) ? 'line-through text-muted-foreground' : ''}>{item.label}</span>
                                                        <span className="ms-auto text-sm text-muted-foreground">{formatGroceryQuantity(item, isEs)}</span>
                                                    </label>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                ))}
                            </dialog>
                        )}
                    </Card>

                    {/* PANTRY CARD */}
                    <Card hoverable={false} className="p-5 flex flex-col gap-4 border border-border/70 shadow-xs">
                        <div className="flex items-center justify-between pb-2 border-b border-border/60">
                            <div className="flex items-center gap-2.5">
                                <div className="flex items-center justify-center size-8 rounded-xl bg-primary/10 text-primary">
                                    <Icon name="restaurant" size={17} weight="bold" />
                                </div>
                                <h2 className="text-base font-bold text-foreground">{tx.pantry}</h2>
                            </div>
                            <span className="text-xs font-semibold tabular-nums text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
                                {pantry.length} ingredientes
                            </span>
                        </div>

                        <p className="text-xs text-muted-foreground leading-relaxed -mt-1 text-wrap-pretty">
                            {tx.pantryHint}
                        </p>
                        {pantry.length > 0 && (
                            <Link href="/nutrition?tab=pantry" className="inline-flex min-h-12 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 px-3 text-sm font-semibold text-primary">
                                {isEs ? 'Sugerir recetas con estos ingredientes' : 'Suggest recipes with these ingredients'}
                            </Link>
                        )}

                        <form
                            className="flex gap-2"
                            onSubmit={(e) => {
                                e.preventDefault();
                                addPantry();
                            }}
                        >
                            <input
                                className={inputClass}
                                placeholder={tx.pantryPlaceholder}
                                value={pantryInput}
                                onChange={(e) => setPantryInput(e.target.value)}
                            />
                            <Button size="sm" type="submit" disabled={!pantryInput.trim()} className="shrink-0">
                                {tx.pantryAdd}
                            </Button>
                        </form>

                        {/* Quick Suggestions */}
                        <div className="flex flex-col gap-1.5 pt-1">
                            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/80">
                                {tx.pantryQuickSuggestions}
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                                {QUICK_PANTRY_SUGGESTIONS.filter((s) => !pantry.some((p) => p.name.toLowerCase() === s.toLowerCase())).map((sug) => (
                                    <button
                                        key={sug}
                                        type="button"
                                        onClick={() => addPantry(sug)}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-border/80 pl-1 pr-2.5 min-h-10 text-sm text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-primary/5 transition-all cursor-pointer"
                                    >
                                        <FoodThumb name={sug} />
                                        <span>{sug}</span>
                                        <Icon name="plus" size={10} />
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Pantry tags */}
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-border/50 max-h-48 overflow-y-auto">
                            {pantry.length === 0 ? (
                                <p className="text-xs text-muted-foreground italic py-2">
                                    {tx.pantryEmpty}
                                </p>
                            ) : (
                                pantry.map((p) => (
                                    <span
                                        key={p.id}
                                        className="inline-flex items-center gap-2 rounded-full bg-secondary/60 border border-border/70 pl-1 pr-3 min-h-10 text-sm font-medium text-foreground transition-colors group"
                                    >
                                        <FoodThumb name={p.name} />
                                        <span>{p.name}</span>
                                        <button
                                            type="button"
                                            aria-label={tx.removeItem(p.name)}
                                            className="grid size-10 -mr-2 place-items-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                                            onClick={() =>
                                                removePantryItem(p.id)
                                                    .then(() => setPantry((prev) => prev.filter((x) => x.id !== p.id)))
                                                    .catch(fail)
                                            }
                                        >
                                            <Icon name="close" size={15} />
                                        </button>
                                    </span>
                                ))
                            )}
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
};

export default WeeklyPlanner;
