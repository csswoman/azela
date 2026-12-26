import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addMonthsISO,
  daysSinceLastVisit,
  extractFollowUpDate,
  inferFollowUpAction,
  readContinuityState,
  sortQuestionsByPriority,
  summarizeChangesSince,
  trackingHrefForTask,
} from './visitContinuity';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';

const baseOverview: PMOSOverviewData = {
  today: '2026-12-21',
  periodStarts: ['2026-11-28', '2026-10-20'],
  periodRuns: [],
  medications: [{ id: 'med-1', user_id: 'user-1', name: 'Metformina', dose: '850 mg', times: ['08:00'], reminders: false, notes: null, active: true }],
  medLogs: [],
  symptomTotals: [{ date: '2026-12-10', total: 2 }, { date: '2026-10-01', total: 3 }],
  fastingGlucose: [],
  bloodPressureDates: [],
  latestBloodPressure: null,
  heightCm: null,
  latestWeightKg: null,
  labs: [{ date: '2026-12-05', marker: 'hba1c', value: 5.4 }, { date: '2026-09-01', marker: 'tsh', value: 2.1 }],
  dailyLogs: [],
  signs: [],
  mealReadings: [],
  workoutDates: [],
  healthData: [],
  acne: [{ date: '2026-12-12', value: 2 }],
  hirsutism: [],
  waist: [],
  doseChanges: [{ medication_id: 'med-1', date: '2026-12-02', dose: '850 mg', weeks: 8 }],
  sideEffects: [{ medication_id: 'med-1', date: '2026-12-04', effect: 'nausea', severity: 1 }],
  hormonal: false,
  gapsExpected: false,
  pregnancies: [],
  goal: null,
};

describe('visitContinuity', () => {
  it('infers concrete follow-up actions from indications', () => {
    expect(inferFollowUpAction('Realizar análisis solicitado de glucosa', 'study_request')).toBe('reminder');
    expect(inferFollowUpAction('Registrar nuevo tratamiento con inositol', 'medication_adjustment')).toBe('medication');
    expect(inferFollowUpAction('Observar evolución del acné', 'general_indication')).toBe('tracking');
    expect(inferFollowUpAction('Volver en tres meses', 'general_indication')).toBe('appointment');
    expect(inferFollowUpAction('Llevar resultados de laboratorio', 'general_indication')).toBe('link_lab');
  });

  it('extracts follow-up dates from explicit field or Spanish/English text', () => {
    expect(extractFollowUpDate('Volver en tres meses', '2026-12-21')).toBe('2027-03-21');
    expect(extractFollowUpDate('Return in 6 months', '2026-12-21')).toBe('2027-06-21');
    expect(extractFollowUpDate('Control', '2026-12-21', '2027-02-15')).toBe('2027-02-15');
    expect(addMonthsISO('2026-01-15', 3)).toBe('2026-04-15');
  });

  it('routes acne tracking tasks to skincare and others to daily log', () => {
    expect(trackingHrefForTask('Observar evolución del acné')).toBe('/skincare');
    expect(trackingHrefForTask('Observar cansancio')).toBe('/log');
  });

  it('sorts high-priority questions first, then explicit order', () => {
    const sorted = sortQuestionsByPriority(
      [
        { id: 'q1', created_at: '2026-12-01' },
        { id: 'q2', created_at: '2026-12-02' },
        { id: 'q3', created_at: '2026-12-03' },
      ],
      {
        q1: { priority: 'normal', order: 0 },
        q2: { priority: 'high', order: 2 },
        q3: { priority: 'high', order: 1 },
      },
    );
    expect(sorted.map((q) => q.id)).toEqual(['q3', 'q2', 'q1']);
  });

  it('summarizes changes since the last appointment and respects hideNumbers', () => {
    const items = summarizeChangesSince(baseOverview, '2026-11-20', 'es', false);
    expect(items.map((i) => i.id)).toEqual(['labs', 'periods', 'doses', 'side_effects', 'acne', 'symptoms']);
    expect(items.find((i) => i.id === 'labs')?.label).toBe('1 análisis nuevo');

    const hidden = summarizeChangesSince(baseOverview, '2026-11-20', 'es', true);
    expect(hidden.find((i) => i.id === 'labs')?.label).toBe('Nuevos análisis registrados');
    expect(hidden.find((i) => i.id === 'doses')?.detail).not.toContain('850');
  });

  it('computes clamped days since last visit', () => {
    expect(daysSinceLastVisit('2026-12-11', '2026-12-21')).toBe(11);
    expect(daysSinceLastVisit('2026-12-21', '2026-12-21')).toBe(1);
    expect(daysSinceLastVisit('2025-01-01', '2026-12-21')).toBe(180);
  });
});

describe('saved state', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads state saved before feedback existed', () => {
    const saved = JSON.stringify({ concernsByVisit: {}, questionMeta: {}, tasks: [{ id: 't1' }] });
    vi.stubGlobal('window', { localStorage: { getItem: () => saved } });
    expect(readContinuityState('u')).toMatchObject({ tasks: [{ id: 't1' }], feedbackByVisit: {} });
  });
});
