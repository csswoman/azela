import {
  buildGroceryListScaled,
  canonicalIngredientKey,
  groceryDepartment,
  groceryLabel,
  parseGroceryQuantity,
  type GroceryItem,
  type GroceryPantryInput,
} from './grocery';
import {
  isExpiredDate,
  parseQuantityText,
  type PantryLocation,
  type PantryStockStatus,
} from './pantry';

export type ShoppingItemSource = 'plan' | 'recipe' | 'minimum' | 'low_stock' | 'manual';

export interface ShoppingPantryInput extends GroceryPantryInput {
  id?: string;
  minQty?: number | null;
  location?: PantryLocation | null;
  category?: string | null;
}

export interface ManualShoppingItem {
  id: string;
  weekStart: string;
  itemKey: string;
  label: string;
  source: 'manual' | 'recipe' | 'restock';
  quantity: number | null;
  unit: string | null;
  department: string | null;
  checked: boolean;
  isPrivate: boolean;
  extraPurchase: boolean;
  recipeRef?: string | null;
  updatedAt?: string;
}

export interface ConsolidatedShoppingItem extends GroceryItem {
  sources: ShoppingItemSource[];
  department: string;
  manualIds: string[];
  isPrivate: boolean;
  needsReview: boolean;
  reviewReason?: 'incompatible_unit' | 'unknown_qty' | 'expired_stock';
  pantryHaveQty?: number | null;
  pantryUnit?: string | null;
  pantryLocation?: PantryLocation | null;
  /** True when the item came from a manual/recipe line that can be deleted directly. */
  removable: boolean;
  /** True when the line came from an explicit extra purchase. */
  extraPurchase: boolean;
}

export interface InventoryMovementEntry {
  name: string;
  itemKey: string;
  deltaQty: number;
  unit: string | null;
  location: PantryLocation | null;
  previousQty?: number | null;
  newQty?: number | null;
}

export interface InventoryMovementRecord {
  id: string;
  operationId: string;
  kind: 'purchase_confirm' | 'cook_recipe' | 'undo' | 'manual_adjust';
  weekStart: string | null;
  title: string | null;
  entries: InventoryMovementEntry[];
  revertedMovementId?: string | null;
  replayed?: boolean;
  createdAt: string;
  syncStatus?: 'pending' | 'synced' | 'error';
}

export interface CookUsageRow {
  raw: string;
  key: string;
  label: string;
  neededQty: number | null;
  haveQty: number | null;
  unit: string | null;
  /** Editable amount to deduct when confirmed. Never negative, defaults to 0 when pantry qty is unknown. */
  deductQty: number;
  /** True when pantry quantity is unknown or unit is incompatible; requires manual entry. */
  manualConfirm: boolean;
  incompatibleUnit: boolean;
  pantryName: string | null;
}

export interface QuantityConflict {
  itemKey: string;
  name: string;
  localQty: number | null;
  remoteQty: number | null;
  unit: string | null;
}

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function normalizeUnit(raw: string | null | undefined): string | null {
  const u = (raw ?? '').trim().toLowerCase().replace(/\.$/, '');
  if (!u) return null;
  if (['kg', 'kilo', 'kilos', 'kilogram', 'kilograms'].includes(u)) return 'kg';
  if (['g', 'gr', 'grs', 'gramo', 'gramos', 'gram', 'grams'].includes(u)) return 'g';
  if (['l', 'lt', 'litro', 'litros', 'liter', 'liters'].includes(u)) return 'l';
  if (['ml', 'mililitro', 'mililitros'].includes(u)) return 'ml';
  if (['u', 'ud', 'uds', 'unidad', 'unidades', 'unit', 'units', 'pieza', 'piezas'].includes(u)) return 'unit';
  if (['taza', 'tazas', 'cup', 'cups'].includes(u)) return 'cup';
  if (['cda', 'cdas', 'cucharada', 'cucharadas', 'tbsp'].includes(u)) return 'tbsp';
  if (['cdta', 'cdtas', 'cucharadita', 'cucharaditas', 'tsp'].includes(u)) return 'tsp';
  return u;
}

function toBaseQty(unit: string, amount: number): [string, number] {
  if (unit === 'kg') return ['g', roundQty(amount * 1000)];
  if (unit === 'l') return ['ml', roundQty(amount * 1000)];
  return [unit, roundQty(amount)];
}

function resolveStockQty(item: ShoppingPantryInput): [string, number] | null {
  if (typeof item.numericQty === 'number' && Number.isFinite(item.numericQty) && item.numericQty >= 0) {
    const unit = normalizeUnit(item.unit ?? 'u') ?? 'unit';
    return toBaseQty(unit, item.numericQty);
  }
  const parsed = parseQuantityText(item.quantity);
  if (parsed.numericQty != null) {
    const unit = normalizeUnit(parsed.unit ?? 'u') ?? 'unit';
    return toBaseQty(unit, parsed.numericQty);
  }
  return null;
}

function addSource(list: ShoppingItemSource[], source: ShoppingItemSource) {
  if (!list.includes(source)) list.push(source);
}

/**
 * Builds the single unified weekly shopping list combining:
 * 1) Planned meal needs (scaled, leftovers excluded) minus active pantry stock once.
 * 2) Home minimums & low/out stock (using max(planDeficit, restockToMin), never double-counting).
 * 3) Recipe-added missing items (skipped if the same recipeRef is already planned this week).
 * 4) Manual lines (explicit extra purchases DO add to existing quantities).
 */
export function consolidateShoppingList(opts: {
  meals: { title?: string; ingredients: string[]; servings?: number; isLeftovers?: boolean }[];
  pantry: ShoppingPantryInput[];
  manualItems: ManualShoppingItem[];
  today?: string;
}): ConsolidatedShoppingItem[] {
  const { meals, pantry, manualItems, today } = opts;

  // 1. Index pantry by canonical key
  const pantryByKey = new Map<string, {
    items: ShoppingPantryInput[];
    active: ShoppingPantryInput[];
    qtyByUnit: Record<string, number>;
    hasUnknownQty: boolean;
    hasLow: boolean;
    hasOutOnly: boolean;
    hasExpiredOnly: boolean;
    minQty: number | null;
    minUnit: string | null;
    location: PantryLocation | null;
    displayName: string;
  }>();

  for (const raw of pantry) {
    const key = canonicalIngredientKey(raw.name);
    if (!key) continue;
    const expired = today ? isExpiredDate(raw.expiresAt, today) : false;
    const out = raw.stockStatus === 'out';
    const bucket = pantryByKey.get(key) ?? {
      items: [],
      active: [],
      qtyByUnit: {},
      hasUnknownQty: false,
      hasLow: false,
      hasOutOnly: false,
      hasExpiredOnly: false,
      minQty: null,
      minUnit: null,
      location: raw.location ?? null,
      displayName: raw.name,
    };
    bucket.items.push(raw);
    if (!bucket.location && raw.location) bucket.location = raw.location;
    if (typeof raw.minQty === 'number' && Number.isFinite(raw.minQty) && raw.minQty > 0) {
      const mUnit = normalizeUnit(raw.unit ?? 'u') ?? 'unit';
      const [baseUnit, baseMin] = toBaseQty(mUnit, raw.minQty);
      bucket.minUnit = baseUnit;
      bucket.minQty = bucket.minQty != null ? Math.max(bucket.minQty, baseMin) : baseMin;
    }
    if (out || expired) {
      pantryByKey.set(key, bucket);
      continue;
    }
    bucket.active.push(raw);
    if (raw.stockStatus === 'low') bucket.hasLow = true;
    const qty = resolveStockQty(raw);
    if (qty) {
      const [u, amount] = qty;
      bucket.qtyByUnit[u] = roundQty((bucket.qtyByUnit[u] ?? 0) + amount);
    } else {
      bucket.hasUnknownQty = true;
    }
    pantryByKey.set(key, bucket);
  }

  for (const bucket of pantryByKey.values()) {
    if (bucket.active.length === 0) {
      bucket.hasExpiredOnly = today ? bucket.items.some((i) => isExpiredDate(i.expiresAt, today)) : false;
      bucket.hasOutOnly = !bucket.hasExpiredOnly && bucket.items.some((i) => i.stockStatus === 'out');
    }
  }

  // 2. Consolidate planned meal needs (before pantry deduction) so we can detect incompatible units
  const rawPlanNeeds = buildGroceryListScaled(meals, [], today);
  const items = new Map<string, ConsolidatedShoppingItem>();

  const ensureEntry = (key: string, label: string, dept?: string | null): ConsolidatedShoppingItem => {
    const existing = items.get(key);
    if (existing) {
      if (!existing.department && dept) existing.department = dept;
      return existing;
    }
    const created: ConsolidatedShoppingItem = {
      key,
      label,
      count: 0,
      sources: [],
      department: dept || groceryDepartment(key),
      manualIds: [],
      isPrivate: false,
      needsReview: false,
      removable: false,
      extraPurchase: false,
    };
    items.set(key, created);
    return created;
  };

  for (const need of rawPlanNeeds) {
    const bucket = pantryByKey.get(need.key);
    const reqUnits = Object.entries(need.quantities ?? {});

    if (!bucket || bucket.active.length === 0) {
      const entry = ensureEntry(need.key, need.label);
      entry.count += need.count;
      addSource(entry.sources, 'plan');
      if (need.quantities) entry.quantities = { ...need.quantities };
      if (bucket?.hasExpiredOnly) {
        entry.needsReview = true;
        entry.reviewReason = 'expired_stock';
      }
      if (bucket?.location) entry.pantryLocation = bucket.location;
      continue;
    }

    // Active pantry stock exists for this key
    const stockUnits = Object.keys(bucket.qtyByUnit);
    if (reqUnits.length === 0) {
      // Unquantified need with active stock -> covered (nothing to buy)
      continue;
    }

    const remaining: Record<string, number> = {};
    let incompatible = false;
    for (const [unit, needed] of reqUnits) {
      if (stockUnits.length > 0 && !(unit in bucket.qtyByUnit)) {
        incompatible = true;
        remaining[unit] = needed;
      } else if (stockUnits.length === 0 && bucket.hasUnknownQty) {
        // Pantry has no numeric quantity: don't silently drop or invent 0
        incompatible = true;
        remaining[unit] = needed;
      } else {
        const have = bucket.qtyByUnit[unit] ?? 0;
        const diff = roundQty(needed - have);
        if (diff > 0) remaining[unit] = diff;
      }
    }

    if (Object.keys(remaining).length > 0 || incompatible) {
      const entry = ensureEntry(need.key, need.label);
      entry.count += need.count;
      addSource(entry.sources, 'plan');
      entry.quantities = remaining;
      entry.pantryLocation = bucket.location;
      if (stockUnits.length > 0) {
        entry.pantryUnit = stockUnits[0];
        entry.pantryHaveQty = bucket.qtyByUnit[stockUnits[0]];
      }
      if (incompatible) {
        entry.needsReview = true;
        entry.reviewReason = stockUnits.length > 0 ? 'incompatible_unit' : 'unknown_qty';
      }
    }
  }

  // 3. Minimums and low/out stock: use max(planDeficit, restockToMin)
  for (const [key, bucket] of pantryByKey.entries()) {
    const label = groceryLabel(bucket.displayName) || bucket.displayName;
    if (bucket.minQty != null && bucket.minUnit) {
      const have = bucket.qtyByUnit[bucket.minUnit] ?? 0;
      const restockDeficit = roundQty(bucket.minQty - have);
      if (restockDeficit > 0) {
        const entry = ensureEntry(key, label);
        addSource(entry.sources, 'minimum');
        entry.quantities ??= {};
        const currentNeed = entry.quantities[bucket.minUnit] ?? 0;
        // Take the MAX between menu deficit and restock-to-minimum (avoid doubling)
        entry.quantities[bucket.minUnit] = Math.max(currentNeed, restockDeficit);
        entry.pantryHaveQty = have;
        entry.pantryUnit = bucket.minUnit;
        entry.pantryLocation = bucket.location;
        continue;
      }
    }

    if (bucket.hasLow || bucket.hasOutOnly) {
      const existing = items.get(key);
      if (existing) {
        addSource(existing.sources, 'low_stock');
      } else if (bucket.hasLow || bucket.hasOutOnly) {
        const entry = ensureEntry(key, label);
        addSource(entry.sources, 'low_stock');
        entry.pantryLocation = bucket.location;
        if (bucket.hasLow && bucket.hasUnknownQty) {
          entry.needsReview = true;
          entry.reviewReason = 'unknown_qty';
        }
      }
    }
  }

  // 4. Recipe-added & manual items
  const plannedTitles = new Set(
    meals.map((m) => (m.title ?? '').trim().toLowerCase()).filter(Boolean),
  );

  for (const manual of manualItems) {
    const key = manual.itemKey || canonicalIngredientKey(manual.label);
    if (!key) continue;

    // Avoid double-adding a recipe's missing items when that exact recipe is already planned this week
    if (
      manual.source === 'recipe' &&
      manual.recipeRef &&
      !manual.extraPurchase &&
      plannedTitles.has(manual.recipeRef.trim().toLowerCase())
    ) {
      continue;
    }

    const sourceTag: ShoppingItemSource = manual.source === 'recipe'
      ? 'recipe'
      : manual.source === 'restock'
        ? 'low_stock'
        : 'manual';

    const entry = ensureEntry(key, manual.label, manual.department);
    addSource(entry.sources, sourceTag);
    entry.manualIds.push(manual.id);
    entry.removable = true;
    if (manual.isPrivate) entry.isPrivate = true;
    if (manual.extraPurchase) entry.extraPurchase = true;

    if (manual.quantity != null && Number.isFinite(manual.quantity) && manual.quantity > 0) {
      const rawUnit = normalizeUnit(manual.unit ?? 'u') ?? 'unit';
      const [unit, amount] = toBaseQty(rawUnit, manual.quantity);
      entry.quantities ??= {};
      if (manual.extraPurchase || manual.source === 'manual') {
        // Explicit extra purchases DO sum
        entry.quantities[unit] = roundQty((entry.quantities[unit] ?? 0) + amount);
      } else {
        // Recipe missing items take max to avoid double-counting plan needs
        entry.quantities[unit] = Math.max(entry.quantities[unit] ?? 0, amount);
      }
    }
  }

  return Array.from(items.values()).sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Formats ONLY selected non-private shopping items and quantities for Copy / WhatsApp.
 * Excludes private items, health notes, history, and cycle data.
 */
export function buildShareableShoppingText(
  items: ConsolidatedShoppingItem[],
  selectedKeys: Set<string>,
  departmentLabels: Record<string, string>,
  isEs: boolean,
): string {
  const shareable = items.filter((item) => selectedKeys.has(item.key) && !item.isPrivate);
  if (shareable.length === 0) return '';

  const grouped = new Map<string, ConsolidatedShoppingItem[]>();
  for (const item of shareable) {
    const dept = item.department || 'other';
    const list = grouped.get(dept) ?? [];
    list.push(item);
    grouped.set(dept, list);
  }

  const fmt = new Intl.NumberFormat(isEs ? 'es-PE' : 'en-US', { maximumFractionDigits: 2 });
  const unitLabel: Record<string, string> = isEs
    ? { cup: 'taza(s)', tbsp: 'cda', tsp: 'cdta', unit: 'ud.' }
    : { unit: 'pc' };

  const blocks: string[] = [];
  for (const [dept, list] of grouped.entries()) {
    const header = departmentLabels[dept] ?? dept;
    const lines = list.map((item) => {
      const qtyText = Object.entries(item.quantities ?? {})
        .map(([u, amt]) => `${fmt.format(amt)} ${unitLabel[u] ?? u}`)
        .join(' + ');
      return `• ${item.label}${qtyText ? ` — ${qtyText}` : ''}`;
    });
    blocks.push([header, ...lines].join('\n'));
  }
  return blocks.join('\n\n');
}

/**
 * Builds editable ingredient usage rows for "Preparé esta receta".
 * Never allows negative stock and never auto-deducts unknown pantry quantities.
 */
export function prepareCookUsage(
  ingredients: string[],
  pantry: ShoppingPantryInput[],
  factor = 1,
  today?: string,
): CookUsageRow[] {
  const safeFactor = Number.isFinite(factor) && factor > 0 ? factor : 1;
  const rows: CookUsageRow[] = [];
  const seen = new Set<string>();

  for (const raw of ingredients) {
    const label = groceryLabel(raw);
    const key = canonicalIngredientKey(raw);
    if (!label || !key || seen.has(key)) continue;
    seen.add(key);

    const parsed = parseGroceryQuantity(raw);
    const neededQty = parsed ? roundQty(parsed[1] * safeFactor) : null;
    const neededUnit = parsed ? parsed[0] : null;

    const candidates = pantry.filter((p) => {
      if (canonicalIngredientKey(p.name) !== key) return false;
      if (p.stockStatus === 'out') return false;
      if (today && isExpiredDate(p.expiresAt, today)) return false;
      return true;
    });

    if (candidates.length === 0) {
      rows.push({
        raw,
        key,
        label,
        neededQty,
        haveQty: null,
        unit: neededUnit,
        deductQty: 0,
        manualConfirm: true,
        incompatibleUnit: false,
        pantryName: null,
      });
      continue;
    }

    const first = candidates[0];
    const stockQty = resolveStockQty(first);
    if (!stockQty || neededQty == null || !neededUnit) {
      rows.push({
        raw,
        key,
        label,
        neededQty,
        haveQty: stockQty ? stockQty[1] : null,
        unit: stockQty ? stockQty[0] : neededUnit,
        deductQty: 0,
        manualConfirm: true,
        incompatibleUnit: false,
        pantryName: first.name,
      });
      continue;
    }

    if (stockQty[0] !== neededUnit) {
      rows.push({
        raw,
        key,
        label,
        neededQty,
        haveQty: stockQty[1],
        unit: stockQty[0],
        deductQty: 0,
        manualConfirm: true,
        incompatibleUnit: true,
        pantryName: first.name,
      });
      continue;
    }

    const deductQty = Math.min(stockQty[1], Math.max(0, neededQty));
    rows.push({
      raw,
      key,
      label,
      neededQty,
      haveQty: stockQty[1],
      unit: neededUnit,
      deductQty: roundQty(deductQty),
      manualConfirm: false,
      incompatibleUnit: false,
      pantryName: first.name,
    });
  }

  return rows;
}

/**
 * Inverts a movement's entries to produce an Undo operation without deleting later purchases.
 */
export function buildUndoEntries(entries: InventoryMovementEntry[]): InventoryMovementEntry[] {
  return entries.map((e) => ({
    name: e.name,
    itemKey: e.itemKey,
    deltaQty: roundQty(-e.deltaQty),
    unit: e.unit,
    location: e.location,
  }));
}

/**
 * Detects pantry quantity conflicts between local unsynced changes and remote state.
 */
export function detectQuantityConflicts(
  localItems: { name: string; numericQty?: number | null; unit?: string | null }[],
  remoteItems: { name: string; numericQty?: number | null; unit?: string | null }[],
): QuantityConflict[] {
  const remoteMap = new Map<string, { name: string; numericQty?: number | null; unit?: string | null }>();
  for (const r of remoteItems) {
    const k = canonicalIngredientKey(r.name);
    if (k) remoteMap.set(k, r);
  }
  const conflicts: QuantityConflict[] = [];
  for (const loc of localItems) {
    const k = canonicalIngredientKey(loc.name);
    if (!k) continue;
    const rem = remoteMap.get(k);
    if (!rem) continue;
    const lq = typeof loc.numericQty === 'number' ? roundQty(loc.numericQty) : null;
    const rq = typeof rem.numericQty === 'number' ? roundQty(rem.numericQty) : null;
    if (lq !== rq && (lq != null || rq != null)) {
      conflicts.push({
        itemKey: k,
        name: loc.name,
        localQty: lq,
        remoteQty: rq,
        unit: loc.unit ?? rem.unit ?? null,
      });
    }
  }
  return conflicts;
}

/**
 * Applies a movement receipt locally (optimistic/offline mode), guaranteeing no negative stock.
 */
export function applyMovementEntriesLocally<
  T extends { id?: string; name: string; numericQty?: number | null; unit?: string | null; location?: PantryLocation | null; stockStatus?: PantryStockStatus },
>(pantry: T[], entries: InventoryMovementEntry[]): T[] {
  const next = pantry.map((p) => ({ ...p }));
  for (const entry of entries) {
    const key = entry.itemKey || canonicalIngredientKey(entry.name);
    const idx = next.findIndex((p) => canonicalIngredientKey(p.name) === key);
    if (idx === -1) {
      if (entry.deltaQty >= 0) {
        next.push({
          id: `local-${key}`,
          name: entry.name,
          numericQty: roundQty(Math.max(0, entry.deltaQty)),
          unit: entry.unit,
          location: entry.location,
          stockStatus: entry.deltaQty > 0 ? 'in_stock' : 'out',
        } as T);
      }
      continue;
    }
    const current = next[idx];
    let delta = entry.deltaQty;
    const currentUnit = normalizeUnit(current.unit);
    const incomingUnit = normalizeUnit(entry.unit);
    if (current.numericQty != null && currentUnit && incomingUnit && currentUnit !== incomingUnit) {
      const [baseCurrent] = toBaseQty(currentUnit, 1);
      const [baseIncoming, baseDelta] = toBaseQty(incomingUnit, delta);
      if (baseCurrent !== baseIncoming) continue;
      const [, factor] = toBaseQty(currentUnit, 1);
      delta = baseDelta / factor;
    }
    if (current.numericQty == null) {
      if (entry.deltaQty > 0) {
        current.numericQty = roundQty(entry.deltaQty);
        current.unit = entry.unit ?? current.unit;
        current.location = entry.location ?? current.location;
        current.stockStatus = 'in_stock';
      }
    } else {
      const updated = roundQty(Math.max(0, current.numericQty + delta));
      current.numericQty = updated;
      current.unit = current.unit ?? entry.unit;
      current.location = entry.location ?? current.location;
      current.stockStatus = updated <= 0 ? 'out' : 'in_stock';
    }
  }
  return next;
}

/** Estimate the applied changes against the visible pantry for offline undo. */
export function estimateAppliedEntries<T extends { id?: string; name: string; numericQty?: number | null; unit?: string | null; location?: PantryLocation | null; stockStatus?: PantryStockStatus }>(pantry: T[], entries: InventoryMovementEntry[]): InventoryMovementEntry[] {
  let current = pantry;
  return entries.map((entry) => {
    const key = entry.itemKey || canonicalIngredientKey(entry.name);
    const before = current.find((item) => canonicalIngredientKey(item.name) === key);
    const next = applyMovementEntriesLocally(current, [entry]);
    const after = next.find((item) => canonicalIngredientKey(item.name) === key);
    current = next;
    const previousQty = before?.numericQty ?? null;
    const newQty = after?.numericQty ?? null;
    const deltaQty = previousQty != null && newQty != null ? roundQty(newQty - previousQty) : previousQty == null && newQty != null ? newQty : 0;
    return { ...entry, deltaQty, unit: after?.unit ?? before?.unit ?? entry.unit, previousQty, newQty };
  });
}
