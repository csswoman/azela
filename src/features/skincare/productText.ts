import {
  dayOfUse,
  PRODUCT_FREQUENCIES,
  productExpiryState,
  productStatus,
  REMAINING_LEVELS,
  type ProductFrequency,
  type RoutineTime,
  type SkinProduct,
} from '@/lib/skincare/skincare';
import { shortDate, type Lang } from './ui';

export function timesLabel(times: RoutineTime[], lang: Lang): string {
  const es = lang === 'es';
  const m = times.includes('morning'), e = times.includes('evening');
  if (m && e) return es ? 'Mañana y noche' : 'Morning and evening';
  if (m) return es ? 'Mañana' : 'Morning';
  if (e) return es ? 'Noche' : 'Evening';
  return es ? 'Fuera de rutina' : 'Not in a routine';
}

/** Unknown values saved by earlier versions are shown as they are. */
export function frequencyLabel(freq: string | undefined, lang: Lang): string {
  if (!freq) return '';
  return Object.hasOwn(PRODUCT_FREQUENCIES, freq) ? PRODUCT_FREQUENCIES[freq as Exclude<ProductFrequency, ''>][lang] : freq;
}

export function statusText(p: SkinProduct, today: string, lang: Lang): string {
  const es = lang === 'es';
  const status = productStatus(p, today);
  if (status === 'paused') return es ? 'En pausa' : 'Paused';
  if (status === 'ended') return es ? 'Terminado' : 'Finished';
  if (status === 'upcoming') return `${es ? 'Desde el' : 'From'} ${shortDate(p.entry_date!, lang)}`;
  const day = dayOfUse(p, today);
  return day ? `${es ? 'Día' : 'Day'} ${day}` : (es ? 'Sin fecha' : 'No date');
}

/** What needs attention: expiry first, then running out. */
export function productWarnings(p: SkinProduct, today: string, lang: Lang): { text: string; urgent: boolean }[] {
  const es = lang === 'es';
  const out: { text: string; urgent: boolean }[] = [];
  const expiry = productExpiryState(p.expires_at, today);
  if (expiry === 'expired') out.push({ text: es ? 'Caducado' : 'Expired', urgent: true });
  if (expiry === 'soon') out.push({ text: `${es ? 'Caduca' : 'Expires'} ${shortDate(p.expires_at!, lang)}`, urgent: false });
  if (p.remaining_amount === 'low' || p.remaining_amount === 'empty') out.push({ text: REMAINING_LEVELS[p.remaining_amount][lang], urgent: false });
  return out;
}
