import type { DashboardLang } from './todaySummary';

export type EnergyTier = 'low' | 'mid' | 'high';
export type DayPart = 'morning' | 'afternoon' | 'evening';

/** Energy is stored 1-10; home shows three levels, with the same cuts as the chart labels. */
export function energyTier(value: number | null): EnergyTier | null {
  if (value == null) return null;
  if (value <= 3) return 'low';
  if (value <= 7) return 'mid';
  return 'high';
}

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 19) return 'afternoon';
  return 'evening';
}

const GREETING: Record<DashboardLang, Record<DayPart, string>> = {
  es: { morning: 'Buenos días', afternoon: 'Buenas tardes', evening: 'Buenas noches' },
  en: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening' },
};

export function greetingFor(hour: number, lang: DashboardLang, name?: string): string {
  const base = GREETING[lang][dayPart(hour)];
  return name ? `${base}, ${name}` : base;
}

/** "14:00" as { clock: "2:00", period: "p. m." }; null when the value is not a time. */
export function splitClock(hhmm: string | null | undefined, lang: DashboardLang): { clock: string; period: string } | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  const pm = hour >= 12;
  return {
    clock: `${hour % 12 || 12}:${match[2]}`,
    period: lang === 'es' ? (pm ? 'p. m.' : 'a. m.') : (pm ? 'PM' : 'AM'),
  };
}

/** Sleep under this many hours counts as short when it is compared with low energy. */
export const SHORT_SLEEP_HOURS = 7;
/** Smallest gap (hours) with the other days before the headline mentions sleep. */
const MIN_SLEEP_GAP = 0.5;

const COUNT_ES = ['', 'Tu día', 'Tus dos días', 'Tus tres días', 'Tus cuatro días', 'Tus cinco días', 'Tus seis días'];
const COUNT_EN = ['', 'Your low-energy day', 'Your two low-energy days', 'Your three low-energy days', 'Your four low-energy days', 'Your five low-energy days', 'Your six low-energy days'];

const average = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;

/**
 * One sentence about the week's energy. It mentions sleep only when every low-energy day
 * followed a short night and the other days had clearly more sleep. It describes what was
 * logged and never claims a cause.
 */
export function weekEnergyHeadline(
  energy: readonly (number | null)[],
  sleepHours: readonly (number | null)[],
  lang: DashboardLang,
  hideNumbers = false,
): string {
  const es = lang === 'es';
  const known = energy.filter((v): v is number => v != null);
  if (known.length < 3) {
    if (hideNumbers) return es ? 'Tu tendencia aparecerá con más registros' : 'Your trend will appear with more logs';
    return es ? 'Con 3 registros verás tu tendencia' : 'Log 3 days to see your trend';
  }

  const low: (number | null)[] = [];
  const rest: number[] = [];
  energy.forEach((value, i) => {
    if (value == null) return;
    const sleep = sleepHours[i] ?? null;
    if (energyTier(value) === 'low') low.push(sleep);
    else if (sleep != null) rest.push(sleep);
  });
  const lowSleep = low.filter((h): h is number => h != null);
  const linked = low.length > 0
    && low.length < COUNT_ES.length
    && lowSleep.length === low.length
    && lowSleep.every((h) => h < SHORT_SLEEP_HOURS)
    && rest.length > 0
    && average(rest) - average(lowSleep) >= MIN_SLEEP_GAP;
  if (linked) {
    const hours = Math.round(average(lowSleep));
    if (es) {
      const verb = low.length === 1 ? 'llegó' : 'llegaron';
      return `${COUNT_ES[low.length]} de energía baja ${verb} tras dormir ${hideNumbers ? 'menos' : `unas ${hours} horas`}`;
    }
    return `${COUNT_EN[low.length]} came after ${hideNumbers ? 'less sleep' : `about ${hours} hours of sleep`}`;
  }

  const tier = energyTier(average(known));
  if (es) return `Tu energía fue sobre todo ${tier === 'low' ? 'baja' : tier === 'mid' ? 'media' : 'alta'}`;
  return `Your energy was mostly ${tier === 'mid' ? 'medium' : tier}`;
}
