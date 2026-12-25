'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { RoundPhoto } from '@/components/ui/RoundPhoto';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, field, linkBtn, primaryBtn, roundBtn, softBtn, softPill } from '@/components/ui/classes';
import { useToast } from '@/features/skincare/ui';
import { foodImageFor } from '@/lib/planner/foodImage';
import {
  PANTRY_CATEGORIES,
  PANTRY_LOCATIONS,
  PANTRY_STOCK_STATUSES,
  PANTRY_UNITS,
  catalogFoodImage,
  findFoodCatalogMatch,
  formatPantryQuantity,
  inferPantryCategory,
  isExpiredDate,
  isExpiringInWindow,
  pantryNameKey,
  parseBulkPantryInput,
  parseQuantityText,
  splitPantryDuplicates,
  suggestLocationForCategory,
  type PantryCategory,
  type PantryLocation,
  type PantryStockStatus,
} from '@/lib/planner/pantry';
import {
  addPantryItem,
  addPantryItemsBulk,
  removePantryItem,
  updatePantryItem,
  type PantryItem,
  type PantryItemPatch,
} from '@/services/plannerService';
import { BarcodeScannerModal } from '@/features/health/components/BarcodeScannerModal';
import { KitchenImportModal } from '@/features/planner/KitchenImportModal';
import { COMMON_FOODS } from './kitchen/foods';
import { LOCATION_META, PickFoodsDialog } from './kitchen/PickFoodsDialog';
import { addManualShoppingItem } from '@/services/shoppingService';
import { weekStartOf } from '@/lib/planner/week';
import type { PantryLoadStatus } from '@/hooks/usePantryData';

export interface KitchenPanelProps {
  items: PantryItem[];
  status?: PantryLoadStatus;
  onRetry?: () => void;
  onItemsChange: (next: PantryItem[]) => void;
  today: string;
  isEs: boolean;
  isGuest?: boolean;
  onPromptSignup?: () => void;
  /** Opens the recipes: those using the given foods, or everything at home. */
  onSeeRecipes: (ingredients?: string[]) => void;
  onGenerate: () => void;
  /** Optional callback when the user taps "Añadir a compras" inside a quick card. */
  onAddToShopping?: (item: PantryItem) => void;
}

type Filter = 'all' | 'soon' | 'expired' | 'low' | 'out' | PantryCategory;

const CATEGORY_META: Record<PantryCategory, { es: string; en: string; icon: string; tone: string; bg: string }> = {
  produce: { es: 'Verduras y frutas', en: 'Produce', icon: 'eco', tone: 'text-verde-ink', bg: 'bg-verde-soft' },
  protein: { es: 'Proteínas', en: 'Protein', icon: 'restaurant', tone: 'text-vino', bg: 'bg-rosa-soft' },
  dairy: { es: 'Lácteos', en: 'Dairy', icon: 'water_drop', tone: 'text-lila-ink', bg: 'bg-lila-soft' },
  grains: { es: 'Granos', en: 'Grains', icon: 'grain', tone: 'text-durazno-ink', bg: 'bg-durazno-soft' },
  pantry: { es: 'Despensa', en: 'Pantry', icon: 'soup_kitchen', tone: 'text-agua-ink', bg: 'bg-agua-soft' },
  other: { es: 'Otros', en: 'Other', icon: 'kitchen', tone: 'text-muted-foreground', bg: 'bg-muted' },
};

const STATUS_LABEL: Record<PantryStockStatus, { es: string; en: string }> = {
  in_stock: { es: 'Tengo', en: 'In stock' },
  low: { es: 'Queda poco', en: 'Running low' },
  out: { es: 'Se acabó', en: 'Out' },
};

const SHELVES: { id: PantryLocation | 'unclassified'; tone: string; cls: string }[] = [
  { id: 'fridge', tone: 'text-agua-ink', cls: 'bg-agua-soft md:max-xl:row-span-2' },
  { id: 'freezer', tone: 'text-lila-ink', cls: 'bg-lila-soft' },
  { id: 'pantry', tone: 'text-durazno-ink', cls: 'bg-durazno-soft' },
  { id: 'unclassified', tone: 'text-muted-foreground', cls: 'bg-card' },
];

const imageOf = (item: { name: string; catalogFoodId?: string | null }) => catalogFoodImage(item.catalogFoodId) ?? foodImageFor(item.name);
const byName = (a: PantryItem, b: PantryItem) => a.name.localeCompare(b.name);
const daysUntil = (iso: string, today: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);

export const KitchenPanel: React.FC<KitchenPanelProps> = ({
  items,
  status = 'ready',
  onRetry,
  onItemsChange,
  today,
  isEs,
  isGuest = false,
  onPromptSignup,
  onSeeRecipes,
  onGenerate,
  onAddToShopping,
}) => {
  const t = useCallback((es: string, en: string) => (isEs ? es : en), [isEs]);

  const { notify, toast } = useToast(isEs ? 'es' : 'en');
  // One field searches the shelves and adds what is missing.
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  // Barcode scanner (identifies product without logging a meal)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);
  const [shoppingAddedKey, setShoppingAddedKey] = useState<string | null>(null);
  // Undo can run after other changes: it always starts from the latest list.
  const itemsRef = useRef(items);
  useEffect(() => { itemsRef.current = items; }, [items]);

  const enrichedItems = useMemo(
    () =>
      items.map((item) => {
        const category: PantryCategory = item.category ?? inferPantryCategory(item.name, item.catalogFoodId);
        const stockStatus: PantryStockStatus = item.stockStatus ?? 'in_stock';
        const expiringSoon = isExpiringInWindow(item.expiresAt, today);
        const expired = isExpiredDate(item.expiresAt, today);
        return { ...item, category, stockStatus, expiringSoon, expired };
      }),
    [items, today],
  );

  type Row = (typeof enrichedItems)[number];
  const matches = (item: Row, f: Filter) => {
    if (f === 'all') return true;
    if (f === 'soon') return item.expiringSoon && !item.expired && item.stockStatus !== 'out';
    if (f === 'expired') return item.expired && item.stockStatus !== 'out';
    if (f === 'low' || f === 'out') return item.stockStatus === f;
    return item.category === f;
  };
  const count = (f: Filter) => enrichedItems.filter((i) => matches(i, f)).length;
  // The last filtered food may be gone: fall back to showing everything.
  const active: Filter = count(filter) > 0 ? filter : 'all';
  const lastTerm = pantryNameKey(query.split(',').pop() ?? '');
  const filtered = enrichedItems.filter((i) => matches(i, active));
  const found = lastTerm.length > 1 ? filtered.filter((i) => pantryNameKey(i.name).includes(lastTerm)) : [];
  // Typing a new food does not empty the shelves: they only narrow when something matches.
  const visible = (found.length > 0 ? found : filtered).sort((a, b) => {
    if ((a.stockStatus === 'out') !== (b.stockStatus === 'out')) return a.stockStatus === 'out' ? 1 : -1;
    if (a.expiringSoon !== b.expiringSoon) return a.expiringSoon ? -1 : 1;
    return byName(a, b);
  });
  const useSoon = enrichedItems.filter((i) => matches(i, 'soon'));
  const atHome = enrichedItems.filter((i) => i.stockStatus !== 'out').length;
  const selectedItem = enrichedItems.find((i) => i.id === selectedId) ?? null;

  const applyLocalPatch = useCallback(
    (id: string, patch: PantryItemPatch) => {
      itemsRef.current = itemsRef.current.map((item) => (item.id === id ? { ...item, ...patch } : item));
      onItemsChange(itemsRef.current);
    },
    [onItemsChange],
  );

  const patchItemWithUndo = async (
    item: PantryItem,
    patch: PantryItemPatch,
    undoMessage?: string,
  ) => {
    const prev: PantryItemPatch = {
      expiresAt: item.expiresAt ?? null,
      quantity: item.quantity ?? null,
      location: item.location ?? null,
      stockStatus: item.stockStatus ?? 'in_stock',
      numericQty: item.numericQty ?? null,
      unit: item.unit ?? null,
      minQty: item.minQty ?? null,
    };
    applyLocalPatch(item.id, patch);
    try {
      await updatePantryItem(item.id, patch);
      if (undoMessage) {
        notify(undoMessage, async () => {
          applyLocalPatch(item.id, prev);
          await updatePantryItem(item.id, prev).catch(() => {
            applyLocalPatch(item.id, patch);
            notify(t('No se pudo guardar el cambio.', 'Could not save the change.'));
          });
        });
      }
    } catch {
      applyLocalPatch(item.id, prev);
      notify(t('No se pudo guardar el cambio.', 'Could not save the change.'));
    }
  };

  const handleStatusChange = (item: PantryItem, nextStatus: PantryStockStatus) => {
    const current = item.stockStatus ?? 'in_stock';
    if (current === nextStatus) return;
    const label = STATUS_LABEL[nextStatus][isEs ? 'es' : 'en'];
    void patchItemWithUndo(
      item,
      { stockStatus: nextStatus },
      t(`${item.name}: ${label}`, `${item.name}: ${label}`),
    );
  };

  const handleStepQty = (item: PantryItem, delta: number) => {
    const current = item.numericQty ?? 0;
    const step = item.unit === 'g' || item.unit === 'ml' ? 50 : item.unit === 'kg' || item.unit === 'l' ? 0.5 : 1;
    const nextQty = Math.max(0, Math.round((current + delta * step) * 1000) / 1000);
    const nextUnit = item.unit ?? 'u';
    const nextText = `${nextQty} ${nextUnit}`;
    const patch: PantryItemPatch = {
      numericQty: nextQty,
      unit: nextUnit,
      quantity: nextText,
      ...(nextQty === 0 ? { stockStatus: 'out' } : item.stockStatus === 'out' ? { stockStatus: 'in_stock' } : {}),
    };
    void patchItemWithUndo(item, patch);
  };

  const mergeItems = (added: PantryItem[]) => {
    const byId = new Map(itemsRef.current.map((x) => [x.id, x]));
    for (const a of added) byId.set(a.id, a);
    itemsRef.current = [...byId.values()].sort(byName);
    onItemsChange(itemsRef.current);
  };

  const handleRemove = async (item: PantryItem) => {
    const snapshot = itemsRef.current;
    itemsRef.current = snapshot.filter((x) => x.id !== item.id);
    onItemsChange(itemsRef.current);
    if (selectedId === item.id) setSelectedId(null);
    try {
      await removePantryItem(item.id);
      notify(t(`${item.name} eliminado.`, `${item.name} removed.`), async () => {
        try {
          mergeItems([await addPantryItem(item.name, {
            expiresAt: item.expiresAt ?? null,
            quantity: item.quantity ?? null,
            location: item.location ?? null,
            stockStatus: item.stockStatus ?? 'in_stock',
            numericQty: item.numericQty ?? null,
            unit: item.unit ?? null,
            minQty: item.minQty ?? null,
            catalogFoodId: item.catalogFoodId ?? null,
            category: item.category ?? null,
          })]);
        } catch {
          notify(t('No se pudo recuperar el alimento.', 'Could not restore the item.'));
        }
      });
    } catch {
      mergeItems([item]);
      notify(t('No se pudo eliminar el alimento.', 'Could not remove item.'));
    }
  };

  /** Adds foods by name. What is already in the kitchen is kept as it is. */
  const addNames = async (names: string[], location: PantryLocation | null = null) => {
    const { fresh, duplicates } = splitPantryDuplicates(names, itemsRef.current);
    const already = duplicates.length > 0 ? t(`Ya tenías: ${duplicates.join(', ')}.`, `Already there: ${duplicates.join(', ')}.`) : '';
    if (fresh.length === 0) {
      if (already) notify(already);
      return true;
    }
    setBusy(true);
    try {
      const added = await addPantryItemsBulk(fresh.map((name) => {
        const match = findFoodCatalogMatch(name);
        const category = inferPantryCategory(name, match?.id);
        return { name, location: location ?? suggestLocationForCategory(category), stockStatus: 'in_stock' as const, catalogFoodId: match?.id ?? null, category };
      }));
      mergeItems(added);
      const text = added.length === 1
        ? t(`Se añadió ${added[0].name}.`, `Added ${added[0].name}.`)
        : t(`Se añadieron ${added.length} alimentos.`, `Added ${added.length} items.`);
      notify(already ? `${text} ${already}` : text);
      return true;
    } catch {
      notify(t('No se pudieron guardar los alimentos.', 'Could not save items.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const names = parseBulkPantryInput(query);
    if (names.length === 0 || busy) return;
    if (await addNames(names)) {
      setQuery('');
      setBarcodeNotice(null);
    }
  };

  const handleBarcodeDetected = async (code: string) => {
    setBarcodeNotice(t('Buscando el producto…', 'Looking up the product…'));
    try {
      const res = await fetch(`/api/food/barcode?code=${encodeURIComponent(code)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.found || !data?.product?.name) {
        setBarcodeNotice(
          t(
            'No encontramos ese código. Puedes escribir el nombre manualmente arriba.',
            'We could not find that barcode. You can type the name manually above.',
          ),
        );
        return;
      }
      const productName = String(data.product.name).trim().slice(0, 60);
      setQuery((prev) => (prev.trim() ? `${prev.trim()}, ${productName}` : productName));
      setBarcodeNotice(
        t(
          `Identificado: ${productName}. Revisa el nombre y pulsa Añadir. No registra una comida.`,
          `Identified: ${productName}. Review the name and tap Add. It does not log a meal.`,
        ),
      );
    } catch {
      setBarcodeNotice(
        t(
          'No pudimos consultar el código ahora. Escríbelo manualmente.',
          'Could not look up the barcode right now. Enter it manually.',
        ),
      );
    }
  };

  const handleAddToShopping = async (item: PantryItem) => {
    setShoppingAddedKey(item.id);
    if (onAddToShopping) {
      onAddToShopping(item);
      setTimeout(() => setShoppingAddedKey((k) => (k === item.id ? null : k)), 2500);
      return;
    }
    try {
      const result = await addManualShoppingItem({ weekStart: weekStartOf(), label: item.name, source: 'restock', unit: item.unit, extraPurchase: true });
      notify(result.syncState === 'error' ? t('No se pudo sincronizar. Revisa Compras.', 'Could not sync. Check Shopping.') : result.syncState === 'pending' ? t('Añadido a Compras, pendiente de sincronización.', 'Added to Shopping, pending sync.') : t('Añadido a Compras.', 'Added to Shopping.'));
    } catch {
      notify(t('No se pudo añadir a Compras.', 'Could not add to Shopping.'));
    }
    setTimeout(() => setShoppingAddedKey((k) => (k === item.id ? null : k)), 2500);
  };

  if (isGuest) {
    return (
      <section className={`${card} flex flex-col items-center text-center gap-3`}>
        <span className="size-14 rounded-full bg-rosa-soft text-vino grid place-items-center"><Icon name="kitchen" size={26} /></span>
        <h2 className="text-xl font-semibold text-foreground">{t('Mi cocina', 'My kitchen')}</h2>
        <p className="text-sm text-muted-foreground max-w-md text-pretty">
          {t(
            'Crea una cuenta para guardar lo que tienes en tu refri, congelador y despensa y ver recetas al instante.',
            'Create an account to save what is in your fridge, freezer, and pantry and find matching recipes.',
          )}
        </p>
        {onPromptSignup && <button type="button" onClick={onPromptSignup} className={primaryBtn}>{t('Crear cuenta gratis', 'Create free account')}</button>}
      </section>
    );
  }

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: t('Todo', 'All') },
    { id: 'soon', label: t('Usar pronto', 'Use soon') },
    { id: 'expired', label: t('Por revisar', 'To review') },
    { id: 'low', label: t('Queda poco', 'Running low') },
    { id: 'out', label: t('Se acabó', 'Out') },
    ...PANTRY_CATEGORIES.map((id) => ({ id, label: CATEGORY_META[id][isEs ? 'es' : 'en'] })),
  ];
  const statusNote = (item: Row): { text: string; cls: string } | null => {
    if (item.stockStatus === 'out') return { text: STATUS_LABEL.out[isEs ? 'es' : 'en'], cls: 'text-muted-foreground' };
    if (item.expired) return { text: t('Venció, revísalo', 'Expired, check it'), cls: 'font-semibold text-vino' };
    if (item.expiringSoon && item.expiresAt) {
      const n = daysUntil(item.expiresAt, today);
      return { text: n <= 0 ? t('Vence hoy', 'Expires today') : n === 1 ? t('Vence mañana', 'Expires tomorrow') : t(`Vence en ${n} días`, `Expires in ${n} days`), cls: 'font-semibold text-durazno-ink' };
    }
    if (item.stockStatus === 'low') return { text: STATUS_LABEL.low[isEs ? 'es' : 'en'], cls: 'font-semibold text-durazno-ink' };
    const qty = formatPantryQuantity(item, isEs);
    return qty ? { text: qty, cls: 'text-muted-foreground' } : null;
  };
  const listNames = new Intl.ListFormat(isEs ? 'es' : 'en', { type: 'conjunction' }).format(useSoon.map((i) => i.name.toLowerCase()));
  const foodCell = 'w-full flex flex-col items-center gap-1.5 rounded-[20px] px-1 py-2 text-center text-sm font-medium leading-tight text-foreground hover:bg-card/60 transition-colors cursor-pointer disabled:opacity-60';
  const label = 'flex flex-col gap-1.5 text-sm font-semibold text-foreground min-w-0';

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="kitchen-title" className={`${card} flex flex-col gap-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-60">
            <h2 id="kitchen-title" className="text-xl sm:text-[22px] font-semibold tracking-tight text-foreground text-balance">
              {items.length > 0
                ? atHome === 1 ? t('Tienes 1 alimento en casa', 'You have 1 food at home') : t(`Tienes ${atHome} alimentos en casa`, `You have ${atHome} foods at home`)
                : t('¿Qué tienes en casa?', 'What do you have at home?')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground text-pretty">
              {items.length > 0
                ? t('Lo agotado o vencido no entra en las sugerencias.', 'What is out of stock or expired is left out of suggestions.')
                : t('Con eso verás recetas posibles y lo descontaremos de tus compras.', 'You will see matching recipes and we will skip it on your shopping list.')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setImportOpen(true)} aria-label={t('Importar recibo o foto del refri', 'Import receipt or fridge photo')} className={softBtn}>
              <Icon name="receipt_long" size={18} />{t('Importar', 'Import')}
            </button>
            <button type="button" onClick={() => { setBarcodeNotice(null); setScannerOpen(true); }} aria-label={t('Escanear código de barras', 'Scan barcode')} className={softBtn}>
              <Icon name="qr_code_scanner" size={18} />{t('Código', 'Barcode')}
            </button>
          </div>
        </div>

        <form onSubmit={handleQuickAdd} className="flex flex-wrap gap-2">
          <input type="text" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} className={`${field} flex-[1_1_16rem]`}
            placeholder={t('Busca o añade: lechuga, tomates, huevos', 'Search or add: lettuce, tomatoes, eggs')}
            aria-label={t('Buscar o añadir alimentos, separados por coma', 'Search or add foods, separated by commas')} />
          <button type="submit" disabled={busy || !query.trim()} className={`${primaryBtn} min-h-12 max-sm:flex-1`}>{t('Añadir', 'Add')}</button>
          <button type="button" onClick={() => setPicking(true)} className={`${softBtn} min-h-12 max-sm:flex-1`}>{t('Elegir varios', 'Pick several')}</button>
        </form>

        {barcodeNotice && (
          <p role="status" className="flex items-center justify-between gap-2 rounded-2xl bg-rosa-soft pl-4 pr-1 py-1 text-sm text-foreground">
            <span className="py-1.5 text-pretty">{barcodeNotice}</span>
            <button type="button" aria-label={t('Cerrar aviso', 'Dismiss notice')} onClick={() => setBarcodeNotice(null)} className="size-11 shrink-0 grid place-items-center rounded-full hover:bg-card/60 cursor-pointer"><Icon name="close" size={16} /></button>
          </p>
        )}

        {items.length > 0 && (
          <div role="group" aria-label={t('Filtrar mi cocina', 'Filter my kitchen')} className="-mx-5 sm:mx-0 px-5 sm:px-0 flex sm:flex-wrap gap-1.5 overflow-x-auto scrollbar-hide">
            {filters.filter((f) => f.id === 'all' || count(f.id) > 0).map((f) => (
              <button key={f.id} type="button" aria-pressed={active === f.id} onClick={() => setFilter(f.id)} className={`${softPill(active === f.id)} shrink-0 whitespace-nowrap tabular-nums`}>
                {f.label}{['soon', 'expired', 'low', 'out'].includes(f.id) && ` ${count(f.id)}`}
              </button>
            ))}
          </div>
        )}
      </section>

      {status === 'loading' && items.length === 0 ? (
        <div role="status" aria-label={t('Cargando tu cocina', 'Loading your kitchen')} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((n) => <div key={n} className="h-56 rounded-card bg-card animate-pulse" />)}
        </div>
      ) : status === 'error' ? (
        <div role="alert" className={`${card} flex flex-col items-center text-center gap-3`}>
          <Icon name="cloud_off" size={28} className="text-muted-foreground" />
          <p className="font-medium text-foreground">{t('No pudimos cargar tu cocina.', 'We could not load your kitchen.')}</p>
          {onRetry && <button type="button" onClick={onRetry} className={primaryBtn}>{t('Reintentar', 'Retry')}</button>}
        </div>
      ) : (
        <>
          {useSoon.length > 0 && active === 'all' && (
            <section aria-labelledby="use-soon-title" className="flex flex-wrap items-center gap-3.5 rounded-card bg-durazno-soft px-4 py-4 sm:px-5">
              <div className="flex">
                {useSoon.slice(0, 3).map((i) => <RoundPhoto key={i.id} src={imageOf(i)} icon={CATEGORY_META[i.category].icon} className="size-14 border-[3px] border-durazno-soft -ml-3 first:ml-0" />)}
              </div>
              <div className="flex-1 min-w-52">
                <h2 id="use-soon-title" className="text-lg font-semibold leading-snug tracking-tight text-foreground text-balance">{t(`Usa pronto ${listNames}`, `Use ${listNames} soon`)}</h2>
                <p className="text-sm text-muted-foreground">{t('Vencen en los próximos días.', 'Expiring in the next few days.')}</p>
              </div>
              <button type="button" onClick={() => onSeeRecipes(useSoon.map((i) => i.name))} className={primaryBtn}>{t('Ver recetas con esto', 'See recipes with these')}</button>
            </section>
          )}

          <div className="grid gap-4 items-stretch md:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr]">
            {SHELVES.map(({ id, tone, cls }) => {
              const all = enrichedItems.filter((i) => (i.location ?? 'unclassified') === id);
              const rows = visible.filter((i) => (i.location ?? 'unclassified') === id);
              const narrowed = active !== 'all' || found.length > 0;
              if (rows.length === 0 && (id === 'unclassified' || narrowed || all.length > 0)) return null;
              const suggested = COMMON_FOODS
                .filter((f) => f.location === id && !items.some((x) => pantryNameKey(x.name) === pantryNameKey(f[isEs ? 'es' : 'en'])))
                .slice(0, id === 'fridge' ? 6 : 3);
              return (
                <section key={id} aria-labelledby={`shelf-${id}`} className={`rounded-card p-4 min-w-0 ${cls}`}>
                  <h3 id={`shelf-${id}`} className={`flex items-center gap-2 px-1.5 pb-3 text-lg font-semibold ${tone}`}>
                    <Icon name={LOCATION_META[id].icon} size={21} />
                    {LOCATION_META[id][isEs ? 'es' : 'en']}
                    {all.length > 0 && <span className="ml-auto text-[15px] tabular-nums">{all.length}</span>}
                  </h3>
                  {rows.length > 0 ? (
                    <ul className="grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-x-0.5 gap-y-1.5">
                      {rows.map((item) => {
                        const note = statusNote(item);
                        return (
                          <li key={item.id}>
                            <button type="button" onClick={() => setSelectedId(item.id)} className={foodCell}>
                              <RoundPhoto src={imageOf(item)} icon={CATEGORY_META[item.category].icon} iconSize={26} className={`size-[66px] ${item.stockStatus === 'out' ? 'grayscale opacity-50' : ''}`} />
                              <span className="max-w-full break-words">
                                {item.name}
                                {note && <span className={`mt-0.5 block text-[13px] font-normal ${note.cls}`}>{note.text}</span>}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <>
                      <p className="px-1.5 pb-2 text-sm text-muted-foreground">{t('Vacío. Toca lo que tengas:', 'Empty. Tap what you have:')}</p>
                      <ul className="grid grid-cols-3 sm:grid-cols-[repeat(auto-fill,minmax(92px,1fr))] gap-x-0.5 gap-y-1.5">
                        {suggested.map((f) => {
                          const name = f[isEs ? 'es' : 'en'];
                          return (
                            <li key={name}>
                              <button type="button" disabled={busy} onClick={() => void addNames([name], f.location)} aria-label={t(`Añadir ${name}`, `Add ${name}`)} className={foodCell}>
                                <span className="relative">
                                  <RoundPhoto src={foodImageFor(name)} className="size-[66px] opacity-75" />
                                  <span className="absolute -right-1 -bottom-1 size-6 rounded-full grid place-items-center bg-foreground text-background"><Icon name="add" size={14} /></span>
                                </span>
                                {name}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </section>
              );
            })}
          </div>

          {items.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button type="button" onClick={() => onSeeRecipes()} className={`${softBtn} !bg-card hover:!bg-segmented`}><Icon name="menu_book" size={18} />{t('Ver recetas con mi cocina', 'See recipes with my kitchen')}</button>
              <button type="button" onClick={onGenerate} className={`${softBtn} !bg-card hover:!bg-segmented`}><Icon name="auto_awesome" size={18} />{t('Generar con IA', 'Generate with AI')}</button>
            </div>
          )}
        </>
      )}

      {selectedItem && (
        <Dialog
          onClose={() => setSelectedId(null)}
          title={selectedItem.name}
          description={[CATEGORY_META[selectedItem.category][isEs ? 'es' : 'en'], statusNote(selectedItem)?.text].filter(Boolean).join('. ')}
          footer={
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void handleAddToShopping(selectedItem)} className={`${primaryBtn} flex-1`}>
                <Icon name={shoppingAddedKey === selectedItem.id ? 'check' : 'shopping_cart'} size={18} />
                {shoppingAddedKey === selectedItem.id ? t('Listo', 'Added') : t('Añadir a compras', 'Add to list')}
              </button>
              <button type="button" onClick={() => onSeeRecipes([selectedItem.name])} className={`${softBtn} flex-1`}><Icon name="menu_book" size={18} />{t('Ver recetas', 'See recipes')}</button>
            </div>
          }
        >
          <div className="flex items-center gap-4">
            <RoundPhoto src={imageOf(selectedItem)} icon={CATEGORY_META[selectedItem.category].icon} className="size-20 max-sm:hidden" iconSize={30} />
            <div className={`${label} flex-1`}>
              {t('Estado', 'Status')}
              <SegmentedControl label={t('Estado', 'Status')} value={selectedItem.stockStatus} onChange={(v) => handleStatusChange(selectedItem, v)}
                options={PANTRY_STOCK_STATUSES.map((id) => ({ id, label: STATUS_LABEL[id][isEs ? 'es' : 'en'] }))} />
            </div>
          </div>
          <div className={label}>
            {t('Dónde está', 'Where it is')}
            <SegmentedControl label={t('Dónde está', 'Where it is')} value={selectedItem.location ?? 'unclassified'}
              onChange={(v) => void patchItemWithUndo(selectedItem, { location: v === 'unclassified' ? null : v })}
              options={[...PANTRY_LOCATIONS, 'unclassified' as const].map((id) => ({ id, label: LOCATION_META[id][isEs ? 'es' : 'en'] }))} />
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3 items-end">
            <div className={label}>
              <label htmlFor="kitchen-qty">{t('Cantidad (opcional)', 'Quantity (optional)')}</label>
              <div className="flex items-center gap-1.5">
                <button type="button" aria-label={t('Menos cantidad', 'Decrease quantity')} onClick={() => handleStepQty(selectedItem, -1)} className={roundBtn}><Icon name="remove" size={18} /></button>
                <input
                  id="kitchen-qty"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={selectedItem.numericQty ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      void patchItemWithUndo(selectedItem, { numericQty: null, quantity: null });
                      return;
                    }
                    const num = Number(raw);
                    if (!Number.isFinite(num) || num < 0) return;
                    const unit = selectedItem.unit ?? 'u';
                    void patchItemWithUndo(selectedItem, { numericQty: num, unit, quantity: `${num} ${unit}` });
                  }}
                  className={`${field} !px-2 text-center font-semibold tabular-nums`}
                />
                <button type="button" aria-label={t('Más cantidad', 'Increase quantity')} onClick={() => handleStepQty(selectedItem, 1)} className={roundBtn}><Icon name="add" size={18} /></button>
              </div>
            </div>
            <label className={label}>
              {t('Unidad', 'Unit')}
              <select
                value={selectedItem.unit ?? 'u'}
                onChange={(e) => {
                  const unit = e.target.value;
                  const qty = selectedItem.numericQty;
                  void patchItemWithUndo(selectedItem, { unit, ...(qty != null ? { quantity: `${qty} ${unit}` } : {}) });
                }}
                className={field}
              >
                {PANTRY_UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              {t('Caducidad', 'Expiry date')}
              <input type="date" value={selectedItem.expiresAt ?? ''} onChange={(e) => void patchItemWithUndo(selectedItem, { expiresAt: e.target.value || null })} className={field} />
            </label>
            <label className={label}>
              {t('Mínimo en casa', 'Minimum at home')}
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={selectedItem.minQty ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  const minQty = raw === '' ? null : Number(raw);
                  if (minQty != null && (!Number.isFinite(minQty) || minQty < 0)) return;
                  void patchItemWithUndo(selectedItem, { minQty });
                }}
                className={`${field} tabular-nums`}
              />
            </label>
          </div>
          <label className={label}>
            {t('Nota de cantidad', 'Quantity note')}
            <input
              type="text"
              defaultValue={selectedItem.quantity ?? ''}
              key={`q-${selectedItem.id}-${selectedItem.quantity ?? ''}`}
              placeholder={t('Por ejemplo, media bolsa', 'For example, half a bag')}
              onBlur={(e) => {
                const val = e.target.value.trim() || null;
                if (val === (selectedItem.quantity ?? null)) return;
                const parsed = parseQuantityText(val);
                void patchItemWithUndo(selectedItem, {
                  quantity: val,
                  ...(parsed.numericQty != null ? { numericQty: parsed.numericQty, unit: parsed.unit } : {}),
                });
              }}
              className={field}
            />
          </label>
          <button type="button" onClick={() => void handleRemove(selectedItem)} className={`${linkBtn} self-start gap-2`}><Icon name="delete" size={18} />{t('Eliminar de mi cocina', 'Remove from kitchen')}</button>
        </Dialog>
      )}

      {picking && (
        <PickFoodsDialog isEs={isEs} existing={items.map((i) => i.name)} busy={busy} onClose={() => setPicking(false)}
          onAdd={(names, location) => void addNames(names, location).then((ok) => { if (ok) setPicking(false); })} />
      )}

      {/* Reusable BarcodeScannerModal */}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={(code) => void handleBarcodeDetected(code)}
        isEs={isEs}
      />

      {/* Optional receipt / fridge photo import (Block 13) */}
      <KitchenImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        initialMode="kitchen"
        pantryItems={items}
        isEs={isEs}
        isGuest={isGuest}
        onPromptSignup={onPromptSignup}
        onOpenManual={() => setPicking(true)}
        onConfirmed={({ addedCount, privateRestockCount, replayed }) => {
          if (replayed) {
            notify(t('Esta operación ya estaba registrada.', 'This operation was already recorded.'));
          } else {
            const parts: string[] = [];
            if (addedCount > 0) parts.push(t(`${addedCount} revisados en cocina`, `${addedCount} reviewed in kitchen`));
            if (privateRestockCount > 0) parts.push(t(`${privateRestockCount} enviados a Compras`, `${privateRestockCount} sent to Shopping`));
            if (parts.length) notify(`${parts.join(', ')}.`);
          }
          onRetry?.();
        }}
      />

      {toast}
    </div>
  );
};
