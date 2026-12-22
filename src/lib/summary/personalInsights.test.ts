import { describe, expect, it } from 'vitest';
import { DEFAULT_CARE_PREFS } from '@/lib/carePrefs';
import { resolveCareProgressRange } from '@/lib/summary/careProgress';
import {
  DEFAULT_INSIGHT_PREFS,
  MIN_DAYS_PER_PHASE,
  buildPersonalInsights,
  dismissInsight,
  resolveOrderedShortcuts,
  restoreDismissedInsights,
  togglePinInsight,
  type PersonalInsightsInput,
} from '@/lib/summary/personalInsights';
import type { MealIntakeRecord } from '@/lib/nutrition/mealIntake';
import type { DailyLog } from '@/types';

const range = resolveCareProgressRange('month', '2026-04-20', 0);

function makeMeal(id: string, date: string, title: string, status: MealIntakeRecord['status'] = 'confirmed'): MealIntakeRecord {
  return {
    id,
    created_at: `${date}T12:00:00Z`,
    consumed_date: date,
    status,
    title,
    thumbnail: null,
    result: null,
    raw: null,
  };
}

function makeDailyLog(date: string, energy: number): DailyLog {
  return {
    id: `log-${date}`,
    user_id: 'u1',
    date,
    mood: null,
    energy_level: energy,
    sleep_hours: null,
    sleep_quality: null,
    symptoms: [],
    notes: null,
    created_at: `${date}T20:00:00Z`,
  };
}

function baseInput(overrides: Partial<PersonalInsightsInput> = {}): PersonalInsightsInput {
  return {
    range,
    periodLabel: '1 abr – 20 abr',
    movement: {
      sessions: 4,
      prevSessions: 3,
      activeDays: 4,
      prevActiveDays: 3,
      minutes: 120,
      prevMinutes: 90,
      knownDistanceKm: null,
      prevKnownDistanceKm: null,
      exerciseEvolution: [],
      recordsCount: 0,
      qualitative: 'Constante',
      qualitativePrev: 'Constante',
      hasData: true,
    },
    skincare: {
      scheduled: 10,
      completed: 8,
      partial: 1,
      skipped: 0,
      unlogged: 1,
      prevScheduled: 10,
      prevCompleted: 6,
      slots: [
        {
          time: 'morning',
          habitId: 'h-am',
          habitName: 'AM',
          scheduled: 5,
          completed: 4,
          partial: 1,
          skipped: 0,
          unlogged: 0,
          pending: 0,
          qualitative: 'Casi siempre',
        },
        {
          time: 'evening',
          habitId: 'h-pm',
          habitName: 'PM',
          scheduled: 5,
          completed: 4,
          partial: 0,
          skipped: 0,
          unlogged: 1,
          pending: 0,
          qualitative: 'Casi siempre',
        },
      ],
      qualitative: 'Casi siempre',
      qualitativePrev: 'Parcial',
      emptyReason: null,
    },
    mealIntakes: [
      makeMeal('m1', '2026-04-02', 'Ensalada de tomate'),
      makeMeal('m2', '2026-04-05', 'Ensalada de tomate'),
      makeMeal('m3', '2026-04-07', 'Sopa de verduras'),
    ],
    dailyLogs: [],
    workoutDates: [],
    cycleContext: {
      periodStarts: ['2026-04-01'],
      cycleLength: 28,
      allowPhaseInsights: true,
    },
    carePrefs: { ...DEFAULT_CARE_PREFS },
    hideNumbers: false,
    hidePredictions: false,
    difficultDay: false,
    insightPrefs: { ...DEFAULT_INSIGHT_PREFS },
    language: 'es',
    ...overrides,
  };
}

describe('personalInsights (bloque 12)', () => {
  it('calcula receta más repetida, constancia AM/PM y minutos comparados con cobertura y enlace', () => {
    const items = buildPersonalInsights(baseInput());
    const topMeal = items.find((i) => i.kind === 'top_meal');
    const skin = items.find((i) => i.kind === 'skincare_consistency');
    const mov = items.find((i) => i.kind === 'movement_minutes');

    expect(topMeal?.title).toContain('Ensalada de tomate');
    expect(topMeal?.body).toContain('2 veces');
    expect(topMeal?.href).toBe('/nutrition');
    expect(topMeal?.coverage).toContain('3');

    expect(skin?.body).toContain('AM: 4/5');
    expect(skin?.body).toContain('PM: 4/5');
    expect(skin?.href).toBe('/skincare');

    expect(mov?.body).toContain('120 min');
    expect(mov?.body).toContain('90 min');
    expect(mov?.href).toBe('/routines');
  });

  it('un cambio o borrado de datos modifica la observación resultante', () => {
    const withMeals = buildPersonalInsights(baseInput());
    expect(withMeals.some((i) => i.kind === 'top_meal')).toBe(true);

    // Borrar una repetición hace que ya no sea comida repetida
    const afterDelete = buildPersonalInsights(
      baseInput({
        mealIntakes: [makeMeal('m1', '2026-04-02', 'Ensalada de tomate'), makeMeal('m3', '2026-04-07', 'Sopa de verduras')],
      }),
    );
    expect(afterDelete.some((i) => i.kind === 'top_meal')).toBe(false);

    // Ignora análisis preliminares no confirmados
    const withPreliminary = buildPersonalInsights(
      baseInput({
        mealIntakes: [
          makeMeal('m1', '2026-04-02', 'Ensalada de tomate'),
          makeMeal('m2', '2026-04-05', 'Ensalada de tomate', 'preliminary'),
        ],
      }),
    );
    expect(withPreliminary.some((i) => i.kind === 'top_meal')).toBe(false);
  });

  it('con dos días aislados no aparece ningún patrón de ciclo ni cruce de energía/actividad', () => {
    const items = buildPersonalInsights(
      baseInput({
        dailyLogs: [makeDailyLog('2026-04-02', 3), makeDailyLog('2026-04-10', 5)],
        workoutDates: ['2026-04-10'],
      }),
    );
    expect(items.some((i) => i.kind === 'cycle_phase_energy')).toBe(false);
    expect(items.some((i) => i.kind === 'energy_activity_overlap')).toBe(false);
  });

  it('emite observación de ciclo solo con al menos MIN_DAYS_PER_PHASE en dos fases distintas', () => {
    expect(MIN_DAYS_PER_PHASE).toBeGreaterThanOrEqual(3);
    const items = buildPersonalInsights(
      baseInput({
        dailyLogs: [
          // Fase menstrual (días 1-3)
          makeDailyLog('2026-04-01', 2),
          makeDailyLog('2026-04-02', 2),
          makeDailyLog('2026-04-03', 3),
          // Fase folicular (días 7-9)
          makeDailyLog('2026-04-07', 4),
          makeDailyLog('2026-04-08', 5),
          makeDailyLog('2026-04-09', 4),
        ],
      }),
    );
    const cycleObs = items.find((i) => i.kind === 'cycle_phase_energy');
    expect(cycleObs).toBeDefined();
    expect(cycleObs?.usesCyclePhase).toBe(true);
    expect(cycleObs?.body).toContain('fase folicular');
    expect(cycleObs?.body).toContain('fase menstrual');
  });

  it('cuando se ocultan predicciones sigue mostrando constancia sin referencias a fases', () => {
    const items = buildPersonalInsights(
      baseInput({
        hidePredictions: true,
        dailyLogs: [
          makeDailyLog('2026-04-01', 2),
          makeDailyLog('2026-04-02', 2),
          makeDailyLog('2026-04-03', 3),
          makeDailyLog('2026-04-07', 4),
          makeDailyLog('2026-04-08', 5),
          makeDailyLog('2026-04-09', 4),
        ],
      }),
    );
    expect(items.some((i) => i.usesCyclePhase)).toBe(false);
    expect(items.some((i) => i.kind === 'skincare_consistency')).toBe(true);
    expect(items.some((i) => i.kind === 'movement_minutes')).toBe(true);
    expect(items.every((i) => !/fase|ovulación|menstrual|lútea|folicular/i.test(`${i.title} ${i.body}`))).toBe(true);
  });

  it('respeta módulos ocultos, modo día difícil y desactivar sugerencias', () => {
    const hiddenSkin = buildPersonalInsights(
      baseInput({ carePrefs: { ...DEFAULT_CARE_PREFS, skinEnabled: false } }),
    );
    expect(hiddenSkin.some((i) => i.kind === 'skincare_consistency')).toBe(false);

    const disabled = buildPersonalInsights(
      baseInput({ insightPrefs: { ...DEFAULT_INSIGHT_PREFS, enabled: false } }),
    );
    expect(disabled).toHaveLength(0);

    const difficult = buildPersonalInsights(
      baseInput({
        difficultDay: true,
        dailyLogs: [
          makeDailyLog('2026-04-01', 2),
          makeDailyLog('2026-04-02', 2),
          makeDailyLog('2026-04-03', 3),
          makeDailyLog('2026-04-07', 4),
          makeDailyLog('2026-04-08', 5),
          makeDailyLog('2026-04-09', 4),
        ],
        workoutDates: ['2026-04-07', '2026-04-08', '2026-04-09'],
      }),
    );
    expect(difficult.some((i) => i.kind === 'cycle_phase_energy')).toBe(false);
    expect(difficult.some((i) => i.kind === 'energy_activity_overlap')).toBe(false);
  });

  it('permite fijar, descartar y restaurar observaciones', () => {
    let prefs = togglePinInsight(DEFAULT_INSIGHT_PREFS, 'movement_minutes');
    const pinnedFirst = buildPersonalInsights(baseInput({ insightPrefs: prefs }));
    expect(pinnedFirst[0].id).toBe('movement_minutes');
    expect(pinnedFirst[0].pinned).toBe(true);

    prefs = dismissInsight(prefs, 'movement_minutes');
    const afterDismiss = buildPersonalInsights(baseInput({ insightPrefs: prefs }));
    expect(afterDismiss.some((i) => i.id === 'movement_minutes')).toBe(false);

    prefs = restoreDismissedInsights(prefs);
    const afterRestore = buildPersonalInsights(baseInput({ insightPrefs: prefs }));
    expect(afterRestore.some((i) => i.id === 'movement_minutes')).toBe(true);
  });

  it('resolveOrderedShortcuts respeta módulos ocultos y no reordena por sorpresa', () => {
    const base = [
      { id: 'nutrition', module: 'nutrition' as const, href: '/nutrition' },
      { id: 'movement', module: 'movement' as const, href: '/routines' },
      { id: 'skin', module: 'skin' as const, href: '/skincare' },
    ];
    const { ordered, suggestedFrequent } = resolveOrderedShortcuts(
      base,
      { ...DEFAULT_CARE_PREFS, movementEnabled: false },
      { skin: 5 },
    );
    // El orden elegido (nutrition, skin) no cambia por sorpresa
    expect(ordered.map((i) => i.id)).toEqual(['nutrition', 'skin']);
    expect(suggestedFrequent?.id).toBe('skin');
  });
});
