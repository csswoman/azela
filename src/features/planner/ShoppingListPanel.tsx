'use client';

import React, { useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { formatGroceryQuantity, groceryDepartments } from '@/lib/planner/grocery';
import {
  buildShareableShoppingText,
  type ConsolidatedShoppingItem,
  type InventoryMovementEntry,
  type InventoryMovementRecord,
  type ManualShoppingItem,
  type ShoppingItemSource,
} from '@/lib/planner/shopping';
import { PANTRY_LOCATIONS, type PantryLocation } from '@/lib/planner/pantry';
import type { SyncState } from '@/services/shoppingService';

export interface ShoppingListPanelProps {
  isEs: boolean;
  loading: boolean;
  items: ConsolidatedShoppingItem[];
  checked: Set<string>;
  inPantryCount: number;
  manualItems: ManualShoppingItem[];
  movements: InventoryMovementRecord[];
  syncState: SyncState;
  pendingCount: number;
  onToggleCheck: (itemKey: string) => void;
  onAddManual: (input: {
    label: string;
    quantity: number | null;
    unit: string | null;
    department: string;
    isPrivate: boolean;
    extraPurchase: boolean;
  }) => Promise<void>;
  onDeleteManual: (item: ManualShoppingItem) => Promise<void>;
  onConfirmPurchaseToKitchen: (
    entries: InventoryMovementEntry[],
    operationId: string,
    title: string,
  ) => Promise<{ replayed: boolean; syncState: SyncState }>;
  onUndoMovement: (movement: InventoryMovementRecord) => Promise<void>;
  onRepeatMovement: (movement: InventoryMovementRecord) => Promise<void>;
  onRetrySync?: () => Promise<void>;
  onOpenReceiptImport?: () => void;
}

const DEPT_STYLE: Record<string, { icon: string; tone: string }> = {
  protein: { icon: 'restaurant', tone: 'text-vino' },
  produce: { icon: 'eco', tone: 'text-verde-ink' },
  grains: { icon: 'grain', tone: 'text-durazno-ink' },
  dairy: { icon: 'water_drop', tone: 'text-lila-ink' },
  pantry: { icon: 'soup_kitchen', tone: 'text-agua-ink' },
  other: { icon: 'more_horiz', tone: 'text-muted-foreground' },
};

const SOURCE_LABELS: Record<ShoppingItemSource, { es: string; en: string }> = {
  plan: { es: 'Plan', en: 'Plan' },
  recipe: { es: 'Receta', en: 'Recipe' },
  minimum: { es: 'Mínimo', en: 'Minimum' },
  low_stock: { es: 'Poco', en: 'Low' },
  manual: { es: 'Manual', en: 'Manual' },
};

const LOCATION_LABELS: Record<PantryLocation, { es: string; en: string }> = {
  fridge: { es: 'Refri', en: 'Fridge' },
  freezer: { es: 'Congelador', en: 'Freezer' },
  pantry: { es: 'Despensa', en: 'Pantry' },
};

const pillClass =
  'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full bg-muted hover:bg-rosa-soft text-sm font-semibold text-foreground whitespace-nowrap transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none';

const makeOpId = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? `purchase-${crypto.randomUUID()}`
    : `purchase-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

interface RestockDraftRow {
  key: string;
  name: string;
  qty: string;
  unit: string;
  location: PantryLocation;
  selected: boolean;
}

export const ShoppingListPanel: React.FC<ShoppingListPanelProps> = ({
  isEs,
  loading,
  items,
  checked,
  inPantryCount,
  manualItems,
  movements,
  syncState,
  pendingCount,
  onToggleCheck,
  onAddManual,
  onDeleteManual,
  onConfirmPurchaseToKitchen,
  onUndoMovement,
  onRepeatMovement,
  onRetrySync,
  onOpenReceiptImport,
}) => {
  const t = (es: string, en: string) => (isEs ? es : en);

  const departmentLabels: Record<string, string> = useMemo(
    () =>
      isEs
        ? {
            produce: 'Verduras y frutas',
            protein: 'Proteínas',
            grains: 'Granos y legumbres',
            dairy: 'Lácteos',
            pantry: 'Despensa',
            other: 'Otros',
          }
        : {
            produce: 'Produce',
            protein: 'Protein',
            grains: 'Grains & legumes',
            dairy: 'Dairy',
            pantry: 'Pantry',
            other: 'Other',
          },
    [isEs],
  );

  // Add manual item state
  const [showAddForm, setShowAddForm] = useState(false);
  const [manualLabel, setManualLabel] = useState('');
  const [manualQty, setManualQty] = useState('');
  const [manualUnit, setManualUnit] = useState('u');
  const [manualDept, setManualDept] = useState('other');
  const [manualPrivate, setManualPrivate] = useState(false);
  const [adding, setAdding] = useState(false);

  // Collapsible sections
  const [showBought, setShowBought] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Restock confirmation modal
  const restockDialog = useRef<HTMLDialogElement>(null);
  const [restockRows, setRestockRows] = useState<RestockDraftRow[]>([]);
  const [restockOpId, setRestockOpId] = useState<string>('');
  const [restockBusy, setRestockBusy] = useState(false);

  // Share preview modal
  const shareDialog = useRef<HTMLDialogElement>(null);
  const [shareKeys, setShareKeys] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const pendingItems = useMemo(() => items.filter((i) => !checked.has(i.key)), [items, checked]);
  const boughtItems = useMemo(() => items.filter((i) => checked.has(i.key)), [items, checked]);

  const allDepartments = useMemo(() => {
    const custom = Array.from(
      new Set(
        items
          .map((i) => i.department)
          .filter((d) => d && !(groceryDepartments as readonly string[]).includes(d)),
      ),
    );
    return [...groceryDepartments, ...custom];
  }, [items]);

  const pendingGroups = useMemo(
    () =>
      allDepartments
        .map((department) => ({
          department,
          items: pendingItems.filter((item) => (item.department || 'other') === department),
        }))
        .filter((g) => g.items.length > 0),
    [allDepartments, pendingItems],
  );

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualLabel.trim();
    if (!clean) return;
    const qtyNum = manualQty.trim() ? Number(manualQty.replace(',', '.')) : null;
    if (qtyNum != null && (!Number.isFinite(qtyNum) || qtyNum <= 0)) return;
    setAdding(true);
    try {
      await onAddManual({
        label: clean,
        quantity: qtyNum,
        unit: qtyNum != null ? manualUnit : null,
        department: manualDept,
        isPrivate: manualPrivate,
        extraPurchase: true,
      });
      setManualLabel('');
      setManualQty('');
      setManualPrivate(false);
      setShowAddForm(false);
      flash(t(`Añadido: ${clean}`, `Added: ${clean}`));
    } finally {
      setAdding(false);
    }
  };

  const openRestockModal = () => {
    const source = boughtItems.length > 0 ? boughtItems : pendingItems;
    const rows: RestockDraftRow[] = source.map((item) => {
      const firstQty = Object.entries(item.quantities ?? {})[0];
      return {
        key: item.key,
        name: item.label,
        qty: firstQty ? String(firstQty[1]) : '1',
        unit: firstQty ? firstQty[0] : 'unit',
        location: item.pantryLocation ?? 'pantry',
        selected: !item.isPrivate && item.department !== 'Cuidado personal',
      };
    });
    setRestockRows(rows);
    setRestockOpId(makeOpId());
    restockDialog.current?.showModal();
  };

  const confirmRestock = async () => {
    const selected = restockRows.filter((r) => r.selected);
    if (selected.length === 0) return;
    const entries: InventoryMovementEntry[] = selected
      .map((r) => {
        const amount = Number(r.qty.replace(',', '.'));
        if (!Number.isFinite(amount) || amount <= 0) return null;
        return {
          name: r.name,
          itemKey: r.key,
          deltaQty: amount,
          unit: r.unit === 'unit' ? 'u' : r.unit,
          location: r.location,
        };
      })
      .filter((e): e is InventoryMovementEntry => e !== null);

    if (entries.length === 0) return;
    setRestockBusy(true);
    try {
      const { replayed, syncState: resultState } = await onConfirmPurchaseToKitchen(
        entries,
        restockOpId,
        t(`Compra (${entries.length})`, `Purchase (${entries.length})`),
      );
      restockDialog.current?.close();
      flash(
        resultState === 'error' ? t('No se pudo sincronizar la compra. Revisa el estado de sincronización.', 'Could not sync the purchase. Check sync status.') : resultState === 'pending' ? t('Compra guardada en este dispositivo, pendiente de sincronización.', 'Purchase saved on this device, pending sync.') : replayed
          ? t('Esta compra ya había sido guardada (sin duplicados).', 'This purchase was already saved (no duplicates).')
          : t(`Guardado en tu cocina (${entries.length}).`, `Saved to your kitchen (${entries.length}).`),
      );
    } finally {
      setRestockBusy(false);
    }
  };

  const openShareModal = () => {
    const initial = new Set(pendingItems.filter((i) => !i.isPrivate).map((i) => i.key));
    setShareKeys(initial);
    setCopyFailed(false);
    shareDialog.current?.showModal();
  };

  const shareText = useMemo(
    () => buildShareableShoppingText(items, shareKeys, departmentLabels, isEs),
    [items, shareKeys, departmentLabels, isEs],
  );

  const handleCopyShare = async () => {
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <section aria-labelledby="grocery-title" className="rounded-card bg-card p-4 sm:p-6 flex flex-col gap-4 border border-border-separator/60">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="grocery-title" className="text-lg font-bold text-foreground leading-tight">
              {t('Lista de compras', 'Shopping list')}
            </h2>
            <span
              role="status"
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                syncState === 'error'
                  ? 'bg-rosa-soft text-vino'
                  : syncState === 'pending' || pendingCount > 0
                    ? 'bg-durazno-soft text-durazno-ink'
                    : 'bg-verde-soft text-verde-ink'
              }`}
            >
              <Icon
                name={syncState === 'error' ? 'error' : syncState === 'pending' || pendingCount > 0 ? 'cloud_upload' : 'cloud_done'}
                size={14}
              />
              {syncState === 'error'
                ? t('Error', 'Error')
                : syncState === 'pending' || pendingCount > 0
                  ? t(`Pendiente (${pendingCount || 1})`, `Pending (${pendingCount || 1})`)
                  : t('Guardado', 'Saved')}
            </span>
            {syncState === 'error' && onRetrySync && (
              <button type="button" onClick={() => void onRetrySync()} className="text-xs font-semibold text-vino underline cursor-pointer">
                {t('Reintentar', 'Retry')}
              </button>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            {t('Una sola lista semanal con plan, recetas, mínimos y extras.', 'One weekly list combining plan, recipes, minimums and extras.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenReceiptImport && (
            <button type="button" onClick={onOpenReceiptImport} className={pillClass}>
              <Icon name="receipt_long" size={17} />
              {t('Recibo', 'Receipt')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className={pillClass}
            aria-expanded={showAddForm}
          >
            <Icon name="add" size={17} />
            {t('Añadir', 'Add item')}
          </button>
          {items.length > 0 && (
            <>
              <button type="button" onClick={openShareModal} className={pillClass}>
                <Icon name="share" size={17} />
                {t('Compartir', 'Share')}
              </button>
              <button
                type="button"
                onClick={openRestockModal}
                className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
              >
                <Icon name="inventory_2" size={17} />
                {t('Guardar lo comprado en mi cocina', 'Save bought to kitchen')}
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <p role="status" className="text-xs font-medium text-vino bg-rosa-soft/70 rounded-2xl px-3.5 py-2.5">
          {notice}
        </p>
      )}

      {/* Manual add form (works even without a plan) */}
      {showAddForm && (
        <form onSubmit={handleManualSubmit} className="rounded-2xl bg-muted p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_5.5rem_6rem_10rem] gap-2">
            <input
              type="text"
              value={manualLabel}
              onChange={(e) => setManualLabel(e.target.value)}
              placeholder={t('Ej. Tomates, papel, yogur…', 'e.g. Tomatoes, yogurt…')}
              aria-label={t('Producto', 'Item name')}
              className="min-h-11 px-3.5 rounded-full bg-card text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
              required
            />
            <input
              type="number"
              min="0.1"
              step="any"
              value={manualQty}
              onChange={(e) => setManualQty(e.target.value)}
              placeholder={t('Cant.', 'Qty')}
              aria-label={t('Cantidad', 'Quantity')}
              className="min-h-11 px-3 rounded-full bg-card text-sm text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <select
              value={manualUnit}
              onChange={(e) => setManualUnit(e.target.value)}
              aria-label={t('Unidad', 'Unit')}
              className="min-h-11 px-2.5 rounded-full bg-card text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="u">u</option>
              <option value="g">g</option>
              <option value="kg">kg</option>
              <option value="ml">ml</option>
              <option value="l">l</option>
              <option value="taza">{t('taza', 'cup')}</option>
            </select>
            <select
              value={manualDept}
              onChange={(e) => setManualDept(e.target.value)}
              aria-label={t('Pasillo', 'Aisle')}
              className="min-h-11 px-3 rounded-full bg-card text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            >
              {groceryDepartments.map((d) => (
                <option key={d} value={d}>{departmentLabels[d]}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer min-h-10">
              <input
                type="checkbox"
                checked={manualPrivate}
                onChange={(e) => setManualPrivate(e.target.checked)}
                className="accent-primary size-4"
              />
              {t('Privado (excluir al compartir)', 'Private (exclude when sharing)')}
            </label>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setShowAddForm(false)} className="min-h-10 px-4 rounded-full text-sm text-muted-foreground hover:text-foreground cursor-pointer">
                {t('Cancelar', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={adding || !manualLabel.trim()}
                className="min-h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
              >
                {t('Añadir a la lista', 'Add to list')}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Counters */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { label: t('Por comprar', 'To buy'), value: pendingItems.length, cls: 'bg-muted', ink: 'text-muted-foreground' },
          { label: t('Marcados', 'Checked'), value: boughtItems.length, cls: 'bg-verde-soft', ink: 'text-verde-ink' },
          { label: t('En cocina', 'In kitchen'), value: inPantryCount, cls: 'bg-agua-soft', ink: 'text-agua-ink' },
        ].map((stat) => (
          <div key={stat.label} className={`rounded-2xl ${stat.cls} px-3 py-3 sm:px-5 sm:py-4 flex flex-col gap-1 min-w-0`}>
            <span className={`text-xs sm:text-sm ${stat.ink} leading-tight`}>{stat.label}</span>
            <span className={`text-2xl sm:text-3xl font-semibold tabular-nums leading-none ${stat.cls === 'bg-muted' ? 'text-foreground' : stat.ink}`}>
              {stat.value}
            </span>
          </div>
        ))}
      </div>

      {/* Pending list grouped by aisle */}
      {loading ? (
        <p className="text-sm text-muted-foreground py-4 text-center">{t('Cargando lista…', 'Loading list…')}</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center px-4 gap-2">
          <div className="size-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground">
            <Icon name="shopping_cart" size={24} />
          </div>
          <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
            {t('Tu lista está vacía. Puedes añadir productos manualmente aunque no tengas menú planificado.', 'Your list is empty. You can add items manually even without a meal plan.')}
          </p>
        </div>
      ) : pendingGroups.length === 0 ? (
        <p className="text-sm text-verde-ink bg-verde-soft rounded-2xl py-4 px-4 text-center font-medium">
          {t('Todo marcado en tienda. Toca «Guardar lo comprado en mi cocina» para actualizar tus existencias.', 'Everything checked in store. Tap "Save bought to kitchen" to update stock.')}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
          {pendingGroups.map(({ department, items: groupItems }) => {
            const style = DEPT_STYLE[department] ?? DEPT_STYLE.other;
            return (
              <section key={department} aria-labelledby={`dept-${department}`} className="rounded-2xl bg-muted px-4 py-3 flex flex-col">
                <div className="flex items-center justify-between gap-2 pb-1">
                  <h3 id={`dept-${department}`} className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Icon name={style.icon} size={17} className={style.tone} />
                    {departmentLabels[department] ?? department}
                  </h3>
                  <span className="text-xs text-muted-foreground tabular-nums">{groupItems.length}</span>
                </div>
                <ul className="divide-y divide-border-separator/60">
                  {groupItems.map((item) => {
                    const isChecked = checked.has(item.key);
                    const qtyText = formatGroceryQuantity(item, isEs);
                    const manualMatch = item.manualIds.length > 0 ? manualItems.find((m) => item.manualIds.includes(m.id)) : null;
                    return (
                      <li key={item.key} className="flex items-center gap-2 py-1">
                        <label className="flex-1 min-w-0 flex items-center gap-2.5 min-h-11 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => onToggleCheck(item.key)}
                            className="peer sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`grid size-6 place-items-center rounded-lg shrink-0 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50 ${
                              isChecked ? 'bg-verde text-card' : 'bg-card border-2 border-border-separator'
                            }`}
                          >
                            {isChecked && <Icon name="check" size={14} weight="bold" />}
                          </span>
                          <div className="flex-1 min-w-0 flex flex-col">
                            <span className="text-sm font-medium text-foreground truncate">{item.label}</span>
                            <div className="flex flex-wrap items-center gap-1 mt-0.5">
                              {item.sources.map((src) => (
                                <span key={src} className="px-1.5 py-0.5 rounded-full bg-card text-[11px] font-medium text-muted-foreground">
                                  {SOURCE_LABELS[src][isEs ? 'es' : 'en']}
                                </span>
                              ))}
                              {item.isPrivate && (
                                <span className="px-1.5 py-0.5 rounded-full bg-lila-soft text-[11px] font-medium text-lila-ink">
                                  {t('Privado', 'Private')}
                                </span>
                              )}
                              {item.needsReview && (
                                <span className="px-1.5 py-0.5 rounded-full bg-durazno-soft text-[11px] font-semibold text-durazno-ink">
                                  {item.reviewReason === 'incompatible_unit'
                                    ? t('Revisar unidad', 'Check unit')
                                    : item.reviewReason === 'expired_stock'
                                      ? t('Stock vencido', 'Expired stock')
                                      : t('Revisar cant.', 'Check qty')}
                                </span>
                              )}
                            </div>
                          </div>
                          {qtyText && (
                            <span className="shrink-0 text-xs font-semibold text-muted-foreground tabular-nums">
                              {qtyText}
                            </span>
                          )}
                        </label>
                        {manualMatch && (
                          <button
                            type="button"
                            onClick={() => void onDeleteManual(manualMatch)}
                            aria-label={t(`Eliminar ${item.label}`, `Remove ${item.label}`)}
                            className="grid size-10 place-items-center rounded-full text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                          >
                            <Icon name="close" size={16} />
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {/* Collapsible bought items */}
      {boughtItems.length > 0 && (
        <div className="rounded-2xl bg-muted/70 px-4 py-2">
          <button
            type="button"
            onClick={() => setShowBought((v) => !v)}
            aria-expanded={showBought}
            className="w-full min-h-11 flex items-center justify-between gap-2 text-sm font-semibold text-foreground cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Icon name="check_circle" size={18} className="text-verde-ink" />
              {t(`Marcados en tienda (${boughtItems.length})`, `Checked in store (${boughtItems.length})`)}
            </span>
            <Icon name={showBought ? 'expand_less' : 'expand_more'} size={20} className="text-muted-foreground" />
          </button>
          {showBought && (
            <ul className="divide-y divide-border-separator/50 pb-2">
              {boughtItems.map((item) => (
                <li key={item.key}>
                  <label className="flex items-center gap-2.5 min-h-11 cursor-pointer">
                    <input
                      type="checkbox"
                      checked
                      onChange={() => onToggleCheck(item.key)}
                      className="sr-only"
                    />
                    <span className="grid size-6 place-items-center rounded-lg bg-verde text-card shrink-0">
                      <Icon name="check" size={14} weight="bold" />
                    </span>
                    <span className="flex-1 min-w-0 truncate text-sm line-through text-muted-foreground">{item.label}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{formatGroceryQuantity(item, isEs)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* History & repeat purchase */}
      <div className="rounded-2xl bg-muted/50 px-4 py-2">
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          aria-expanded={showHistory}
          className="w-full min-h-11 flex items-center justify-between gap-2 text-sm font-semibold text-foreground cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Icon name="history" size={18} className="text-muted-foreground" />
            {t(`Historial de reposición (${movements.length})`, `Restock history (${movements.length})`)}
          </span>
          <Icon name={showHistory ? 'expand_less' : 'expand_more'} size={20} className="text-muted-foreground" />
        </button>
        {showHistory && (
          movements.length === 0 ? (
            <p className="text-xs text-muted-foreground pb-3">
              {t('Aún no hay compras ni preparaciones confirmadas.', 'No confirmed purchases or cooked recipes yet.')}
            </p>
          ) : (
            <ul className="divide-y divide-border-separator/50 pb-2">
              {movements.slice(0, 8).map((mov) => (
                <li key={mov.operationId} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex flex-col">
                    <span className="text-sm font-medium text-foreground truncate">
                      {mov.title || (mov.kind === 'purchase_confirm' ? t('Compra confirmada', 'Purchase confirmed') : mov.kind === 'cook_recipe' ? t('Receta preparada', 'Recipe cooked') : t('Ajuste', 'Adjustment'))}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {mov.entries.length} {t('art.', 'items')} · {mov.createdAt.slice(0, 10)}
                      {mov.syncStatus === 'pending' && ` · ${t('Pendiente', 'Pending')}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {mov.kind === 'purchase_confirm' && (
                      <button
                        type="button"
                        onClick={() => void onRepeatMovement(mov)}
                        className="min-h-9 px-3 rounded-full bg-card text-xs font-semibold text-foreground hover:bg-rosa-soft cursor-pointer"
                      >
                        {t('Repetir', 'Repeat')}
                      </button>
                    )}
                    {mov.kind !== 'undo' && (
                      <button
                        type="button"
                        onClick={() => void onUndoMovement(mov)}
                        className="min-h-9 px-3 rounded-full bg-card text-xs font-semibold text-vino hover:bg-rosa-soft cursor-pointer"
                      >
                        {t('Deshacer', 'Undo')}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </div>

      {/* Confirm restock to kitchen modal */}
      <dialog
        ref={restockDialog}
        aria-labelledby="restock-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-xl max-h-[85dvh] rounded-card border border-border-separator bg-card text-foreground p-5 overscroll-contain backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="restock-dialog-title" className="text-lg font-semibold">
            {t('Guardar lo comprado en mi cocina', 'Save bought to kitchen')}
          </h2>
          <form method="dialog">
            <button type="submit" className={pillClass}>{t('Cerrar', 'Close')}</button>
          </form>
        </div>
        <p className="text-xs text-muted-foreground mb-4">
          {t('Revisa cantidades, unidades y destino antes de actualizar tu inventario. Confirmar dos veces no duplica la compra.', 'Review quantities, units and location before updating stock. Retrying will not duplicate the purchase.')}
        </p>
        <ul className="flex flex-col gap-2 max-h-[45dvh] overflow-y-auto mb-4">
          {restockRows.map((row, idx) => (
            <li key={row.key} className="rounded-2xl bg-muted p-3 flex flex-wrap items-center gap-2">
              <input
                type="checkbox"
                checked={row.selected}
                onChange={(e) =>
                  setRestockRows((prev) => prev.map((r, i) => (i === idx ? { ...r, selected: e.target.checked } : r)))
                }
                aria-label={row.name}
                className="accent-primary size-4"
              />
              <span className="flex-1 min-w-[7rem] text-sm font-medium text-foreground truncate">{row.name}</span>
              <input
                type="number"
                min="0.1"
                step="any"
                value={row.qty}
                onChange={(e) =>
                  setRestockRows((prev) => prev.map((r, i) => (i === idx ? { ...r, qty: e.target.value } : r)))
                }
                aria-label={t(`Cantidad de ${row.name}`, `Quantity for ${row.name}`)}
                className="w-20 min-h-10 px-2.5 rounded-full bg-card text-xs text-foreground tabular-nums"
              />
              <select
                value={row.location}
                onChange={(e) =>
                  setRestockRows((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, location: e.target.value as PantryLocation } : r)),
                  )
                }
                aria-label={t(`Ubicación de ${row.name}`, `Location for ${row.name}`)}
                className="min-h-10 px-2.5 rounded-full bg-card text-xs text-foreground"
              >
                {PANTRY_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>{LOCATION_LABELS[loc][isEs ? 'es' : 'en']}</option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={restockBusy || restockRows.every((r) => !r.selected)}
          onClick={() => void confirmRestock()}
          className="w-full min-h-12 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
        >
          {restockBusy ? t('Guardando…', 'Saving…') : t('Confirmar reposición', 'Confirm restock')}
        </button>
      </dialog>

      {/* Share preview modal (excludes private items & health/cycle data) */}
      <dialog
        ref={shareDialog}
        aria-labelledby="share-dialog-title"
        className="m-auto w-[calc(100%-2rem)] max-w-xl max-h-[85dvh] rounded-card border border-border-separator bg-card text-foreground p-5 overscroll-contain backdrop:bg-black/60"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 id="share-dialog-title" className="text-lg font-semibold">
            {t('Vista previa para compartir', 'Share preview')}
          </h2>
          <form method="dialog">
            <button type="submit" className={pillClass}>{t('Cerrar', 'Close')}</button>
          </form>
        </div>
        <p className="text-xs text-muted-foreground mb-3">
          {t('Solo se incluyen los productos marcados y sus cantidades. Los productos privados, notas de salud, historial y datos del ciclo nunca se comparten.', 'Only selected items and quantities are included. Private items, health notes, history and cycle data are never shared.')}
        </p>
        <ul className="flex flex-wrap gap-1.5 mb-4 max-h-32 overflow-y-auto">
          {items.filter((i) => !i.isPrivate).map((item) => {
            const active = shareKeys.has(item.key);
            return (
              <li key={item.key}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    setShareKeys((prev) => {
                      const next = new Set(prev);
                      if (next.has(item.key)) next.delete(item.key);
                      else next.add(item.key);
                      return next;
                    })
                  }
                  className={`min-h-9 px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    active ? 'bg-rosa-soft border-rosa text-vino' : 'bg-muted border-transparent text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              </li>
            );
          })}
        </ul>
        <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed bg-muted rounded-2xl p-4 max-h-48 overflow-auto mb-4">
          {shareText || t('Selecciona al menos un producto para compartir.', 'Select at least one item to share.')}
        </pre>
        {copyFailed && <p role="status" className="text-xs text-vino mb-2">{t('No se pudo copiar la lista.', 'Could not copy the list.')}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!shareText} onClick={() => void handleCopyShare()} className={pillClass}>
            <Icon name="content_copy" size={16} />
            {copied ? t('Copiada', 'Copied') : t('Copiar', 'Copy')}
          </button>
          <a
            href={shareText ? 'https://wa.me/?text=' + encodeURIComponent(shareText) : undefined}
            target="_blank"
            rel="noopener noreferrer"
            aria-disabled={!shareText}
            className={`${pillClass} ${!shareText ? 'opacity-50 pointer-events-none' : ''}`}
          >
            <Icon name="send" size={16} />
            {t('WhatsApp', 'WhatsApp')}
          </a>
        </div>
      </dialog>
    </section>
  );
};
