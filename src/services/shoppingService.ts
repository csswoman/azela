import { supabase } from '@/lib/supabase';
import { PANTRY_CHANGED_EVENT } from '@/lib/sync/recordEvents';
import {
  getLocalInventoryOps,
  getLocalShoppingChecks,
  getLocalShoppingItems,
  queueInventoryOpOffline,
  saveShoppingCheckOffline,
  saveShoppingItemOffline,
} from '@/lib/offlineHelpers';
import {
  buildUndoEntries,
  type InventoryMovementEntry,
  type InventoryMovementRecord,
  type ManualShoppingItem,
} from '@/lib/planner/shopping';
import { canonicalIngredientKey } from '@/lib/planner/grocery';
import { weekStartOf } from '@/lib/planner/week';
import type { IngredientAvailability } from '@/lib/planner/availability';

export type SyncState = 'saved' | 'pending' | 'error';

function isSchemaMissingError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST202' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find')
  );
}

function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = String((error as { message?: string } | null)?.message ?? '').toLowerCase();
  return msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed');
}

async function currentUserId(): Promise<string | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return session?.user?.id ?? null;
  } catch {
    return null;
  }
}

function emitPantryChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PANTRY_CHANGED_EVENT));
}

const toManualItem = (r: Record<string, unknown>): ManualShoppingItem => ({
  id: String(r.id),
  weekStart: String(r.week_start).slice(0, 10),
  itemKey: String(r.item_key),
  label: String(r.label),
  source: r.source === 'recipe' || r.source === 'restock' ? r.source : 'manual',
  quantity: r.quantity != null ? Number(r.quantity) : null,
  unit: r.unit ? String(r.unit) : null,
  department: r.department ? String(r.department) : null,
  checked: !!r.checked,
  isPrivate: !!r.is_private,
  extraPurchase: !!r.extra_purchase,
  recipeRef: r.recipe_ref ? String(r.recipe_ref) : null,
  updatedAt: r.updated_at ? String(r.updated_at) : undefined,
});

const toMovement = (r: Record<string, unknown>): InventoryMovementRecord => ({
  id: String(r.id),
  operationId: String(r.operation_id),
  kind: (r.kind as InventoryMovementRecord['kind']) ?? 'purchase_confirm',
  weekStart: r.week_start ? String(r.week_start).slice(0, 10) : null,
  title: r.title ? String(r.title) : null,
  entries: Array.isArray((r.receipt as { applied?: unknown[] } | null)?.applied) ? (r.receipt as { applied: InventoryMovementEntry[] }).applied : Array.isArray(r.entries) ? (r.entries as InventoryMovementEntry[]) : [],
  revertedMovementId: r.reverted_movement_id ? String(r.reverted_movement_id) : null,
  createdAt: String(r.created_at ?? new Date().toISOString()),
  syncStatus: 'synced',
});

/** Merges remote checks with any unsynced local offline toggles for this user & week. */
export async function mergeOfflineShoppingChecks(weekStart: string, remoteChecked: string[]): Promise<{
  checked: Set<string>;
  pendingCount: number;
}> {
  const uid = await currentUserId();
  const next = new Set(remoteChecked);
  if (!uid) return { checked: next, pendingCount: 0 };
  const local = await getLocalShoppingChecks(uid, weekStart).catch(() => []);
  let pendingCount = 0;
  for (const row of local) {
    if (!row.synced) {
      pendingCount += 1;
      if (row.checked) next.add(row.itemKey);
      else next.delete(row.itemKey);
    }
  }
  return { checked: next, pendingCount };
}

/** Saves a grocery check remotely or queues it locally when offline. */
export async function setShoppingCheckedSafe(weekStart: string, itemKey: string, checked: boolean): Promise<SyncState> {
  const uid = await currentUserId();
  if (!uid) return 'error';

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await saveShoppingCheckOffline({ userId: uid, weekStart, itemKey, checked });
    return 'pending';
  }

  try {
    const q = checked
      ? supabase.from('grocery_checks').upsert({ user_id: uid, week_start: weekStart, item_key: itemKey })
      : supabase.from('grocery_checks').delete().eq('user_id', uid).eq('week_start', weekStart).eq('item_key', itemKey);
    const { error } = await q;
    if (error) throw error;
    return 'saved';
  } catch (err) {
    await saveShoppingCheckOffline({ userId: uid, weekStart, itemKey, checked }).catch(() => undefined);
    return isNetworkError(err) ? 'pending' : 'error';
  }
}

/** Lists manual/recipe/restock shopping lines, overlaying unsynced local offline changes. */
export async function listManualShoppingItems(weekStart: string): Promise<{
  items: ManualShoppingItem[];
  pendingCount: number;
}> {
  const uid = await currentUserId();
  if (!uid) return { items: [], pendingCount: 0 };

  const remoteMap = new Map<string, ManualShoppingItem>();
  try {
    const { data, error } = await supabase
      .from('shopping_list_items')
      .select('*')
      .eq('user_id', uid)
      .eq('week_start', weekStart)
      .order('created_at', { ascending: true });
    if (!error) {
      for (const row of data ?? []) {
        const item = toManualItem(row as Record<string, unknown>);
        remoteMap.set(item.id, item);
      }
    } else if (!isSchemaMissingError(error) && !isNetworkError(error)) {
      throw error;
    }
  } catch {
    // Fallback to local offline records
  }

  const localRows = await getLocalShoppingItems(uid, weekStart).catch(() => []);
  let pendingCount = 0;
  for (const row of localRows) {
    if (!row.synced) pendingCount += 1;
    if (row.deleted) {
      remoteMap.delete(row.remoteId);
    } else if (!row.synced || !remoteMap.has(row.remoteId)) {
      remoteMap.set(row.remoteId, {
        id: row.remoteId,
        weekStart: row.weekStart,
        itemKey: row.itemKey,
        label: row.label,
        source: row.source,
        quantity: row.quantity,
        unit: row.unit,
        department: row.department,
        checked: row.checked,
        isPrivate: row.isPrivate,
        extraPurchase: row.extraPurchase,
        recipeRef: row.recipeRef ?? null,
        updatedAt: row.updatedAt,
      });
    }
  }

  return { items: Array.from(remoteMap.values()), pendingCount };
}

export async function addManualShoppingItem(input: {
  weekStart: string;
  label: string;
  source?: 'manual' | 'recipe' | 'restock';
  quantity?: number | null;
  unit?: string | null;
  department?: string | null;
  isPrivate?: boolean;
  extraPurchase?: boolean;
  recipeRef?: string | null;
}): Promise<{ item: ManualShoppingItem; syncState: SyncState }> {
  const uid = await currentUserId();
  const cleanLabel = input.label.trim().slice(0, 80);
  const itemKey = canonicalIngredientKey(cleanLabel) || cleanLabel.toLowerCase();
  const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: ManualShoppingItem = {
    id,
    weekStart: input.weekStart,
    itemKey,
    label: cleanLabel,
    source: input.source ?? 'manual',
    quantity: input.quantity != null && Number.isFinite(input.quantity) && input.quantity > 0 ? input.quantity : null,
    unit: input.unit?.trim() || null,
    department: input.department?.trim() || null,
    checked: false,
    isPrivate: !!input.isPrivate,
    extraPurchase: input.extraPurchase ?? (input.source === 'manual' || !input.source),
    recipeRef: input.recipeRef ?? null,
    updatedAt: new Date().toISOString(),
  };

  if (!uid) return { item, syncState: 'error' };

  const saveLocal = (synced: boolean) =>
    saveShoppingItemOffline({
      remoteId: item.id,
      userId: uid,
      weekStart: item.weekStart,
      itemKey: item.itemKey,
      label: item.label,
      source: item.source,
      quantity: item.quantity,
      unit: item.unit,
      department: item.department,
      checked: item.checked,
      isPrivate: item.isPrivate,
      extraPurchase: item.extraPurchase,
      recipeRef: item.recipeRef ?? null,
      deleted: false,
      synced,
    });

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await saveLocal(false);
    return { item, syncState: 'pending' };
  }

  try {
    const { error } = await supabase.from('shopping_list_items').upsert({
      id: item.id,
      user_id: uid,
      week_start: item.weekStart,
      item_key: item.itemKey,
      label: item.label,
      source: item.source,
      quantity: item.quantity,
      unit: item.unit,
      department: item.department,
      checked: item.checked,
      is_private: item.isPrivate,
      extra_purchase: item.extraPurchase,
      recipe_ref: item.recipeRef ?? null,
      updated_at: item.updatedAt,
    });
    if (error) {
      await saveLocal(false);
      return { item, syncState: isSchemaMissingError(error) || isNetworkError(error) ? 'pending' : 'error' };
    }
    await saveLocal(true).catch(() => undefined);
    return { item, syncState: 'saved' };
  } catch {
    await saveLocal(false).catch(() => undefined);
    return { item, syncState: 'pending' };
  }
}

export async function removeManualShoppingItem(weekStart: string, item: ManualShoppingItem): Promise<SyncState> {
  const uid = await currentUserId();
  if (!uid) return 'error';

  const markLocalDeleted = (synced: boolean) =>
    saveShoppingItemOffline({
      remoteId: item.id,
      userId: uid,
      weekStart,
      itemKey: item.itemKey,
      label: item.label,
      source: item.source,
      quantity: item.quantity,
      unit: item.unit,
      department: item.department,
      checked: item.checked,
      isPrivate: item.isPrivate,
      extraPurchase: item.extraPurchase,
      recipeRef: item.recipeRef ?? null,
      deleted: true,
      synced,
    });

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await markLocalDeleted(false);
    return 'pending';
  }

  try {
    const { error } = await supabase
      .from('shopping_list_items')
      .delete()
      .eq('user_id', uid)
      .eq('id', item.id);
    if (error) {
      await markLocalDeleted(false);
      return isSchemaMissingError(error) || isNetworkError(error) ? 'pending' : 'error';
    }
    await markLocalDeleted(true).catch(() => undefined);
    return 'saved';
  } catch {
    await markLocalDeleted(false).catch(() => undefined);
    return 'pending';
  }
}

/** Sends missing/insufficient ingredients from a recipe directly into the current week's shopping list. */
export async function addMissingRecipeItemsToShopping(
  items: IngredientAvailability[],
  recipeTitle: string,
  weekStart = weekStartOf(),
): Promise<number> {
  let added = 0;
  for (const item of items) {
    await addManualShoppingItem({
      weekStart,
      label: item.label,
      source: 'recipe',
      quantity: item.deficitQty ?? item.neededQty ?? null,
      unit: item.unit ?? null,
      extraPurchase: false,
      recipeRef: recipeTitle,
    });
    added += 1;
  }
  return added;
}

/**
 * Applies an atomic, idempotent inventory operation (purchase confirmation, cook deduction, or undo).
 * Retrying with the same `operationId` returns the prior receipt without double-applying deltas.
 */
export async function applyInventoryOperation(opts: {
  operationId: string;
  kind: 'purchase_confirm' | 'cook_recipe' | 'undo' | 'manual_adjust';
  weekStart: string | null;
  title: string | null;
  entries: InventoryMovementEntry[];
  localAppliedEntries?: InventoryMovementEntry[];
  revertedMovementId?: string | null;
}): Promise<{ movement: InventoryMovementRecord; syncState: SyncState; replayed: boolean }> {
  const uid = await currentUserId();
  const now = new Date().toISOString();
  const localMovement: InventoryMovementRecord = {
    id: opts.operationId,
    operationId: opts.operationId,
    kind: opts.kind,
    weekStart: opts.weekStart,
    title: opts.title,
    entries: opts.localAppliedEntries ?? opts.entries,
    revertedMovementId: opts.revertedMovementId ?? null,
    createdAt: now,
    syncStatus: 'pending',
  };

  if (!uid) return { movement: localMovement, syncState: 'error', replayed: false };

  const queueLocal = (status: 'pending' | 'synced' | 'error', receipt?: Record<string, unknown> | null) =>
    queueInventoryOpOffline({
      operationId: opts.operationId,
      userId: uid,
      kind: opts.kind,
      weekStart: opts.weekStart,
      title: opts.title,
      entries: opts.entries.map((e) => ({
        name: e.name,
        itemKey: e.itemKey,
        deltaQty: e.deltaQty,
        unit: e.unit,
        location: e.location,
      })),
      revertedMovementId: opts.revertedMovementId ?? null,
      status,
      receipt: receipt ?? null,
    });

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await queueLocal('pending', opts.localAppliedEntries ? { applied: opts.localAppliedEntries } : null);
    emitPantryChanged();
    return { movement: localMovement, syncState: 'pending', replayed: false };
  }

  try {
    const { data, error } = await supabase.rpc('apply_inventory_operation', {
      p_operation_id: opts.operationId,
      p_kind: opts.kind,
      p_week_start: opts.weekStart,
      p_title: opts.title,
      p_entries: opts.entries,
      p_reverted_id: opts.revertedMovementId ?? null,
    });
    if (error) {
      await queueLocal(isSchemaMissingError(error) || isNetworkError(error) ? 'pending' : 'error', opts.localAppliedEntries ? { applied: opts.localAppliedEntries } : null);
      emitPantryChanged();
      return {
        movement: localMovement,
        syncState: isSchemaMissingError(error) || isNetworkError(error) ? 'pending' : 'error',
        replayed: false,
      };
    }

    const receipt = (data ?? {}) as Record<string, unknown>;
    const replayed = Boolean(receipt.replayed);
    await queueLocal('synced', receipt).catch(() => undefined);
    emitPantryChanged();

    return {
      movement: {
        id: String(receipt.movementId ?? opts.operationId),
        operationId: opts.operationId,
        kind: opts.kind,
        weekStart: opts.weekStart,
        title: opts.title,
        entries: Array.isArray(receipt.applied) ? (receipt.applied as InventoryMovementEntry[]) : opts.entries,
        revertedMovementId: opts.revertedMovementId ?? null,
        replayed,
        createdAt: String(receipt.createdAt ?? now),
        syncStatus: 'synced',
      },
      syncState: 'saved',
      replayed,
    };
  } catch {
    await queueLocal('pending', opts.localAppliedEntries ? { applied: opts.localAppliedEntries } : null).catch(() => undefined);
    emitPantryChanged();
    return { movement: localMovement, syncState: 'pending', replayed: false };
  }
}

/** Reverts a previous movement via a compensating undo movement without deleting later purchases. */
export async function revertInventoryMovement(movement: InventoryMovementRecord) {
  const undoOpId = `undo-${movement.operationId}`;
  if (movement.syncStatus === 'pending' || movement.syncStatus === 'error') {
    const uid = await currentUserId();
    if (!uid) throw new Error('Not authenticated');
    const entries = buildUndoEntries(movement.entries);
    await queueInventoryOpOffline({ operationId: undoOpId, userId: uid, kind: 'undo', weekStart: movement.weekStart, title: movement.title ? `Deshacer: ${movement.title}` : 'Deshacer movimiento', entries, status: 'pending' });
    emitPantryChanged();
    return { movement: { ...movement, id: undoOpId, operationId: undoOpId, kind: 'undo' as const, entries, syncStatus: 'pending' as const }, syncState: 'pending' as const, replayed: false };
  }
  return applyInventoryOperation({
    operationId: undoOpId,
    kind: 'undo',
    weekStart: movement.weekStart,
    title: movement.title ? `Deshacer: ${movement.title}` : 'Deshacer movimiento',
    entries: buildUndoEntries(movement.entries),
    revertedMovementId: /^[0-9a-f-]{36}$/i.test(movement.id) ? movement.id : null,
  });
}

/** Lists recent inventory movements (purchases, cooked recipes, undos), combining remote + pending local. */
export async function listInventoryMovements(limit = 20): Promise<InventoryMovementRecord[]> {
  const uid = await currentUserId();
  if (!uid) return [];

  const byOpId = new Map<string, InventoryMovementRecord>();
  try {
    const { data, error } = await supabase
      .from('inventory_movements')
      .select('*')
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (!error) {
      for (const row of data ?? []) {
        const mov = toMovement(row as Record<string, unknown>);
        byOpId.set(mov.operationId, mov);
      }
    }
  } catch {
    // Offline fallback below
  }

  const localOps = await getLocalInventoryOps(uid).catch(() => []);
  for (const op of localOps) {
    if (op.status !== 'synced' || !byOpId.has(op.operationId)) {
      byOpId.set(op.operationId, {
        id: op.operationId,
        operationId: op.operationId,
        kind: op.kind,
        weekStart: op.weekStart,
        title: op.title,
        entries: Array.isArray(op.receipt?.applied) ? op.receipt.applied as InventoryMovementEntry[] : op.entries,
        revertedMovementId: op.revertedMovementId ?? null,
        createdAt: op.createdAt,
        syncStatus: op.status,
      });
    }
  }

  return Array.from(byOpId.values())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}
