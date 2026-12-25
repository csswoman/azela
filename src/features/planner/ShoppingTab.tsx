'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { syncAll } from '@/hooks/useOfflineSync';
import { buildGroceryListScaled } from '@/lib/planner/grocery';
import {
  applyMovementEntriesLocally,
  consolidateShoppingList,
  estimateAppliedEntries,
  type InventoryMovementRecord,
  type ManualShoppingItem,
} from '@/lib/planner/shopping';
import { addDays, parseISODate, toISODate, weekStartOf } from '@/lib/planner/week';
import { PANTRY_CHANGED_EVENT } from '@/lib/sync/recordEvents';
import { listPantry, loadHouseholdSettings, loadWeek, type MealEntry, type PantryItem } from '@/services/plannerService';
import {
  addManualShoppingItem,
  applyInventoryOperation,
  listInventoryMovements,
  listManualShoppingItems,
  mergeOfflineShoppingChecks,
  removeManualShoppingItem,
  revertInventoryMovement,
  setShoppingCheckedSafe,
  type SyncState,
} from '@/services/shoppingService';
import { KitchenImportModal } from './KitchenImportModal';
import { ShoppingListPanel } from './ShoppingListPanel';

/** Week asked for in the link (?week=YYYY-MM-DD), or the current one. */
function initialWeek(): string {
  const w = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('week');
  return w && /^\d{4}-\d{2}-\d{2}$/.test(w) && !Number.isNaN(parseISODate(w).getTime()) ? weekStartOf(parseISODate(w)) : weekStartOf();
}

/** Shopping list for one planned week, with the purchases that restock the kitchen. */
export const ShoppingTab: React.FC<{ isEs: boolean; onChooseRecipes?: () => void }> = ({ isEs, onChooseRecipes }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [weekStart, setWeekStart] = useState(initialWeek);
  const recordsRevision = useRecordsRevision();
  const [meals, setMeals] = useState<MealEntry[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [manualItems, setManualItems] = useState<ManualShoppingItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovementRecord[]>([]);
  const [pantry, setPantry] = useState<PantryItem[]>([]);
  const [defaultServings, setDefaultServings] = useState(1);
  const [syncState, setSyncState] = useState<SyncState>('saved');
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const todayISO = toISODate(new Date());

  const fail = (err: unknown) => {
    console.error('Shopping list error:', err);
    setError(true);
  };
  const reloadPantry = useCallback(() => listPantry().then(setPantry), []);

  // Only the latest request may write: switching weeks quickly must not show another week's list.
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++request.current;
    try {
      const [week, manual, movs] = await Promise.all([
        loadWeek(weekStart),
        listManualShoppingItems(weekStart).catch(() => ({ items: [] as ManualShoppingItem[], pendingCount: 0 })),
        listInventoryMovements(15).catch(() => [] as InventoryMovementRecord[]),
      ]);
      const merged = await mergeOfflineShoppingChecks(weekStart, week.checked);
      if (id !== request.current) return;
      const pending = merged.pendingCount + manual.pendingCount + movs.filter((m) => m.syncStatus === 'pending').length;
      setMeals(week.meals);
      setChecked(merged.checked);
      setManualItems(manual.items);
      setMovements(movs);
      setPendingCount(pending);
      setSyncState(pending > 0 ? 'pending' : 'saved');
      setError(false);
    } catch (err) {
      if (id === request.current) fail(err);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    setLoading(true);
    void refresh();
  }, [refresh, recordsRevision]);

  useEffect(() => {
    reloadPantry().catch(fail);
    loadHouseholdSettings().then((s) => setDefaultServings(s.defaultServings)).catch(() => undefined);
    const onPantryChanged = () => { reloadPantry().catch(() => undefined); };
    window.addEventListener(PANTRY_CHANGED_EVENT, onPantryChanged);
    return () => window.removeEventListener(PANTRY_CHANGED_EVENT, onPantryChanged);
  }, [reloadPantry]);

  const plannedMeals = useMemo(
    () => meals.map((m) => ({
      title: m.title,
      ingredients: m.ingredients,
      servings: Math.max(m.servings ?? 1, defaultServings),
      isLeftovers: !!m.leftoversFrom,
    })),
    [meals, defaultServings],
  );
  const items = useMemo(
    () => consolidateShoppingList({ meals: plannedMeals, pantry, manualItems, today: todayISO }),
    [plannedMeals, pantry, manualItems, todayISO],
  );
  // What the plan needs and the kitchen already covers.
  const inPantry = useMemo(() => {
    const missing = new Set(buildGroceryListScaled(plannedMeals, pantry, todayISO).map((i) => i.key));
    return buildGroceryListScaled(plannedMeals, []).filter((i) => !missing.has(i.key));
  }, [plannedMeals, pantry, todayISO]);

  const toggleCheck = (key: string) => {
    const next = !checked.has(key);
    setChecked((prev) => {
      const s = new Set(prev);
      if (next) s.add(key);
      else s.delete(key);
      return s;
    });
    setShoppingCheckedSafe(weekStart, key, next).then((state) => {
      setSyncState(state);
      if (state === 'pending') setPendingCount((c) => c + 1);
      else if (state === 'saved') setPendingCount((c) => Math.max(0, c - 1));
    }).catch(fail);
  };

  const changeWeek = (days: number) => {
    const next = addDays(weekStart, days);
    setWeekStart(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', 'shopping');
    url.searchParams.set('week', next);
    window.history.replaceState(window.history.state, '', url);
  };
  const fmt = (iso: string) =>
    parseISODate(iso).toLocaleDateString(isEs ? 'es' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');
  const arrow = 'size-11 grid place-items-center rounded-full text-foreground hover:bg-secondary transition-colors cursor-pointer';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-full bg-card p-1">
          <button type="button" onClick={() => changeWeek(-7)} aria-label={t('Semana anterior', 'Previous week')} className={arrow}>
            <Icon name="chevron_left" size={18} />
          </button>
          <span aria-live="polite" className="px-1 text-sm font-semibold text-foreground tabular-nums">
            {fmt(weekStart)} {t('al', 'to')} {fmt(addDays(weekStart, 6))}
          </span>
          <button type="button" onClick={() => changeWeek(7)} aria-label={t('Semana siguiente', 'Next week')} className={arrow}>
            <Icon name="chevron_right" size={18} />
          </button>
        </div>
        <Link href={`/planner?week=${weekStart}`} className="inline-flex items-center gap-1.5 min-h-11 px-2 text-sm font-semibold text-vino hover:underline">
          <Icon name="calendar_month" size={18} />
          {t('Ver el plan de esta semana', "See this week's plan")}
        </Link>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-rosa-soft px-4 py-3 text-sm text-vino">
          <p>{t('No se pudo cargar o guardar tu lista.', 'Your list could not be loaded or saved.')}</p>
          <button type="button" onClick={() => { void refresh(); reloadPantry().catch(fail); }} className="min-h-11 rounded-full bg-card px-4 font-semibold cursor-pointer">
            {t('Reintentar', 'Retry')}
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-3 rounded-2xl bg-card pl-4 pr-2 py-1 text-sm text-foreground">
          <span className="flex-1 min-w-0">{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label={t('Cerrar', 'Close')} className={arrow}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      <ShoppingListPanel
        isEs={isEs}
        loading={loading}
        items={items}
        checked={checked}
        inPantry={inPantry}
        weekStart={weekStart}
        onChooseRecipes={onChooseRecipes}
        manualItems={manualItems}
        movements={movements}
        syncState={syncState}
        pendingCount={pendingCount}
        onToggleCheck={toggleCheck}
        onAddManual={async (input) => {
          const { item, syncState: next } = await addManualShoppingItem({ weekStart, source: 'manual', ...input });
          setManualItems((prev) => [...prev, item]);
          setSyncState(next);
          if (next === 'pending') setPendingCount((c) => c + 1);
        }}
        onDeleteManual={async (item) => {
          setManualItems((prev) => prev.filter((x) => x.id !== item.id));
          setSyncState(await removeManualShoppingItem(weekStart, item));
        }}
        onConfirmPurchaseToKitchen={async (entries, operationId, title) => {
          const res = await applyInventoryOperation({
            operationId,
            kind: 'purchase_confirm',
            weekStart,
            title,
            entries,
            localAppliedEntries: estimateAppliedEntries(pantry, entries),
          });
          if (!res.replayed) {
            setPantry((prev) => applyMovementEntriesLocally(prev, entries));
            setMovements((prev) => [res.movement, ...prev]);
          }
          setSyncState(res.syncState);
          if (res.syncState === 'saved') reloadPantry().catch(() => undefined);
          return { replayed: res.replayed, syncState: res.syncState };
        }}
        onUndoMovement={async (movement) => {
          const res = await revertInventoryMovement(movement);
          if (!res.replayed) {
            setPantry((prev) => applyMovementEntriesLocally(prev, res.movement.entries));
            setMovements((prev) => [res.movement, ...prev]);
          }
          setSyncState(res.syncState);
          if (res.syncState === 'saved') reloadPantry().catch(() => undefined);
        }}
        onRepeatMovement={async (movement) => {
          for (const entry of movement.entries) {
            const { item } = await addManualShoppingItem({
              weekStart,
              label: entry.name,
              source: 'manual',
              quantity: Math.abs(entry.deltaQty) || null,
              unit: entry.unit,
              extraPurchase: true,
            });
            setManualItems((prev) => [...prev, item]);
          }
          setNotice(t('Productos añadidos de nuevo a la lista.', 'Items added back to the list.'));
        }}
        onRetrySync={async () => {
          await syncAll();
          await refresh();
        }}
        onOpenReceiptImport={() => setReceiptOpen(true)}
      />

      <KitchenImportModal
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        initialMode="receipt"
        pantryItems={pantry}
        checkedShoppingKeys={checked}
        weekStart={weekStart}
        isEs={isEs}
        onConfirmed={({ addedCount, privateRestockCount, replayed }) => {
          if (replayed) {
            setNotice(t('Este recibo ya había sido guardado (sin duplicados).', 'This receipt was already saved (no duplicates).'));
          } else {
            const parts: string[] = [];
            if (addedCount > 0) parts.push(t(`${addedCount} añadidos a cocina`, `${addedCount} added to kitchen`));
            if (privateRestockCount > 0) parts.push(t(`${privateRestockCount} enviados a Compras`, `${privateRestockCount} sent to Shopping`));
            if (parts.length) setNotice(`${parts.join(', ')}.`);
          }
          void refresh();
        }}
      />
    </div>
  );
};

export default ShoppingTab;
