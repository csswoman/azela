import { symptomName } from '@/features/cycle/patterns/format';

export interface ObservationSnapshot {
  symptom_key: string;
  start_date: string;
  end_date: string;
  days_present: number;
  days_evaluated: number;
}

export interface VisitObservation extends ObservationSnapshot {
  id: string;
  question: string;
  include_in_report: boolean;
}

export const observationFields = 'id,symptom_key,start_date,end_date,days_present,days_evaluated,question,include_in_report';

export function observationText(observation: ObservationSnapshot, lang: 'es' | 'en') {
  const es = lang === 'es';
  const format = new Intl.DateTimeFormat(es ? 'es-PE' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  const date = (value: string) => format.format(new Date(`${value}T12:00:00Z`));
  const period = `${date(observation.start_date)} – ${date(observation.end_date)}`;
  const { days_present: present, days_evaluated: evaluated } = observation;
  const name = symptomName(observation.symptom_key, lang);
  return es
    ? `${name} · ${present} de ${evaluated} días con registro de este síntoma (${period})`
    : `${name} · ${present} of ${evaluated} days with a record for this symptom (${period})`;
}

export function observationTableMissing(error: { code?: string }) {
  return error.code === '42P01' || error.code === 'PGRST205';
}
