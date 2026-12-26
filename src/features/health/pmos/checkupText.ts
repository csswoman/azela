import type { LabMarker } from '@/lib/pmos/metrics';
import type { ScreeningItem, ScreeningKey } from '@/lib/pmos/screening';
import { fmtShort, type Lang } from './ui';
import type { Tone } from './visuals';

/** Where a shortcut to the labs tab lands: a lab marker, or the form for home measurements. */
export type LabsTarget = LabMarker | 'home';

/** Name, reason and look of each periodic check, shared by the kit and the dashboard. */
export const CHECK: Record<ScreeningKey, { es: string; en: string; whyEs: string; whyEn: string; target: LabsTarget; tone: Tone }> = {
  glucose: { es: 'Glucosa o HbA1c', en: 'Glucose or HbA1c', target: 'hba1c', tone: 'durazno',
    whyEs: 'Cada 1 a 3 años según tu riesgo.', whyEn: 'Every 1 to 3 years depending on risk.' },
  lipids: { es: 'Perfil lipídico', en: 'Lipid profile', target: 'total_cholesterol', tone: 'verde',
    whyEs: 'Al diagnóstico y luego según tu riesgo cardiovascular.', whyEn: 'At diagnosis and then according to cardiovascular risk.' },
  blood_pressure: { es: 'Presión arterial', en: 'Blood pressure', target: 'home', tone: 'agua',
    whyEs: 'Al menos una vez al año.', whyEn: 'At least once a year.' },
  vitamin_b12: { es: 'Vitamina B12', en: 'Vitamin B12', target: 'vitamin_b12', tone: 'lila',
    whyEs: 'Porque tomas metformina, que puede bajarla con el tiempo.', whyEn: 'Because you take metformin, which can lower it over time.' },
};

export function checkupStatusText(item: ScreeningItem, lang: Lang, hideNumbers = false): string {
  const es = lang === 'es';
  const days = (n: number) => `${n} ${es ? (n === 1 ? 'día' : 'días') : (n === 1 ? 'day' : 'days')}`;
  // A future date agreed for a check that was never done is a plan, not "up to date".
  if (item.status === 'ok' && !item.last && item.agreedDateUsed && item.due) return `${es ? 'Acordado' : 'Agreed'}: ${fmtShort(item.due, lang, false)}`;
  switch (item.status) {
    case 'never': return es ? 'Sin registro' : 'Not logged';
    case 'awaiting_result': return es ? 'Sin resultado aún' : 'Awaiting result';
    case 'due':
      if (hideNumbers) return es ? 'Pendiente' : 'Due';
      return (item.overdueDays ?? 0) <= 0 ? (es ? 'Vence hoy' : 'Due today') : (es ? `Venció hace ${days(item.overdueDays!)}` : `Overdue by ${days(item.overdueDays!)}`);
    case 'soon':
      if (hideNumbers) return es ? 'Se acerca' : 'Coming up';
      return (item.daysUntilDue ?? 0) <= 0 ? (es ? 'Vence hoy' : 'Due today') : (es ? `En ${days(item.daysUntilDue!)}` : `In ${days(item.daysUntilDue!)}`);
    default: return es ? 'Al día' : 'Up to date';
  }
}
