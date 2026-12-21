import { describe, expect, it } from 'vitest';
import {
  longCycleCorrectionNote,
  longCycleDoctorQuestion,
  sanitizeLongCycleConfirmations,
} from './longCycleCheckIn';
import { sanitizeScreeningOverrides } from './screeningOverrides';
import { getMarkerExplainer, inspectLabCompatibility } from './markerExplainer';
import { sanitizeDiscoveryStateMap, insightSourceMeta } from './discoveryActions';
import { buildEvolution90 } from './evolution90';
import { sanitizeTrackingList, TRACKING_TEMPLATES } from '@/lib/tracking/types';
import { groupScreeningPlan, screeningPlan } from './screening';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';

function baseOverview(overrides: Partial<PMOSOverviewData> = {}): PMOSOverviewData {
  return {
    today: '2026-12-21',
    periodStarts: ['2026-07-01', '2026-08-05', '2026-09-10', '2026-10-12', '2026-11-11'],
    periodRuns: [],
    configuredCycleLength: 30,
    pregnancies: [],
    medications: [{ id: 'm1', name: 'Metformina', active: true, start_date: '2026-10-01' } as never],
    medLogs: [
      { date: '2026-11-01', taken: true } as never,
      { date: '2026-11-02', taken: false } as never,
    ],
    symptomTotals: [
      { date: '2026-11-01', total: 4 },
      { date: '2026-11-02', total: 0 },
    ],
    fastingGlucose: [],
    dailyLogs: [
      { date: '2026-11-01', sleep_hours: 7, energy_level: 3, symptoms: null },
      { date: '2026-11-02', sleep_hours: 8, energy_level: 4, symptoms: null },
    ],
    workoutDates: [],
    healthData: [],
    acne: [],
    hirsutism: [],
    waist: [],
    signs: [],
    hormonal: false,
    sideEffects: [],
    doseChanges: [{ medication_id: 'm1', date: '2026-11-15', dose: '1000 mg', weeks: 4 }],
    labs: [{ date: '2026-11-10', marker: 'hba1c', value: 5.5 }],
    bloodPressureDates: [],
    heightCm: 165,
    latestWeightKg: 65,
    latestBloodPressure: null,
    mealReadings: [],
    gapsExpected: false,
    ...overrides,
  } as PMOSOverviewData;
}

describe('Phase 3 · tracking templates', () => {
  it('includes all required Phase 3 templates and preserves reducedLog and changeKind', () => {
    const ids = TRACKING_TEMPLATES.map((t) => t.id);
    for (const needed of [
      'facial_hair',
      'hair_loss',
      'cravings',
      'rest',
      'mood',
      'metabolic_health',
      'irregular_bleeding',
      'treatment',
    ]) {
      expect(ids).toContain(needed);
    }
    const cleaned = sanitizeTrackingList([
      {
        id: 't1',
        templateId: 'treatment',
        title: 'Ajuste metformina',
        symptomKeys: ['bloating'],
        dataSources: ['symptoms', 'medications'],
        durationValue: 30,
        durationUnit: 'days',
        startDate: '2026-11-15',
        status: 'active',
        createdAt: '2026-11-15T00:00:00Z',
        reducedLog: true,
        changeKind: 'dose',
      },
    ]);
    expect(cleaned[0]?.reducedLog).toBe(true);
    expect(cleaned[0]?.changeKind).toBe('dose');
  });
});

describe('Phase 3 · long cycle check-in', () => {
  it('sanitizes dated confirmations and formats doctor question & correction note', () => {
    const list = sanitizeLongCycleConfirmations([
      { id: 'c1', date: '2026-12-21', kind: 'not_yet', cycleStart: '2026-10-01', daysWithoutPeriod: 81 },
      { id: 'bad', date: 'invalid', kind: 'not_yet', cycleStart: '2026-10-01' },
    ]);
    expect(list).toHaveLength(1);
    expect(list[0].kind).toBe('not_yet');
    expect(longCycleDoctorQuestion(81, '2026-10-01', 'es')).toContain('81');
    expect(longCycleCorrectionNote('es')).toContain('recalculará');
  });
});

describe('Phase 3 · agreed screening checks', () => {
  it('prioritizes clinician agreed date and marks external completed exam as awaiting_result', () => {
    const overrides = sanitizeScreeningOverrides({
      glucose: {
        agreedDueDate: '2027-02-01',
        source: 'clinician',
        pendingReview: true,
        history: [{ date: '2026-12-01', field: 'schedule', summary: 'Fecha acordada en consulta' }],
      },
      lipids: {
        externalCompletedDate: '2026-12-10',
        source: 'clinician',
      },
    });

    const plan = screeningPlan(
      {
        labs: [{ date: '2025-01-01', marker: 'hba1c', value: 5.5 }],
        bloodPressureDates: ['2026-11-01'],
        onMetformin: false,
        risk: { bmi: 24, highBloodPressure: false },
        overrides,
      },
      '2026-12-21',
    );
    const glucose = plan.find((p) => p.key === 'glucose')!;
    expect(glucose.due).toBe('2027-02-01');
    expect(glucose.agreedDateUsed).toBe(true);
    expect(glucose.pendingReview).toBe(true);
    expect(glucose.history).toHaveLength(1);

    const lipids = plan.find((p) => p.key === 'lipids')!;
    expect(lipids.status).toBe('awaiting_result');
    expect(lipids.externalCompletedDate).toBe('2026-12-10');

    const grouped = groupScreeningPlan(plan);
    expect(grouped.awaitingResult.map((x) => x.key)).toContain('lipids');
  });
});

describe('Phase 3 · marker explainer & compatibility', () => {
  it('identifies calculations, method-sensitive tests, incompatible units and missing ranges', () => {
    expect(getMarkerExplainer('homa_ir').kind).toBe('calculation');
    expect(getMarkerExplainer('fai').kind).toBe('calculation');
    expect(getMarkerExplainer('free_testosterone').methodSensitive).toBe(true);

    const compat = inspectLabCompatibility('fasting_glucose', [
      { date: '2026-10-01', unit: 'mg/dL', ref_low: 70, ref_high: 99, value: 92 },
      { date: '2026-11-01', unit: 'apples/L', ref_low: null, ref_high: null, value: 5 },
    ]);
    expect(compat.hasIncompatibleUnit).toBe(true);
    expect(compat.hasMixedUnits).toBe(true);
    expect(compat.missingRangeCount).toBe(1);
  });
});

describe('Phase 3 · 90-day SOMP evolution', () => {
  it('warns on sparse windows and lists dose changes without causal score', () => {
    const report = buildEvolution90(baseOverview());
    expect(report.coverageWarning).toBe('sparse_current');
    expect(report.current.symptomDaysObserved).toBe(2);
    expect(report.current.symptomDaysPresent).toBe(1);
    expect(report.current.medsTaken).toBe(1);
    expect(report.current.medsTotal).toBe(2);
    expect(report.treatmentChanges.some((t) => t.kind === 'dose')).toBe(true);
  });
});

describe('Phase 3 · discovery actions', () => {
  it('sanitizes saved/dismissed state and categorizes insight origin', () => {
    const map = sanitizeDiscoveryStateMap({
      'cycle-m1': { saved: true, dismissed: false, contextNote: 'Inicio de cambio' },
    });
    expect(map['cycle-m1'].saved).toBe(true);
    expect(insightSourceMeta('cycle-m1', 'es').category).toBe('Cambio reciente');
    expect(insightSourceMeta('glucose-med', 'es').category).toBe('Coincidencia');
  });
});
