import { canonicalIngredientKey } from './grocery';
import {
  inferPantryCategory,
  parseQuantityText,
  suggestLocationForCategory,
  type PantryCategory,
  type PantryLocation,
} from './pantry';
import type { InventoryMovementEntry, InventoryMovementRecord } from './shopping';

export type KitchenImportMode = 'receipt' | 'kitchen';

export interface ImportedCandidate {
  id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  location: PantryLocation | null;
  category: PantryCategory;
  /** True when the image showed the item partially occluded, blurry, or ambiguous. */
  uncertain: boolean;
  /** True for hygiene, cleaning, or other non-food products. */
  isNonFood: boolean;
  note: string | null;
}

export interface PantryLookupItem {
  id: string;
  name: string;
  numericQty?: number | null;
  unit?: string | null;
  location?: PantryLocation | null;
  stockStatus?: 'in_stock' | 'low' | 'out' | null;
}

export interface ReconciledImportCandidate extends ImportedCandidate {
  itemKey: string;
  selected: boolean;
  matchedPantry: PantryLookupItem | null;
  matchedCheckedShopping: boolean;
  /** For receipts: quantity to add when confirmed. For kitchen photos: optional corrected quantity. */
  confirmQty: number | null;
  confirmUnit: string | null;
  /** True when quantity is missing/unreadable and needs manual review before updating numeric stock. */
  needsQtyReview: boolean;
  /** 'add_purchase' for receipt food items, 'review_visible' for kitchen photo items, 'private_restock' for non-food. */
  action: 'add_purchase' | 'review_visible' | 'private_restock';
}

export interface ReceiptCropBox {
  /** Percentage from 0 to 45 cropped from each edge. */
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export const DEFAULT_CROP_BOX: ReceiptCropBox = { top: 0, bottom: 0, left: 0, right: 0 };

const NON_FOOD_RE =
  /\b(shampoo|champu|jabon|soap|pasta dental|dentifrico|toothpaste|cepillo|desodorante|deodorant|papel higienico|toilet paper|toallas?|detergente|suavizante|cloro|bleach|limpiador|crema|serum|bloqueador|protector solar|maquillaje|panal|tampon|compresa|servilleta|bolsa basura)\b/i;

function foldAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function roundQty(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function makeId(idx: number): string {
  return `imp-${idx}-${Date.now().toString(36)}`;
}

/** Strips markdown code fences around a JSON reply if present. */
function extractJsonText(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  const start =
    firstBrace >= 0 && firstBracket >= 0
      ? Math.min(firstBrace, firstBracket)
      : Math.max(firstBrace, firstBracket);
  if (start > 0) return trimmed.slice(start);
  return trimmed;
}

/**
 * Parses an AI JSON response for receipts or fridge/kitchen photos into editable candidates.
 * Never invents quantities, expiry dates, or items that were not returned as visible/legible.
 * Returns `incomplete: true` when the JSON could not be parsed cleanly or had no valid array.
 */
export function parseKitchenImportResponse(
  rawText: string,
  mode: KitchenImportMode,
): { candidates: ImportedCandidate[]; incomplete: boolean; warnings: string[] } {
  const warnings: string[] = [];
  if (!rawText || !rawText.trim()) {
    return { candidates: [], incomplete: true, warnings: ['empty_response'] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(rawText));
  } catch {
    return { candidates: [], incomplete: true, warnings: ['invalid_json'] };
  }

  const rawItems: unknown = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object'
      ? (parsed as Record<string, unknown>).items ?? (parsed as Record<string, unknown>).candidates
      : null;

  if (!Array.isArray(rawItems)) {
    return { candidates: [], incomplete: true, warnings: ['missing_items_array'] };
  }

  const rawWarnings =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>).warnings
      : null;
  if (Array.isArray(rawWarnings)) {
    for (const w of rawWarnings) {
      if (typeof w === 'string' && w.trim()) warnings.push(w.trim().slice(0, 140));
    }
  }

  const candidates: ImportedCandidate[] = [];
  let dropped = 0;

  rawItems.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      dropped += 1;
      return;
    }
    const rec = entry as Record<string, unknown>;
    const rawName = typeof rec.name === 'string' ? rec.name.trim().slice(0, 60) : '';
    if (!rawName) {
      dropped += 1;
      return;
    }

    let quantity: number | null = null;
    let unit: string | null = null;

    if (typeof rec.quantity === 'number' && Number.isFinite(rec.quantity) && rec.quantity > 0) {
      quantity = roundQty(rec.quantity);
      if (typeof rec.unit === 'string' && rec.unit.trim()) {
        const parsedUnit = parseQuantityText(`1 ${rec.unit.trim()}`);
        unit = parsedUnit.unit ?? rec.unit.trim().toLowerCase().slice(0, 16);
      }
    } else if (typeof rec.quantity === 'string' && rec.quantity.trim()) {
      const parsedQty = parseQuantityText(rec.quantity);
      if (parsedQty.numericQty !== null && parsedQty.numericQty > 0) {
        quantity = parsedQty.numericQty;
        unit = parsedQty.unit;
      }
    }

    const isNonFood = Boolean(rec.isNonFood) || Boolean(rec.is_non_food) || NON_FOOD_RE.test(foldAccents(rawName));
    const uncertain = Boolean(rec.uncertain) || Boolean(rec.lowConfidence) || Boolean(rec.occluded);
    const category = isNonFood ? 'other' : inferPantryCategory(rawName);
    const locRaw = typeof rec.location === 'string' ? rec.location.toLowerCase() : '';
    const location: PantryLocation | null =
      isNonFood
        ? null
        : locRaw === 'fridge' || locRaw === 'freezer' || locRaw === 'pantry'
          ? locRaw
          : mode === 'kitchen'
            ? suggestLocationForCategory(category)
            : suggestLocationForCategory(category);

    const note = typeof rec.note === 'string' && rec.note.trim() ? rec.note.trim().slice(0, 100) : null;

    candidates.push({
      id: makeId(idx),
      name: rawName,
      quantity,
      unit,
      location,
      category,
      uncertain,
      isNonFood,
      note,
    });
  });

  return { candidates, incomplete: dropped > 0 && candidates.length === 0, warnings };
}

/** Deterministic fingerprint for duplicate receipt detection (ignores image bytes and personal headers). */
export function buildReceiptFingerprint(candidates: { name: string; quantity?: number | null; unit?: string | null }[]): string {
  const parts = candidates
    .map((c) => `${canonicalIngredientKey(c.name) || c.name.trim().toLowerCase()}:${c.quantity ?? ''}${c.unit ?? ''}`)
    .sort();
  const str = parts.join('|');
  // Simple FNV-1a 32-bit hash for stable client-side duplicate warnings.
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `rcpt-${(hash >>> 0).toString(16)}`;
}

/** Detects whether a recent purchase movement already shares the same receipt fingerprint. */
export function findDuplicateReceiptMovement(
  fingerprint: string,
  movements: InventoryMovementRecord[],
): InventoryMovementRecord | null {
  if (!fingerprint || !movements.length) return null;
  return (
    movements.find(
      (m) =>
        m.kind === 'purchase_confirm' &&
        (m.operationId.includes(fingerprint) || (m.title ?? '').includes(fingerprint)),
    ) ?? null
  );
}

/**
 * Reconciles editable candidates against existing pantry items and checked shopping list keys.
 * - `receipt`: proposes adding food purchases; flags non-food/hygiene separately and defaults them to unselected.
 * - `kitchen`: proposes reviewing only visible items; NEVER marks missing items as out-of-stock or deleted.
 */
export function reconcileImportCandidates(
  candidates: ImportedCandidate[],
  opts: {
    mode: KitchenImportMode;
    pantryItems: PantryLookupItem[];
    checkedShoppingKeys: Set<string>;
  },
): ReconciledImportCandidate[] {
  const pantryByKey = new Map<string, PantryLookupItem>();
  for (const item of opts.pantryItems) {
    const key = canonicalIngredientKey(item.name);
    if (key && !pantryByKey.has(key)) pantryByKey.set(key, item);
  }

  return candidates.map((c) => {
    const itemKey = canonicalIngredientKey(c.name) || c.name.trim().toLowerCase();
    const matchedPantry = pantryByKey.get(itemKey) ?? null;
    const matchedCheckedShopping = opts.checkedShoppingKeys.has(itemKey);
    const action: ReconciledImportCandidate['action'] = c.isNonFood
      ? 'private_restock'
      : opts.mode === 'receipt'
        ? 'add_purchase'
        : 'review_visible';

    // Never auto-select non-food hygiene items or uncertain/occluded detections.
    const selected = !c.isNonFood && !c.uncertain;
    const needsQtyReview = c.quantity === null;

    return {
      ...c,
      itemKey,
      selected,
      matchedPantry,
      matchedCheckedShopping,
      confirmQty: c.quantity,
      confirmUnit: c.unit,
      needsQtyReview,
      action,
    };
  });
}

/**
 * Builds the batch payload for Block 04's `applyInventoryOperation` plus separate private hygiene restock labels.
 * Only selected items are included; nothing is written before explicit user confirmation.
 */
export function buildImportInventoryPayload(
  rows: ReconciledImportCandidate[],
  mode: KitchenImportMode,
): {
  entries: InventoryMovementEntry[];
  privateRestockItems: { label: string; quantity: number | null; unit: string | null }[];
  skippedUnconfirmed: number;
} {
  const entries: InventoryMovementEntry[] = [];
  const privateRestockItems: { label: string; quantity: number | null; unit: string | null }[] = [];
  let skippedUnconfirmed = 0;

  for (const row of rows) {
    if (!row.selected) {
      skippedUnconfirmed += 1;
      continue;
    }
    const cleanName = row.name.trim();
    if (!cleanName) continue;

    if (row.action === 'private_restock' || row.isNonFood) {
      privateRestockItems.push({
        label: cleanName,
        quantity: row.confirmQty !== null && row.confirmQty > 0 ? roundQty(row.confirmQty) : null,
        unit: row.confirmUnit?.trim() || null,
      });
      continue;
    }

    const qty = row.confirmQty !== null && Number.isFinite(row.confirmQty) && row.confirmQty > 0
      ? roundQty(row.confirmQty)
      : 0;

    if (mode === 'receipt') {
      // Receipt adds purchased quantity (or marks present with deltaQty 0 if user did not enter a numeric qty).
      entries.push({
        name: row.matchedPantry?.name ?? cleanName,
        itemKey: row.itemKey,
        deltaQty: qty,
        unit: row.confirmUnit?.trim() || row.matchedPantry?.unit || (qty > 0 ? 'u' : null),
        location: row.location ?? row.matchedPantry?.location ?? null,
      });
    } else {
      // Kitchen photo never deletes or reduces unseen stock; only updates delta when user specifies an increase.
      const prev = typeof row.matchedPantry?.numericQty === 'number' ? row.matchedPantry.numericQty : null;
      const deltaQty =
        qty > 0 && prev !== null
          ? Math.max(0, roundQty(qty - prev))
          : qty > 0 && prev === null
            ? qty
            : 0;
      entries.push({
        name: row.matchedPantry?.name ?? cleanName,
        itemKey: row.itemKey,
        deltaQty,
        unit: row.confirmUnit?.trim() || row.matchedPantry?.unit || (deltaQty > 0 ? 'u' : null),
        location: row.location ?? row.matchedPantry?.location ?? null,
      });
    }
  }

  return { entries, privateRestockItems, skippedUnconfirmed };
}

/** Clamps a crop percentage to keep a valid visible rectangle inside the image. */
export function clampCropBox(box: ReceiptCropBox): ReceiptCropBox {
  const clamp = (v: number) => Math.max(0, Math.min(45, Math.round(v)));
  const top = clamp(box.top);
  const bottom = clamp(box.bottom);
  const left = clamp(box.left);
  const right = clamp(box.right);
  return {
    top: top + bottom > 85 ? Math.max(0, 85 - bottom) : top,
    bottom,
    left: left + right > 85 ? Math.max(0, 85 - right) : left,
    right,
  };
}
