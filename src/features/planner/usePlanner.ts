'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useBodyData } from '@/hooks/useBodyData';
import { useFoodPreferences } from '@/hooks/useFoodPreferences';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { calculateNutritionTargets } from '@/lib/nutrition/targets';
import { entriesToNames } from '@/lib/nutrition/foodPreferences';
import { planShiftRemainingDays } from '@/lib/nutrition/realLife';
import { ingredientName } from '@/lib/planner/fromRecipes';
import { availablePantryNames } from '@/lib/planner/pantry';
import { findProgramRoutine, programEntryTitle } from '@/lib/planner/programs';
import { consolidateShoppingList, type ManualShoppingItem } from '@/lib/planner/shopping';
import { BOARD_SLOTS, entryOn, isRest, mealOn, recipesIn, workoutOn, type BoardSlot, type WeekPlan } from '@/lib/planner/weekBoard';
import { addDays, MEAL_SLOTS, toISODate, weekDays, type MealSlot } from '@/lib/planner/week';
import { buildMealColumns } from '@/lib/pmos/mealGlucoseEntry';
import { titleKey, isSimilarTitle } from '@/lib/recipes/normalize';
import { supabase } from '@/lib/supabase';
import { PANTRY_CHANGED_EVENT, RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { samples as CATALOG_RECIPES, photos as CATALOG_ORIGINAL_TITLES } from '@/data/catalogPreview.generated.json';
import { parseNum } from '@/features/health/pmos/shared';
import { fetchWorkoutVideos } from '@/services/exercisesService';
import { insertMetric, mealColumnsAvailable } from '@/services/mealGlucoseService';
import { listLibrary } from '@/services/recipesService';
import { listManualShoppingItems, mergeOfflineShoppingChecks } from '@/services/shoppingService';
import {
  applyGeneratedPlan, applyMenuTemplate, clearWeek, deleteEntry, listGroceryPrices, listPantry, loadHouseholdSettings, loadWeek,
  movePlanEntry, planMealsFromLibrary, requestPlan, restoreWeek, saveMeals, saveWorkouts, setDone, shiftMealsInDatabase,
  swapMeals, swapWorkouts, updateMealMeta,
  type HouseholdSettings, type MealEntry, type MenuTemplate, type PantryItem, type WorkoutEntry,
} from '@/services/plannerService';
import type { Routine, WorkoutVideo } from '@/types/exercises';
import type { LibraryRecipe } from '@/types/recipes';

export interface Spot { date: string; slot: BoardSlot }
export interface DishChoice { title: string; ingredients: string[] }
export type WorkoutChoice = Pick<WorkoutEntry, 'kind' | 'videoId' | 'title' | 'durationMinutes'>;
export interface FillScope { meals: boolean; workouts: boolean; onlyEmpty: boolean; day?: string }

export interface PlannerToast {
  text: string;
  /** The week as it was, to undo the change. */
  undo?: { weekStart: string; plan: WeekPlan };
  /** Week to open from the message. */
  week?: string;
}

const TOAST_MS = 8000;
const collectPhotos = (recipes: { title: string; imageUrl?: string | null }[]) =>
  recipes.filter((r) => r.imageUrl).map((r) => ({ title: r.title, key: titleKey(r.title), url: r.imageUrl as string }));

/** Data and actions of the weekly plan. Every change that replaces or removes something can be undone. */
export function usePlanner({ weekStart, isEs, phase, dayLabel }: { weekStart: string; isEs: boolean; phase: string; dayLabel: (iso: string) => string }) {
  const t = (es: string, en: string) => (isEs ? es : en);
  const lang = isEs ? 'es' : 'en';
  const count = (n: number, es: [string, string], en: [string, string]) => `${n} ${(isEs ? es : en)[n === 1 ? 0 : 1]}`;
  const genericError = t('Algo salió mal. Intenta de nuevo.', 'Something went wrong. Try again.');

  const recordsRevision = useRecordsRevision();
  const foodPrefs = useFoodPreferences();
  const bodyData = useBodyData();

  const [plan, setPlan] = useState<WeekPlan>({ meals: [], workouts: [] });
  /** Week the plan on screen belongs to; null until the first load. */
  const [loadedWeek, setLoadedWeek] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [manualShopping, setManualShopping] = useState<ManualShoppingItem[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [settings, setSettings] = useState<HouseholdSettings>({ defaultServings: 1, weeklyBudget: null, currency: 'USD' });
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [videos, setVideos] = useState<WorkoutVideo[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [library, setLibrary] = useState<LibraryRecipe[]>([]);
  const [photos, setPhotos] = useState<{ title: string; key: string; url: string }[]>([]);
  const [canGlucose, setCanGlucose] = useState(false);
  const [busy, setBusy] = useState(false);
  /** What is filling the week right now, if anything. */
  const [filling, setFilling] = useState<'ai' | 'recipes' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<PlannerToast | null>(null);
  const retry = useRef<(() => void) | null>(null);
  const shownWeek = useRef(weekStart);
  shownWeek.current = weekStart;

  const today = toISODate(new Date());
  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const { meals, workouts } = plan;

  const fail = (err: unknown) => {
    console.error('Planner error:', err);
    setError(err instanceof Error && err.message ? err.message : genericError);
  };

  const refresh = useCallback(async () => {
    try {
      const [week, manual] = await Promise.all([
        loadWeek(weekStart),
        listManualShoppingItems(weekStart).catch(() => ({ items: [] as ManualShoppingItem[] })),
      ]);
      const checks = await mergeOfflineShoppingChecks(weekStart, week.checked);
      // She may have moved to another week while this one was loading.
      if (shownWeek.current !== weekStart) return;
      setPlan({ meals: week.meals, workouts: week.workouts });
      setChecked(checks.checked);
      setManualShopping(manual.items);
      setLoadedWeek(weekStart);
      setError(null);
    } catch (err) {
      if (shownWeek.current === weekStart) fail(err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekStart]);

  useEffect(() => { retry.current = null; setError(null); void refresh(); }, [refresh, recordsRevision]);

  useEffect(() => {
    const loadPantry = () => { listPantry().then(setPantry).catch(() => undefined); };
    listPantry().then(setPantry).catch(fail);
    window.addEventListener(PANTRY_CHANGED_EVENT, loadPantry);
    loadHouseholdSettings().then(setSettings).catch(() => undefined);
    listGroceryPrices().then(setPrices).catch(() => undefined);
    fetchWorkoutVideos().then(setVideos).catch(() => undefined);
    void (async () => {
      try {
        const { data } = await supabase.from('routines').select('*').order('created_at', { ascending: false });
        setRoutines((data as Routine[] | null) ?? []);
      } catch { /* routines are optional here */ }
    })();
    mealColumnsAvailable().then(setCanGlucose);
    listLibrary()
      .then((lib) => {
        setLibrary(lib);
        setPhotos(collectPhotos([...lib, ...CATALOG_RECIPES, ...CATALOG_ORIGINAL_TITLES]));
      })
      .catch(() => setPhotos(collectPhotos([...CATALOG_RECIPES, ...CATALOG_ORIGINAL_TITLES])));
    return () => window.removeEventListener(PANTRY_CHANGED_EVENT, loadPantry);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  // ---- What each planned item is: entries only store the title, the rest comes from the library
  const recipes = useMemo(() => recipesIn(library, lang), [library, lang]);
  const byTitle = useMemo(() => library.flatMap((r) =>
    [r.title, r.titleEn].filter((x): x is string => !!x).map((title) => ({ title, key: titleKey(title), recipe: r }))), [library]);
  const details = useMemo(() => {
    const out = new Map<string, { recipe?: LibraryRecipe; image: string | null; protein: number | null }>();
    for (const title of new Set(meals.map((m) => m.title))) {
      const key = titleKey(title);
      const find = <T extends { key: string; title: string }>(list: T[]) => list.find((r) => r.key === key) ?? list.find((r) => isSimilarTitle(r.title, title));
      const recipe = find(byTitle)?.recipe;
      // A dish can match more than one recipe; take the protein from one that has it.
      const protein = recipe?.nutrition?.protein ?? find(byTitle.filter((r) => (r.recipe.nutrition?.protein ?? 0) > 0))?.recipe.nutrition?.protein;
      out.set(title, { recipe, image: find(photos)?.url ?? null, protein: protein && protein > 0 ? Math.round(protein) : null });
    }
    return out;
  }, [meals, byTitle, photos]);
  const recipeOf = (m: MealEntry) => details.get(m.title)?.recipe;
  const imageOf = (m: MealEntry) => details.get(m.title)?.image ?? null;
  const proteinOf = (m: MealEntry) => details.get(m.title)?.protein ?? null;

  const dayProtein = (date: string): number | null => {
    const known = meals.filter((m) => m.date === date).map(proteinOf).filter((g): g is number => g != null);
    return known.length ? known.reduce((a, b) => a + b, 0) : null;
  };
  const proteinDays = days.map(dayProtein).filter((g): g is number => g != null);
  const avgProtein = proteinDays.length ? Math.round(proteinDays.reduce((a, b) => a + b, 0) / proteinDays.length) : null;
  // Same weight as Nutrition and My progress: the latest one logged.
  const weightKg = bodyData.currentWeight?.value ?? bodyData.profile.startWeightKg ?? null;
  const proteinGoal = weightKg ? calculateNutritionTargets(weightKg, bodyData.profile.heightCm).proteinGrams : null;

  const avoid = useMemo(() => [...foodPrefs.prefs.avoid, ...(foodPrefs.prefs.allergies ?? [])], [foodPrefs.prefs.avoid, foodPrefs.prefs.allergies]);
  const pantryNames = useMemo(() => availablePantryNames(pantry, today), [pantry, today]);
  const grocery = useMemo(() => consolidateShoppingList({
    meals: meals.map((m) => ({ title: m.title, ingredients: m.ingredients, servings: Math.max(m.servings ?? 1, settings.defaultServings), isLeftovers: !!m.leftoversFrom })),
    pantry, manualItems: manualShopping, today,
  }), [meals, settings.defaultServings, pantry, manualShopping, today]);

  const emptySpots: Spot[] = days.flatMap((date) => BOARD_SLOTS.filter((slot) => !entryOn(plan, date, slot)).map((slot) => ({ date, slot })));
  const countable = [...meals, ...workouts.filter((w) => !isRest(w))];

  // ---- Changes
  /** Runs a change, reloads the week and, when it returns a message, offers to undo it. */
  const act = async (fn: () => Promise<Omit<PlannerToast, 'undo'> & { undoable?: boolean } | void>) => {
    const before = { weekStart, plan };
    setBusy(true);
    setToast(null);
    try {
      const result = await fn();
      await refresh();
      if (result) setToast({ text: result.text, week: result.week, undo: result.undoable === false ? undefined : before });
    } catch (err) {
      await refresh();
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  /** Like `act`, for dialogs that show their own error: the problem is thrown back to them. */
  const change = async (fn: () => Promise<unknown>, text: string) => {
    const before = { weekStart, plan };
    await fn();
    await refresh();
    setToast({ text, undo: before });
  };

  const undo = async () => {
    const saved = toast?.undo;
    if (!saved) return;
    setToast(null);
    setBusy(true);
    try {
      await restoreWeek(saved.weekStart, saved.plan);
      await refresh();
    } catch (err) {
      await refresh();
      fail(err);
      setToast({ text: t('No se pudo deshacer del todo.', 'Could not undo everything.'), undo: saved });
    } finally {
      setBusy(false);
    }
  };

  const toggle = (entry: MealEntry | WorkoutEntry) => {
    const kind = 'kind' in entry ? 'workout' : 'meal';
    const done = !entry.done;
    const flip = <T extends { id: string; done: boolean }>(list: T[]) => list.map((x) => (x.id === entry.id ? { ...x, done } : x));
    setPlan((p) => (kind === 'meal' ? { ...p, meals: flip(p.meals) } : { ...p, workouts: flip(p.workouts) }));
    setDone(kind, entry.id, done).catch(async (err) => {
      await refresh();
      fail(err);
    });
  };

  /** A replaced dish is no longer where its leftovers come from. */
  const unlinkLeftoversOf = async (ids: string[]) => {
    for (const m of meals) if (m.leftoversFrom && ids.includes(m.leftoversFrom)) await updateMealMeta(m.id, { leftoversFrom: null, leftoversNote: null });
  };
  const where = (dates: string[]) => (dates.length === 1 ? dayLabel(dates[0]) : t(`${dates.length} días`, `${dates.length} days`));

  const addMeal = (slot: MealSlot, dish: DishChoice, dates: string[]) => act(async () => {
    const replaced = dates.map((d) => mealOn(plan, d, slot)?.id).filter((id): id is string => !!id);
    await saveMeals(dates.map((date) => ({ date, slot, title: dish.title, ingredients: dish.ingredients, done: false })));
    await unlinkLeftoversOf(replaced);
    return { text: `${dish.title}: ${where(dates)}.` };
  });
  const addWorkout = (choice: WorkoutChoice, dates: string[]) => act(async () => {
    await saveWorkouts(dates.map((date) => ({ ...choice, date, done: false })));
    return { text: `${choice.title}: ${where(dates)}.` };
  });

  const remove = (entry: MealEntry | WorkoutEntry) => act(async () => {
    await deleteEntry('kind' in entry ? 'workout' : 'meal', entry.id);
    return { text: t(`${entry.title}: quitado.`, `${entry.title}: removed.`) };
  });

  const copyTo = (entry: MealEntry | WorkoutEntry, date: string) => act(async () => {
    if ('kind' in entry) await saveWorkouts([{ ...entry, date, done: false }]);
    else {
      const replaced = mealOn(plan, date, entry.slot);
      await saveMeals([{ ...entry, date, done: false, leftoversFrom: null, leftoversNote: null }]);
      if (replaced) await unlinkLeftoversOf([replaced.id]);
    }
    return { text: t(`${entry.title}: copiado al ${dayLabel(date)}.`, `${entry.title}: copied to ${dayLabel(date)}.`) };
  });

  /** Moves an entry; if the place is taken, the two trade places. */
  const moveTo = (entry: MealEntry | WorkoutEntry, to: Spot) => act(async () => {
    if ('kind' in entry) {
      const other = workoutOn(plan, to.date);
      if (other) await swapWorkouts(entry, other);
      else await movePlanEntry('workout', entry.id, { date: to.date });
    } else {
      const slot = to.slot === 'workout' ? entry.slot : to.slot;
      const other = mealOn(plan, to.date, slot);
      if (other) await swapMeals(entry, other, meals);
      else await movePlanEntry('meal', entry.id, { date: to.date, slot });
    }
    return { text: t(`${entry.title}: ahora el ${dayLabel(to.date)}.`, `${entry.title}: now on ${dayLabel(to.date)}.`) };
  });

  const clearDay = (date: string) => act(async () => {
    for (const m of meals.filter((x) => x.date === date)) await deleteEntry('meal', m.id);
    const w = workoutOn(plan, date);
    if (w) await deleteEntry('workout', w.id);
    return { text: t(`${dayLabel(date)}: día vaciado.`, `${dayLabel(date)}: day cleared.`) };
  });
  const clearAll = () => act(async () => {
    await clearWeek(weekStart);
    return { text: t('Semana vaciada.', 'Week cleared.') };
  });

  const copyDayNext = (date: string) => act(async () => {
    const next = addDays(date, 1);
    const sameWeek = days.includes(next);
    const target = sameWeek ? plan : await loadWeek(next === addDays(weekStart, 7) ? next : weekStart);
    const newMeals = meals.filter((m) => m.date === date && !mealOn(target, next, m.slot));
    const w = workoutOn(plan, date);
    const addsWorkout = !!w && !workoutOn(target, next);
    await saveMeals(newMeals.map((m) => ({ ...m, date: next, done: false, leftoversFrom: null, leftoversNote: null })));
    if (addsWorkout) await saveWorkouts([{ ...w, date: next, done: false }]);
    const n = newMeals.length + (addsWorkout ? 1 : 0);
    return n === 0
      ? { text: t('El día siguiente ya tiene esos espacios ocupados.', 'The next day already has those slots taken.'), undoable: false }
      : { text: `${count(n, ['elemento copiado', 'elementos copiados'], ['item copied', 'items copied'])}: ${dayLabel(next)}.`, undoable: sameWeek, week: sameWeek ? undefined : next };
  });

  const shift = (fromDate: string) => act(async () => {
    const { moves, dropped } = planShiftRemainingDays(meals, fromDate, 1, weekStart, days[6]);
    if (moves.length === 0) {
      return {
        text: dropped.length
          ? t('No hay espacio libre para mover las comidas.', 'There is no free slot to move the meals to.')
          : t('No hay comidas pendientes que mover.', 'There are no pending meals to move.'),
        undoable: false,
      };
    }
    await shiftMealsInDatabase(moves);
    const stayed = dropped.length ? ` ${count(dropped.length, ['se quedó en su lugar', 'se quedaron en su lugar'], ['stayed where it was', 'stayed where they were'])}.` : '';
    return { text: `${count(moves.length, ['comida pasó al día siguiente', 'comidas pasaron al día siguiente'], ['meal moved to the next day', 'meals moved to the next day'])}.${stayed}` };
  });

  const repeatLastWeek = () => act(async () => {
    const prev = await loadWeek(addDays(weekStart, -7));
    const newMeals = prev.meals.map((m) => ({ ...m, date: addDays(m.date, 7) })).filter((m) => !mealOn(plan, m.date, m.slot));
    const newWorkouts = prev.workouts.map((w) => ({ ...w, date: addDays(w.date, 7) })).filter((w) => !workoutOn(plan, w.date));
    await saveMeals(newMeals.map((m) => ({ date: m.date, slot: m.slot, title: m.title, ingredients: m.ingredients, servings: m.servings, done: false })));
    if (newWorkouts.length) await saveWorkouts(newWorkouts.map((w) => ({ ...w, done: false })));
    const n = newMeals.length + newWorkouts.length;
    return n
      ? { text: t(`${count(n, ['elemento copiado', 'elementos copiados'], ['', ''])} de la semana pasada.`, `${count(n, ['', ''], ['item copied', 'items copied'])} from last week.`) }
      : { text: t('No hay nada que copiar: la semana pasada está vacía o esta ya tiene todo.', 'Nothing to copy: last week is empty or this one is already full.'), undoable: false };
  });

  const applyMenu = (menu: MenuTemplate, replace: boolean) => act(async () => {
    const n = await applyMenuTemplate(weekStart, menu, meals, replace);
    return n
      ? { text: `${menu.name}: ${count(n, ['plato', 'platos'], ['meal', 'meals'])}.` }
      : { text: t('Esta semana ya tiene esos espacios ocupados.', 'Those slots are already taken this week.'), undoable: false };
  });

  /** Spots a fill would write to. What is already done is never replaced. */
  const fillTargets = ({ meals: withMeals, workouts: withWorkouts, onlyEmpty, day }: FillScope): Spot[] =>
    (day ? [day] : days).flatMap((date) => BOARD_SLOTS
      .filter((slot) => (slot === 'workout' ? withWorkouts : withMeals))
      .filter((slot) => { const entry = entryOn(plan, date, slot); return !entry || (!onlyEmpty && !entry.done); })
      .map((slot) => ({ date, slot })));

  const fillWithAi = (scope: FillScope) => {
    const targets = fillTargets(scope);
    const onlySlots = targets.flatMap((s) => (s.slot === 'workout' ? [] : [{ day: days.indexOf(s.date), slot: s.slot }]));
    const onlyDays = targets.filter((s) => s.slot === 'workout').map((s) => days.indexOf(s.date));
    setFilling('ai');
    return act(async () => {
      retry.current = () => { void fillWithAi(scope); };
      const generated = await requestPlan({
        language: lang, phase, pantry: pantryNames,
        avoid: entriesToNames(foodPrefs.prefs.avoid, lang), allergies: foodPrefs.prefs.allergies ?? [],
        includeMeals: onlySlots.length > 0, includeWorkouts: onlyDays.length > 0, onlySlots,
      });
      const next = {
        ...generated,
        meals: generated.meals.filter((m) => onlySlots.some((o) => o.day === m.day && o.slot === m.slot)),
        workouts: generated.workouts.filter((w) => onlyDays.includes(w.day)),
      };
      await applyGeneratedPlan(weekStart, next, { video: new Map(videos.map((v) => [v.id, v.title])) });
      retry.current = null;
      const n = next.meals.length + next.workouts.length;
      const saved = generated.savedRecipes
        ? ` ${count(generated.savedRecipes, ['receta nueva en tu biblioteca', 'recetas nuevas en tu biblioteca'], ['new recipe in your library', 'new recipes in your library'])}.` : '';
      return { text: `${count(n, ['espacio lleno', 'espacios llenos'], ['slot filled', 'slots filled'])}.${saved}` };
    }).finally(() => setFilling(null));
  };

  const fillWithRecipes = (day?: string) => {
    setFilling('recipes');
    return act(async () => {
      const taken = new Set(meals.map((m) => `${days.indexOf(m.date)}-${m.slot}`));
      if (day) days.forEach((d, i) => { if (d !== day) MEAL_SLOTS.forEach((slot) => taken.add(`${i}-${slot}`)); });
      const { filled } = await planMealsFromLibrary(weekStart, { language: lang, pantry: pantryNames, avoid, likes: foodPrefs.prefs.likes, taken });
      return filled
        ? { text: `${count(filled, ['espacio lleno', 'espacios llenos'], ['slot filled', 'slots filled'])}.` }
        : { text: t('No encontramos recetas para esos espacios.', 'We found no recipes for those slots.'), undoable: false };
    }).finally(() => setFilling(null));
  };

  const setMealMeta = (id: string, patch: { batchGroup?: string | null; leftoversFrom?: string | null }) => act(async () => {
    const source = patch.leftoversFrom ? meals.find((m) => m.id === patch.leftoversFrom) : undefined;
    await updateMealMeta(id, {
      ...patch,
      ...(patch.leftoversFrom !== undefined ? { leftoversNote: source ? t(`Sobras de: ${source.title}`, `Leftovers from: ${source.title}`) : null } : {}),
    });
  });

  /** Saves a glucose reading taken after a planned meal. Returns the problem, if any. */
  const saveGlucose = async (m: MealEntry, raw: string, interval: 1 | 2 | null): Promise<string | null> => {
    const failed = t('No se pudo guardar la glucosa.', 'Could not save the glucose reading.');
    const value = parseNum(raw);
    if (value == null || value <= 0) return t('Escribe un valor de glucosa válido.', 'Enter a valid glucose value.');
    const built = buildMealColumns({ context: 'post_meal', selection: { kind: 'planner', slot: m.slot, title: m.title }, interval });
    if (!built.ok) return failed;
    const res = await insertMetric({ date: m.date, glucose_mg_dl: value, glucose_context: 'post_meal', ...built.columns });
    if (!res.ok) return failed;
    if (res.mealColumnsMissing) setCanGlucose(false);
    window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
    return null;
  };

  /** Turns what the workout picker returns into an entry: 'rest', 'gym', 'routine:<id>', 'program:<id>' or a video id. */
  const workoutChoice = (value: string): WorkoutChoice | null => {
    if (value === 'rest') return { kind: 'rest', videoId: null, title: t('Día de descanso', 'Rest day'), durationMinutes: null };
    if (value === 'gym') return { kind: 'gym', videoId: null, title: t('Gimnasio / Fuerza', 'Gym / Strength'), durationMinutes: 45 };
    if (value.startsWith('program:')) {
      const found = findProgramRoutine(value.slice('program:'.length));
      return found && { kind: 'gym', videoId: null, title: programEntryTitle(found.program, found.routine), durationMinutes: found.routine.minutes };
    }
    if (value.startsWith('routine:')) {
      const r = routines.find((x) => x.id === value.slice('routine:'.length));
      return r ? { kind: 'gym', videoId: null, title: r.name, durationMinutes: null } : null;
    }
    const v = videos.find((x) => x.id === value);
    return v ? { kind: 'video', videoId: v.id, title: v.title, durationMinutes: v.durationMinutes } : null;
  };
  const dishOf = (r: LibraryRecipe): DishChoice => ({ title: r.title, ingredients: r.ingredients.map(ingredientName) });

  return {
    t, lang, days, today, plan, meals, workouts, loaded: loadedWeek === weekStart, busy, filling, error,
    dismissError: () => { retry.current = null; setError(null); },
    retry: () => { const again = retry.current; setError(null); if (again) again(); else void refresh(); },
    toast, setToast, undo, refresh, change,
    recipes, videos, routines, avoid, pantry, setPantry, pantryNames, settings, setSettings, prices, setPrices, grocery, checked,
    recipeOf, imageOf, proteinOf, dayProtein, avgProtein, proteinGoal, canGlucose,
    emptySpots, planned: countable.length, done: countable.filter((x) => x.done).length,
    toggle, addMeal, addWorkout, remove, copyTo, moveTo, clearDay, clearAll, copyDayNext, shift, repeatLastWeek, applyMenu,
    fillTargets, fillWithAi, fillWithRecipes, setMealMeta, saveGlucose, workoutChoice, dishOf,
  };
}

export type Planner = ReturnType<typeof usePlanner>;
