import { scoresFromEntry, symptomLabel, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import type { SymptomDetailsByDate } from '@/lib/pmos/symptomTracking';
import type { TreatmentAnchor } from '@/lib/pmos/treatmentComparison';
import { diffDaysInclusive, type TrackingWindow } from './window';
import { DATA_SOURCE_LABELS, type CustomTracking, type TrackingDataSource } from './types';
import type { PMOSSymptomEntry } from '@/types';

export interface TrackingDailyLogLite {
  date: string;
  energy_level?: number | null;
  sleep_hours?: number | null;
  mood?: string | null;
}

export interface TrackingSideEffectLite {
  date: string;
  effect: string;
  severity: number;
  medication_id?: string;
}

export interface TrackingMedicationLogLite {
  date: string;
  taken: boolean;
}

export interface TrackingSummaryInput {
  tracking: CustomTracking;
  window: TrackingWindow;
  symptomEntries: Partial<PMOSSymptomEntry>[];
  symptomDetails: SymptomDetailsByDate;
  dailyLogs: TrackingDailyLogLite[];
  workoutDates: string[];
  mealDates: string[];
  photoDates: string[];
  medicationLogs: TrackingMedicationLogLite[];
  sideEffects: TrackingSideEffectLite[];
  bleedingDates: string[];
  anchors: TreatmentAnchor[];
  lang: 'es' | 'en';
  hideNumbers: boolean;
}

export type EvolutionDirection = 'lower' | 'higher' | 'stable' | 'insufficient';

export interface EvolutionRow {
  key: SymptomKey;
  label: string;
  firstHalfN: number;
  secondHalfN: number;
  firstHalfAvg: number | null;
  secondHalfAvg: number | null;
  delta: number | null;
  direction: EvolutionDirection;
  summaryText: string;
}

export interface FrequencyRow {
  key: SymptomKey;
  label: string;
  measuredDays: number;
  presentDays: number;
  avgSeverity: number | null;
  maxSeverity: number | null;
  frequencyLabel: string;
  intensityLabel: string;
}

export interface DataCoverageItem {
  source: TrackingDataSource;
  label: string;
  recordedCount: number;
  expectedDays: number | null;
  status: 'good' | 'partial' | 'missing';
  detail: string;
}

export interface CoincidingChange {
  id: string;
  date: string;
  label: string;
  kind: TreatmentAnchor['kind'] | 'side_effects' | 'activity' | 'meals';
  note: string;
}

export interface TrackingQuestion {
  id: string;
  text: string;
}

export interface TrackingSummary {
  windowLabel: string;
  daysObserved: number;
  evolution: EvolutionRow[];
  frequencyAndIntensity: FrequencyRow[];
  dataCoverage: DataCoverageItem[];
  coincidingChanges: CoincidingChange[];
  questions: TrackingQuestion[];
}

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

function uniqueSorted(dates: string[]): string[] {
  return Array.from(new Set(dates)).sort();
}

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function qualitativeIntensity(value: number | null, lang: 'es' | 'en'): string {
  if (value == null) return lang === 'es' ? 'Sin datos' : 'No data';
  if (value < 0.5) return lang === 'es' ? 'Muy leve o ausente' : 'Very mild or absent';
  if (value < 1.5) return lang === 'es' ? 'Leve' : 'Mild';
  if (value < 2.3) return lang === 'es' ? 'Moderada' : 'Moderate';
  return lang === 'es' ? 'Alta' : 'High';
}

function qualitativeFrequency(present: number, measured: number, lang: 'es' | 'en'): string {
  if (measured === 0) return lang === 'es' ? 'Sin registros' : 'No logs';
  const ratio = present / measured;
  if (present === 0) return lang === 'es' ? 'No apareció' : 'Did not appear';
  if (ratio < 0.25) return lang === 'es' ? 'Ocasional' : 'Occasional';
  if (ratio < 0.6) return lang === 'es' ? 'Varios días' : 'Several days';
  return lang === 'es' ? 'Frecuente' : 'Frequent';
}

function buildMidpointDate(start: string, end: string): string {
  const a = Date.parse(`${start}T12:00:00Z`);
  const b = Date.parse(`${end}T12:00:00Z`);
  const mid = Math.floor((a + b) / 2);
  return new Date(mid).toISOString().slice(0, 10);
}

/**
 * Deterministic, offline-first summary generator for a temporal tracking window.
 * Missing values are never treated as zero; comparisons require n >= 3 on each side.
 */
export function buildTrackingSummary(input: TrackingSummaryInput): TrackingSummary {
  const { tracking, window: win, lang, hideNumbers } = input;
  const start = win.startDate;
  const end = win.effectiveEndDate;
  const daysObserved = Math.max(0, diffDaysInclusive(start, end));

  // Last entry per date wins for symptom scores
  const scoresByDate = new Map<string, ReturnType<typeof scoresFromEntry>>();
  for (const entry of input.symptomEntries) {
    const date = entry.date?.slice(0, 10);
    if (!date || !inRange(date, start, end)) continue;
    scoresByDate.set(date, scoresFromEntry(entry));
  }

  const mid = buildMidpointDate(start, end);
  const symptomKeys = tracking.symptomKeys;

  const evolution: EvolutionRow[] = symptomKeys.map((key) => {
    const label = symptomLabel(key, lang);
    const firstVals: number[] = [];
    const secondVals: number[] = [];
    for (const [date, scores] of scoresByDate) {
      const value = scores[key];
      if (value == null) continue;
      if (date <= mid) firstVals.push(value);
      else secondVals.push(value);
    }
    const firstAvg = avg(firstVals);
    const secondAvg = avg(secondVals);
    const enough = firstVals.length >= 3 && secondVals.length >= 3 && firstAvg != null && secondAvg != null;
    const delta = enough ? round1(secondAvg - firstAvg) : null;
    let direction: EvolutionDirection = 'insufficient';
    let summaryText: string;

    if (!enough || delta == null) {
      direction = 'insufficient';
      summaryText = lang === 'es'
        ? 'Faltan registros en alguna mitad del periodo para comparar.'
        : 'Not enough entries in both halves of the period to compare.';
    } else if (delta <= -0.3) {
      direction = 'lower';
      summaryText = hideNumbers
        ? (lang === 'es' ? 'Se registró con menor intensidad en la segunda mitad.' : 'Logged with lower intensity in the second half.')
        : (lang === 'es'
          ? `Bajó de ${round1(firstAvg!)} a ${round1(secondAvg!)} (${delta > 0 ? '+' : ''}${delta}).`
          : `Decreased from ${round1(firstAvg!)} to ${round1(secondAvg!)} (${delta > 0 ? '+' : ''}${delta}).`);
    } else if (delta >= 0.3) {
      direction = 'higher';
      summaryText = hideNumbers
        ? (lang === 'es' ? 'Se registró con mayor intensidad en la segunda mitad.' : 'Logged with higher intensity in the second half.')
        : (lang === 'es'
          ? `Subió de ${round1(firstAvg!)} a ${round1(secondAvg!)} (+${delta}).`
          : `Increased from ${round1(firstAvg!)} to ${round1(secondAvg!)} (+${delta}).`);
    } else {
      direction = 'stable';
      summaryText = hideNumbers
        ? (lang === 'es' ? 'Se mantuvo estable entre la primera y la segunda mitad.' : 'Stayed stable between the first and second half.')
        : (lang === 'es'
          ? `Se mantuvo estable (${round1(firstAvg!)} → ${round1(secondAvg!)}).`
          : `Stayed stable (${round1(firstAvg!)} → ${round1(secondAvg!)}).`);
    }

    return {
      key,
      label,
      firstHalfN: firstVals.length,
      secondHalfN: secondVals.length,
      firstHalfAvg: firstAvg != null ? round1(firstAvg) : null,
      secondHalfAvg: secondAvg != null ? round1(secondAvg) : null,
      delta,
      direction,
      summaryText,
    };
  });

  const frequencyAndIntensity: FrequencyRow[] = symptomKeys.map((key) => {
    const label = symptomLabel(key, lang);
    const values: number[] = [];
    for (const scores of scoresByDate.values()) {
      const value = scores[key];
      if (value != null) values.push(value);
    }
    const presentDays = values.filter((v) => v > 0).length;
    const avgSeverity = avg(values);
    const maxSeverity = values.length ? Math.max(...values) : null;
    const frequencyLabel = hideNumbers
      ? qualitativeFrequency(presentDays, values.length, lang)
      : values.length === 0
        ? (lang === 'es' ? 'Sin registros' : 'No logs')
        : (lang === 'es' ? `${presentDays} de ${values.length} días evaluados` : `${presentDays} of ${values.length} evaluated days`);
    const intensityLabel = hideNumbers
      ? qualitativeIntensity(avgSeverity, lang)
      : avgSeverity == null
        ? (lang === 'es' ? 'Sin datos' : 'No data')
        : (lang === 'es' ? `Media ${round1(avgSeverity)}/3 (máx. ${maxSeverity})` : `Avg ${round1(avgSeverity)}/3 (max ${maxSeverity})`);

    return {
      key,
      label,
      measuredDays: values.length,
      presentDays,
      avgSeverity: avgSeverity != null ? round1(avgSeverity) : null,
      maxSeverity,
      frequencyLabel,
      intensityLabel,
    };
  });

  // Coverage per selected data source
  const filteredDaily = input.dailyLogs.filter((d) => inRange(d.date.slice(0, 10), start, end));
  const energyDays = uniqueSorted(filteredDaily.filter((d) => d.energy_level != null).map((d) => d.date.slice(0, 10))).length;
  const sleepDays = uniqueSorted(filteredDaily.filter((d) => d.sleep_hours != null).map((d) => d.date.slice(0, 10))).length;
  const workoutDays = uniqueSorted(input.workoutDates.filter((d) => inRange(d.slice(0, 10), start, end)).map((d) => d.slice(0, 10))).length;
  const mealDays = uniqueSorted(input.mealDates.filter((d) => inRange(d.slice(0, 10), start, end)).map((d) => d.slice(0, 10))).length;
  const photoDatesInRange = uniqueSorted(input.photoDates.filter((d) => inRange(d.slice(0, 10), start, end)).map((d) => d.slice(0, 10)));
  const medLogsInRange = input.medicationLogs.filter((m) => inRange(m.date.slice(0, 10), start, end));
  const sideEffectsInRange = input.sideEffects.filter((s) => inRange(s.date.slice(0, 10), start, end));
  const bleedingDays = uniqueSorted(input.bleedingDates.filter((d) => inRange(d.slice(0, 10), start, end)).map((d) => d.slice(0, 10))).length;
  const interferenceDays = Object.entries(input.symptomDetails)
    .filter(([date, dayMap]) => inRange(date, start, end) && symptomKeys.some((k) => dayMap[k]?.interference != null))
    .length;
  const skincareAnchors = input.anchors.filter((a) => a.kind === 'care' && a.date <= end && (!a.endDate || a.endDate >= start));

  const formatCoverage = (count: number, expected: number | null, unitEs: string, unitEn: string): { status: DataCoverageItem['status']; detail: string } => {
    if (count === 0) {
      return {
        status: 'missing',
        detail: lang === 'es' ? 'Sin registros en este periodo.' : 'No entries during this period.',
      };
    }
    if (expected == null) {
      return {
        status: 'good',
        detail: hideNumbers
          ? (lang === 'es' ? 'Hay registros disponibles.' : 'Entries available.')
          : (lang === 'es' ? `${count} ${unitEs}` : `${count} ${unitEn}`),
      };
    }
    const ratio = expected > 0 ? count / expected : 0;
    const status: DataCoverageItem['status'] = ratio >= 0.6 ? 'good' : 'partial';
    if (hideNumbers) {
      return {
        status,
        detail: status === 'good'
          ? (lang === 'es' ? 'Buena continuidad de registro.' : 'Good logging consistency.')
          : (lang === 'es' ? 'Registro parcial en este periodo.' : 'Partial logging during this period.'),
      };
    }
    return {
      status,
      detail: lang === 'es' ? `${count} de ${expected} días` : `${count} of ${expected} days`,
    };
  };

  const dataCoverage: DataCoverageItem[] = tracking.dataSources.map((source) => {
    const label = DATA_SOURCE_LABELS[source][lang];
    switch (source) {
      case 'symptoms': {
        const c = formatCoverage(scoresByDate.size, daysObserved, 'días', 'days');
        return { source, label, recordedCount: scoresByDate.size, expectedDays: daysObserved, ...c };
      }
      case 'photos': {
        const c = formatCoverage(photoDatesInRange.length, null, photoDatesInRange.length === 1 ? 'foto registrada' : 'fotos registradas', photoDatesInRange.length === 1 ? 'photo logged' : 'photos logged');
        return { source, label, recordedCount: photoDatesInRange.length, expectedDays: null, ...c };
      }
      case 'skincare': {
        const c = formatCoverage(skincareAnchors.length, null, skincareAnchors.length === 1 ? 'producto o rutina activa' : 'productos o rutinas activas', skincareAnchors.length === 1 ? 'active product/routine' : 'active products/routines');
        return { source, label, recordedCount: skincareAnchors.length, expectedDays: null, ...c };
      }
      case 'energy': {
        const c = formatCoverage(energyDays, daysObserved, 'días', 'days');
        return { source, label, recordedCount: energyDays, expectedDays: daysObserved, ...c };
      }
      case 'sleep': {
        const c = formatCoverage(sleepDays, daysObserved, 'días', 'days');
        return { source, label, recordedCount: sleepDays, expectedDays: daysObserved, ...c };
      }
      case 'activity': {
        const c = formatCoverage(workoutDays, null, workoutDays === 1 ? 'día con actividad' : 'días con actividad', workoutDays === 1 ? 'active day' : 'active days');
        return { source, label, recordedCount: workoutDays, expectedDays: null, ...c };
      }
      case 'meals': {
        const c = formatCoverage(mealDays, null, mealDays === 1 ? 'día con comidas' : 'días con comidas', mealDays === 1 ? 'day with meals' : 'days with meals');
        return { source, label, recordedCount: mealDays, expectedDays: null, ...c };
      }
      case 'medications': {
        const takenCount = medLogsInRange.filter((m) => m.taken).length;
        const c = formatCoverage(takenCount, null, takenCount === 1 ? 'toma registrada' : 'tomas registradas', takenCount === 1 ? 'intake logged' : 'intakes logged');
        return { source, label, recordedCount: takenCount, expectedDays: null, ...c };
      }
      case 'side_effects': {
        const c = formatCoverage(sideEffectsInRange.length, null, sideEffectsInRange.length === 1 ? 'efecto registrado' : 'efectos registrados', sideEffectsInRange.length === 1 ? 'effect logged' : 'effects logged');
        return { source, label, recordedCount: sideEffectsInRange.length, expectedDays: null, ...c };
      }
      case 'bleeding': {
        const c = formatCoverage(bleedingDays, null, bleedingDays === 1 ? 'día con sangrado' : 'días con sangrado', bleedingDays === 1 ? 'bleeding day' : 'bleeding days');
        return { source, label, recordedCount: bleedingDays, expectedDays: null, ...c };
      }
      case 'interference': {
        const c = formatCoverage(interferenceDays, daysObserved, 'días', 'days');
        return { source, label, recordedCount: interferenceDays, expectedDays: daysObserved, ...c };
      }
    }
  });

  // Coinciding changes (never presented as causes)
  const coincidingChanges: CoincidingChange[] = [];
  for (const anchor of input.anchors) {
    if (!inRange(anchor.date, start, end)) continue;
    const kindNote =
      anchor.kind === 'medication'
        ? (lang === 'es' ? 'Inicio de medicación registrado en este periodo.' : 'Medication start logged during this period.')
        : anchor.kind === 'dose'
          ? (lang === 'es' ? 'Cambio de dosis registrado en este periodo.' : 'Dose change logged during this period.')
          : (lang === 'es' ? 'Cambio en rutina o cuidado registrado en este periodo.' : 'Care or routine change logged during this period.');
    coincidingChanges.push({
      id: `anchor:${anchor.id}`,
      date: anchor.date,
      label: anchor.label,
      kind: anchor.kind,
      note: kindNote,
    });
  }
  if (sideEffectsInRange.length > 0 && tracking.dataSources.includes('side_effects')) {
    const firstDate = sideEffectsInRange.map((s) => s.date.slice(0, 10)).sort()[0];
    coincidingChanges.push({
      id: 'side-effects-summary',
      date: firstDate,
      label: lang === 'es' ? 'Efectos secundarios registrados' : 'Logged side effects',
      kind: 'side_effects',
      note: hideNumbers
        ? (lang === 'es' ? 'Hubo efectos secundarios anotados en la ventana; conviene revisarlos junto a las fechas de toma.' : 'Side effects were noted during the window; worth reviewing alongside intake dates.')
        : (lang === 'es'
          ? `${sideEffectsInRange.length} ${sideEffectsInRange.length === 1 ? 'registro' : 'registros'} en la ventana (coincidencia temporal, no implica causalidad).`
          : `${sideEffectsInRange.length} ${sideEffectsInRange.length === 1 ? 'entry' : 'entries'} during the window (temporal overlap, not causality).`),
    });
  }
  coincidingChanges.sort((a, b) => a.date.localeCompare(b.date));

  // Questions to bring to a consultation (fact-based, non-diagnostic)
  const questions: TrackingQuestion[] = [];
  const addQ = (id: string, text: string) => {
    if (!questions.some((q) => q.id === id)) questions.push({ id, text });
  };

  for (const row of evolution) {
    if (row.direction === 'higher') {
      addQ(
        `evo-up-${row.key}`,
        lang === 'es'
          ? `Durante mi seguimiento de "${tracking.title}", ${row.label.toLowerCase()} aumentó hacia el final del periodo. ¿Qué conviene revisar?`
          : `During my "${tracking.title}" tracking, ${row.label.toLowerCase()} increased toward the end of the period. What should we check?`,
      );
    } else if (row.direction === 'lower') {
      addQ(
        `evo-down-${row.key}`,
        lang === 'es'
          ? `En mi seguimiento de "${tracking.title}", ${row.label.toLowerCase()} bajó en la segunda mitad. ¿Mantenemos el plan actual o hace falta ajustar algo?`
          : `In my "${tracking.title}" tracking, ${row.label.toLowerCase()} eased in the second half. Should we keep the current plan or adjust anything?`,
      );
    }
  }

  for (const row of frequencyAndIntensity) {
    if (row.measuredDays >= 3 && row.presentDays / row.measuredDays >= 0.5 && (row.avgSeverity ?? 0) >= 1.5) {
      addQ(
        `freq-${row.key}`,
        lang === 'es'
          ? `Registré ${row.label.toLowerCase()} de forma frecuente durante "${tracking.title}". ¿Qué opciones o estudios me recomiendas considerar?`
          : `I logged ${row.label.toLowerCase()} frequently during "${tracking.title}". What options or tests would you recommend considering?`,
      );
    }
  }

  if (coincidingChanges.some((c) => c.kind === 'medication' || c.kind === 'dose')) {
    addQ(
      'med-change',
      lang === 'es'
        ? 'Durante este seguimiento hubo un inicio o ajuste de medicación. ¿Los cambios observados encajan con lo esperado?'
        : 'A medication start or dose change overlapped with this tracking. Do the observations match what is expected?',
    );
  }

  if (sideEffectsInRange.length > 0 && tracking.dataSources.includes('side_effects')) {
    addQ(
      'side-effects',
      lang === 'es'
        ? 'Anoté efectos secundarios durante mi seguimiento de tratamiento. ¿Conviene ajustar dosis, horario o presentación?'
        : 'I noted side effects during my treatment tracking. Should we adjust dose, timing, or formulation?',
    );
  }

  if (dataCoverage.some((c) => c.status === 'missing')) {
    addQ(
      'missing-data',
      lang === 'es'
        ? `Algunos datos de "${tracking.title}" quedaron sin registrar. ¿Cuáles son los más útiles para seguir en las próximas semanas?`
        : `Some data for "${tracking.title}" had gaps. Which ones are most useful to track over the coming weeks?`,
    );
  }

  if (questions.length === 0) {
    addQ(
      'general-review',
      lang === 'es'
        ? `Completé un seguimiento de "${tracking.title}". ¿Qué señales o cambios valdría la pena observar en el próximo periodo?`
        : `I completed a "${tracking.title}" tracking period. What signs or changes would be worth watching next?`,
    );
  }

  return {
    windowLabel: `${start} → ${end}`,
    daysObserved,
    evolution,
    frequencyAndIntensity,
    dataCoverage,
    coincidingChanges,
    questions: questions.slice(0, 6),
  };
}
