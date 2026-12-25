import { MEAL_SLOTS, type MealSlot } from './week';
import { avoidedIn } from '../nutrition/foodPreferences';
import { normalizeItem } from './grocery';
import { isSideDish, slotsOf } from './fromRecipes';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { LibraryRecipe } from '@/types/recipes';

/** The five things a day can hold, in the order the board and the flower show them. */
export const BOARD_SLOTS = ['workout', ...MEAL_SLOTS] as const;
export type BoardSlot = (typeof BOARD_SLOTS)[number];

export type PetalState = 'empty' | 'planned' | 'done';

export interface WeekPlan {
  meals: MealEntry[];
  workouts: WorkoutEntry[];
}

export const mealOn = (plan: WeekPlan, date: string, slot: MealSlot) => plan.meals.find((m) => m.date === date && m.slot === slot);
export const workoutOn = (plan: WeekPlan, date: string) => plan.workouts.find((w) => w.date === date);
export const entryOn = (plan: WeekPlan, date: string, slot: BoardSlot): MealEntry | WorkoutEntry | undefined =>
  slot === 'workout' ? workoutOn(plan, date) : mealOn(plan, date, slot);

export const isRest = (entry: MealEntry | WorkoutEntry | undefined): boolean => !!entry && 'kind' in entry && entry.kind === 'rest';

/** One petal per slot. A rest day counts as done once the day has passed. */
export function petalsOf(plan: WeekPlan, date: string, today: string): PetalState[] {
  return BOARD_SLOTS.map((slot) => {
    const entry = entryOn(plan, date, slot);
    if (!entry) return 'empty';
    if (isRest(entry)) return date < today ? 'done' : 'planned';
    return entry.done ? 'done' : 'planned';
  });
}

/** Planned and done items of a day, without counting rest. */
export function dayCount(plan: WeekPlan, date: string): { planned: number; done: number } {
  const entries = BOARD_SLOTS.map((slot) => entryOn(plan, date, slot)).filter((e) => e && !isRest(e));
  return { planned: entries.length, done: entries.filter((e) => e?.done).length };
}

/** Hour at which each slot stops being the obvious next thing. */
const NEXT_ORDER: { slot: BoardSlot; until: number }[] = [
  { slot: 'breakfast', until: 11 },
  { slot: 'lunch', until: 16 },
  { slot: 'snack', until: 19 },
  { slot: 'workout', until: 21 },
  { slot: 'dinner', until: 24 },
];

/** What is still pending that day: the first thing whose time has not passed, or else the latest one missed. */
export function nextUp(plan: WeekPlan, date: string, hour = 0): BoardSlot | null {
  const pending = NEXT_ORDER.filter(({ slot }) => {
    const entry = entryOn(plan, date, slot);
    return entry && !entry.done && !isRest(entry);
  });
  return (pending.find((p) => hour < p.until) ?? pending[pending.length - 1])?.slot ?? null;
}

const sameMeal = (a: MealEntry, b: MealEntry) =>
  a.title === b.title && a.done === b.done && (a.servings ?? 1) === (b.servings ?? 1) && (a.batchGroup ?? null) === (b.batchGroup ?? null)
  && (a.leftoversFrom ?? null) === (b.leftoversFrom ?? null) && (a.leftoversNote ?? null) === (b.leftoversNote ?? null)
  && a.ingredients.join('|') === b.ingredients.join('|');
const sameWorkout = (a: WorkoutEntry, b: WorkoutEntry) =>
  a.kind === b.kind && a.videoId === b.videoId && a.title === b.title && a.durationMinutes === b.durationMinutes && a.done === b.done;

export interface WeekDiff {
  deleteMeals: string[];
  deleteWorkouts: string[];
  writeMeals: MealEntry[];
  writeWorkouts: WorkoutEntry[];
}

/** What to delete and write so that `current` goes back to being `target`, keeping the original ids. */
export function diffWeek(current: WeekPlan, target: WeekPlan): WeekDiff {
  const inPlaceMeal = (m: MealEntry) => target.meals.find((t) => t.id === m.id && t.date === m.date && t.slot === m.slot);
  const inPlaceWorkout = (w: WorkoutEntry) => target.workouts.find((t) => t.id === w.id && t.date === w.date);
  const deleteMeals = current.meals.filter((m) => !inPlaceMeal(m)).map((m) => m.id);
  const kept = new Map(current.meals.filter(inPlaceMeal).map((m) => [m.id, m]));
  const keptWorkouts = new Map(current.workouts.filter(inPlaceWorkout).map((w) => [w.id, w]));
  return {
    deleteMeals,
    deleteWorkouts: current.workouts.filter((w) => !inPlaceWorkout(w)).map((w) => w.id),
    // Deleting a meal clears the leftovers that pointed to it, so those are written again too.
    writeMeals: target.meals.filter((t) => {
      const now = kept.get(t.id);
      return !now || !sameMeal(now, t) || (!!t.leftoversFrom && deleteMeals.includes(t.leftoversFrom));
    }),
    writeWorkouts: target.workouts.filter((t) => {
      const now = keptWorkouts.get(t.id);
      return !now || !sameWorkout(now, t);
    }),
  };
}

/** Catalog recipes are stored in Spanish with an English translation; own recipes only show in their language. */
export function recipesIn(library: LibraryRecipe[], language: 'es' | 'en'): LibraryRecipe[] {
  return library.flatMap((r) => {
    if (r.language === language) return [r];
    if (language === 'en' && r.titleEn && r.ingredientsEn?.length) return [{ ...r, title: r.titleEn, ingredients: r.ingredientsEn }];
    return [];
  });
}

const words = (s: string) => normalizeItem(s).split(/\s+/).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));

/** True when every word of the query appears in the text, ignoring accents, case and plurals. */
export function matchesQuery(text: string, query: string): boolean {
  const hay = words(text).join(' ');
  return words(query).every((w) => hay.includes(w));
}

/** Recipes for the picker: favorites first, then by name, with dressings and sauces at the end. */
export const sortForPicker = (recipes: LibraryRecipe[]): LibraryRecipe[] =>
  [...recipes].sort((a, b) =>
    Number(b.isFavorite) - Number(a.isFavorite)
    || Number(isSideDish(a.title)) - Number(isSideDish(b.title))
    || a.title.localeCompare(b.title));

/** A stable number for a text, so suggestions do not change on every render. */
const seedOf = (s: string) => Array.from(s).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);

/** A couple of dishes to add with one tap: not planned this week, with a photo, and without what she avoids. */
export function suggestRecipes(recipes: LibraryRecipe[], slot: MealSlot, date: string, planned: string[], avoid: string[], count = 2): LibraryRecipe[] {
  const used = new Set(planned.map(normalizeItem));
  return recipes
    .filter((r) => !!r.imageUrl && slotsOf(r).includes(slot) && !isSideDish(r.title) && !used.has(normalizeItem(r.title)) && avoidedIn(r, avoid).length === 0)
    .map((r) => ({ r, rank: (r.isFavorite ? -10000 : 0) + seedOf(`${date}${r.id}`) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, count)
    .map((x) => x.r);
}
