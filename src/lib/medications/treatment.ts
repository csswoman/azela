/** Pure helpers and labels for individual treatment tracking (no React, no Supabase). */
import { parseLocalDate } from '@/lib/medications/schedule';

export type SkipReasonKey =
  | 'forgot'
  | 'side_effects'
  | 'ran_out'
  | 'cost'
  | 'travel'
  | 'doctor_advised'
  | 'other';

export const SKIP_REASONS: { key: SkipReasonKey; es: string; en: string }[] = [
  { key: 'forgot', es: 'Se me olvidó', en: 'Forgot' },
  { key: 'side_effects', es: 'Por molestias o efectos', en: 'Side effects' },
  { key: 'ran_out', es: 'Se me terminó', en: 'Ran out' },
  { key: 'cost', es: 'Costo o acceso', en: 'Cost or access' },
  { key: 'travel', es: 'Cambio de rutina o viaje', en: 'Routine change or travel' },
  { key: 'doctor_advised', es: 'Indicación médica', en: 'Doctor advised' },
  { key: 'other', es: 'Otro motivo', en: 'Other reason' },
];

export function skipReasonLabel(key: string | null | undefined, lang: 'es' | 'en'): string | null {
  if (!key) return null;
  const found = SKIP_REASONS.find((r) => r.key === key);
  return found ? found[lang] : null;
}

export type FeelingKey = 'very_well' | 'well' | 'neutral' | 'uncomfortable' | 'worse';

export const FEELING_OPTIONS: { key: FeelingKey; es: string; en: string; icon: string }[] = [
  { key: 'very_well', es: 'Muy bien', en: 'Very well', icon: 'sentiment_very_satisfied' },
  { key: 'well', es: 'Bien', en: 'Well', icon: 'sentiment_satisfied' },
  { key: 'neutral', es: 'Sin cambios', en: 'Neutral', icon: 'sentiment_neutral' },
  { key: 'uncomfortable', es: 'Con molestias', en: 'Uncomfortable', icon: 'sentiment_dissatisfied' },
  { key: 'worse', es: 'Peor', en: 'Worse', icon: 'sentiment_very_dissatisfied' },
];

export function feelingLabel(key: string | null | undefined, lang: 'es' | 'en'): string | null {
  if (!key) return null;
  const found = FEELING_OPTIONS.find((f) => f.key === key);
  return found ? found[lang] : null;
}

export const REASON_PRESETS: { es: string; en: string }[] = [
  { es: 'Indicado por mi especialista', en: 'Prescribed by my specialist' },
  { es: 'Manejo metabólico', en: 'Metabolic support' },
  { es: 'Regulación del ciclo', en: 'Cycle regulation' },
  { es: 'Piel o vello', en: 'Skin or hair' },
  { es: 'Suplemento habitual', en: 'Daily supplement' },
];

export type TreatmentEventKind = 'pause' | 'resume' | 'feeling';

export interface TreatmentEventRow {
  id: string;
  medication_id: string;
  date: string;
  kind: TreatmentEventKind;
  feeling: FeelingKey | null;
  note: string | null;
  created_at?: string | null;
}

export interface DoseChangeRow {
  id: string;
  medication_id: string;
  date: string;
  dose: string;
  weeks: number;
}

export interface SideEffectRow {
  id: string;
  medication_id: string;
  date: string;
  effect: string;
  severity: number;
}

export interface LabLinkRow {
  id: string;
  medication_id: string;
  lab_result_id: string;
  note: string | null;
  date: string;
  markerLabel: string;
  value: number;
  unit: string;
}

export type TimelineItemKind = 'start' | 'dose_change' | 'pause' | 'resume' | 'feeling' | 'side_effect' | 'lab';

export interface TimelineItem {
  id: string;
  kind: TimelineItemKind;
  date: string;
  title: string;
  detail?: string | null;
  severity?: number;
  feeling?: FeelingKey | null;
  sourceId?: string;
  removable?: boolean;
}

const DAY_MS = 86_400_000;

export function treatmentDuration(
  startDate: string | null | undefined,
  today: string,
  lang: 'es' | 'en',
): { days: number; weeks: number; label: string } | null {
  if (!startDate) return null;
  const days = Math.round((parseLocalDate(today).getTime() - parseLocalDate(startDate.slice(0, 10)).getTime()) / DAY_MS);
  if (!Number.isFinite(days) || days < 0) return null;
  const weeks = Math.floor(days / 7);
  if (days === 0) return { days: 0, weeks: 0, label: lang === 'es' ? 'Empieza hoy' : 'Starts today' };
  if (weeks < 1) {
    return { days, weeks: 0, label: lang === 'es' ? `${days} ${days === 1 ? 'día' : 'días'}` : `${days} ${days === 1 ? 'day' : 'days'}` };
  }
  return {
    days,
    weeks,
    label: lang === 'es' ? `${weeks} ${weeks === 1 ? 'semana' : 'semanas'}` : `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`,
  };
}

/** Derives the active pause start date from chronological pause/resume events, or null if active. */
export function activePauseDate(events: Pick<TreatmentEventRow, 'date' | 'kind' | 'created_at'>[]): string | null {
  const relevant = events
    .filter((e) => e.kind === 'pause' || e.kind === 'resume')
    .sort((a, b) => a.date.localeCompare(b.date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  if (relevant.length === 0) return null;
  const last = relevant[relevant.length - 1];
  return last.kind === 'pause' ? last.date.slice(0, 10) : null;
}

const KIND_ORDER: Record<TimelineItemKind, number> = {
  lab: 6,
  side_effect: 5,
  feeling: 4,
  resume: 3,
  pause: 2,
  dose_change: 1,
  start: 0,
};

export function buildTreatmentTimeline(params: {
  lang: 'es' | 'en';
  startDate?: string | null;
  initialDose?: string | null;
  doseChanges: DoseChangeRow[];
  events: TreatmentEventRow[];
  sideEffects: { row: SideEffectRow; label: string; severityLabel: string }[];
  labLinks: LabLinkRow[];
}): TimelineItem[] {
  const { lang, startDate, initialDose, doseChanges, events, sideEffects, labLinks } = params;
  const es = lang === 'es';
  const items: TimelineItem[] = [];

  if (startDate) {
    items.push({
      id: `start-${startDate}`,
      kind: 'start',
      date: startDate.slice(0, 10),
      title: es ? 'Inicio registrado' : 'Recorded start',
      detail: initialDose ? (es ? `Dosis registrada: ${initialDose}` : `Recorded dose: ${initialDose}`) : null,
    });
  }

  for (const c of doseChanges) {
    items.push({
      id: `dose-${c.id}`,
      sourceId: c.id,
      kind: 'dose_change',
      date: c.date.slice(0, 10),
      title: es ? `Cambio de dosis: ${c.dose}` : `Dose change: ${c.dose}`,
      detail: es ? `Observar durante ${c.weeks} ${c.weeks === 1 ? 'semana' : 'semanas'}` : `Watch for ${c.weeks} ${c.weeks === 1 ? 'week' : 'weeks'}`,
      removable: true,
    });
  }

  for (const e of events) {
    if (e.kind === 'pause') {
      items.push({
        id: `evt-${e.id}`,
        sourceId: e.id,
        kind: 'pause',
        date: e.date.slice(0, 10),
        title: es ? 'Tratamiento en pausa' : 'Treatment paused',
        detail: e.note,
        removable: true,
      });
    } else if (e.kind === 'resume') {
      items.push({
        id: `evt-${e.id}`,
        sourceId: e.id,
        kind: 'resume',
        date: e.date.slice(0, 10),
        title: es ? 'Tratamiento reanudado' : 'Treatment resumed',
        detail: e.note,
        removable: true,
      });
    } else {
      items.push({
        id: `evt-${e.id}`,
        sourceId: e.id,
        kind: 'feeling',
        date: e.date.slice(0, 10),
        title: feelingLabel(e.feeling, lang) ?? (es ? 'Cómo me sentí' : 'How I felt'),
        detail: e.note,
        feeling: e.feeling,
        removable: true,
      });
    }
  }

  for (const { row, label, severityLabel } of sideEffects) {
    items.push({
      id: `se-${row.id}`,
      sourceId: row.id,
      kind: 'side_effect',
      date: row.date.slice(0, 10),
      title: label,
      detail: severityLabel,
      severity: row.severity,
      removable: true,
    });
  }

  for (const l of labLinks) {
    items.push({
      id: `lab-${l.id}`,
      sourceId: l.id,
      kind: 'lab',
      date: l.date.slice(0, 10),
      title: `${l.markerLabel}: ${l.value}${l.unit ? ` ${l.unit}` : ''}`,
      detail: l.note,
      removable: true,
    });
  }

  return items.sort((a, b) => b.date.localeCompare(a.date) || KIND_ORDER[b.kind] - KIND_ORDER[a.kind]);
}
