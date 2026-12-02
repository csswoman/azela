/** Skincare products, routines and zones. Pure helpers shared by the skincare view. */

export type RoutineTime = 'morning' | 'evening';
export type SkinZone = 'face' | 'neck' | 'armpits' | 'folds' | 'chest' | 'back' | 'scalp' | 'other';
export type ProductCategory = 'cleanser' | 'treatment' | 'exfoliant' | 'hydration' | 'sunscreen' | 'night' | 'other';
type Label = { es: string; en: string };

export const SKIN_ZONES: Record<SkinZone, Label & { icon: string }> = {
  face: { es: 'Cara', en: 'Face', icon: 'face' },
  neck: { es: 'Cuello', en: 'Neck', icon: 'neck' },
  armpits: { es: 'Axilas', en: 'Armpits', icon: 'hand_palm' },
  folds: { es: 'Pliegues', en: 'Skin folds', icon: 'person_simple' },
  chest: { es: 'Pecho', en: 'Chest', icon: 'heart' },
  back: { es: 'Espalda', en: 'Back', icon: 'person' },
  scalp: { es: 'Cuero cabelludo', en: 'Scalp', icon: 'face' },
  other: { es: 'Otra zona', en: 'Other area', icon: 'more_horiz' },
};
export const ZONE_KEYS = Object.keys(SKIN_ZONES) as SkinZone[];

export const PRODUCT_CATEGORIES: Record<ProductCategory, Label & { icon: string; tone: string }> = {
  cleanser: { es: 'Limpiador', en: 'Cleanser', icon: 'hand_soap', tone: 'bg-verde-soft text-verde-ink' },
  treatment: { es: 'Sérum o tratamiento', en: 'Serum or treatment', icon: 'water_drop', tone: 'bg-verde-soft text-verde-ink' },
  exfoliant: { es: 'Ácido o exfoliante', en: 'Acid or exfoliant', icon: 'science', tone: 'bg-rosa-soft text-vino' },
  hydration: { es: 'Hidratante', en: 'Moisturizer', icon: 'drop_half', tone: 'bg-verde-soft text-verde-ink' },
  sunscreen: { es: 'Protector solar', en: 'Sunscreen', icon: 'wb_sunny', tone: 'bg-rosa-soft text-vino' },
  night: { es: 'Retinoide o de noche', en: 'Retinoid or night', icon: 'nightlight', tone: 'bg-muted text-muted-foreground' },
  other: { es: 'Otro', en: 'Other', icon: 'sparkle', tone: 'bg-muted text-muted-foreground' },
};
export const CATEGORY_KEYS = Object.keys(PRODUCT_CATEGORIES) as ProductCategory[];

/** Photo areas (see lib/photos/progress) that belong to skin care, in display order. */
export const SKIN_PHOTO_AREAS = ['face', 'chin', 'neck', 'armpits', 'scalp', 'chest', 'back', 'other'] as const;

/** Habit names that mark a skincare routine as done, in both languages. */
export const ROUTINE_HABITS: Record<RoutineTime, Label> = {
  morning: { es: 'Rutina de piel de mañana', en: 'Morning skincare' },
  evening: { es: 'Rutina de piel de noche', en: 'Evening skincare' },
};
export function routineHabitTime(name: string): RoutineTime | null {
  const n = name.trim().toLowerCase();
  for (const time of ['morning', 'evening'] as const) {
    if (n === ROUTINE_HABITS[time].es.toLowerCase() || n === ROUTINE_HABITS[time].en.toLowerCase()) return time;
  }
  return null;
}

export interface SkinProduct {
  id: string;
  title: string;
  details: string;
  category: ProductCategory;
  concentration: string;
  routine_times: RoutineTime[];
  zones: SkinZone[];
  entry_date: string | null;
  end_date: string | null;
  paused_at: string | null;
  morning_position: number | null;
  evening_position: number | null;
}

const isTime = (v: unknown): v is RoutineTime => v === 'morning' || v === 'evening';
const isZone = (v: unknown): v is SkinZone => typeof v === 'string' && Object.hasOwn(SKIN_ZONES, v);

/** Turns a raw `self_care_entries` row into a product, dropping unknown values. */
export function parseProduct(row: Record<string, unknown>): SkinProduct {
  const category = typeof row.category === 'string' && Object.hasOwn(PRODUCT_CATEGORIES, row.category) ? row.category as ProductCategory : 'other';
  const date = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    details: typeof row.details === 'string' ? row.details : '',
    category,
    concentration: typeof row.concentration === 'string' ? row.concentration : '',
    routine_times: Array.isArray(row.routine_times) ? [...new Set(row.routine_times.filter(isTime))] : [],
    zones: Array.isArray(row.zones) ? [...new Set(row.zones.filter(isZone))] : [],
    entry_date: date(row.entry_date),
    end_date: date(row.end_date),
    paused_at: date(row.paused_at),
    morning_position: num(row.morning_position),
    evening_position: num(row.evening_position),
  };
}

/** Whole days between two ISO dates (b − a). */
export function daysBetween(a: string, b: string): number {
  const ms = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  return Math.round(ms / 86_400_000);
}

export type ProductStatus = 'active' | 'paused' | 'ended' | 'upcoming';
export function productStatus(p: SkinProduct, today: string): ProductStatus {
  if (p.end_date && p.end_date < today) return 'ended';
  if (p.paused_at) return 'paused';
  if (p.entry_date && p.entry_date > today) return 'upcoming';
  return 'active';
}

/** Day of use on `date`, counting the start date as day 1. Null without a start date or before it. */
export function dayOfUse(p: SkinProduct, date: string): number | null {
  if (!p.entry_date || p.entry_date > date) return null;
  return daysBetween(p.entry_date, date) + 1;
}

/** Products in use on a given date (started on or before it and not yet ended). Pauses are not dated. */
export function productsOnDate(products: SkinProduct[], date: string): SkinProduct[] {
  return products.filter((p) => p.entry_date && p.entry_date <= date && (!p.end_date || p.end_date >= date));
}

const positionOf = (p: SkinProduct, time: RoutineTime) => (time === 'morning' ? p.morning_position : p.evening_position);

/** Active products that are a step of the routine, in step order (unpositioned ones last, by name). */
export function routineSteps(products: SkinProduct[], time: RoutineTime, today: string): SkinProduct[] {
  return products
    .filter((p) => p.routine_times.includes(time) && productStatus(p, today) === 'active')
    .sort((a, b) => (positionOf(a, time) ?? 1e6) - (positionOf(b, time) ?? 1e6) || a.title.localeCompare(b.title));
}

/** Active products that could be added to the routine. */
export function routineCandidates(products: SkinProduct[], time: RoutineTime, today: string): SkinProduct[] {
  return products.filter((p) => !p.routine_times.includes(time) && productStatus(p, today) === 'active');
}

/** New positions (index-based) after moving step `index` by `delta`. Only changed rows are returned. */
export function moveStep(steps: SkinProduct[], index: number, delta: -1 | 1, time: RoutineTime): { id: string; position: number }[] {
  const target = index + delta;
  if (index < 0 || index >= steps.length || target < 0 || target >= steps.length) return [];
  const order = [...steps];
  [order[index], order[target]] = [order[target], order[index]];
  return order.flatMap((p, i) => (positionOf(p, time) === i ? [] : [{ id: p.id, position: i }]));
}

export function zoneCounts(products: SkinProduct[], today: string): Record<SkinZone, number> {
  const counts = Object.fromEntries(ZONE_KEYS.map((z) => [z, 0])) as Record<SkinZone, number>;
  for (const p of products) if (productStatus(p, today) !== 'ended') for (const z of p.zones) counts[z]++;
  return counts;
}

/** "Limpiador 10 %" style label. */
export function productLabel(p: Pick<SkinProduct, 'title' | 'concentration'>): string {
  return p.concentration ? `${p.title} ${p.concentration}` : p.title;
}

/** Monday-first dates (ISO) of the week containing `today`. */
export function weekDates(today: string): string[] {
  const d = new Date(`${today}T12:00:00Z`);
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const x = new Date(monday);
    x.setUTCDate(monday.getUTCDate() + i);
    return x.toISOString().slice(0, 10);
  });
}
