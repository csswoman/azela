import { CHECK, checkupStatusText } from '@/features/health/pmos/checkupText';
import { groupScreeningPlan, type ScreeningItem } from '@/lib/pmos/screening';
import type { DashboardLang } from './todaySummary';

export interface AttentionDose { medicationId: string; name: string; time: string }

export type AttentionItem =
  | { kind: 'check'; key: string; text: string; tone: 'due' | 'neutral'; href: string }
  | { kind: 'dose'; key: string; text: string; tone: 'due'; dose: AttentionDose };

/**
 * What a PMOS user can act on right now: overdue checks (most overdue first), doses whose time has
 * passed, then checks never logged. An exam waiting for its result or a later agreed date is not pending.
 */
export function pmosAttention({ plan, pendingDoses, now, lang, hideNumbers }: {
  plan: ScreeningItem[];
  /** Today's doses not marked as taken. */
  pendingDoses: readonly AttentionDose[];
  /** Local time as 'HH:MM'. */
  now: string;
  lang: DashboardLang;
  hideNumbers: boolean;
}): AttentionItem[] {
  const groups = groupScreeningPlan(plan);
  const check = (tone: 'due' | 'neutral') => (item: ScreeningItem): AttentionItem => ({
    kind: 'check', key: item.key, tone,
    text: `${CHECK[item.key][lang]}, ${checkupStatusText(item, lang, hideNumbers).toLowerCase()}`,
    href: `/pmos?tab=labs&marker=${CHECK[item.key].target}`,
  });
  const doses = pendingDoses
    .filter((d) => d.time.slice(0, 5) <= now)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((dose): AttentionItem => ({ kind: 'dose', key: `${dose.medicationId}-${dose.time}`, tone: 'due', text: `${dose.name} ${dose.time.slice(0, 5)}`, dose }));
  return [...groups.due.map(check('due')), ...doses, ...groups.never.map(check('neutral'))];
}

/** Never says "all is well": the app only knows what was logged. */
export function attentionHeadline({ count, dosesLater, lang, hideNumbers }: { count: number; dosesLater: boolean; lang: DashboardLang; hideNumbers: boolean }): string {
  const es = lang === 'es';
  if (count === 0) {
    if (dosesLater) return es ? 'Nada pendiente por ahora' : 'Nothing pending for now';
    return es ? 'Nada pendiente por hoy' : 'Nothing pending today';
  }
  const title = es ? 'Para atender' : 'To look at';
  if (hideNumbers) return title;
  return `${title}: ${count} ${es ? (count === 1 ? 'cosa' : 'cosas') : (count === 1 ? 'thing' : 'things')}`;
}
