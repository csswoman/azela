import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';

const h = vi.hoisted(() => ({ hide: true, labs: [] as unknown[], metrics: [] as unknown[] }));
vi.mock('@/hooks/useDisplayPrefs', () => ({ useDisplayPrefs: () => ({ hideNumbers: h.hide }) }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/hooks/useLabResults', () => ({
  useLabResults: () => ({ results: h.labs, loading: false, saving: false, error: null, add: vi.fn(), addMany: vi.fn(), remove: vi.fn() }),
}));
vi.mock('@/hooks/useTreatmentAnchors', () => ({ useTreatmentAnchors: () => ({ anchors: [] }) }));
vi.mock('@/hooks/usePMOSMetrics', () => ({
  usePMOSMetrics: () => ({ entries: h.metrics, healthWeights: [], loading: false, saving: false, error: null, mealColumns: true, add: vi.fn(), update: vi.fn(), remove: vi.fn() }),
}));
vi.mock('@/hooks/useMealAnalyses', () => ({ useMealAnalyses: () => ({ items: [], available: false }) }));
vi.mock('./useDoctorQuestion', () => ({ useDoctorQuestion: () => ({ state: {}, ask: vi.fn() }) }));
vi.mock('./LabScanDialog', () => ({ default: () => null }));
vi.mock('@/i18n/LanguageContext', () => ({ useLanguage: () => ({ language: 'es' }) }));
vi.mock('@/hooks/useGuest', () => ({ useGuest: () => ({ isGuest: false }) }));
vi.mock('@/hooks/usePMOSSymptoms', () => ({ usePMOSSymptoms: () => ({ todayEntry: null, loading: false }) }));
vi.mock('@/hooks/useMedications', () => ({
  localDateString: () => '2026-12-26',
  useMedications: () => ({
    loading: false, setTaken: vi.fn(), isTaken: (id: string) => id === 'a',
    todayDoses: [{ med: { id: 'a', name: 'Metformina' }, time: '08:00' }, { med: { id: 'b', name: 'Inositol' }, time: '20:00' }],
  }),
}));
vi.mock('@/hooks/useRecordsRevision', () => ({ useRecordsRevision: () => 0 }));
vi.mock('@/hooks/useTodayCheckin', () => ({ TODAY_CHANGED_EVENT: 'today-changed' }));
vi.mock('@/services/plannerService', () => ({ loadDay: vi.fn() }));

import { PmosTodayBar } from '@/features/dashboard/components/PmosTodayBar';
import BodyMetricsSection from './BodyMetricsSection';
import { Evolution90Card } from './Evolution90Card';
import LabResultsSection from './LabResultsSection';
import { MealGlucoseCard } from './MealGlucoseCard';

const today = '2026-12-26';
const text = (el: React.ReactElement) => renderToStaticMarkup(el);
const overview = {
  today, periodStarts: [], periodRuns: [], medications: [], medLogs: [], symptomTotals: [], fastingGlucose: [], bloodPressureDates: [],
  latestBloodPressure: null, heightCm: null, latestWeightKg: null, dailyLogs: [], signs: [], workoutDates: [], healthData: [], acne: [],
  hirsutism: [], waist: [], doseChanges: [], sideEffects: [], hormonal: false, gapsExpected: false, pregnancies: [], goal: null,
  labs: [{ date: '2026-12-01', marker: 'testosterone', value: 87.31 }],
  mealReadings: ['Avena', 'Avena', 'Arroz', 'Arroz'].map((mealLabel, i) => ({ date: `2026-12-2${i + 1}`, glucose: 163, mealSlot: 'breakfast', mealLabel, minutesAfterMeal: 120 })),
} as unknown as PMOSOverviewData;

beforeEach(() => {
  h.hide = true;
  h.labs = [{ id: 'l1', marker: 'testosterone', value: 87.31, date: '2026-12-01', ref_low: null, ref_high: null }];
  h.metrics = [
    { id: 'm1', date: today, glucose_context: 'fasting', glucose_mg_dl: 113, insulin_uiu_ml: 17, systolic: 134, diastolic: 86 },
    { id: 'm2', date: today, glucose_context: 'post_meal', glucose_mg_dl: 163, meal_slot: 'breakfast' },
  ];
});

const cases: [string, () => React.ReactElement, RegExp][] = [
  ['meal glucose card', () => React.createElement(MealGlucoseCard, { lang: 'es', data: overview }), /mg\/dL/],
  ['90-day labs', () => React.createElement(Evolution90Card, { lang: 'es', data: overview }), /87\.31/],
  ['lab results', () => React.createElement(LabResultsSection, { lang: 'es' }), /87\.31/],
  ['home measures', () => React.createElement(BodyMetricsSection, { lang: 'es' }), />113<|134\/86|de 2\.5/],
  ['daily PMOS summary', () => React.createElement(PmosTodayBar), /163 mg\/dL|1 de 2/],
];

describe('PMOS section in no-numbers mode', () => {
  it.each(cases)('%s hides its values', (_name, element, value) => {
    expect(text(element())).not.toMatch(value);
  });
  it.each(cases)('%s shows its values otherwise', (_name, element, value) => {
    h.hide = false;
    expect(text(element())).toMatch(value);
  });
  it('still says how each result compares with its range', () => {
    expect(text(React.createElement(LabResultsSection, { lang: 'es' }))).toContain('Por encima del rango típico');
    expect(text(React.createElement(BodyMetricsSection, { lang: 'es' }))).toContain('Alta (etapa 1)');
  });
});
