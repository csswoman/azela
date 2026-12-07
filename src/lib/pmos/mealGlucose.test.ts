import { describe, expect, it } from 'vitest';
import {
  groupMealGlucose,
  hasEnoughMealData,
  hasEnoughTrendData,
  MIN_POST_MEAL_TRENDS_ENTRIES,
  normalizeMealLabel,
  summarizeFourWeekMealGlucoseTrends,
  summarizeMealGlucoseTrends,
  summarizePostMealBySlot,
  summarizePostMealRange,
  topElevatingMeals,
  type MealGlucoseReading,
} from './mealGlucose';

const r = (label: string | null, glucose: number, minutes: 60 | 120 | null = 120): MealGlucoseReading => ({
  glucose, mealLabel: label, mealSlot: 'lunch', minutesAfterMeal: minutes,
});

describe('groupMealGlucose', () => {
  it('orders meals by average with their reading counts', () => {
    const groups = groupMealGlucose([
      r('Arepa con queso', 150), r('arepa con queso', 160), r('Arepa con Queso', 140),
      r('Avena', 110), r('avena', 120),
    ]);
    expect(groups.map((g) => [g.key, g.count, Math.round(g.averageMgDl)])).toEqual([
      ['arepa con queso', 3, 150], ['avena', 2, 115],
    ]);
    expect(groups[0].aboveThreshold).toBe(true);
    expect(groups[1].aboveThreshold).toBe(false);
    expect(hasEnoughMealData(groups)).toBe(true);
  });

  it('needs 2 readings, ignores blank labels and 60-minute readings for the flag', () => {
    expect(groupMealGlucose([r('Pan', 200), r(null, 200), r('  ', 200)])).toEqual([]);
    const [g] = groupMealGlucose([r('Pan', 200, 60), r('Pan', 190, 60)]);
    expect(g.aboveThreshold).toBe(false);
  });

  it('flags only averages strictly above 140 at 2 h', () => {
    expect(groupMealGlucose([r('A', 140), r('A', 140)])[0].aboveThreshold).toBe(false);
    expect(groupMealGlucose([r('A', 141), r('A', 141)])[0].aboveThreshold).toBe(true);
  });

  it('normalizes case, accents and spacing', () => {
    expect(normalizeMealLabel('  Ñoquis   de CALABAZA ')).toBe('noquis de calabaza');
  });
});

describe('summarizeMealGlucoseTrends', () => {
  const dated = (
    date: string,
    glucose: number,
    mealSlot: MealGlucoseReading['mealSlot'] = 'lunch',
  ): MealGlucoseReading => ({
    date,
    glucose,
    mealLabel: 'Comida',
    mealSlot,
    minutesAfterMeal: 120,
  });

  it('compares this week vs last week overall and by meal slot', () => {
    const today = '2026-12-06';
    const trends = summarizeMealGlucoseTrends([
      // Current week: 2026-11-30 .. 2026-12-06
      dated('2026-12-05', 120, 'lunch'),
      dated('2026-12-03', 130, 'lunch'),
      dated('2026-12-04', 110, 'breakfast'),
      // Previous week: 2026-11-23 .. 2026-11-29
      dated('2026-11-28', 150, 'lunch'),
      dated('2026-11-25', 150, 'lunch'),
      dated('2026-11-24', 140, 'breakfast'),
    ], today);

    expect(hasEnoughTrendData(trends)).toBe(true);
    expect(trends.overall).toMatchObject({
      currentAvg: 120,
      previousAvg: 146.66666666666666,
      deltaPct: -18,
      currentCount: 3,
      previousCount: 3,
    });
    expect(trends.slots).toEqual([
      {
        slot: 'lunch',
        currentAvg: 125,
        previousAvg: 150,
        deltaPct: -17,
        currentCount: 2,
        previousCount: 2,
      },
    ]);
  });

  it('requires at least 2 readings per window and ignores readings without valid dates', () => {
    const trends = summarizeMealGlucoseTrends([
      dated('2026-12-06', 120, 'lunch'),
      dated('2026-11-28', 150, 'lunch'),
      { glucose: 160, mealLabel: 'Sin fecha', mealSlot: 'lunch', minutesAfterMeal: 120 },
    ], '2026-12-06');
    expect(trends).toEqual({ overall: null, slots: [] });
    expect(hasEnoughTrendData(trends)).toBe(false);
  });
});

describe('summarizePostMealRange', () => {
  it('computes aggregated average, min, max and 2h spikes within the date range', () => {
    const readings: MealGlucoseReading[] = [
      { date: '2026-11-01', glucose: 180, mealLabel: 'Pasta', mealSlot: 'dinner', minutesAfterMeal: 120 },
      { date: '2026-12-01', glucose: 130, mealLabel: 'Avena', mealSlot: 'breakfast', minutesAfterMeal: 60 },
      { date: '2026-12-03', glucose: 150, mealLabel: 'Arroz', mealSlot: 'lunch', minutesAfterMeal: 120 },
      { date: '2026-12-05', glucose: 120, mealLabel: 'Ensalada', mealSlot: 'dinner', minutesAfterMeal: 120 },
    ];
    expect(summarizePostMealRange(readings, '2026-12-01', '2026-12-06')).toEqual({
      count: 3,
      averageMgDl: 400 / 3,
      minMgDl: 120,
      maxMgDl: 150,
      count120: 2,
      average120MgDl: 135,
      spikes120: 1,
    });
    expect(summarizePostMealRange(readings, '2026-12-10', '2026-12-15')).toBeNull();
  });
});

describe('summarizePostMealBySlot', () => {
  it('computes average and count per slot in canonical order, skipping empty or null slots', () => {
    const readings: MealGlucoseReading[] = [
      { glucose: 140, mealLabel: 'Cena', mealSlot: 'dinner', minutesAfterMeal: 120 },
      { glucose: 120, mealLabel: 'Almuerzo', mealSlot: 'lunch', minutesAfterMeal: 120 },
      { glucose: 130, mealLabel: 'Almuerzo 2', mealSlot: 'lunch', minutesAfterMeal: 60 },
      { glucose: 110, mealLabel: 'Desayuno', mealSlot: 'breakfast', minutesAfterMeal: 120 },
      { glucose: 150, mealLabel: 'Sin slot', mealSlot: null, minutesAfterMeal: 120 },
    ];
    expect(summarizePostMealBySlot(readings)).toEqual([
      { slot: 'breakfast', averageMgDl: 110, count: 1 },
      { slot: 'lunch', averageMgDl: 125, count: 2 },
      { slot: 'dinner', averageMgDl: 140, count: 1 },
    ]);
  });
});

describe('summarizeFourWeekMealGlucoseTrends', () => {
  const dated = (
    date: string,
    glucose: number,
    mealSlot: MealGlucoseReading['mealSlot'] = 'lunch',
  ): MealGlucoseReading => ({
    date,
    glucose,
    mealLabel: 'Comida',
    mealSlot,
    minutesAfterMeal: 120,
  });

  it('compares recent 14 days vs prior 14 days overall and by slot', () => {
    const today = '2026-12-06';
    const trends = summarizeFourWeekMealGlucoseTrends([
      // Recent 14 days: 2026-11-23 .. 2026-12-06
      dated('2026-12-05', 120, 'lunch'),
      dated('2026-11-25', 130, 'lunch'),
      // Prior 14 days: 2026-11-09 .. 2026-11-22
      dated('2026-11-20', 150, 'lunch'),
      dated('2026-11-10', 150, 'lunch'),
    ], today);

    expect(hasEnoughTrendData(trends)).toBe(true);
    expect(trends.overall).toMatchObject({
      currentAvg: 125,
      previousAvg: 150,
      deltaPct: -17,
      currentCount: 2,
      previousCount: 2,
    });
    expect(trends.slots).toEqual([
      {
        slot: 'lunch',
        currentAvg: 125,
        previousAvg: 150,
        deltaPct: -17,
        currentCount: 2,
        previousCount: 2,
      },
    ]);
  });
});

describe('topElevatingMeals', () => {
  it('ranks top 5 meals by pre/post delta when same-day fasting exists, otherwise by average', () => {
    expect(MIN_POST_MEAL_TRENDS_ENTRIES).toBe(5);
    const fasting = new Map<string, number>([
      ['2026-12-01', 90],
      ['2026-12-02', 95],
      ['2026-12-03', 85],
    ]);
    const readings: MealGlucoseReading[] = [
      { date: '2026-12-01', glucose: 160, mealLabel: 'Pasta', mealSlot: 'lunch', minutesAfterMeal: 120 }, // +70
      { date: '2026-12-02', glucose: 140, mealLabel: 'Avena', mealSlot: 'breakfast', minutesAfterMeal: 120 }, // +45
      { date: '2026-12-03', glucose: 150, mealLabel: 'Arroz', mealSlot: 'lunch', minutesAfterMeal: 120 }, // +65
      { date: '2026-12-01', glucose: 110, mealLabel: 'Ensalada', mealSlot: 'dinner', minutesAfterMeal: 120 }, // +20
      { date: '2026-12-02', glucose: 125, mealLabel: 'Yogur', mealSlot: 'snack', minutesAfterMeal: 60 }, // +30
      { date: '2026-12-03', glucose: 100, mealLabel: 'Caldo', mealSlot: 'dinner', minutesAfterMeal: 120 }, // +15
    ];

    const top = topElevatingMeals(readings, fasting, 5);
    expect(top.map((m) => [m.label, m.avgDeltaMgDl, m.aboveThreshold])).toEqual([
      ['Pasta', 70, true],
      ['Arroz', 65, true],
      ['Avena', 45, false],
      ['Yogur', 30, false],
      ['Ensalada', 20, false],
    ]);
  });

  it('falls back to post-meal average when no fasting baseline is provided', () => {
    const readings: MealGlucoseReading[] = [
      { date: '2026-12-01', glucose: 130, mealLabel: 'Avena', mealSlot: 'breakfast', minutesAfterMeal: 120 },
      { date: '2026-12-02', glucose: 155, mealLabel: 'Pasta', mealSlot: 'lunch', minutesAfterMeal: 120 },
    ];
    const top = topElevatingMeals(readings);
    expect(top.map((m) => [m.label, m.avgDeltaMgDl, m.averageMgDl])).toEqual([
      ['Pasta', null, 155],
      ['Avena', null, 130],
    ]);
  });
});
