import { describe, expect, it } from 'vitest';
import { buildDaySlots, dayHeadline, mealPicture, packPlate, timeForSlot } from './dayMeals';
import type { MealIntakeRecord } from './mealIntake';
import { buildProteinMealPlan, calculateNutritionTargets } from './targets';

const targets = calculateNutritionTargets(65);
const plan3 = buildProteinMealPlan(targets, 3, '08:00');
const plan4 = buildProteinMealPlan(targets, 4, '08:00');
const row = (patch: Partial<MealIntakeRecord>): MealIntakeRecord => ({
  id: 'a', created_at: '2026-12-25T13:00:00Z', result: null, raw: '', status: 'confirmed', consumed_date: '2026-12-25', consumed_time: '08:10', ...patch,
} as MealIntakeRecord);

describe('packPlate', () => {
  it.each([[[120]], [[120, 100, 100]], [[1000, 5, 30, 200, 80, 60, 150]], [Array.from({ length: 12 }, (_, i) => 20 + i * 25)]])('keeps %j inside the plate without overlaps', (grams) => {
    const circles = packPlate(grams);
    expect(circles).toHaveLength(grams.length);
    circles.forEach((a, i) => {
      expect(Math.hypot(a.left - 50, a.top - 50) + a.size / 2).toBeLessThanOrEqual(37);
      circles.slice(i + 1).forEach((b) => {
        expect(Math.hypot(a.left - b.left, a.top - b.top)).toBeGreaterThan(((a.size + b.size) / 2) * 0.99);
      });
    });
  });
  it('gives nothing for an empty plate', () => expect(packPlate([])).toEqual([]));
});

describe('dayHeadline', () => {
  const base = { logged: 1, mealsPerDay: 4, protein: 24.4, goal: 90, hideNumbers: false, isEs: true };
  it('says what is covered and what is missing', () => expect(dayHeadline(base)).toBe('Llevas 24 g de proteína y te faltan 66'));
  it('asks before anything is logged', () => expect(dayHeadline({ ...base, logged: 0 })).toBe('¿Qué vas a comer hoy?'));
  it('celebrates the goal', () => expect(dayHeadline({ ...base, protein: 95 })).toBe('Ya cubriste tus 90 g de proteína'));
  it('never shows grams in no-numbers mode', () => expect(dayHeadline({ ...base, hideNumbers: true })).not.toMatch(/ g /));
});

describe('timeForSlot', () => {
  it('keeps the current time for the current meal', () => expect(timeForSlot('breakfast', plan4, '08:20')).toBe('08:20'));
  it('uses the planned time for another meal', () => expect(timeForSlot('dinner', plan4, '08:20')).toBe(plan4.slots[3].time));
});

describe('buildDaySlots', () => {
  it('shows a logged snack even when the day is split in three', () => {
    const slots = buildDaySlots([row({ slot: 'snack', consumed_time: '17:30' })], plan3, true);
    expect(slots.map((s) => s.slot)).toEqual(['breakfast', 'lunch', 'snack', 'dinner']);
    expect(slots[2].logged).toHaveLength(1);
  });
  it('leaves out what is still waiting for confirmation', () => {
    expect(buildDaySlots([row({ slot: 'lunch', status: 'preliminary' })], plan4, true).every((s) => s.logged.length === 0)).toBe(true);
  });
  it('makes room for a planned meal outside the split', () => {
    expect(buildDaySlots([], plan3, false, ['snack']).map((s) => s.slot)).toContain('snack');
    expect(buildDaySlots([], plan3, false)).toHaveLength(3);
  });
});

describe('mealPicture', () => {
  const recipes = [{ id: 'r1', title: 'Arroz con pollo', imageUrl: '/recipes/arroz-con-pollo.webp' }];
  it('prefers the recipe photo', () => expect(mealPicture({ title: 'arroz con pollo' }, recipes)).toBe('/recipes/arroz-con-pollo.webp'));
  it('falls back to the first food', () => expect(mealPicture({ title: 'Huevos, avena' }, recipes)).toContain('huevo'));
  it('gives nothing when it knows nothing', () => expect(mealPicture({ title: 'Zzz' }, recipes)).toBeNull());
});
