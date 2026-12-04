import { describe, expect, it } from 'vitest';
import { Mood, type DailyLog } from '@/types';
import { cyclesFromStarts } from './cycleEngine';
import {
  bestEnergyPhase, buildInsights, buildPatternDays, cycleBars, median, moodScore, phaseAverages, phaseLocator, symptomStats,
} from './patterns';

const estimate = { periodLength: 5, ovulationDay: 15 };
const log = (date: string, extra: Partial<DailyLog>): DailyLog => ({
  id: date, user_id: 'u', date, mood: null, energy_level: null, sleep_hours: null, sleep_quality: null,
  symptoms: [], notes: null, created_at: date, ...extra,
});

describe('phaseLocator', () => {
  const locate = phaseLocator(['2026-11-01'], estimate);
  it('returns no phase before the first logged period', () => {
    expect(locate('2026-10-31')).toEqual({ phase: null, cycleDay: null });
  });
  it('maps cycle days to phases', () => {
    expect(locate('2026-11-01')).toEqual({ phase: 'menstrual', cycleDay: 1 });
    expect(locate('2026-11-06')).toEqual({ phase: 'follicular', cycleDay: 6 });
    expect(locate('2026-11-15').phase).toBe('ovulation');
    expect(locate('2026-11-16').phase).toBe('ovulation');
    expect(locate('2026-11-17').phase).toBe('luteal');
  });
});

describe('moodScore', () => {
  it('maps moods to 1-5 and unknown values to null', () => {
    expect(moodScore(Mood.ROUGH)).toBe(1);
    expect(moodScore(Mood.GREAT)).toBe(5);
    expect(moodScore('Other')).toBeNull();
    expect(moodScore(null)).toBeNull();
  });
});

describe('patterns pipeline', () => {
  const today = new Date(2026, 10, 30); // 30 Nov
  const locate = phaseLocator(['2026-11-01'], estimate);
  const logs = [
    ...['01', '02', '03'].map((d) => log(`2026-11-${d}`, { energy_level: 3, sleep_hours: 7.5, mood: Mood.DOWN })),
    ...['06', '07', '08', '09'].map((d) => log(`2026-11-${d}`, { energy_level: 7, sleep_hours: 7.5, mood: Mood.GOOD })),
    ...['20', '21', '22'].map((d) => log(`2026-11-${d}`, { energy_level: 5, sleep_hours: 6.5 })),
  ];
  const days = buildPatternDays(logs, new Set(['2026-11-25']), locate, 30, today);
  const avgs = phaseAverages(days);

  it('builds one day per range day ending today', () => {
    expect(days).toHaveLength(30);
    expect(days[0].iso).toBe('2026-11-01');
    expect(days[29].iso).toBe('2026-11-30');
    expect(days.filter((d) => d.logged)).toHaveLength(11);
  });

  it('averages each metric per phase', () => {
    expect(avgs.menstrual.energy).toEqual({ avg: 3, count: 3 });
    expect(avgs.follicular.mood.avg).toBe(4);
    expect(avgs.ovulation.energy.avg).toBeNull();
  });

  it('picks the best energy phase only when phases can be compared', () => {
    expect(bestEnergyPhase(avgs)).toEqual({ phase: 'follicular', avg: 7 });
    expect(bestEnergyPhase(phaseAverages(days.filter((d) => d.phase === 'menstrual')))).toBeNull();
  });

  it('counts symptoms by severity and finds early-cycle concentration', () => {
    const entries = ['01', '02', '03', '06'].map((d, i) => ({
      date: `2026-11-${d}`,
      symptom_scores: i < 3 ? { cramps: (i + 1) as 1 | 2 | 3 } : { acne: 1 as const },
      acne: 0, fatigue: 0, hirsutism: 0, hair_loss: 0, mood_swings: 0, bloating: 0,
    }));
    const stats = symptomStats(entries, days);
    expect(stats[0]).toMatchObject({ key: 'cramps', days: 3, bySeverity: { 1: 1, 2: 1, 3: 1 }, topPhase: 'menstrual' });
    const insights = buildInsights(avgs, stats);
    expect(insights.map((i) => i.kind)).toEqual(['energy', 'symptomEarly', 'sleep']);
    expect(insights[0]).toMatchObject({ high: 'follicular', low: 'menstrual' });
    expect(insights[1]).toMatchObject({ key: 'cramps', firstDays: 3 });
    expect(insights[2]).toMatchObject({ less: 'luteal', minutes: 60 });
  });

  it('counts older quick-log symptoms without an intensity, once per day', () => {
    const legacy = [
      log('2026-11-01', { symptoms: ['Mild Cramps', 'Energy Crash After Meals'] }),
      log('2026-11-02', { symptoms: ['Mild Cramps'] }),
    ];
    const rated = [{ date: '2026-11-02', symptom_scores: { cramps: 2 as const }, acne: 0, fatigue: 0, hirsutism: 0, hair_loss: 0, mood_swings: 0, bloating: 0 }];
    const stats = symptomStats(rated, days, legacy);
    expect(stats.find((s) => s.key === 'cramps')).toMatchObject({ days: 2, bySeverity: { 0: 1, 1: 0, 2: 1, 3: 0 } });
    expect(stats.find((s) => s.key === 'Energy Crash After Meals')?.days).toBe(1);
  });

  it('counts explicit zeros in the observation denominator and ignores unrecorded days', () => {
    const base = { acne: 0, fatigue: 0, hirsutism: 0, hair_loss: 0, mood_swings: 0, bloating: 0 };
    const rated = [
      { ...base, date: '2026-11-01', symptom_scores: { cramps: 2 as const } },
      { ...base, date: '2026-11-02', symptom_scores: { cramps: 0 as const } },
      { ...base, date: '2026-11-03', symptom_scores: {} },
    ];
    const legacy = [log('2026-11-02', { symptoms: ['Mild Cramps'] }), log('2026-11-04', { symptoms: ['Mild Cramps'] })];

    expect(symptomStats(rated, days, legacy)).toMatchObject([
      { key: 'cramps', days: 2, evaluatedDays: 3, bySeverity: { 0: 1, 1: 0, 2: 1, 3: 0 } },
    ]);
  });

  it('flags cycles outside 21-35 days only when two or more do', () => {
    const one = cycleBars([{ start: '2026-01-01', length: 30 }, { start: '2026-02-01', length: 50 }]);
    expect(buildInsights(avgs, [], one).some((i) => i.kind === 'cycles')).toBe(false);
    const two = cycleBars([{ start: '2026-01-01', length: 18 }, { start: '2026-02-01', length: 50 }, { start: '2026-04-01', length: 30 }]);
    expect(buildInsights(phaseAverages([]), [], two)).toEqual([{ kind: 'cycles', outside: 2, total: 3, longest: 50 }]);
  });
});

describe('cycle bars', () => {
  it('keeps start dates and flags long cycles', () => {
    const cycles = cyclesFromStarts(['2026-03-01', '2026-05-03', '2026-06-09']);
    expect(cycleBars(cycles)).toEqual([
      { start: '2026-03-01', length: 63, status: 'long' },
      { start: '2026-05-03', length: 37, status: 'long' },
    ]);
    expect(cycleBars([{ start: '2026-01-01', length: 28 }, { start: '2026-02-01', length: 19 }]).map((c) => c.status)).toEqual(['typical', 'short']);
    expect(median([63, 37, 76, 39])).toBe(51);
  });
});
