import { describe, expect, it } from 'vitest';
import {
  aggregateIntakeRange,
  buildRepeatMealDraft,
  effectiveDate,
  hasAnyKnownNutrient,
  inferSlotFromTime,
  isCountedAsIntake,
  isPlanEntryLogged,
  makeMealOperationKey,
  mealIntakeNutrients,
  type MealIntakeRecord,
} from './mealIntake';
import { buildProteinMealPlan, calculateNutritionTargets } from './targets';

const makeResult = (protein: number, kcal: number, fat = 10, carbs = 30) => ({
  name: 'Pollo con arroz',
  summary: '',
  foods: [],
  calories: { min: kcal, max: kcal },
  macros: {
    protein: { min: protein, max: protein },
    carbs: { min: carbs, max: carbs },
    fat: { min: fat, max: fat },
  },
  micronutrients: [],
  score: null,
  protein: null,
  suggestions: [],
});

describe('mealIntake', () => {
  it('excludes preliminary analyses from intake totals and keeps legacy records counted', () => {
    const rows: MealIntakeRecord[] = [
      {
        id: 'p1',
        created_at: '2026-12-21T12:00:00Z',
        thumbnail: 'data:image/jpeg;base64,abc',
        result: makeResult(30, 500),
        raw: null,
        status: 'preliminary',
        consumed_date: '2026-12-21',
        source: 'photo',
      },
      {
        id: 'c1',
        created_at: '2026-12-21T13:00:00Z',
        thumbnail: null,
        result: makeResult(25, 400),
        raw: null,
        status: 'confirmed',
        consumed_date: '2026-12-21',
        servings: 1.5,
        source: 'plate',
      },
      {
        id: 'l1',
        created_at: '2026-12-21T18:00:00Z',
        thumbnail: null,
        result: makeResult(20, 300),
        raw: null,
        // No status => legacy
      },
    ];

    expect(isCountedAsIntake(rows[0])).toBe(false);
    expect(isCountedAsIntake(rows[1])).toBe(true);
    expect(isCountedAsIntake(rows[2])).toBe(true);

    const summary = aggregateIntakeRange(rows, '2026-12-21', '2026-12-21');
    expect(summary.total.count).toBe(2);
    expect(summary.total.confirmedCount).toBe(1);
    expect(summary.total.legacyCount).toBe(1);
    expect(summary.total.preliminaryCount).toBe(1);
    // c1 scaled by 1.5 (37.5g P, 600 kcal) + l1 (20g P, 300 kcal)
    expect(summary.total.protein).toBe(57.5);
    expect(summary.total.calories).toBe(900);
    expect(summary.total.knownProteinCount).toBe(2);
  });

  it('keeps unknown nutrients as null for title-only manual meals', () => {
    const manual: MealIntakeRecord = {
      id: 'm1',
      created_at: '2026-12-21T08:00:00Z',
      thumbnail: null,
      result: null,
      raw: null,
      status: 'confirmed',
      consumed_date: '2026-12-21',
      title: 'Avena con fruta',
      source: 'manual',
    };
    const n = mealIntakeNutrients(manual);
    expect(n).toEqual({ protein: null, fat: null, carbs: null, calories: null });
    expect(hasAnyKnownNutrient(n)).toBe(false);

    const summary = aggregateIntakeRange([manual], '2026-12-21', '2026-12-21');
    expect(summary.total.count).toBe(1);
    expect(summary.total.knownProteinCount).toBe(0);
    expect(summary.total.knownCaloriesCount).toBe(0);
  });

  it('repeats a meal from yesterday without copying the thumbnail or altering yesterday', () => {
    const yesterday: MealIntakeRecord = {
      id: 'y1',
      created_at: '2026-12-20T14:00:00Z',
      thumbnail: 'data:image/jpeg;base64,SECRETPHOTO',
      result: makeResult(28, 450),
      raw: null,
      status: 'confirmed',
      consumed_date: '2026-12-20',
      consumed_time: '14:00',
      slot: 'lunch',
      servings: 2,
      source: 'photo',
      plan_entry_id: 'plan-123',
      feeling: 'comfortable',
      notes: 'Rica',
    };

    const draft = buildRepeatMealDraft(yesterday, '2026-12-21', '13:30');
    expect(draft.thumbnail).toBeNull();
    expect(draft.status).toBe('confirmed');
    expect(draft.source).toBe('repeat');
    expect(draft.consumed_date).toBe('2026-12-21');
    expect(draft.consumed_time).toBe('13:30');
    expect(draft.servings).toBe(2);
    expect(draft.plan_entry_id).toBeNull();
    expect(draft.operation_key).toBe(makeMealOperationKey('repeat', 'y1', '2026-12-21'));
    // Original record untouched
    expect(yesterday.consumed_date).toBe('2026-12-20');
    expect(yesterday.thumbnail).toBe('data:image/jpeg;base64,SECRETPHOTO');
  });

  it('respects explicit local consumed_date across midnight and detects linked plan entries', () => {
    const lateEntry: MealIntakeRecord = {
      id: 'mid1',
      created_at: '2026-12-22T02:30:00Z', // UTC next day
      thumbnail: null,
      result: null,
      raw: null,
      status: 'confirmed',
      consumed_date: '2026-12-21', // explicit local date
      plan_entry_id: 'entry-1',
    };
    expect(effectiveDate(lateEntry)).toBe('2026-12-21');
    expect(isPlanEntryLogged('entry-1', '2026-12-21', [lateEntry])).toBe(true);
    expect(isPlanEntryLogged('entry-1', '2026-12-22', [lateEntry])).toBe(false);

    const prelim: MealIntakeRecord = { ...lateEntry, id: 'mid2', status: 'preliminary' };
    expect(isPlanEntryLogged('entry-1', '2026-12-21', [prelim])).toBe(false);
  });

  it('maps times to slots using mealsPerDay and firstMealTime', () => {
    const targets = calculateNutritionTargets(65);
    const plan3 = buildProteinMealPlan(targets, 3, '09:00');
    expect(inferSlotFromTime('09:30', plan3)).toBe('breakfast');
    expect(inferSlotFromTime('14:30', plan3)).toBe('lunch');
    expect(inferSlotFromTime('20:00', plan3)).toBe('dinner');

    const plan4 = buildProteinMealPlan(targets, 4, '08:00');
    expect(inferSlotFromTime('16:30', plan4)).toBe('snack');
    expect(inferSlotFromTime('20:30', plan4)).toBe('dinner');
  });
});
