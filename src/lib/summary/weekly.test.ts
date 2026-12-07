import { describe, it, expect } from 'vitest';
import { buildWeeklySummary, type SummaryLog } from './weekly';

const log = (date: string, energy: number | null, sleepHours: number | null, symptoms: string[] = []): SummaryLog => ({
  date, energy, sleepHours, symptoms,
});

describe('buildWeeklySummary', () => {
  const end = '2026-04-26';

  it('does not treat imported sleep without a diary entry as a cravings observation', () => {
    const logs: SummaryLog[] = [
      log('2026-04-20', null, 5, ['Sugar Cravings']),
      log('2026-04-21', null, 5, ['Sugar Cravings']),
      { ...log('2026-04-22', null, 8), healthSleepOnly: true },
      { ...log('2026-04-23', null, 8), healthSleepOnly: true },
    ];
    const summary = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf: () => 'Luteal' });
    expect(summary.loggedDays).toBe(2);
    expect(summary.avgSleep).toBe(6.5);
    expect(summary.insights.join(' ')).not.toContain('100%');
    expect(summary.insights.join(' ')).toContain('2 días con registro');
  });

  it('reports a drop in the luteal phase that coincides with short sleep', () => {
    const logs = [
      log('2026-04-20', 8, 8), log('2026-04-21', 8, 7.5), log('2026-04-22', 7, 7),
      log('2026-04-24', 4, 5), log('2026-04-25', 3, 5.5), log('2026-04-26', 4, 6),
      log('2026-04-13', 8, 8), log('2026-04-14', 8, 8),
    ];
    const s = buildWeeklySummary({
      logs, endDate: end, language: 'es',
      phaseOf: (d) => (d >= '2026-04-23' ? 'Luteal' : 'Ovulation'),
    });
    expect(s.loggedDays).toBe(6);
    expect(s.insights.join(' ')).toContain('bajó');
    expect(s.insights.join(' ')).toContain('fase lútea');
    expect(s.insights.join(' ')).toContain('Coincidió con dormir menos');
  });

  it('says nothing about differences that are too small or lack data', () => {
    const logs = [log('2026-04-25', 6, 7), log('2026-04-26', 6.5, 7)];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'en', phaseOf: () => 'Follicular' });
    expect(s.insights).toEqual([]);
    expect(s.avgEnergy).toBe(6.3);
  });

  it('shows counts without comparing energy against a single prior entry', () => {
    const logs = [log('2026-04-13', 10, null), log('2026-04-24', 3, null), log('2026-04-25', 0, 7)];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'en', phaseOf: () => 'Follicular' });
    expect(s).toMatchObject({ avgEnergy: 1.5, avgSleep: 7, energyCount: 2, previousEnergyCount: 1, sleepCount: 1 });
    expect(s.insights).toEqual([]);
  });

  it('lists repeated symptoms and plan adherence', () => {
    const logs = [log('2026-04-24', 5, 7, ['Cramps']), log('2026-04-25', 5, 7, ['cramps', 'acne'])];
    const s = buildWeeklySummary({
      logs, endDate: end, language: 'en', phaseOf: () => 'Menstrual',
      adherence: { mealsDone: 10, mealsPlanned: 28, workoutsDone: 3, workoutsPlanned: 5 },
    });
    expect(s.insights.join(' ')).toContain('cramps (2 days)');
    expect(s.insights.join(' ')).toContain('10/28 meals and 3/5 workouts');
  });

  it('finds cravings concentrated in one phase, but not when the phase is unreliable', () => {
    const c = (date: string): SummaryLog => ({ date, energy: 5, sleepHours: 7, symptoms: [], cravings: ['sweet'] });
    const logs = [c('2026-04-22'), c('2026-04-24'), c('2026-04-25'), log('2026-04-15', 6, 7), log('2026-04-16', 6, 7)];
    const phaseOf = (d: string) => (d >= '2026-04-21' ? 'Luteal' : 'Follicular');
    const s = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf });
    expect(s.insights.join(' ')).toContain('3 fueron en la fase lútea');
    const off = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf, phaseReliable: false });
    expect(off.insights.join(' ')).not.toContain('fase lútea');
  });

  it('links cravings to short sleep', () => {
    const logs = [
      { date: '2026-04-20', energy: 5, sleepHours: 5, symptoms: ['Sugar Cravings'] },
      { date: '2026-04-21', energy: 5, sleepHours: 5.5, symptoms: [], cravings: ['salty'] },
      log('2026-04-22', 6, 8), log('2026-04-23', 6, 7.5),
    ];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf: () => 'Follicular' });
    expect(s.insights.join(' ')).toContain('no es falta de voluntad');
  });

  it('counts movement days and next-day energy', () => {
    const logs = [
      log('2026-04-21', 8, 7), log('2026-04-23', 8, 7),
      log('2026-04-24', 4, 7), log('2026-04-26', 5, 7),
    ];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'en', phaseOf: () => 'Follicular', moveDates: ['2026-04-20', '2026-04-22'] });
    const text = s.insights.join(' ');
    expect(text).toContain('You moved on 2 of 7 days');
    expect(text).toContain('The day after moving, your energy was 8');
  });

  it('reports elevated symptoms that appear on >= 2 days this week', () => {
    const withElevated = (date: string, elevated: string[]): SummaryLog => ({
      ...log(date, 5, 7),
      elevatedSymptoms: elevated,
    });
    const logs: SummaryLog[] = [
      withElevated('2026-04-20', ['Fatiga', 'Dolor']),
      withElevated('2026-04-21', ['Fatiga']),
      withElevated('2026-04-22', ['Dolor']),
    ];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf: () => 'Luteal' });
    expect(s.insights.join(' ')).toContain('intensidad moderada o alta');
    expect(s.insights.join(' ')).toContain('Fatiga');
    expect(s.insights.join(' ')).toContain('Dolor');
  });

  it('does not report elevated symptoms when each appears only once', () => {
    const logs: SummaryLog[] = [
      { ...log('2026-04-20', 5, 7), elevatedSymptoms: ['Fatiga'] },
      { ...log('2026-04-21', 5, 7), elevatedSymptoms: ['Dolor'] },
    ];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf: () => 'Luteal' });
    expect(s.insights.join(' ')).not.toContain('intensidad moderada o alta');
  });

  it('aggregates post-meal glucose for the week and adds trend and 2h spike insights', () => {
    const s = buildWeeklySummary({
      logs: [log('2026-04-20', 6, 7), log('2026-04-22', 6, 7), log('2026-04-24', 6, 7)],
      endDate: end,
      language: 'es',
      phaseOf: () => 'Luteal',
      postMealGlucose: [
        { date: '2026-04-21', glucose: 120, minutesAfterMeal: 120 },
        { date: '2026-04-25', glucose: 150, minutesAfterMeal: 120 },
        { date: '2026-04-14', glucose: 160, minutesAfterMeal: 120 },
        { date: '2026-04-16', glucose: 160, minutesAfterMeal: 120 },
      ],
    });
    expect(s.avgPostMealGlucose).toBe(135);
    expect(s.postMealGlucoseCount).toBe(2);
    expect(s.insights.join(' ')).toContain('135 mg/dL');
    expect(s.insights.join(' ')).toContain('160 mg/dL');
    expect(s.insights.join(' ')).toContain('por encima de 140 mg/dL');
  });
});
