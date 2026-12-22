import { FOOD_DATABASE, getFoodImageUrl, type FoodCategory, type FoodItem } from '@/data/nutritionFoods';
import { addDays } from './week';
import { groceryDepartment, normalizeItem, toSingularWord } from './grocery';

export type PantryLocation = 'fridge' | 'freezer' | 'pantry';
export type PantryStockStatus = 'in_stock' | 'low' | 'out';
export type PantryCategory = 'produce' | 'protein' | 'dairy' | 'grains' | 'pantry' | 'other';

export const PANTRY_LOCATIONS: PantryLocation[] = ['fridge', 'freezer', 'pantry'];
export const PANTRY_STOCK_STATUSES: PantryStockStatus[] = ['in_stock', 'low', 'out'];
export const PANTRY_CATEGORIES: PantryCategory[] = ['produce', 'protein', 'dairy', 'grains', 'pantry', 'other'];

export const PANTRY_UNITS = ['u', 'g', 'kg', 'ml', 'l', 'taza', 'cda', 'cdta', 'paq', 'lata', 'manojo'] as const;
export type PantryUnit = (typeof PANTRY_UNITS)[number];

const UNIT_ALIASES: Record<string, string> = {
  u: 'u',
  ud: 'u',
  uds: 'u',
  unidad: 'u',
  unidades: 'u',
  unit: 'u',
  units: 'u',
  pieza: 'u',
  piezas: 'u',
  g: 'g',
  gr: 'g',
  grs: 'g',
  gramo: 'g',
  gramos: 'g',
  kg: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  ml: 'ml',
  l: 'l',
  lt: 'l',
  litro: 'l',
  litros: 'l',
  liter: 'l',
  liters: 'l',
  taza: 'taza',
  tazas: 'taza',
  cup: 'taza',
  cups: 'taza',
  cda: 'cda',
  cdas: 'cda',
  cucharada: 'cda',
  cucharadas: 'cda',
  tbsp: 'cda',
  cdta: 'cdta',
  cdtas: 'cdta',
  cucharadita: 'cdta',
  cucharaditas: 'cdta',
  tsp: 'cdta',
  paq: 'paq',
  paquete: 'paq',
  paquetes: 'paq',
  pack: 'paq',
  lata: 'lata',
  latas: 'lata',
  can: 'lata',
  cans: 'lata',
  manojo: 'manojo',
  manojos: 'manojo',
  bunch: 'manojo',
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Normalizes a pantry item name for duplicate comparison (case and accent insensitive). */
export function pantryNameKey(name: string): string {
  return normalizeItem(name);
}

/**
 * Converts a free-text quantity into `{ numericQty, unit }` ONLY when the value is unambiguous.
 * Vague phrases ("un poco", "algo", "a gusto") or empty strings return `{ numericQty: null, unit: null }`.
 */
export function parseQuantityText(raw: string | null | undefined): { numericQty: number | null; unit: string | null } {
  const cleaned = (raw ?? '').trim().toLowerCase().replace(',', '.');
  if (!cleaned) return { numericQty: null, unit: null };

  // Plain positive/zero number (e.g. "4", "1.5")
  const bare = cleaned.match(/^(\d+(?:\.\d+)?)$/);
  if (bare) {
    const val = Number(bare[1]);
    return Number.isFinite(val) && val >= 0 ? { numericQty: roundQty(val), unit: 'u' } : { numericQty: null, unit: null };
  }

  // Number followed by a recognized unit (e.g. "500 g", "1.5kg", "4 unidades", "2 latas")
  const withUnit = cleaned.match(/^(\d+(?:\.\d+)?)\s*([a-zñáéíóú]+)\.?$/i);
  if (withUnit) {
    const val = Number(withUnit[1]);
    const unitKey = normalizeItem(withUnit[2]);
    const mapped = UNIT_ALIASES[unitKey];
    if (Number.isFinite(val) && val >= 0 && mapped) {
      return { numericQty: roundQty(val), unit: mapped };
    }
  }

  return { numericQty: null, unit: null };
}

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** Formats quantity for UI display. Returns `null` when unknown (never treats unknown as 0). */
export function formatPantryQuantity(
  item: { numericQty?: number | null; unit?: string | null; quantity?: string | null },
  isEs: boolean,
): string | null {
  if (typeof item.numericQty === 'number' && Number.isFinite(item.numericQty)) {
    const n = Number.isInteger(item.numericQty)
      ? String(item.numericQty)
      : String(roundQty(item.numericQty)).replace(/\.?0+$/, '');
    const u = (item.unit ?? '').trim();
    if (!u || u === 'u') {
      return `${n} ${isEs ? (item.numericQty === 1 ? 'unidad' : 'u') : (item.numericQty === 1 ? 'unit' : 'units')}`;
    }
    if (u === 'taza') return `${n} ${isEs ? (item.numericQty === 1 ? 'taza' : 'tazas') : (item.numericQty === 1 ? 'cup' : 'cups')}`;
    if (u === 'paq') return `${n} ${isEs ? 'paq' : 'pack'}`;
    if (u === 'lata') return `${n} ${isEs ? (item.numericQty === 1 ? 'lata' : 'latas') : (item.numericQty === 1 ? 'can' : 'cans')}`;
    if (u === 'manojo') return `${n} ${isEs ? (item.numericQty === 1 ? 'manojo' : 'manojos') : (item.numericQty === 1 ? 'bunch' : 'bunches')}`;
    return `${n} ${u}`;
  }
  const text = (item.quantity ?? '').trim();
  return text ? text : null;
}

/** True when `expiresAt` is strictly before `today` (YYYY-MM-DD). */
export function isExpiredDate(expiresAt: string | null | undefined, today: string): boolean {
  if (!expiresAt) return false;
  const date = expiresAt.slice(0, 10);
  if (!DATE_RE.test(date) || !DATE_RE.test(today)) return false;
  return date < today;
}

/** True when `expiresAt` is today or within `withinDays` days in the future (excludes past dates). */
export function isExpiringInWindow(expiresAt: string | null | undefined, today: string, withinDays = 3): boolean {
  if (!expiresAt) return false;
  const date = expiresAt.slice(0, 10);
  if (!DATE_RE.test(date) || !DATE_RE.test(today)) return false;
  return date >= today && date <= addDays(today, withinDays);
}

/** Excludes out-of-stock items and strictly expired items when `today` is given. */
export function isPantryItemAvailable(
  item: { stockStatus?: PantryStockStatus | null; expiresAt?: string | null },
  today?: string,
): boolean {
  if (item.stockStatus === 'out') return false;
  if (today && isExpiredDate(item.expiresAt, today)) return false;
  return true;
}

/** Filters pantry items to active, non-expired ingredient names for AI prompts and grocery/recipe matching. */
export function availablePantryNames(
  items: { name: string; stockStatus?: PantryStockStatus | null; expiresAt?: string | null }[],
  today?: string,
): string[] {
  return items.filter((item) => isPantryItemAvailable(item, today)).map((item) => item.name);
}

/** Parses comma- or newline-separated pantry additions, trimming and deduplicating case/accent-insensitively. */
export function parseBulkPantryInput(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\n;]+/)) {
    const clean = part.trim().slice(0, 60);
    if (!clean) continue;
    const key = pantryNameKey(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

/** Splits candidate names into truly new items and duplicates already present in the pantry. */
export function splitPantryDuplicates(
  candidates: string[],
  existing: { name: string }[],
): { fresh: string[]; duplicates: string[] } {
  const existingKeys = new Set(existing.map((e) => pantryNameKey(e.name)));
  const fresh: string[] = [];
  const duplicates: string[] = [];
  for (const name of candidates) {
    if (existingKeys.has(pantryNameKey(name))) duplicates.push(name);
    else fresh.push(name);
  }
  return { fresh, duplicates };
}

const FOOD_CAT_TO_PANTRY: Record<FoodCategory, PantryCategory> = {
  proteins: 'protein',
  carbohydrates: 'grains',
  vegetables: 'produce',
  fruits: 'produce',
  healthy_fats: 'pantry',
  dairy_alternatives: 'dairy',
};

const singular = (s: string) =>
  normalizeItem(s)
    .split(' ')
    .map((w) => toSingularWord(w))
    .join(' ');

const catalogById = new Map<string, FoodItem>(FOOD_DATABASE.map((f) => [f.id, f]));
const catalogByKey = new Map<string, FoodItem>();
for (const food of FOOD_DATABASE) {
  const base = food.name.replace(/\(.*?\)/g, ' ');
  for (const part of base.split('/')) {
    const key = singular(part);
    if (key && !catalogByKey.has(key)) catalogByKey.set(key, food);
  }
  if (food.nameEn) {
    const enKey = singular(food.nameEn.replace(/\(.*?\)/g, ' '));
    if (enKey && !catalogByKey.has(enKey)) catalogByKey.set(enKey, food);
  }
}

/** Finds a matching catalog food entry by id or normalized singular name. */
export function findFoodCatalogMatch(name: string, catalogFoodId?: string | null): FoodItem | null {
  if (catalogFoodId) {
    const direct = catalogById.get(catalogFoodId);
    if (direct) return direct;
  }
  const key = singular(name.replace(/\(.*?\)/g, ' '));
  if (!key) return null;
  const exact = catalogByKey.get(key);
  if (exact) return exact;
  return null;
}

/** Infers the pantry display category from catalog metadata or grocery department. */
export function inferPantryCategory(name: string, catalogFoodId?: string | null): PantryCategory {
  const match = findFoodCatalogMatch(name, catalogFoodId);
  if (match) return FOOD_CAT_TO_PANTRY[match.category] ?? 'other';
  const dept = groceryDepartment(normalizeItem(name));
  if (dept === 'produce' || dept === 'protein' || dept === 'dairy' || dept === 'grains' || dept === 'pantry') {
    return dept;
  }
  return 'other';
}

/** Resolves an image URL from catalogFoodId when available. */
export function catalogFoodImage(catalogFoodId?: string | null): string | null {
  if (!catalogFoodId) return null;
  const food = catalogById.get(catalogFoodId);
  return food ? getFoodImageUrl(food) : null;
}

/** Suggests a sensible default storage location based on category. */
export function suggestLocationForCategory(category: PantryCategory): PantryLocation | null {
  if (category === 'produce' || category === 'dairy' || category === 'protein') return 'fridge';
  if (category === 'grains' || category === 'pantry') return 'pantry';
  return null;
}
