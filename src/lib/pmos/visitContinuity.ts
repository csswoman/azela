import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { LAB_MARKERS } from '@/lib/pmos/metrics';
import { toLocalISO, parseLocalDate } from '@/lib/medications/schedule';
import type { ObservationKind } from '@/lib/pmos/visitObservations';
import type { VisitFeedback } from '@/lib/pmos/visitFeedback';

export type Lang = 'es' | 'en';

export interface ConcernOption {
  id: string;
  es: string;
  en: string;
}

export const CONCERN_OPTIONS: readonly ConcernOption[] = [
  { id: 'irregular_cycle', es: 'Ciclo irregular', en: 'Irregular cycle' },
  { id: 'acne', es: 'Acné o piel', en: 'Acne or skin' },
  { id: 'hair_loss', es: 'Caída de cabello', en: 'Hair loss' },
  { id: 'hirsutism', es: 'Vello no deseado', en: 'Unwanted hair' },
  { id: 'glucose', es: 'Glucosa o insulina', en: 'Glucose or insulin' },
  { id: 'fatigue', es: 'Cansancio o energía', en: 'Fatigue or energy' },
  { id: 'pain', es: 'Dolor o cólicos', en: 'Pain or cramps' },
  { id: 'weight', es: 'Peso o medidas', en: 'Weight or measurements' },
  { id: 'mood_sleep', es: 'Ánimo o sueño', en: 'Mood or sleep' },
  { id: 'medication', es: 'Medicación o efectos', en: 'Medication or side effects' },
  { id: 'labs', es: 'Resultados de análisis', en: 'Lab results' },
  { id: 'fertility', es: 'Fertilidad', en: 'Fertility' },
] as const;

export type FollowUpActionType = 'reminder' | 'medication' | 'tracking' | 'appointment' | 'link_lab';

export interface FollowUpActionMeta {
  type: FollowUpActionType;
  label: Record<Lang, string>;
  cta: Record<Lang, string>;
  icon: string;
  href?: string;
}

export const FOLLOW_UP_ACTIONS: Record<FollowUpActionType, FollowUpActionMeta> = {
  reminder: {
    type: 'reminder',
    label: { es: 'Realizar análisis solicitado', en: 'Complete requested lab test' },
    cta: { es: 'Añadir recordatorio', en: 'Add reminder' },
    icon: 'notifications',
  },
  medication: {
    type: 'medication',
    label: { es: 'Registrar nuevo tratamiento', en: 'Log new treatment' },
    cta: { es: 'Abrir medicación', en: 'Open medications' },
    icon: 'medication',
    href: '/medications',
  },
  tracking: {
    type: 'tracking',
    label: { es: 'Observar evolución', en: 'Track evolution' },
    cta: { es: 'Iniciar seguimiento', en: 'Start tracking' },
    icon: 'monitoring',
    href: '/log',
  },
  appointment: {
    type: 'appointment',
    label: { es: 'Próxima consulta', en: 'Next appointment' },
    cta: { es: 'Agendar cita', en: 'Schedule visit' },
    icon: 'calendar_month',
  },
  link_lab: {
    type: 'link_lab',
    label: { es: 'Llevar resultados', en: 'Bring results' },
    cta: { es: 'Vincular análisis', en: 'Link lab result' },
    icon: 'science',
  },
};

export interface VisitFollowUpTask {
  id: string;
  appointmentId: string | null;
  sourceObservationId?: string | null;
  title: string;
  actionType: FollowUpActionType;
  dueDate: string | null;
  done: boolean;
  linkedLabKey?: string | null;
  createdAt: string;
}

export interface QuestionMeta {
  priority: 'high' | 'normal';
  order: number;
}

export interface VisitContinuityState {
  /** Concern IDs selected per appointmentId (or '__general__' when no upcoming appointment). */
  concernsByVisit: Record<string, string[]>;
  /** Question priority and explicit ordering keyed by doctor_questions.id. */
  questionMeta: Record<string, QuestionMeta>;
  /** Concrete follow-up tasks generated from post-visit indications. */
  tasks: VisitFollowUpTask[];
  /** What she told us about each past visit, by appointment id. Stays on this device. */
  feedbackByVisit: Record<string, VisitFeedback>;
}

export const GENERAL_VISIT_KEY = '__general__';

export function emptyContinuityState(): VisitContinuityState {
  return { concernsByVisit: {}, questionMeta: {}, tasks: [], feedbackByVisit: {} };
}

export function visitKey(appointmentId: string | null | undefined): string {
  return appointmentId || GENERAL_VISIT_KEY;
}

/** Topics chosen before there was an appointment belong to the one that gets scheduled. */
export function adoptGeneralConcerns(state: VisitContinuityState, appointmentId: string): VisitContinuityState {
  const { [GENERAL_VISIT_KEY]: general, ...rest } = state.concernsByVisit;
  if (!general?.length || rest[appointmentId]) return state;
  return { ...state, concernsByVisit: { ...rest, [appointmentId]: general } };
}

/** How long after a visit its notes are still taken as part of it. */
export const VISIT_NOTES_DAYS = 30;

/** The visit an indication written on `day` came from: the latest one up to that day, if recent. */
export function visitOnOrBefore<T extends { date: string }>(appointments: T[], day: string): T | null {
  const visit = appointments.filter((a) => a.date <= day).sort((a, b) => b.date.localeCompare(a.date))[0];
  return visit && addDaysISO(visit.date, VISIT_NOTES_DAYS) >= day ? visit : null;
}

function storageKey(userId: string): string {
  return `azela:visit-continuity:${userId}`;
}

export function readContinuityState(userId: string): VisitContinuityState {
  if (typeof window === 'undefined' || !userId) return emptyContinuityState();
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return emptyContinuityState();
    const parsed = JSON.parse(raw) as Partial<VisitContinuityState>;
    return {
      concernsByVisit: parsed.concernsByVisit && typeof parsed.concernsByVisit === 'object' ? parsed.concernsByVisit : {},
      questionMeta: parsed.questionMeta && typeof parsed.questionMeta === 'object' ? parsed.questionMeta : {},
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      feedbackByVisit: parsed.feedbackByVisit && typeof parsed.feedbackByVisit === 'object' ? parsed.feedbackByVisit : {},
    };
  } catch {
    return emptyContinuityState();
  }
}

export function writeContinuityState(userId: string, state: VisitContinuityState): void {
  if (typeof window === 'undefined' || !userId) return;
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(state));
  } catch {
    // Storage quota or restricted context; keep in-memory state working.
  }
}

/** Suggests the most fitting follow-up action for a consultation indication. */
export function inferFollowUpAction(text: string, kind?: ObservationKind | null): FollowUpActionType {
  const s = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/llevar\s+result|traer\s+result|bring\s+result|vincular\s+analis/.test(s)) return 'link_lab';
  if (/volver\s+en|regresar\s+en|proxima\s+cita|agendar|control\s+en|follow[\s-]?up\s+in|come\s+back\s+in|return\s+in/.test(s)) return 'appointment';
  if (kind === 'medication_adjustment' || /medic|tratamiento|dosis|metformin|inositol|espironolact|anticoncept|treatment|dose|pill/.test(s)) return 'medication';
  if (kind === 'study_request' || /analis|estudio|examen|laboratorio|ecograf|ultrason|glucosa|hba1c|insulina|lab|blood\s*test|ultrasound/.test(s)) return 'reminder';
  if (/acne|piel|vello|caida|cabello|evolucion|observar|seguimiento|sintoma|skin|hair|track|monitor|watch/.test(s)) return 'tracking';
  if (kind === 'referral') return 'appointment';
  return 'tracking';
}

export function addMonthsISO(baseIso: string, months: number): string {
  const d = parseLocalDate(baseIso.slice(0, 10));
  const targetMonth = d.getMonth() + months;
  d.setMonth(targetMonth);
  return toLocalISO(d);
}

export function addDaysISO(baseIso: string, days: number): string {
  const d = parseLocalDate(baseIso.slice(0, 10));
  d.setDate(d.getDate() + days);
  return toLocalISO(d);
}

/** Extracts a suggested follow-up date from explicit field or natural-language timeframe. */
export function extractFollowUpDate(
  text: string,
  baseDate: string,
  nextAppointmentDate?: string | null,
): string | null {
  if (nextAppointmentDate) return nextAppointmentDate.slice(0, 10);
  const s = text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/(tres|3)\s+mes|three\s+month|3\s+month/.test(s)) return addMonthsISO(baseDate, 3);
  if (/(seis|6)\s+mes|six\s+month|6\s+month/.test(s)) return addMonthsISO(baseDate, 6);
  if (/(dos|2)\s+mes|two\s+month|2\s+month/.test(s)) return addMonthsISO(baseDate, 2);
  if (/(un|1)\s+mes|one\s+month|1\s+month/.test(s)) return addMonthsISO(baseDate, 1);
  if (/(dos|2)\s+seman|two\s+week|2\s+week/.test(s)) return addDaysISO(baseDate, 14);
  if (/(una|1)\s+seman|one\s+week|1\s+week/.test(s)) return addDaysISO(baseDate, 7);
  return null;
}

/** Returns the tracking route best suited to a follow-up task title. */
export function trackingHrefForTask(title: string): string {
  const s = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/acne|piel|skin|irritac|acantosis|mancha|brotes/.test(s)) return '/skincare';
  return '/log';
}

/** Sorts questions with high priority first, then explicit order, then creation time. */
export function sortQuestionsByPriority<T extends { id: string; created_at: string }>(
  items: T[],
  meta: Record<string, QuestionMeta>,
): T[] {
  return [...items].sort((a, b) => {
    const ma = meta[a.id];
    const mb = meta[b.id];
    const pa = ma?.priority === 'high' ? 0 : 1;
    const pb = mb?.priority === 'high' ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const oa = ma?.order ?? Number.MAX_SAFE_INTEGER;
    const ob = mb?.order ?? Number.MAX_SAFE_INTEGER;
    if (oa !== ob) return oa - ob;
    return a.created_at.localeCompare(b.created_at);
  });
}

export interface ChangeSummaryItem {
  id: string;
  icon: string;
  label: string;
  detail: string;
  href?: string;
}

/** Summarizes what changed between `sinceDate` (exclusive/inclusive ISO) and `data.today`. */
export function summarizeChangesSince(
  data: PMOSOverviewData | null,
  sinceDate: string,
  lang: Lang,
  hideNumbers = false,
): ChangeSummaryItem[] {
  if (!data) return [];
  const es = lang === 'es';
  const from = sinceDate.slice(0, 10);
  const items: ChangeSummaryItem[] = [];

  const newLabs = data.labs.filter((l) => l.date.slice(0, 10) >= from);
  if (newLabs.length > 0) {
    const uniqueMarkers = Array.from(new Set(newLabs.map((l) => {
      const info = LAB_MARKERS.find((m) => m.key === l.marker);
      return info ? (es ? info.labelEs : info.label) : l.marker;
    })));
    items.push({
      id: 'labs',
      icon: 'science',
      label: es
        ? (hideNumbers ? 'Nuevos análisis registrados' : `${newLabs.length} ${newLabs.length === 1 ? 'análisis nuevo' : 'análisis nuevos'}`)
        : (hideNumbers ? 'New lab results logged' : `${newLabs.length} new ${newLabs.length === 1 ? 'lab result' : 'lab results'}`),
      detail: uniqueMarkers.slice(0, 4).join(', '),
      href: '/pmos?tab=labs',
    });
  }

  const newPeriods = data.periodStarts.filter((d) => d.slice(0, 10) >= from);
  if (newPeriods.length > 0) {
    items.push({
      id: 'periods',
      icon: 'water_drop',
      label: es
        ? (hideNumbers ? 'Nuevos periodos registrados' : `${newPeriods.length} ${newPeriods.length === 1 ? 'periodo registrado' : 'periodos registrados'}`)
        : (hideNumbers ? 'New periods logged' : `${newPeriods.length} ${newPeriods.length === 1 ? 'period logged' : 'periods logged'}`),
      detail: es ? 'Revisa fechas y sangrado en el informe.' : 'Review dates and bleeding in the report.',
      href: '/period-history',
    });
  }

  const doseChanges = data.doseChanges.filter((d) => d.date.slice(0, 10) >= from);
  if (doseChanges.length > 0) {
    const medNames = doseChanges.map((dc) => {
      const med = data.medications.find((m) => m.id === dc.medication_id);
      return med ? `${med.name}${hideNumbers ? '' : ` (${dc.dose})`}` : (hideNumbers ? (es ? 'Medicación' : 'Medication') : dc.dose);
    });
    items.push({
      id: 'doses',
      icon: 'medication',
      label: es ? 'Cambios de dosis' : 'Dose changes',
      detail: Array.from(new Set(medNames)).slice(0, 3).join(', '),
      href: '/medications',
    });
  }

  const sideEffects = data.sideEffects.filter((e) => e.date.slice(0, 10) >= from);
  if (sideEffects.length > 0) {
    items.push({
      id: 'side_effects',
      icon: 'warning',
      label: es
        ? (hideNumbers ? 'Efectos secundarios registrados' : `${sideEffects.length} ${sideEffects.length === 1 ? 'efecto secundario' : 'efectos secundarios'}`)
        : (hideNumbers ? 'Side effects logged' : `${sideEffects.length} ${sideEffects.length === 1 ? 'side effect' : 'side effects'}`),
      detail: es ? 'Registrados en tu seguimiento de medicación.' : 'Logged in your medication tracker.',
      href: '/medications',
    });
  }

  const acneDays = data.acne.filter((a) => a.date.slice(0, 10) >= from && a.value > 0);
  if (acneDays.length > 0) {
    items.push({
      id: 'acne',
      icon: 'dermatology',
      label: es ? 'Actividad de acné registrada' : 'Acne activity logged',
      detail: hideNumbers
        ? (es ? 'Hubo registros de acné desde tu última consulta.' : 'Acne entries were logged since your last visit.')
        : (es ? `${acneDays.length} ${acneDays.length === 1 ? 'día con registro' : 'días con registro'}.` : `${acneDays.length} ${acneDays.length === 1 ? 'day logged' : 'days logged'}.`),
      href: '/skincare',
    });
  }

  const symptomDays = data.symptomTotals.filter((s) => s.date.slice(0, 10) >= from && s.total > 0);
  if (symptomDays.length > 0) {
    items.push({
      id: 'symptoms',
      icon: 'vital_signs',
      label: es ? 'Días con síntomas registrados' : 'Days with logged symptoms',
      detail: hideNumbers
        ? (es ? 'Revisa los patrones en Tendencias.' : 'Review patterns in Trends.')
        : (es ? `${symptomDays.length} ${symptomDays.length === 1 ? 'día' : 'días'} desde la última cita.` : `${symptomDays.length} ${symptomDays.length === 1 ? 'day' : 'days'} since last visit.`),
      href: '/trends',
    });
  }

  return items;
}

/** Calendar days from `lastVisitDate` to `today`, clamped to `[1, 180]` for PDF range slicing. */
export function daysSinceLastVisit(lastVisitDate: string, today: string): number {
  const from = parseLocalDate(lastVisitDate.slice(0, 10));
  const to = parseLocalDate(today.slice(0, 10));
  const diff = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  return Math.max(1, Math.min(180, diff));
}
