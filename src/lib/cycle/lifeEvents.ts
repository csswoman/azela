/**
 * Life events (Fase 5): travel, illness, stress, schedule changes, moving, nutrition,
 * medication, exercise, or rest. Strictly observational — never infers causation.
 */

export type LifeEventCategory =
  | 'travel'
  | 'illness'
  | 'stress'
  | 'schedule'
  | 'move'
  | 'nutrition'
  | 'medication'
  | 'exercise'
  | 'rest';

export const LIFE_EVENT_CATEGORIES: LifeEventCategory[] = [
  'travel',
  'illness',
  'stress',
  'schedule',
  'move',
  'nutrition',
  'medication',
  'exercise',
  'rest',
];

export const LIFE_EVENT_LABELS: Record<LifeEventCategory, { es: string; en: string; icon: string }> = {
  travel: { es: 'Viaje', en: 'Travel', icon: 'flight' },
  illness: { es: 'Enfermedad', en: 'Illness', icon: 'sick' },
  stress: { es: 'Estrés', en: 'Stress', icon: 'psychology' },
  schedule: { es: 'Horarios', en: 'Schedule', icon: 'schedule' },
  move: { es: 'Mudanza', en: 'Moving', icon: 'home_work' },
  nutrition: { es: 'Alimentación', en: 'Nutrition', icon: 'restaurant' },
  medication: { es: 'Medicación', en: 'Medication', icon: 'medication' },
  exercise: { es: 'Ejercicio', en: 'Exercise', icon: 'directions_run' },
  rest: { es: 'Descanso', en: 'Rest', icon: 'bedtime' },
};

export interface LifeEvent {
  id: string;
  date: string; // YYYY-MM-DD
  endDate?: string | null; // YYYY-MM-DD
  category: LifeEventCategory;
  note?: string;
  createdAt: string;
}

const STORAGE_PREFIX = 'azela_life_events_v1:';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function sanitizeLifeEvents(raw: unknown): LifeEvent[] {
  if (!Array.isArray(raw)) return [];
  const validCats = new Set<LifeEventCategory>(LIFE_EVENT_CATEGORIES);
  const out: LifeEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (!isIsoDate(r.date)) continue;
    if (!validCats.has(r.category as LifeEventCategory)) continue;
    out.push({
      id: r.id.trim(),
      date: r.date,
      endDate: isIsoDate(r.endDate) && r.endDate >= r.date ? r.endDate : null,
      category: r.category as LifeEventCategory,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 180) : undefined,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function readLifeEvents(userId: string | null | undefined): LifeEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? sanitizeLifeEvents(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveLifeEvent(userId: string | null | undefined, event: LifeEvent): LifeEvent[] {
  const current = readLifeEvents(userId);
  const next = sanitizeLifeEvents([event, ...current.filter((e) => e.id !== event.id)]);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteLifeEvent(userId: string | null | undefined, id: string): LifeEvent[] {
  const next = readLifeEvents(userId).filter((e) => e.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

/** Returns events that overlap [startIso, endIso] inclusive. Pure visual overlay; no causal claim. */
export function eventsInRange(events: readonly LifeEvent[], startIso: string, endIso: string): LifeEvent[] {
  const s = startIso.slice(0, 10);
  const e = endIso.slice(0, 10);
  return events.filter((ev) => {
    const evStart = ev.date.slice(0, 10);
    const evEnd = (ev.endDate ?? ev.date).slice(0, 10);
    return evStart <= e && evEnd >= s;
  });
}

export function eventContextDisclaimer(lang: 'es' | 'en'): string {
  return lang === 'es'
    ? 'Los acontecimientos se muestran solo como contexto visual; no indican causa ni efecto.'
    : 'Life events are shown as visual context only; they do not imply cause or effect.';
}
