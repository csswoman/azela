import { symptomName } from '@/features/cycle/patterns/format';

export type ObservationKind =
  | 'medication_adjustment'
  | 'study_request'
  | 'general_indication'
  | 'referral';

export const OBSERVATION_KINDS: { value: ObservationKind; es: string; en: string }[] = [
  { value: 'medication_adjustment', es: 'Ajuste de medicación', en: 'Medication adjustment' },
  { value: 'study_request', es: 'Solicitud de estudio', en: 'Study request' },
  { value: 'general_indication', es: 'Indicación general', en: 'General indication' },
  { value: 'referral', es: 'Derivación', en: 'Referral' },
];

export interface ObservationSnapshot {
  symptom_key: string;
  start_date: string;
  end_date: string;
  days_present: number;
  days_evaluated: number;
}

export interface VisitObservation {
  id: string;
  symptom_key: string | null;
  start_date: string | null;
  end_date: string | null;
  days_present: number | null;
  days_evaluated: number | null;
  question: string;
  kind: ObservationKind | null;
  next_appointment_date: string | null;
  include_in_report: boolean;
  created_at: string;
}

export const observationFields =
  'id,symptom_key,start_date,end_date,days_present,days_evaluated,question,kind,next_appointment_date,include_in_report,created_at';

export function observationKindLabel(kind: ObservationKind | string | null | undefined, lang: 'es' | 'en'): string | null {
  if (!kind) return null;
  const found = OBSERVATION_KINDS.find((item) => item.value === kind);
  return found ? found[lang] : null;
}

export function formatObservationDate(value: string, lang: 'es' | 'en'): string {
  const es = lang === 'es';
  const format = new Intl.DateTimeFormat(es ? 'es-PE' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  const iso = value.length > 10 ? value : `${value}T12:00:00Z`;
  return format.format(new Date(iso));
}

export function observationText(
  observation: Pick<VisitObservation, 'symptom_key' | 'start_date' | 'end_date' | 'days_present' | 'days_evaluated'>,
  lang: 'es' | 'en',
) {
  if (
    !observation.symptom_key
    || !observation.start_date
    || !observation.end_date
    || observation.days_present == null
    || observation.days_evaluated == null
  ) {
    return '';
  }
  const es = lang === 'es';
  const period = `${formatObservationDate(observation.start_date, lang)} – ${formatObservationDate(observation.end_date, lang)}`;
  const { days_present: present, days_evaluated: evaluated } = observation;
  const name = symptomName(observation.symptom_key, lang);
  return es
    ? `${name} · ${present} de ${evaluated} días con registro de este síntoma (${period})`
    : `${name} · ${present} of ${evaluated} days with a record for this symptom (${period})`;
}

export function formatObservationForReport(observation: VisitObservation, lang: 'es' | 'en'): string {
  const es = lang === 'es';
  const kindLabel = observationKindLabel(observation.kind, lang);
  const snapshot = observationText(observation, lang);
  const body = observation.question.trim();
  const main = [snapshot, body].filter(Boolean).join(' — ');
  const typed = kindLabel && main ? `${kindLabel}: ${main}` : kindLabel || main;
  if (!typed) return '';
  if (!observation.next_appointment_date) return typed;
  const nextLabel = es
    ? `próxima consulta: ${formatObservationDate(observation.next_appointment_date, lang)}`
    : `next visit: ${formatObservationDate(observation.next_appointment_date, lang)}`;
  return `${typed} (${nextLabel})`;
}

export function observationTableMissing(error: { code?: string }) {
  return error.code === '42P01' || error.code === 'PGRST205';
}
