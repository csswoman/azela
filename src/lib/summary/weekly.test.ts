import { describe, it, expect } from 'vitest';
import { buildWeeklySummary, formatHoursMinutes, type SummaryLog } from './weekly';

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

  it('formats hours and minutes consistently', () => {
    expect(formatHoursMinutes(6 + 10 / 60)).toBe('6 h 10 min');
    expect(formatHoursMinutes(7 + 5 / 60)).toBe('7 h 05 min');
    expect(formatHoursMinutes(7.5)).toBe('7 h 30 min');
  });

  it('builds structured comparison rows, improved/attention observations, and medication doses', () => {
    const logs: SummaryLog[] = [
      // Previous week (2026-04-13 .. 2026-04-19)
      { date: '2026-04-13', energy: 5, sleepHours: 6, symptoms: ['Hinchazón', 'Fatiga'], symptomKeys: ['bloating', 'fatigue'] },
      { date: '2026-04-14', energy: 5.5, sleepHours: 6.2, symptoms: ['Hinchazón', 'Fatiga'], symptomKeys: ['bloating', 'fatigue'] },
      { date: '2026-04-15', energy: 5, sleepHours: 6.3, symptoms: ['Hinchazón', 'Fatiga'], symptomKeys: ['bloating', 'fatigue'] },
      { date: '2026-04-16', energy: 5.2, sleepHours: 6.1, symptoms: ['Hinchazón', 'Fatiga'], symptomKeys: ['bloating', 'fatigue'] },
      { date: '2026-04-17', energy: 5.3, sleepHours: 6.2, symptoms: ['Hinchazón'], symptomKeys: ['bloating'] },
      { date: '2026-04-18', energy: 5.2, sleepHours: 6.2, symptoms: [] },
      // Current week (2026-04-20 .. 2026-04-26)
      { date: '2026-04-20', energy: 7, sleepHours: 7.1, symptoms: ['Hinchazón', 'Fatiga'], symptomKeys: ['bloating', 'fatigue'] },
      { date: '2026-04-21', energy: 6.8, sleepHours: 7.1, symptoms: ['Hinchazón', 'Fatiga'], symptomKeys: ['bloating', 'fatigue'] },
      { date: '2026-04-22', energy: 6.6, sleepHours: 7.0, symptoms: ['Fatiga'], symptomKeys: ['fatigue'] },
      { date: '2026-04-23', energy: 6.8, sleepHours: 7.1, symptoms: [] },
      { date: '2026-04-24', energy: 6.9, sleepHours: 7.1, symptoms: [] },
      { date: '2026-04-25', energy: 6.7, sleepHours: 7.1, symptoms: [] },
    ];
    const s = buildWeeklySummary({
      logs,
      endDate: end,
      language: 'es',
      phaseOf: () => 'Follicular',
      medicationSummary: { taken: 7, total: 7, previousTaken: 5, previousTotal: 7 },
    });

    const energyRow = s.comparisonRows.find((r) => r.id === 'energy');
    expect(energyRow?.trend).toBe('improved');
    expect(energyRow?.previousDisplay).toBe('5,2/10');
    expect(energyRow?.currentDisplay).toBe('6,8/10');
    expect(energyRow?.currentText).toBe('Media');

    const sleepRow = s.comparisonRows.find((r) => r.id === 'sleep');
    expect(sleepRow?.trend).toBe('improved');

    const bloatingRow = s.comparisonRows.find((r) => r.symptomKey === 'bloating');
    expect(bloatingRow?.previousDisplay).toBe('5 de 6');
    expect(bloatingRow?.currentDisplay).toBe('2 de 6');
    expect(bloatingRow?.trend).toBe('improved');

    const medsRow = s.comparisonRows.find((r) => r.id === 'medications');
    expect(medsRow?.previousDisplay).toBe('5 de 7');
    expect(medsRow?.currentDisplay).toBe('7 de 7');
    expect(medsRow?.previousText).toBe('Mayoría');
    expect(medsRow?.currentText).toBe('Todas');
    expect(medsRow?.trend).toBe('improved');

    expect(s.observations.some((o) => o.category === 'improved' && o.id === 'energy-change')).toBe(true);
    expect(s.observations.some((o) => o.category === 'improved' && o.symptomKey === 'bloating')).toBe(true);
    expect(s.observations.some((o) => o.category === 'improved' && o.id === 'meds-improved')).toBe(true);
    expect(s.suggestedGoals.length).toBeGreaterThan(0);

    // No-numbers copy must not contain digits
    for (const obs of s.observations) {
      expect(obs.detailNoNumbers).not.toMatch(/\d/);
    }
  });

  it('supports month mode (30-day windows)', () => {
    const logs: SummaryLog[] = [
      { date: '2026-03-10', energy: 4, sleepHours: 6, symptoms: [] },
      { date: '2026-03-15', energy: 4, sleepHours: 6, symptoms: [] },
      { date: '2026-04-10', energy: 7, sleepHours: 7.5, symptoms: [] },
      { date: '2026-04-20', energy: 7, sleepHours: 7.5, symptoms: [] },
    ];
    const s = buildWeeklySummary({
      logs,
      endDate: end,
      periodDays: 30,
      language: 'es',
      phaseOf: () => 'Follicular',
    });
    expect(s.periodDays).toBe(30);
    expect(s.startDate).toBe('2026-03-28');
    expect(s.prevStartDate).toBe('2026-02-26');
    expect(s.prevEndDate).toBe('2026-03-27');
    expect(s.observations.some((o) => o.id === 'energy-change' && o.category === 'improved')).toBe(true);
  });

  it('adds a coverage caveat when evaluated days differ substantially between periods', () => {
    const logs: SummaryLog[] = [
      // Previous week: 6 logged days, 2 with headache (33%)
      { date: '2026-04-13', energy: 5, sleepHours: 7, symptoms: ['Dolor'] },
      { date: '2026-04-14', energy: 5, sleepHours: 7, symptoms: ['Dolor'] },
      { date: '2026-04-15', energy: 5, sleepHours: 7, symptoms: [] },
      { date: '2026-04-16', energy: 5, sleepHours: 7, symptoms: [] },
      { date: '2026-04-17', energy: 5, sleepHours: 7, symptoms: [] },
      { date: '2026-04-18', energy: 5, sleepHours: 7, symptoms: [] },
      // Current week: 2 logged days, 0 with headache (0%)
      { date: '2026-04-20', energy: 5, sleepHours: 7, symptoms: [] },
      { date: '2026-04-21', energy: 5, sleepHours: 7, symptoms: [] },
    ];
    const s = buildWeeklySummary({ logs, endDate: end, language: 'es', phaseOf: () => 'Follicular' });
    const obs = s.observations.find((o) => o.id === 'symptom-improved-dolor');
    expect(obs?.detail).toContain('La cobertura cambió entre ambos periodos (2 vs 6 días evaluados)');
  });
});
