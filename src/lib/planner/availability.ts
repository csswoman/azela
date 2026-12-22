import {
  canonicalIngredientKey,
  groceryLabel,
  isSkippedIngredient,
  normalizeItem,
  parseGroceryQuantity,
} from './grocery';
import {
  isExpiredDate,
  isExpiringInWindow,
  parseQuantityText,
  type PantryStockStatus,
} from './pantry';

export type IngredientAvailabilityStatus =
  | 'available'
  | 'insufficient'
  | 'to_confirm'
  | 'missing';

export interface PantryAvailabilityInput {
  name: string;
  expiresAt?: string | null;
  stockStatus?: PantryStockStatus | null;
  numericQty?: number | null;
  unit?: string | null;
  quantity?: string | null;
}

export interface IngredientQuantity {
  unit: string;
  amount: number;
}

export interface IngredientAvailability {
  raw: string;
  key: string;
  label: string;
  status: IngredientAvailabilityStatus;
  neededQty: number | null;
  haveQty: number | null;
  deficitQty: number | null;
  unit: string | null;
  expiring: boolean;
  expired: boolean;
  fromPantryName: string | null;
  reason:
    | 'covered'
    | 'in_stock_unquantified'
    | 'low_stock_unquantified'
    | 'insufficient_qty'
    | 'unknown_pantry_qty'
    | 'incompatible_unit'
    | 'expired'
    | 'out_of_stock'
    | 'missing';
}

export interface AssumedBasic {
  raw: string;
  key: string;
  label: string;
}

export interface RecipeAvailabilityResult {
  items: IngredientAvailability[];
  assumedBasics: AssumedBasic[];
  available: IngredientAvailability[];
  insufficient: IngredientAvailability[];
  toConfirm: IngredientAvailability[];
  missing: IngredientAvailability[];
  expiredMatches: IngredientAvailability[];
  expiringMatches: IngredientAvailability[];
  hasEvaluableIngredients: boolean;
  /** Number of distinct keys definitely pending purchase (missing + insufficient). */
  pendingPurchaseCount: number;
  /** True when every evaluable requirement is definitively covered. */
  canCookNow: boolean;
  /** True when nothing is missing/insufficient, but at least one item needs confirmation. */
  hasAllNeedsReview: boolean;
  /** True when exactly one key needs purchase and there are no ambiguous items. */
  missingOne: boolean;
  /** Fraction of evaluable ingredients present (available + toConfirm). */
  ratio: number;
  /** Fraction strictly confirmed as available. */
  coverageRatio: number;
  /** Sort score favoring coverage and expiring-soon matches. */
  score: number;
}

export { canonicalIngredientKey };

/**
 * Normalizes unit names to canonical comparable units.
 * Mass converts kg -> g, volume converts l -> ml.
 * Different dimensions remain distinct.
 */
export function normalizeMeasureUnit(rawUnit: string | null | undefined): string | null {
  const u = normalizeItem(rawUnit ?? '').replace(/\.$/, '');
  if (!u) return null;
  if (['kg', 'kilo', 'kilos', 'kilogram', 'kilograms'].includes(u)) return 'kg';
  if (['g', 'gr', 'grs', 'gramo', 'gramos', 'gram', 'grams'].includes(u)) return 'g';
  if (['l', 'lt', 'litro', 'litros', 'liter', 'liters'].includes(u)) return 'l';
  if (['ml', 'mililitro', 'mililitros'].includes(u)) return 'ml';
  if (['u', 'ud', 'uds', 'unidad', 'unidades', 'unit', 'units', 'pieza', 'piezas'].includes(u)) return 'unit';
  if (['taza', 'tazas', 'cup', 'cups'].includes(u)) return 'cup';
  if (['cda', 'cdas', 'cucharada', 'cucharadas', 'tbsp'].includes(u)) return 'tbsp';
  if (['cdta', 'cdtas', 'cucharadita', 'cucharaditas', 'tsp'].includes(u)) return 'tsp';
  if (['oz', 'onza', 'onzas', 'ounce', 'ounces'].includes(u)) return 'oz';
  if (['lb', 'lbs', 'libra', 'libras', 'pound', 'pounds'].includes(u)) return 'lb';
  return u;
}

function toBaseQuantity(unit: string, amount: number): IngredientQuantity {
  if (unit === 'kg') return { unit: 'g', amount: roundAmount(amount * 1000) };
  if (unit === 'l') return { unit: 'ml', amount: roundAmount(amount * 1000) };
  return { unit, amount: roundAmount(amount) };
}

function roundAmount(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Extracts a normalized base quantity (g, ml, unit, cup, ...) from a pantry entry. */
export function resolvePantryQuantity(item: PantryAvailabilityInput): IngredientQuantity | null {
  if (typeof item.numericQty === 'number' && Number.isFinite(item.numericQty) && item.numericQty >= 0) {
    const unit = normalizeMeasureUnit(item.unit ?? 'u') ?? 'unit';
    return toBaseQuantity(unit, item.numericQty);
  }
  const parsed = parseQuantityText(item.quantity);
  if (parsed.numericQty != null) {
    const unit = normalizeMeasureUnit(parsed.unit ?? 'u') ?? 'unit';
    return toBaseQuantity(unit, parsed.numericQty);
  }
  return null;
}

interface IndexedPantryEntry {
  raw: PantryAvailabilityInput;
  key: string;
  available: boolean;
  expired: boolean;
  expiring: boolean;
  outOfStock: boolean;
  lowStock: boolean;
  qty: IngredientQuantity | null;
}

export function indexPantry(
  pantry: PantryAvailabilityInput[],
  today?: string,
  withinDays = 3,
): Map<string, IndexedPantryEntry[]> {
  const map = new Map<string, IndexedPantryEntry[]>();
  for (const item of pantry) {
    const key = canonicalIngredientKey(item.name);
    if (!key) continue;
    const outOfStock = item.stockStatus === 'out';
    const expired = today ? isExpiredDate(item.expiresAt, today) : false;
    const expiring = !outOfStock && !expired && today ? isExpiringInWindow(item.expiresAt, today, withinDays) : false;
    const entry: IndexedPantryEntry = {
      raw: item,
      key,
      available: !outOfStock && !expired,
      expired,
      expiring,
      outOfStock,
      lowStock: item.stockStatus === 'low',
      qty: resolvePantryQuantity(item),
    };
    const list = map.get(key) ?? [];
    list.push(entry);
    map.set(key, list);
  }
  return map;
}

/**
 * Formats an ingredient's deficit or needed quantity for concise UI copy.
 */
export function formatIngredientQty(amount: number, unit: string | null, isEs: boolean): string {
  const formatted = new Intl.NumberFormat(isEs ? 'es-PE' : 'en-US', { maximumFractionDigits: 2 }).format(amount);
  if (!unit || unit === 'unit') return `${formatted} ${isEs ? 'ud.' : 'pc'}`;
  if (unit === 'cup') return `${formatted} ${isEs ? 'taza(s)' : 'cup'}`;
  if (unit === 'tbsp') return `${formatted} ${isEs ? 'cda' : 'tbsp'}`;
  if (unit === 'tsp') return `${formatted} ${isEs ? 'cdta' : 'tsp'}`;
  return `${formatted} ${unit}`;
}

export interface EvaluateAvailabilityOptions {
  today?: string;
  withinDays?: number;
  baseServings?: number;
  desiredServings?: number;
  /** Assumed basic keys (e.g. 'sal', 'agua') the user chose to evaluate instead of skipping. */
  includeBasicKeys?: string[];
}

interface AggregatedRequirement {
  raw: string;
  key: string;
  label: string;
  quantities: Map<string, number>;
}

/**
 * Evaluates a recipe's ingredients against the user's pantry using canonical exact matching,
 * unit normalization (g/kg, ml/l), serving scaling, and strict expired vs expiring-soon separation.
 */
export function evaluateRecipeAvailability(
  ingredients: string[],
  pantry: PantryAvailabilityInput[],
  opts: EvaluateAvailabilityOptions = {},
): RecipeAvailabilityResult {
  const {
    today,
    withinDays = 3,
    baseServings = 1,
    desiredServings = baseServings,
    includeBasicKeys = [],
  } = opts;
  const safeBase = baseServings > 0 && Number.isFinite(baseServings) ? baseServings : 1;
  const safeDesired = desiredServings > 0 && Number.isFinite(desiredServings) ? desiredServings : safeBase;
  const factor = safeDesired / safeBase;

  const includedBasics = new Set(includeBasicKeys.map((k) => canonicalIngredientKey(k)).filter(Boolean));
  const pantryIndex = indexPantry(pantry, today, withinDays);

  const assumedBasics: AssumedBasic[] = [];
  const seenBasics = new Set<string>();
  const reqMap = new Map<string, AggregatedRequirement>();

  for (const raw of ingredients) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (isSkippedIngredient(trimmed)) {
      const bKey = canonicalIngredientKey(trimmed) || normalizeItem(trimmed);
      if (bKey && !includedBasics.has(bKey)) {
        if (!seenBasics.has(bKey)) {
          seenBasics.add(bKey);
          assumedBasics.push({
            raw: trimmed,
            key: bKey,
            label: trimmed.charAt(0).toUpperCase() + trimmed.slice(1),
          });
        }
        continue;
      }
    }

    const label = groceryLabel(trimmed) || trimmed;
    const key = canonicalIngredientKey(trimmed);
    if (!key) continue;

    const existing = reqMap.get(key);
    const parsedQty = parseGroceryQuantity(trimmed);
    if (existing) {
      if (label.length < existing.label.length && label.length >= 3) {
        existing.label = label;
      }
      if (parsedQty) {
        const [unit, amount] = parsedQty;
        const scaled = roundAmount(amount * factor);
        existing.quantities.set(unit, roundAmount((existing.quantities.get(unit) ?? 0) + scaled));
      }
    } else {
      const quantities = new Map<string, number>();
      if (parsedQty) {
        const [unit, amount] = parsedQty;
        quantities.set(unit, roundAmount(amount * factor));
      }
      reqMap.set(key, { raw: trimmed, key, label, quantities });
    }
  }

  const items: IngredientAvailability[] = [];

  for (const req of reqMap.values()) {
    const candidates = pantryIndex.get(req.key) ?? [];
    const active = candidates.filter((c) => c.available);
    const expiredOnly = active.length === 0 && candidates.some((c) => c.expired);
    const outOnly = active.length === 0 && !expiredOnly && candidates.some((c) => c.outOfStock);

    const neededEntries = [...req.quantities.entries()];
    const primaryNeed = neededEntries.length === 1 ? neededEntries[0] : null;
    const neededUnit = primaryNeed ? primaryNeed[0] : neededEntries.length > 0 ? neededEntries[0][0] : null;
    const neededQty = primaryNeed ? primaryNeed[1] : null;

    if (active.length === 0) {
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status: 'missing',
        neededQty,
        haveQty: null,
        deficitQty: neededQty,
        unit: neededUnit,
        expiring: false,
        expired: expiredOnly,
        fromPantryName: candidates[0]?.raw.name ?? null,
        reason: expiredOnly ? 'expired' : outOnly ? 'out_of_stock' : 'missing',
      });
      continue;
    }

    const expiring = active.some((c) => c.expiring);
    const primaryPantry = active.find((c) => c.expiring) ?? active[0];
    const hasLow = active.some((c) => c.lowStock);

    // If the recipe specifies no numeric quantity:
    if (neededEntries.length === 0) {
      const status: IngredientAvailabilityStatus = hasLow ? 'to_confirm' : 'available';
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status,
        neededQty: null,
        haveQty: primaryPantry.qty?.amount ?? null,
        deficitQty: null,
        unit: primaryPantry.qty?.unit ?? null,
        expiring,
        expired: false,
        fromPantryName: primaryPantry.raw.name,
        reason: hasLow ? 'low_stock_unquantified' : 'in_stock_unquantified',
      });
      continue;
    }

    // If the recipe has multiple incompatible units for the same ingredient, ask for confirmation
    if (neededEntries.length > 1) {
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status: 'to_confirm',
        neededQty: null,
        haveQty: primaryPantry.qty?.amount ?? null,
        deficitQty: null,
        unit: null,
        expiring,
        expired: false,
        fromPantryName: primaryPantry.raw.name,
        reason: 'incompatible_unit',
      });
      continue;
    }

    // Single required unit: sum only compatible quantities from active pantry entries
    const [reqUnit, reqAmount] = neededEntries[0];
    const quantified = active.filter((c) => c.qty !== null);
    if (quantified.length === 0) {
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status: 'to_confirm',
        neededQty: reqAmount,
        haveQty: null,
        deficitQty: null,
        unit: reqUnit,
        expiring,
        expired: false,
        fromPantryName: primaryPantry.raw.name,
        reason: 'unknown_pantry_qty',
      });
      continue;
    }

    const compatible = quantified.filter((c) => c.qty!.unit === reqUnit);
    if (compatible.length === 0) {
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status: 'to_confirm',
        neededQty: reqAmount,
        haveQty: quantified[0].qty!.amount,
        deficitQty: null,
        unit: reqUnit,
        expiring,
        expired: false,
        fromPantryName: quantified[0].raw.name,
        reason: 'incompatible_unit',
      });
      continue;
    }

    const totalHave = roundAmount(compatible.reduce((sum, c) => sum + c.qty!.amount, 0));
    if (totalHave >= reqAmount) {
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status: 'available',
        neededQty: reqAmount,
        haveQty: totalHave,
        deficitQty: 0,
        unit: reqUnit,
        expiring,
        expired: false,
        fromPantryName: compatible[0].raw.name,
        reason: 'covered',
      });
    } else {
      items.push({
        raw: req.raw,
        key: req.key,
        label: req.label,
        status: 'insufficient',
        neededQty: reqAmount,
        haveQty: totalHave,
        deficitQty: roundAmount(reqAmount - totalHave),
        unit: reqUnit,
        expiring,
        expired: false,
        fromPantryName: compatible[0].raw.name,
        reason: 'insufficient_qty',
      });
    }
  }

  const available = items.filter((i) => i.status === 'available');
  const insufficient = items.filter((i) => i.status === 'insufficient');
  const toConfirm = items.filter((i) => i.status === 'to_confirm');
  const missing = items.filter((i) => i.status === 'missing');
  const expiredMatches = items.filter((i) => i.expired);
  const expiringMatches = items.filter((i) => i.expiring && !i.expired);

  const total = items.length;
  const hasEvaluableIngredients = total > 0;
  const pendingPurchaseCount = missing.length + insufficient.length;
  const canCookNow = hasEvaluableIngredients && pendingPurchaseCount === 0 && toConfirm.length === 0;
  const hasAllNeedsReview = hasEvaluableIngredients && pendingPurchaseCount === 0 && toConfirm.length > 0;
  const missingOne = hasEvaluableIngredients && pendingPurchaseCount === 1 && toConfirm.length === 0;

  const ratio = hasEvaluableIngredients ? (available.length + toConfirm.length) / total : 0;
  const coverageRatio = hasEvaluableIngredients ? available.length / total : 0;
  const score = hasEvaluableIngredients ? ratio + expiringMatches.length * 0.5 : 0;

  return {
    items,
    assumedBasics,
    available,
    insufficient,
    toConfirm,
    missing,
    expiredMatches,
    expiringMatches,
    hasEvaluableIngredients,
    pendingPurchaseCount,
    canCookNow,
    hasAllNeedsReview,
    missingOne,
    ratio,
    coverageRatio,
    score,
  };
}
