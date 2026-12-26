import { describe, expect, it } from 'vitest';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import {
  hasPmosExplorerContext,
  qualitativeEnergyLabel,
  qualitativeHabitStatus,
  summarizeLatestGlucose,
  summarizeMostSevereSymptomToday,
  summarizePendingGlucoseControl,
  summarizePostMealGlucoseToday,
  summarizeTodayMedications,
  todayNumbersDisplayConfig,
} from './todaySummary';

const entry = (overrides: Partial<PMOSMetricEntry>): PMOSMetricEntry => ({
  id: 'm1',
  user_id: 'u1',
  date: '2026-12-06',
  glucose_mg_dl: null,
  glucose_context: null,
  insulin_uiu_ml: null,
  weight_kg: null,
  waist_cm: null,
  hip_cm: null,
  ...overrides,
});

describe('hasPmosExplorerContext', () => {
  it('enables SOMP/PMOS context for diagnosed, suspected, PMOS-goal, and default profiles', () => {
    expect(hasPmosExplorerContext({ diagnosis: 'yes' })).toBe(true);
    expect(hasPmosExplorerContext({ diagnosis: 'suspect' })).toBe(true);
    expect(hasPmosExplorerContext({ diagnosis: 'no', goal: 'pmos' })).toBe(true);
    expect(hasPmosExplorerContext({})).toBe(true);
  });

  it('hides SOMP/PMOS context when explicitly hidden or non-PMOS', () => {
    expect(hasPmosExplorerContext({ diagnosis: 'no', regularity: 'irregular' })).toBe(false);
    expect(hasPmosExplorerContext({ diagnosis: 'yes', pmosTools: 'hide' })).toBe(false);
  });
});

describe('todayNumbersDisplayConfig & qualitative helpers', () => {
  it('hides steps, sleep, watch prompt, and numeric counters when hideNumbers is active', () => {
    expect(todayNumbersDisplayConfig(true)).toEqual({
      showStepsAndSleep: false,
      showWatchConnect: false,
      showNumericHabits: false,
      showNumericEnergyProgress: false,
    });
    expect(todayNumbersDisplayConfig(false)).toEqual({
      showStepsAndSleep: true,
      showWatchConnect: true,
      showNumericHabits: true,
      showNumericEnergyProgress: true,
    });
  });

  it('formats qualitative habit and energy statuses without digits', () => {
    expect(qualitativeHabitStatus(0, 8, 'es')).toBe('Sin empezar');
    expect(qualitativeHabitStatus(3, 8, 'es')).toBe('En curso');
    expect(qualitativeHabitStatus(8, 8, 'es')).toBe('Completado');
    expect(qualitativeHabitStatus(0, 8, 'en')).toBe('Not started');
    expect(qualitativeHabitStatus(3, 8, 'en')).toBe('In progress');
    expect(qualitativeHabitStatus(8, 8, 'en')).toBe('Done');

    expect(qualitativeEnergyLabel(null, 'es')).toBe('Sin registro');
    expect(qualitativeEnergyLabel(2, 'es')).toBe('Energía baja');
    expect(qualitativeEnergyLabel(6, 'es')).toBe('Energía media');
    expect(qualitativeEnergyLabel(9, 'es')).toBe('Energía alta');
    expect(qualitativeEnergyLabel(null, 'en')).toBe('Not logged');
  });
});

describe('summarizePostMealGlucoseToday', () => {
  const today = '2026-12-06';

  it('shows today post-meal glucose with slot and interval, ignoring fasting or other dates', () => {
    const res = summarizePostMealGlucoseToday(
      [
        entry({ date: '2026-12-05', glucose_context: 'post_meal', glucose_mg_dl: 150, meal_slot: 'dinner' }),
        entry({ date: today, glucose_context: 'fasting', glucose_mg_dl: 92 }),
        entry({
          date: today,
          glucose_context: 'post_meal',
          glucose_mg_dl: 118.4,
          meal_slot: 'breakfast',
          meal_label: 'Avena con chía',
          minutes_after_meal: 120,
        }),
      ],
      today,
      'es',
    );
    expect(res).toEqual({
      hasReadings: true,
      count: 1,
      latestMgDl: 118,
      hasDoneMealWithoutGlucose: false,
      summary: '118 mg/dL · Desayuno (2 h)',
    });
  });

  it('includes extra count when multiple post-meal readings exist today and falls back to meal_label', () => {
    const res = summarizePostMealGlucoseToday(
      [
        entry({ date: today, glucose_context: 'post_meal', glucose_mg_dl: 115, meal_slot: 'breakfast', minutes_after_meal: 60 }),
        entry({ date: today, glucose_context: 'post_meal', glucose_mg_dl: 132, meal_slot: null, meal_label: 'Tostada', minutes_after_meal: 120 }),
      ],
      today,
      'en',
    );
    expect(res.count).toBe(2);
    expect(res.summary).toBe('132 mg/dL · Tostada (2 h) +1');
  });

  it('names the meal but not the reading in no-numbers mode', () => {
    const readings = [
      entry({ date: today, glucose_context: 'post_meal', glucose_mg_dl: 115, meal_slot: 'lunch' }),
      entry({ date: today, glucose_context: 'post_meal', glucose_mg_dl: 132, meal_slot: 'breakfast', minutes_after_meal: 120 }),
    ];
    expect(summarizePostMealGlucoseToday(readings, today, 'es', [], true).summary).toBe('Registrada · Desayuno');
    expect(summarizePostMealGlucoseToday(readings, today, 'en', [], true).summary).toBe('Logged · Breakfast');
  });

  it('highlights a completed meal awaiting post-meal glucose when no reading exists yet today', () => {
    const res = summarizePostMealGlucoseToday([], today, 'es', [{ slot: 'breakfast', title: 'Huevos con espinaca' }]);
    expect(res).toEqual({
      hasReadings: false,
      count: 0,
      latestMgDl: null,
      hasDoneMealWithoutGlucose: true,
      summary: 'Desayuno hecho · sin glucosa',
    });
  });

  it('returns empty state when neither readings nor completed meals exist today', () => {
    expect(summarizePostMealGlucoseToday([], today, 'en')).toEqual({
      hasReadings: false,
      count: 0,
      latestMgDl: null,
      hasDoneMealWithoutGlucose: false,
      summary: 'No readings today',
    });
  });
});

describe('summarizeLatestGlucose', () => {
  const today = '2026-12-06';

  it('formats latest post-meal glucose with slot and minutes after meal', () => {
    const res = summarizeLatestGlucose(
      [
        entry({ id: '1', date: '2026-12-05', glucose_context: 'fasting', glucose_mg_dl: 91 }),
        entry({
          id: '2',
          date: today,
          glucose_context: 'post_meal',
          glucose_mg_dl: 124.2,
          meal_slot: 'breakfast',
          minutes_after_meal: 60,
        }),
      ],
      today,
      'es',
    );
    expect(res).toEqual({
      hasReading: true,
      mgDl: 124,
      valueLabel: '124 mg/dL',
      contextLabel: 'post-desayuno, 60 min después',
      dateLabel: null,
      isToday: true,
      date: today,
    });
  });

  it('picks the most recent glucose reading from earlier days with relative/short date and ignores weight-only rows', () => {
    const res = summarizeLatestGlucose(
      [
        entry({ id: '1', date: '2026-12-05', glucose_context: 'fasting', glucose_mg_dl: 94 }),
        entry({ id: '2', date: today, weight_kg: 68, glucose_mg_dl: null }),
      ],
      today,
      'es',
    );
    expect(res).toEqual({
      hasReading: true,
      mgDl: 94,
      valueLabel: '94 mg/dL',
      contextLabel: 'en ayunas',
      dateLabel: 'ayer',
      isToday: false,
      date: '2026-12-05',
    });
  });

  it('handles meal_label fallback and empty entries', () => {
    const withLabel = summarizeLatestGlucose(
      [entry({ date: today, glucose_context: 'post_meal', glucose_mg_dl: 130, meal_label: 'Avena', minutes_after_meal: 120 })],
      today,
      'en',
    );
    expect(withLabel.contextLabel).toBe('after Avena, 120 min after');

    expect(summarizeLatestGlucose([], today, 'es')).toMatchObject({
      hasReading: false,
      mgDl: null,
      valueLabel: 'Sin lecturas',
    });
  });
});

describe('summarizeTodayMedications', () => {
  it('handles no scheduled doses, partial adherence with next dose, and all doses taken', () => {
    expect(summarizeTodayMedications([], () => false, 'es')).toEqual({
      total: 0,
      taken: 0,
      status: 'none',
      label: 'Sin tomas hoy',
      detail: 'Configura tu pauta si lo necesitas',
    });

    const doses = [
      { med: { id: 'm1', name: 'Metformina' }, time: '08:00' },
      { med: { id: 'm1', name: 'Metformina' }, time: '20:00' },
    ];
    expect(summarizeTodayMedications(doses, (_id, time) => time === '08:00', 'es')).toEqual({
      total: 2,
      taken: 1,
      status: 'pending',
      label: '1 de 2 tomadas',
      detail: 'Próxima: Metformina (20:00)',
    });

    expect(summarizeTodayMedications(doses, () => true, 'en')).toEqual({
      total: 2,
      taken: 2,
      status: 'all_done',
      label: '2 of 2 taken',
      detail: 'All caught up',
    });
  });
});

describe('summarizeMostSevereSymptomToday', () => {
  it('selects the highest severity symptom and notes ties or additional symptoms', () => {
    expect(
      summarizeMostSevereSymptomToday(
        { symptom_scores: { acne: 1, fatigue: 3, bloating: 2 } },
        'es',
      ),
    ).toEqual({
      status: 'active',
      severity: 3,
      label: 'Cansancio · Severo',
      detail: '+2 más registrados',
    });

    expect(
      summarizeMostSevereSymptomToday(
        { symptom_scores: { acne: 2, fatigue: 2, bloating: 1 } },
        'en',
      ),
    ).toEqual({
      status: 'active',
      severity: 2,
      label: 'Acne · Moderate',
      detail: '+1 at same level',
    });
  });

  it('distinguishes explicit zero ratings from unrated days', () => {
    expect(summarizeMostSevereSymptomToday({ symptom_scores: { acne: 0, fatigue: 0 } }, 'es')).toEqual({
      status: 'none',
      severity: null,
      label: 'Sin molestias hoy',
      detail: null,
    });
    expect(summarizeMostSevereSymptomToday(null, 'es')).toEqual({
      status: 'unrated',
      severity: null,
      label: 'Sin registrar hoy',
      detail: 'Toca para evaluar síntomas',
    });
  });
});

describe('summarizePendingGlucoseControl', () => {
  const today = '2026-12-06';

  it('returns notice when glucose screening is due or upcoming within 7 days', () => {
    expect(
      summarizePendingGlucoseControl(
        { labs: [{ date: '2025-12-10', marker: 'hba1c', value: 5.4 }], bloodPressureDates: [], onMetformin: false },
        today,
        'es',
      ),
    ).toEqual({
      status: 'soon',
      message: 'Tienes un control de glucosa pendiente esta semana',
      href: '/pmos?tab=labs',
    });

    expect(
      summarizePendingGlucoseControl(
        { labs: [{ date: '2025-12-06', marker: 'fasting_glucose', value: 92 }], bloodPressureDates: [], onMetformin: false },
        today,
        'es',
      ),
    ).toEqual({
      status: 'due',
      message: 'Tienes un control de glucosa pendiente hoy',
      href: '/pmos?tab=labs',
    });
  });

  it('returns null when glucose screening is not due within 7 days, is ok, or was never logged', () => {
    expect(
      summarizePendingGlucoseControl(
        { labs: [{ date: '2025-12-20', marker: 'hba1c', value: 5.4 }], bloodPressureDates: [], onMetformin: false },
        today,
        'es',
      ),
    ).toBeNull();

    expect(
      summarizePendingGlucoseControl(
        { labs: [{ date: '2026-10-01', marker: 'hba1c', value: 5.3 }], bloodPressureDates: [], onMetformin: false },
        today,
        'es',
      ),
    ).toBeNull();

    expect(
      summarizePendingGlucoseControl(
        { labs: [], bloodPressureDates: [], onMetformin: false },
        today,
        'es',
      ),
    ).toBeNull();
  });
});

describe('summarizePendingGlucoseControl with clinician dates', () => {
  const input = {
    labs: [{ date: '2023-01-10', marker: 'hba1c', value: 5.2 }],
    bloodPressureDates: [],
    onMetformin: false,
  };
  const today = '2026-12-23';

  it('is due without an agreement', () => {
    expect(summarizePendingGlucoseControl(input, today, 'es')?.status).toBe('due');
  });

  it('waits for a later agreed date or a pending result', () => {
    expect(summarizePendingGlucoseControl({ ...input, overrides: { glucose: { agreedDueDate: '2027-06-01' } } }, today, 'es')).toBeNull();
    expect(summarizePendingGlucoseControl({ ...input, overrides: { glucose: { externalCompletedDate: '2026-12-20' } } }, today, 'es')).toBeNull();
  });
});
