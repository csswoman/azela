import { describe, expect, it } from 'vitest';
import type { MealEntry, WorkoutEntry } from '@/services/plannerService';
import type { LibraryRecipe } from '@/types/recipes';
import { isSideDish } from './fromRecipes';
import { dayCount, diffWeek, matchesQuery, nextUp, petalsOf, recipesIn, sortForPicker, suggestRecipes } from './weekBoard';

const MON = '2026-12-21';
const TUE = '2026-12-22';

const meal = (over: Partial<MealEntry> = {}): MealEntry =>
  ({ id: 'm1', date: MON, slot: 'lunch', title: 'Pollo al horno', ingredients: [], done: false, ...over }) as MealEntry;
const workout = (over: Partial<WorkoutEntry> = {}): WorkoutEntry =>
  ({ id: 'w1', date: MON, kind: 'routine', title: 'Piernas', done: false, ...over }) as WorkoutEntry;
const recipe = (over: Partial<LibraryRecipe> = {}): LibraryRecipe =>
  ({ id: 'r1', language: 'es', title: 'Pollo', imageUrl: 'x.jpg', ingredients: [], tags: ['almuerzo'], isFavorite: false, ...over }) as unknown as LibraryRecipe;

describe('petalsOf', () => {
  it('gives one petal per slot, workout first', () => {
    expect(petalsOf({ meals: [meal({ done: true })], workouts: [workout()] }, MON, MON)).toEqual(['planned', 'empty', 'done', 'empty', 'empty']);
  });

  it('counts a rest day as done only once it has passed', () => {
    const plan = { meals: [], workouts: [workout({ kind: 'rest' })] };
    expect(petalsOf(plan, MON, MON)[0]).toBe('planned');
    expect(petalsOf(plan, MON, TUE)[0]).toBe('done');
    expect(dayCount(plan, MON)).toEqual({ planned: 0, done: 0 });
  });
});

describe('nextUp', () => {
  const plan = { meals: [meal({ id: 'b', slot: 'breakfast' }), meal(), meal({ id: 'd', slot: 'dinner' })], workouts: [workout()] };

  it('follows the hour of the day', () => {
    expect(nextUp(plan, MON, 8)).toBe('breakfast');
    expect(nextUp(plan, MON, 13)).toBe('lunch');
    expect(nextUp(plan, MON, 17)).toBe('workout');
    expect(nextUp(plan, MON, 22)).toBe('dinner');
  });

  it('falls back to the last thing missed, and to nothing when all is done', () => {
    expect(nextUp({ meals: [meal({ slot: 'breakfast' })], workouts: [] }, MON, 20)).toBe('breakfast');
    expect(nextUp({ meals: [meal({ done: true })], workouts: [workout({ kind: 'rest' })] }, MON, 8)).toBeNull();
  });
});

describe('diffWeek', () => {
  it('has nothing to do for the same week', () => {
    const plan = { meals: [meal()], workouts: [workout()] };
    expect(diffWeek(plan, plan)).toEqual({ deleteMeals: [], deleteWorkouts: [], writeMeals: [], writeWorkouts: [] });
  });

  it('puts back what was deleted, and removes what was added', () => {
    const diff = diffWeek({ meals: [meal({ id: 'new', date: TUE })], workouts: [] }, { meals: [meal()], workouts: [workout()] });
    expect(diff.deleteMeals).toEqual(['new']);
    expect(diff.writeMeals.map((m) => m.id)).toEqual(['m1']);
    expect(diff.writeWorkouts.map((w) => w.id)).toEqual(['w1']);
  });

  it('restores a moved meal and the leftovers that pointed to it', () => {
    const leftovers = meal({ id: 'm2', date: TUE, leftoversFrom: 'm1' });
    const diff = diffWeek({ meals: [meal({ slot: 'dinner' }), leftovers], workouts: [] }, { meals: [meal(), leftovers], workouts: [] });
    expect(diff.deleteMeals).toEqual(['m1']);
    expect(diff.writeMeals.map((m) => m.id)).toEqual(['m1', 'm2']);
  });
});

describe('choosing a dish', () => {
  it('recognizes dressings and sauces, but not dishes that carry them', () => {
    expect(['Aderezo de yogur', 'Salsa verde', 'Tahini dressing'].every(isSideDish)).toBe(true);
    expect(['Pollo en salsa verde', 'Chicken with peanut sauce bowl', 'Pasta'].some(isSideDish)).toBe(false);
  });

  it('puts favorites first and dressings last', () => {
    const sorted = sortForPicker([recipe({ title: 'Aderezo César' }), recipe({ title: 'Bowl' }), recipe({ title: 'Zucchini', isFavorite: true })]);
    expect(sorted.map((r) => r.title)).toEqual(['Zucchini', 'Bowl', 'Aderezo César']);
  });

  it('searches without accents or plurals', () => {
    expect(matchesQuery('Salmón con espárragos', 'esparrago salmon')).toBe(true);
    expect(matchesQuery('Salmón con espárragos', 'pollo')).toBe(false);
  });

  it('shows catalog recipes in English when they have a translation', () => {
    const library = [recipe({ titleEn: 'Chicken', ingredientsEn: ['chicken'] }), recipe({ id: 'r2', title: 'Propia' })];
    expect(recipesIn(library, 'en').map((r) => r.title)).toEqual(['Chicken']);
    expect(recipesIn(library, 'es')).toHaveLength(2);
  });

  it('does not suggest what is planned or avoided', () => {
    const recipes = [recipe(), recipe({ id: 'r2', title: 'Salmón', ingredients: ['salmón'] }), recipe({ id: 'r3', title: 'Lentejas' })];
    expect(suggestRecipes(recipes, 'lunch', MON, ['pollo'], ['salmón']).map((r) => r.title)).toEqual(['Lentejas']);
  });
});
