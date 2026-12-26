import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';

const h = vi.hoisted(() => ({ hide: true, labs: [] as unknown[], metrics: [] as unknown[], checkin: { userId: 'u1', log: { energyLevel: 7, mood: null, sleepHours: 6.5 }, save: () => {} } }));
vi.mock('@/hooks/useDisplayPrefs', () => ({ useDisplayPrefs: () => ({ hideNumbers: h.hide }) }));
vi.mock('@/lib/supabase', () => ({ supabase: {} }));
vi.mock('@/hooks/useLabResults', () => ({
  useLabResults: () => ({ results: h.labs, loading: false, saving: false, error: null, add: vi.fn(), addMany: vi.fn(), remove: vi.fn() }),
}));
vi.mock('@/hooks/useTreatmentAnchors', () => ({ useTreatmentAnchors: () => ({ anchors: [] }) }));
vi.mock('@/hooks/usePMOSMetrics', () => ({
  usePMOSMetrics: () => ({ entries: h.metrics, healthWeights: [], loading: false, saving: false, error: null, mealColumns: true, add: vi.fn(), update: vi.fn(), remove: vi.fn() }),
}));
vi.mock('@/hooks/useScreeningOverrides', () => ({ useScreeningOverrides: () => ({ overrides: {}, save: vi.fn() }) }));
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
vi.mock('@/hooks/useTodayCheckin', () => ({ TODAY_CHANGED_EVENT: 'today-changed', useTodayCheckin: () => h.checkin }));
vi.mock('@/hooks/useHabits', () => ({ useHabits: () => ({ habits: [{ id: 'w', type: 'water', goal: 8 }, { id: 'c', type: 'mindfulness', goal: 10 }], getLogForHabit: () => ({ value: 5 }), logHabit: vi.fn() }) }));
vi.mock('@/hooks/useWorkoutLogs', () => ({ useWorkoutLogs: () => ({ logs: [] }) }));
vi.mock('@/lib/sync/readRecords', () => ({ readDailyLogs: vi.fn() }));
vi.mock('@/services/plannerService', () => ({ loadDay: vi.fn() }));

import { RecipeTrio } from '@/features/dashboard/components/PhaseRecommendations';
import { PhaseVideoPicks } from '@/features/dashboard/components/PhaseVideoPicks';
import { AttentionList } from '@/features/dashboard/components/PmosAttention';
import { EnergyWeekCard } from '@/features/dashboard/components/EnergyWeekCard';
import { TodayNumbers } from '@/features/dashboard/components/TodayNumbers';
import { pmosAttention } from '@/features/dashboard/pmosAttention';
import { screeningPlan } from '@/lib/pmos/screening';
import { CheckupsCard } from './CheckupsCard';
import { HirsutismTracker } from './HirsutismTracker';
import { fgAreaWord, fgTotalWord, screenWord } from '@/lib/pmos/wellbeing';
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

const checkupsData = { ...overview, labs: [{ date: '2024-11-16', marker: 'ldl', value: 100 }, { date: '2025-12-21', marker: 'hba1c', value: 5.2 }], bloodPressureDates: ['2026-12-01'] } as PMOSOverviewData;
const attention = () => React.createElement(AttentionList, {
  items: pmosAttention({ plan: screeningPlan({ labs: checkupsData.labs, bloodPressureDates: ['2026-12-01'], onMetformin: false }, today), pendingDoses: [], now: '21:00', lang: 'es', hideNumbers: h.hide }),
  failed: false, dosesLater: false, lang: 'es', hideNumbers: h.hide, busy: false, onTakeDose: vi.fn(),
});
/** What a person reads or hears: text and labels, without class names. Dose times and marker names stay. */
const words = (el: React.ReactElement) => {
  const html = text(el);
  const labels = [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]);
  return [html.replace(/<[^>]+>/g, ' '), ...labels].join(' ').replace(/\d{2}:\d{2}|HbA1c|B12|7 días/g, '');
};

const cases: [string, () => React.ReactElement, RegExp][] = [
  ['meal glucose card', () => React.createElement(MealGlucoseCard, { lang: 'es', data: overview }), /mg\/dL/],
  ['90-day labs', () => React.createElement(Evolution90Card, { lang: 'es', data: overview }), /87\.31/],
  ['lab results', () => React.createElement(LabResultsSection, { lang: 'es' }), /87\.31/],
  ['home measures', () => React.createElement(BodyMetricsSection, { lang: 'es' }), />113<|134\/86|de 2\.5/],
  ['hair assessment', () => React.createElement(HirsutismTracker, { lang: 'es' }), />0<|de 36|0 de 4/],
  ['check-ups', () => React.createElement(CheckupsCard, { lang: 'es', data: checkupsData, onOpenLabs: vi.fn() }), /pendientes|hace \d+ días/],
  ['dashboard conclusion', () => attention(), /2 cosas|hace \d+ días/],
  ['numbers of the day', () => React.createElement(TodayNumbers), />5<|de 8 vasos/],
  ['week of energy', () => React.createElement(EnergyWeekCard, { checkin: h.checkin as never, guestEnergy: null }), /0 de \d+ min/],
  ['recipe times', () => React.createElement(RecipeTrio, { recipes: [{ id: 'r', title: 'Sopa', readyInMinutes: 25, nutrition: {} }] as never, lang: 'es', hideNumbers: h.hide, onOpen: vi.fn() }), /25 min/],
  ['workout times', () => React.createElement(PhaseVideoPicks, { effort: 'moderate', lang: 'es' }), /\d+ min(?!-)/],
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
  it.each([
    ['conclusion', attention],
    ['numbers of the day', () => React.createElement(TodayNumbers)],
    ['week of energy', () => React.createElement(EnergyWeekCard, { checkin: h.checkin as never, guestEnergy: null })],
    ['PMOS bar', () => React.createElement(PmosTodayBar)],
  ])('dashboard: %s has no digits at all', (_name, element) => {
    expect(words(element())).not.toMatch(/\d/);
  });
  it('gives no conclusion when the data could not be read', () => {
    const html = text(React.createElement(AttentionList, { items: [], failed: true, dosesLater: false, lang: 'es', hideNumbers: false, busy: false, onTakeDose: vi.fn() }));
    expect(html).toContain('No pudimos revisar tus pendientes');
    expect(html).not.toContain('Nada pendiente');
  });
  it('puts scores into words', () => {
    expect([null, 0, 2, 3].map((v) => screenWord(v, 'es'))).toEqual(['Sin respuesta', 'Sin molestias', 'Algunas molestias', 'Conviene hablarlo']);
    expect([0, 5, 6].map((v) => fgTotalWord(v, 'es'))).toEqual(['Sin vello marcado', 'Poco marcado', 'Más marcado']);
    expect([0, 4].map((v) => fgAreaWord(v, 'en'))).toEqual(['None', 'A lot']);
  });
  it('lists the most overdue check first in the kit', () => {
    const html = text(React.createElement(CheckupsCard, { lang: 'es', data: checkupsData, onOpenLabs: vi.fn() }));
    expect(html.indexOf('Perfil lipídico')).toBeLessThan(html.indexOf('Glucosa o HbA1c'));
    expect(html.indexOf('Glucosa o HbA1c')).toBeLessThan(html.indexOf('Presión arterial'));
  });
  it('still says how each result compares with its range', () => {
    expect(text(React.createElement(LabResultsSection, { lang: 'es' }))).toContain('Por encima del rango típico');
    expect(text(React.createElement(BodyMetricsSection, { lang: 'es' }))).toContain('Alta (etapa 1)');
  });
});
