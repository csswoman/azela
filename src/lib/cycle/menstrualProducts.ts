import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

/**
 * Optional menstrual products tracking (Phase 7 · P3).
 * Tracks product type, changes, saturation, leaks, comfort and explicitly measured volume.
 * IMPORTANT: Never converts product counts (pads, tampons, etc.) into milliliters automatically.
 */

export type MenstrualProductType = 'pad' | 'tampon' | 'cup' | 'disc' | 'period_underwear';

export const MENSTRUAL_PRODUCT_TYPES: MenstrualProductType[] = [
  'pad',
  'tampon',
  'cup',
  'disc',
  'period_underwear',
];

export const MENSTRUAL_PRODUCT_LABELS: Record<MenstrualProductType, { es: string; en: string }> = {
  pad: { es: 'Compresa', en: 'Pad' },
  tampon: { es: 'Tampón', en: 'Tampon' },
  cup: { es: 'Copa', en: 'Cup' },
  disc: { es: 'Disco', en: 'Disc' },
  period_underwear: { es: 'Ropa menstrual', en: 'Period underwear' },
};

export type SaturationLevel = 'light' | 'medium' | 'full' | 'overflow';

export const SATURATION_LABELS: Record<SaturationLevel, { es: string; en: string }> = {
  light: { es: 'Poca', en: 'Light' },
  medium: { es: 'Media', en: 'Medium' },
  full: { es: 'Llena', en: 'Full' },
  overflow: { es: 'Desbordada', en: 'Overflow' },
};

export type ComfortLevel = 'comfortable' | 'neutral' | 'uncomfortable';

export const COMFORT_LABELS: Record<ComfortLevel, { es: string; en: string }> = {
  comfortable: { es: 'Cómoda', en: 'Comfortable' },
  neutral: { es: 'Neutra', en: 'Neutral' },
  uncomfortable: { es: 'Incómoda', en: 'Uncomfortable' },
};

export interface MenstrualProductEntry {
  id: string;
  date: string; // YYYY-MM-DD
  product: MenstrualProductType;
  /** Number of changes recorded for this entry (optional). */
  changes: number | null;
  saturation: SaturationLevel | null;
  leaks: boolean;
  comfort: ComfortLevel | null;
  /** Explicitly measured volume in milliliters (e.g. from a graduated cup/disc). Never auto-estimated. */
  measuredVolumeMl: number | null;
  note?: string;
  createdAt: string;
}

export interface MenstrualProductSummary {
  totalEntries: number;
  daysWithEntries: number;
  totalChanges: number | null;
  byProduct: Partial<Record<MenstrualProductType, number>>;
  leaksCount: number;
  /** Number of entries with an explicitly measured mL value. */
  measuredVolumeEntries: number;
  /** Sum of explicitly measured mL values only; null when none were entered. Never derived from product counts. */
  totalMeasuredMl: number | null;
}

const STORAGE_KEY = 'menstrual_products_v1';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

const VALID_PRODUCTS = new Set<MenstrualProductType>(MENSTRUAL_PRODUCT_TYPES);
const VALID_SATURATION = new Set<SaturationLevel>(['light', 'medium', 'full', 'overflow']);
const VALID_COMFORT = new Set<ComfortLevel>(['comfortable', 'neutral', 'uncomfortable']);

export function sanitizeMenstrualProductEntries(raw: unknown): MenstrualProductEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: MenstrualProductEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (!isIsoDate(r.date)) continue;
    if (!VALID_PRODUCTS.has(r.product as MenstrualProductType)) continue;

    const changes =
      typeof r.changes === 'number' && Number.isFinite(r.changes) && r.changes >= 1
        ? Math.round(r.changes)
        : null;
    const saturation = VALID_SATURATION.has(r.saturation as SaturationLevel)
      ? (r.saturation as SaturationLevel)
      : null;
    const comfort = VALID_COMFORT.has(r.comfort as ComfortLevel)
      ? (r.comfort as ComfortLevel)
      : null;
    const measuredVolumeMl =
      typeof r.measuredVolumeMl === 'number' && Number.isFinite(r.measuredVolumeMl) && r.measuredVolumeMl > 0
        ? Math.round(r.measuredVolumeMl * 10) / 10
        : null;

    out.push({
      id: r.id,
      date: r.date,
      product: r.product as MenstrualProductType,
      changes,
      saturation,
      leaks: r.leaks === true,
      comfort,
      measuredVolumeMl,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 300) : undefined,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function readMenstrualProductEntries(userId: string | null | undefined): MenstrualProductEntry[] {
  return sanitizeMenstrualProductEntries(readUserJson(userId ?? null, STORAGE_KEY));
}

export function saveMenstrualProductEntry(
  userId: string | null | undefined,
  entry: MenstrualProductEntry,
): MenstrualProductEntry[] {
  const current = readMenstrualProductEntries(userId);
  const filtered = current.filter((e) => e.id !== entry.id);
  const next = sanitizeMenstrualProductEntries([entry, ...filtered]);
  writeUserJson(userId ?? null, STORAGE_KEY, next);
  return next;
}

export function deleteMenstrualProductEntry(
  userId: string | null | undefined,
  id: string,
): MenstrualProductEntry[] {
  const next = readMenstrualProductEntries(userId).filter((e) => e.id !== id);
  writeUserJson(userId ?? null, STORAGE_KEY, next);
  return next;
}

/**
 * Aggregates logged menstrual product entries without ever converting product counts to mL.
 */
export function summarizeMenstrualProducts(
  entries: MenstrualProductEntry[],
  from?: string,
  to?: string,
): MenstrualProductSummary {
  const scoped = entries.filter((e) => (!from || e.date >= from) && (!to || e.date <= to));
  const days = new Set<string>();
  const byProduct: Partial<Record<MenstrualProductType, number>> = {};
  let changesSum = 0;
  let hasChanges = false;
  let leaksCount = 0;
  let measuredSum = 0;
  let measuredCount = 0;

  for (const e of scoped) {
    days.add(e.date);
    byProduct[e.product] = (byProduct[e.product] ?? 0) + 1;
    if (e.changes != null) {
      changesSum += e.changes;
      hasChanges = true;
    }
    if (e.leaks) leaksCount += 1;
    if (e.measuredVolumeMl != null && e.measuredVolumeMl > 0) {
      measuredSum += e.measuredVolumeMl;
      measuredCount += 1;
    }
  }

  return {
    totalEntries: scoped.length,
    daysWithEntries: days.size,
    totalChanges: hasChanges ? changesSum : null,
    byProduct,
    leaksCount,
    measuredVolumeEntries: measuredCount,
    totalMeasuredMl: measuredCount > 0 ? Math.round(measuredSum * 10) / 10 : null,
  };
}
