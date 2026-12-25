'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, field, primaryBtn, softBtn, softPill } from '@/components/ui/classes';
import { foodImageFor } from '@/lib/planner/foodImage';
import { formatGroceryQuantity, groceryDepartments, type GroceryItem } from '@/lib/planner/grocery';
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
  /** Planned ingredients left out of the list because the kitchen already covers them. */
  inPantry: GroceryItem[];
  /** Monday of the week shown, for the link to its plan. */
  weekStart: string;
  onChooseRecipes?: () => void;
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
  plan: { es: 'Para tu plan', en: 'For your plan' },
  recipe: { es: 'Para una receta', en: 'For a recipe' },
  minimum: { es: 'Bajo tu mínimo en casa', en: 'Below your minimum at home' },
  low_stock: { es: 'Te queda poco', en: 'Running low at home' },
  manual: { es: 'Lo añadiste tú', en: 'Added by you' },
};

type ListView = 'buy' | 'checked' | 'kitchen';

const LOCATION_LABELS: Record<PantryLocation, { es: string; en: string }> = {
  fridge: { es: 'Refri', en: 'Fridge' },
  freezer: { es: 'Congelador', en: 'Freezer' },
  pantry: { es: 'Despensa', en: 'Pantry' },
};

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
  inPantry,
  weekStart,
  onChooseRecipes,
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

  const [view, setView] = useState<ListView>('buy');
  const [showHistory, setShowHistory] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Restock confirmation modal
  const [restocking, setRestocking] = useState(false);
  const [restockRows, setRestockRows] = useState<RestockDraftRow[]>([]);
  const [restockOpId, setRestockOpId] = useState<string>('');
  const [restockBusy, setRestockBusy] = useState(false);

  // Share preview modal
  const [sharing, setSharing] = useState(false);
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

  const shownItems = view === 'checked' ? boughtItems : pendingItems;
  const groups = allDepartments
    .map((department) => ({ department, items: shownItems.filter((item) => (item.department || 'other') === department) }))
    .filter((g) => g.items.length > 0);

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
    setRestocking(true);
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
      setRestocking(false);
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
    setSharing(true);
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

  const pending = syncState === 'pending' || pendingCount > 0;
  const smallBtn = 'min-h-11 px-3 rounded-full text-sm font-semibold text-vino hover:bg-secondary transition-colors cursor-pointer';
  const reviewText = (item: ConsolidatedShoppingItem) =>
    item.reviewReason === 'incompatible_unit' ? t('Revisa la unidad', 'Check the unit')
      : item.reviewReason === 'expired_stock' ? t('Lo de casa venció', 'What you have expired')
        : t('Revisa la cantidad', 'Check the quantity');

  return (
    <section aria-labelledby="grocery-title" className={`${card} flex flex-col gap-5`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex-1 min-w-60">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 id="grocery-title" className="text-xl sm:text-[22px] font-semibold tracking-tight text-foreground">{t('Lista de compras', 'Shopping list')}</h2>
            <span role="status" className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${syncState === 'error' ? 'bg-rosa-soft text-vino' : pending ? 'bg-durazno-soft text-durazno-ink' : 'bg-verde-soft text-verde-ink'}`}>
              <Icon name={syncState === 'error' ? 'error' : pending ? 'cloud_upload' : 'cloud_done'} size={14} />
              {syncState === 'error' ? t('Sin sincronizar', 'Not synced') : pending ? t(`Pendiente (${pendingCount || 1})`, `Pending (${pendingCount || 1})`) : t('Guardada', 'Saved')}
            </span>
            {syncState === 'error' && onRetrySync && (
              <button type="button" onClick={() => void onRetrySync()} className="min-h-10 px-1 text-sm font-semibold text-vino hover:underline underline-offset-4 cursor-pointer">{t('Reintentar', 'Retry')}</button>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground text-pretty">{t('Reúne tu plan, tus recetas, tus mínimos y lo que añadas.', 'It brings together your plan, recipes, minimums and what you add.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onOpenReceiptImport && <button type="button" onClick={onOpenReceiptImport} className={softBtn}><Icon name="receipt_long" size={18} />{t('Recibo', 'Receipt')}</button>}
          {items.length > 0 && <button type="button" onClick={openShareModal} className={softBtn}><Icon name="share" size={18} />{t('Compartir', 'Share')}</button>}
          <button type="button" onClick={() => setShowAddForm((v) => !v)} aria-expanded={showAddForm} className={items.length > 0 ? softBtn : primaryBtn}><Icon name="add" size={18} />{t('Añadir', 'Add item')}</button>
        </div>
      </div>

      {notice && <p role="status" className="rounded-2xl bg-rosa-soft px-4 py-3 text-sm font-medium text-foreground">{notice}</p>}

      {/* Manual add form (works even without a plan) */}
      {showAddForm && (
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-3 rounded-[26px] bg-secondary p-4">
          <div className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_6rem_6rem_11rem] gap-2">
            <input type="text" required autoFocus value={manualLabel} onChange={(e) => setManualLabel(e.target.value)} placeholder={t('Tomates, papel, yogur…', 'Tomatoes, paper, yogurt…')} aria-label={t('Producto', 'Item name')} className={`${field} !bg-card col-span-2 sm:col-span-1`} />
            <input type="number" min="0.1" step="any" inputMode="decimal" value={manualQty} onChange={(e) => setManualQty(e.target.value)} placeholder={t('Cantidad', 'Qty')} aria-label={t('Cantidad', 'Quantity')} className={`${field} !bg-card tabular-nums`} />
            <select value={manualUnit} onChange={(e) => setManualUnit(e.target.value)} aria-label={t('Unidad', 'Unit')} className={`${field} !bg-card`}>
              {['u', 'g', 'kg', 'ml', 'l'].map((u) => <option key={u} value={u}>{u}</option>)}
              <option value="taza">{t('taza', 'cup')}</option>
            </select>
            <select value={manualDept} onChange={(e) => setManualDept(e.target.value)} aria-label={t('Pasillo', 'Aisle')} className={`${field} !bg-card col-span-2 sm:col-span-1`}>
              {groceryDepartments.map((d) => <option key={d} value={d}>{departmentLabels[d]}</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2.5 min-h-11 text-sm text-foreground cursor-pointer">
              <input type="checkbox" checked={manualPrivate} onChange={(e) => setManualPrivate(e.target.checked)} className="accent-primary size-5" />
              {t('Privado: no se incluye al compartir', 'Private: left out when sharing')}
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowAddForm(false)} className={`${softBtn} !bg-card`}>{t('Cancelar', 'Cancel')}</button>
              <button type="submit" disabled={adding || !manualLabel.trim()} className={primaryBtn}>{t('Añadir a la lista', 'Add to list')}</button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t('Cargando lista…', 'Loading list…')}</p>
      ) : items.length === 0 && inPantry.length === 0 ? (
        <div className="flex flex-col items-center gap-4 pt-3 pb-2 text-center">
          <div aria-hidden className="flex">
            {['Tomate', 'Huevos', 'Aguacate', 'Avena'].map((f) => <RoundPhoto key={f} src={foodImageFor(f)} className="size-[76px] sm:size-[92px] border-[5px] border-card -ml-5 first:ml-0" />)}
          </div>
          <h3 className="text-xl font-semibold tracking-tight text-foreground">{t('Tu lista está vacía', 'Your list is empty')}</h3>
          <p className="max-w-[48ch] text-sm text-muted-foreground text-pretty">
            {t('Llénala con lo que falta para tu plan semanal o añade productos a mano, aunque no tengas menú.', 'Fill it with what your weekly plan needs, or add items by hand even without a menu.')}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href={`/planner?week=${weekStart}`} className={softBtn}><Icon name="calendar_month" size={18} />{t('Planificar la semana', 'Plan the week')}</Link>
            {onChooseRecipes && <button type="button" onClick={onChooseRecipes} className={softBtn}><Icon name="menu_book" size={18} />{t('Elegir recetas', 'Choose recipes')}</button>}
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-8">
          <div className="flex flex-col items-center gap-3 text-center">
            <ProgressRing value={boughtItems.length} goal={items.length} stroke="stroke-verde" width={7} className="size-44 lg:size-[190px]">
              <b className="text-[46px] font-semibold leading-none tracking-[-0.045em] text-foreground tabular-nums">{boughtItems.length}</b>
              <span className="mt-1.5 text-sm text-muted-foreground">{t(`de ${items.length} en el carrito`, `of ${items.length} in the cart`)}</span>
            </ProgressRing>
            {boughtItems.length > 0
              ? <button type="button" onClick={openRestockModal} className={`${primaryBtn} !whitespace-normal w-full max-w-xs min-h-12`}>{t('Guardar lo comprado en mi cocina', 'Save what I bought to my kitchen')}</button>
              : <p className="text-sm text-muted-foreground text-balance">{t('Marca lo que vayas echando al carrito.', 'Check things off as they go in the cart.')}</p>}
          </div>

          <div className="min-w-0 flex flex-col gap-4">
            <SegmentedControl<ListView> label={t('Qué ver de la lista', 'What to show')} value={view} onChange={setView} className="self-start max-sm:w-full"
              options={[
                { id: 'buy', label: t(`Por comprar ${pendingItems.length}`, `To buy ${pendingItems.length}`) },
                { id: 'checked', label: t(`Marcados ${boughtItems.length}`, `Checked ${boughtItems.length}`) },
                { id: 'kitchen', label: t(`En casa ${inPantry.length}`, `At home ${inPantry.length}`) },
              ]} />

            {view === 'kitchen' ? (
              inPantry.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('Nada de tu plan está ya en tu cocina.', 'Nothing in your plan is already in your kitchen.')}</p>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground text-pretty">{t('Tu plan lo necesita, pero ya lo tienes en casa.', 'Your plan needs these, and you already have them at home.')}</p>
                  <ul className="grid gap-x-8 xl:grid-cols-2">
                    {inPantry.map((item) => (
                      <li key={item.key} className="flex items-center gap-3 min-h-16 py-1.5">
                        <RoundPhoto src={foodImageFor(item.label)} className="size-[52px]" />
                        <span className="min-w-0 flex-1 text-[15px] font-semibold leading-tight text-foreground">{item.label}</span>
                        <span className="text-sm text-muted-foreground tabular-nums">{formatGroceryQuantity(item, isEs)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )
            ) : groups.length === 0 ? (
              <p className="text-sm text-muted-foreground text-pretty">
                {view === 'checked'
                  ? t('Aún no has marcado nada.', 'You have not checked anything yet.')
                  : items.length === 0
                    ? t('Ya tienes en casa todo lo que pide tu plan.', 'You already have everything your plan needs.')
                    : t('Todo marcado. Guarda lo comprado en tu cocina para actualizar lo que tienes.', 'Everything is checked. Save what you bought to your kitchen to update your stock.')}
              </p>
            ) : (
              <div className="grid items-start gap-x-8 gap-y-6 xl:grid-cols-2">
                {groups.map(({ department, items: groupItems }) => {
                  const style = DEPT_STYLE[department] ?? DEPT_STYLE.other;
                  return (
                    <section key={department} aria-labelledby={`dept-${department}`} className="min-w-0">
                      <h3 id={`dept-${department}`} className={`mb-1.5 flex items-center gap-2 font-semibold ${style.tone}`}>
                        <Icon name={style.icon} size={20} />
                        {departmentLabels[department] ?? department}
                      </h3>
                      <ul>
                        {groupItems.map((item) => {
                          const isChecked = checked.has(item.key);
                          const manualMatch = item.manualIds.length > 0 ? manualItems.find((m) => item.manualIds.includes(m.id)) : null;
                          const note = [...item.sources.map((src) => SOURCE_LABELS[src][isEs ? 'es' : 'en']), item.isPrivate && t('Privado', 'Private')].filter(Boolean).join('. ');
                          return (
                            <li key={item.key} className="flex items-center">
                              <button type="button" role="checkbox" aria-checked={isChecked} onClick={() => onToggleCheck(item.key)}
                                className="flex-1 min-w-0 flex items-center gap-3 min-h-16 rounded-full py-1.5 pl-1 pr-2 text-left hover:bg-secondary transition-colors cursor-pointer">
                                <RoundPhoto src={foodImageFor(item.label)} icon={style.icon} className={`size-[52px] ${isChecked ? 'opacity-55' : ''}`} />
                                <span className="min-w-0 flex-1">
                                  <span className={`block text-[15px] font-semibold leading-tight break-words ${isChecked ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{item.label}</span>
                                  <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">
                                    {note}
                                    {item.needsReview && <span className="font-semibold text-durazno-ink">{note && '. '}{reviewText(item)}</span>}
                                  </span>
                                </span>
                                <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">{formatGroceryQuantity(item, isEs)}</span>
                                <span aria-hidden className={`size-7 shrink-0 rounded-full grid place-items-center ${isChecked ? 'bg-verde text-background' : 'border-2 border-muted-foreground'}`}>
                                  {isChecked && <Icon name="check" size={16} weight="bold" />}
                                </span>
                              </button>
                              {manualMatch && (
                                <button type="button" onClick={() => void onDeleteManual(manualMatch)} aria-label={t(`Eliminar ${item.label}`, `Remove ${item.label}`)}
                                  className="size-11 shrink-0 grid place-items-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer">
                                  <Icon name="close" size={17} />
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
          </div>
        </div>
      )}

      {/* History & repeat purchase */}
      <div>
        <button type="button" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory} className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-foreground cursor-pointer">
          <Icon name="history" size={19} className="text-muted-foreground" />
          {t(`Historial de reposición (${movements.length})`, `Restock history (${movements.length})`)}
          <Icon name={showHistory ? 'expand_less' : 'expand_more'} size={18} className="text-muted-foreground" />
        </button>
        {showHistory && (movements.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('Aún no hay compras ni preparaciones confirmadas.', 'No confirmed purchases or cooked recipes yet.')}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {movements.slice(0, 8).map((mov) => (
              <li key={mov.operationId} className="flex flex-wrap items-center justify-between gap-x-3">
                <p className="flex-1 min-w-48 py-1.5 text-sm text-muted-foreground">
                  <span className="block font-semibold text-foreground">
                    {mov.title || (mov.kind === 'purchase_confirm' ? t('Compra confirmada', 'Purchase confirmed') : mov.kind === 'cook_recipe' ? t('Receta preparada', 'Recipe cooked') : t('Ajuste', 'Adjustment'))}
                  </span>
                  {mov.createdAt.slice(0, 10)}, {mov.entries.length} {mov.entries.length === 1 ? t('artículo', 'item') : t('artículos', 'items')}
                  {mov.syncStatus === 'pending' && `. ${t('Pendiente de sincronizar', 'Pending sync')}`}
                </p>
                <div className="flex">
                  {mov.kind === 'purchase_confirm' && <button type="button" onClick={() => void onRepeatMovement(mov)} className={smallBtn}>{t('Repetir', 'Repeat')}</button>}
                  {mov.kind !== 'undo' && <button type="button" onClick={() => void onUndoMovement(mov)} className={smallBtn}>{t('Deshacer', 'Undo')}</button>}
                </div>
              </li>
            ))}
          </ul>
        ))}
      </div>

      {restocking && (
        <Dialog
          title={t('Guardar lo comprado en mi cocina', 'Save what I bought to my kitchen')}
          description={t('Revisa cantidades y destino antes de actualizar tu cocina. Confirmar dos veces no duplica la compra.', 'Review quantities and location before updating your kitchen. Confirming twice will not duplicate the purchase.')}
          onClose={() => setRestocking(false)}
          footer={<button type="button" disabled={restockBusy || restockRows.every((r) => !r.selected)} onClick={() => void confirmRestock()} className={`${primaryBtn} w-full min-h-12`}>{restockBusy ? t('Guardando…', 'Saving…') : t('Confirmar reposición', 'Confirm restock')}</button>}
        >
          <ul className="flex flex-col gap-2">
            {restockRows.map((row, idx) => {
              const patch = (next: Partial<RestockDraftRow>) => setRestockRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...next } : r)));
              return (
                <li key={row.key} className="flex flex-wrap items-center gap-2 rounded-[26px] bg-secondary p-2.5 pr-3">
                  <label className="flex-1 min-w-40 min-h-11 flex items-center gap-3 text-sm font-semibold text-foreground cursor-pointer">
                    <RoundPhoto src={foodImageFor(row.name)} className="size-11" />
                    <span className="flex-1 min-w-0">{row.name}</span>
                    <input type="checkbox" checked={row.selected} onChange={(e) => patch({ selected: e.target.checked })} className="accent-primary size-5" />
                  </label>
                  <div className="flex items-center gap-2 max-sm:w-full">
                    <input type="number" min="0.1" step="any" inputMode="decimal" value={row.qty} onChange={(e) => patch({ qty: e.target.value })} aria-label={t(`Cantidad de ${row.name}`, `Quantity for ${row.name}`)} className={`${field} !bg-card !w-20 !px-3 tabular-nums`} />
                    <span className="text-sm text-muted-foreground">{row.unit === 'unit' ? 'u' : row.unit}</span>
                    <select value={row.location} onChange={(e) => patch({ location: e.target.value as PantryLocation })} aria-label={t(`Ubicación de ${row.name}`, `Location for ${row.name}`)} className={`${field} !bg-card !w-auto flex-1 !px-3`}>
                      {PANTRY_LOCATIONS.map((loc) => <option key={loc} value={loc}>{LOCATION_LABELS[loc][isEs ? 'es' : 'en']}</option>)}
                    </select>
                  </div>
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}

      {/* Share preview (excludes private items & health/cycle data) */}
      {sharing && (
        <Dialog
          title={t('Compartir la lista', 'Share the list')}
          description={t('Solo se incluyen los productos marcados y sus cantidades. Los productos privados, notas de salud, historial y datos del ciclo nunca se comparten.', 'Only selected items and quantities are included. Private items, health notes, history and cycle data are never shared.')}
          onClose={() => setSharing(false)}
          footer={
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!shareText} onClick={() => void handleCopyShare()} className={`${primaryBtn} flex-1`}><Icon name="content_copy" size={18} />{copied ? t('Copiada', 'Copied') : t('Copiar lista', 'Copy list')}</button>
              <a href={shareText ? 'https://wa.me/?text=' + encodeURIComponent(shareText) : undefined} target="_blank" rel="noopener noreferrer" aria-disabled={!shareText} className={`${softBtn} flex-1 ${!shareText ? 'opacity-50 pointer-events-none' : ''}`}><Icon name="send" size={18} />WhatsApp</a>
            </div>
          }
        >
          <ul className="flex flex-wrap gap-1.5">
            {items.filter((i) => !i.isPrivate).map((item) => (
              <li key={item.key}>
                <button type="button" aria-pressed={shareKeys.has(item.key)} className={softPill(shareKeys.has(item.key))}
                  onClick={() => setShareKeys((prev) => {
                    const next = new Set(prev);
                    if (next.has(item.key)) next.delete(item.key);
                    else next.add(item.key);
                    return next;
                  })}>
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground bg-secondary rounded-[20px] p-4">
            {shareText || t('Selecciona al menos un producto para compartir.', 'Select at least one item to share.')}
          </pre>
          {copyFailed && <p role="status" className="text-sm text-vino">{t('No se pudo copiar la lista.', 'Could not copy the list.')}</p>}
        </Dialog>
      )}
    </section>
  );
};
