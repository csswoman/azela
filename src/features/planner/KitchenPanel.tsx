'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { FOOD_DATABASE, getFoodImageUrl, getFoodName } from '@/data/nutritionFoods';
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
  /** Compact variant used inside WeeklyPlanner sidebar. */
  compact?: boolean;
  /** Optional callback when the user taps "Añadir a compras" inside a quick card. */
  onAddToShopping?: (item: PantryItem) => void;
}

type LocationFilter = 'all' | PantryLocation | 'unclassified';
type SpecialFilter = 'none' | 'soon' | 'expired' | 'low' | 'out';

const CATEGORY_META: Record<PantryCategory, { es: string; en: string; icon: string; tone: string; bg: string }> = {
  produce: { es: 'Verduras y frutas', en: 'Produce', icon: 'eco', tone: 'text-verde-ink', bg: 'bg-verde-soft' },
  protein: { es: 'Proteínas', en: 'Protein', icon: 'restaurant', tone: 'text-vino', bg: 'bg-rosa-soft' },
  dairy: { es: 'Lácteos', en: 'Dairy', icon: 'water_drop', tone: 'text-lila-ink', bg: 'bg-lila-soft' },
  grains: { es: 'Granos', en: 'Grains', icon: 'grain', tone: 'text-durazno-ink', bg: 'bg-durazno-soft' },
  pantry: { es: 'Despensa', en: 'Pantry', icon: 'soup_kitchen', tone: 'text-agua-ink', bg: 'bg-agua-soft' },
  other: { es: 'Otros', en: 'Other', icon: 'kitchen', tone: 'text-muted-foreground', bg: 'bg-muted' },
};

const LOCATION_META: Record<PantryLocation | 'unclassified', { es: string; en: string; icon: string }> = {
  fridge: { es: 'Refri', en: 'Fridge', icon: 'kitchen' },
  freezer: { es: 'Congelador', en: 'Freezer', icon: 'ac_unit' },
  pantry: { es: 'Despensa', en: 'Pantry', icon: 'inventory_2' },
  unclassified: { es: 'Sin clasificar', en: 'Unclassified', icon: 'help_outline' },
};

const STATUS_META: Record<PantryStockStatus, { es: string; en: string; icon: string; cls: string }> = {
  in_stock: { es: 'Tengo', en: 'In stock', icon: 'check_circle', cls: 'bg-verde-soft text-verde-ink border-verde/30' },
  low: { es: 'Queda poco', en: 'Running low', icon: 'warning', cls: 'bg-durazno-soft text-durazno-ink border-durazno/40' },
  out: { es: 'Se acabó', en: 'Out', icon: 'cancel', cls: 'bg-muted text-muted-foreground border-border-separator' },
};

const QUICK_VISUAL_SUGGESTIONS: { es: string; en: string; location: PantryLocation }[] = [
  { es: 'Lechuga', en: 'Lettuce', location: 'fridge' },
  { es: 'Tomates', en: 'Tomatoes', location: 'fridge' },
  { es: 'Huevos', en: 'Eggs', location: 'fridge' },
  { es: 'Arroz', en: 'Rice', location: 'pantry' },
  { es: 'Avena', en: 'Oatmeal', location: 'pantry' },
  { es: 'Espinacas', en: 'Spinach', location: 'fridge' },
  { es: 'Aguacate', en: 'Avocado', location: 'fridge' },
  { es: 'Pechuga de pollo', en: 'Chicken breast', location: 'fridge' },
  { es: 'Yogur griego', en: 'Greek yogurt', location: 'fridge' },
  { es: 'Aceite de oliva', en: 'Olive oil', location: 'pantry' },
  { es: 'Lentejas', en: 'Lentils', location: 'pantry' },
  { es: 'Semillas de chía', en: 'Chia seeds', location: 'pantry' },
];

/** Lazy image for a pantry food with graceful category icon fallback. */
const KitchenThumb: React.FC<{
  name: string;
  catalogFoodId?: string | null;
  category: PantryCategory;
  size?: 'sm' | 'md' | 'lg';
}> = ({ name, catalogFoodId, category, size = 'md' }) => {
  const [broken, setBroken] = useState(false);
  const url = catalogFoodImage(catalogFoodId) ?? foodImageFor(name);
  const meta = CATEGORY_META[category] ?? CATEGORY_META.other;
  const sizeCls = size === 'sm' ? 'size-10 rounded-2xl' : size === 'lg' ? 'size-16 rounded-2xl' : 'size-12 rounded-2xl';
  const iconSize = size === 'sm' ? 18 : size === 'lg' ? 28 : 22;

  useEffect(() => { setBroken(false); }, [url]);

  if (url && !broken) {
    return (
      // eslint-disable-next-line @next/next/img-element
      <img
        src={url}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        className={`${sizeCls} object-cover shrink-0 bg-muted border border-border-separator/50`}
      />
    );
  }
  return (
    <span className={`${sizeCls} shrink-0 ${meta.bg} ${meta.tone} flex items-center justify-center border border-border-separator/40`}>
      <Icon name={meta.icon} size={iconSize} />
    </span>
  );
};

interface UndoAction {
  message: string;
  undo: () => Promise<void>;
}

export const KitchenPanel: React.FC<KitchenPanelProps> = ({
  items,
  status = 'ready',
  onRetry,
  onItemsChange,
  today,
  isEs,
  isGuest = false,
  onPromptSignup,
  compact = false,
  onAddToShopping,
}) => {
  const t = useCallback((es: string, en: string) => (isEs ? es : en), [isEs]);

  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState<LocationFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<PantryCategory | 'all'>('all');
  const [specialFilter, setSpecialFilter] = useState<SpecialFilter>('none');

  // Quick detail sheet
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailDialogRef = useRef<HTMLDialogElement>(null);
  const selectedItem = useMemo(() => items.find((i) => i.id === selectedId) ?? null, [items, selectedId]);

  // Multi-add dialog
  const [addOpen, setAddOpen] = useState(false);
  const addDialogRef = useRef<HTMLDialogElement>(null);
  const [bulkText, setBulkText] = useState('');
  const [selectedSuggestions, setSelectedSuggestions] = useState<string[]>([]);
  const [batchLocation, setBatchLocation] = useState<PantryLocation | ''>('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [addBusy, setAddBusy] = useState(false);

  // Barcode scanner (identifies product without logging a meal)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeNotice, setBarcodeNotice] = useState<string | null>(null);

  // Inline quick add (compact mode)
  const [quickInput, setQuickInput] = useState('');

  // Status / undo toast
  const [notice, setNotice] = useState<string | null>(null);
  const [undoAction, setUndoAction] = useState<UndoAction | null>(null);
  const [shoppingAddedKey, setShoppingAddedKey] = useState<string | null>(null);

  useEffect(() => {
    const dlg = detailDialogRef.current;
    if (!dlg) return;
    if (selectedItem && !dlg.open) dlg.showModal();
    if (!selectedItem && dlg.open) dlg.close();
  }, [selectedItem]);

  useEffect(() => {
    const dlg = addDialogRef.current;
    if (!dlg) return;
    if (addOpen && !dlg.open) dlg.showModal();
    if (!addOpen && dlg.open) dlg.close();
  }, [addOpen]);

  useEffect(() => {
    if (!undoAction) return;
    const id = setTimeout(() => setUndoAction(null), 6500);
    return () => clearTimeout(id);
  }, [undoAction]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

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

  const counts = useMemo(() => {
    let soon = 0;
    let expired = 0;
    let low = 0;
    let out = 0;
    let unclassified = 0;
    const byLoc: Record<PantryLocation, number> = { fridge: 0, freezer: 0, pantry: 0 };
    for (const item of enrichedItems) {
      if (item.expiringSoon && item.stockStatus !== 'out') soon++;
      if (item.expired && item.stockStatus !== 'out') expired++;
      if (item.stockStatus === 'low') low++;
      if (item.stockStatus === 'out') out++;
      if (item.location) byLoc[item.location]++;
      else unclassified++;
    }
    return { soon, expired, low, out, unclassified, byLoc };
  }, [enrichedItems]);

  const filteredItems = useMemo(() => {
    const q = pantryNameKey(search);
    return enrichedItems.filter((item) => {
      if (q && !pantryNameKey(item.name).includes(q)) return false;
      if (locationFilter === 'unclassified' && item.location != null) return false;
      if (locationFilter !== 'all' && locationFilter !== 'unclassified' && item.location !== locationFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (specialFilter === 'soon' && !(item.expiringSoon && item.stockStatus !== 'out')) return false;
      if (specialFilter === 'expired' && !(item.expired && item.stockStatus !== 'out')) return false;
      if (specialFilter === 'low' && item.stockStatus !== 'low') return false;
      if (specialFilter === 'out' && item.stockStatus !== 'out') return false;
      return true;
    }).sort((a, b) => {
      // Available & soon-to-expire first, out-of-stock last
      if ((a.stockStatus === 'out') !== (b.stockStatus === 'out')) return a.stockStatus === 'out' ? 1 : -1;
      if (a.expiringSoon !== b.expiringSoon) return a.expiringSoon ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [enrichedItems, search, locationFilter, categoryFilter, specialFilter]);

  const applyLocalPatch = useCallback(
    (id: string, patch: PantryItemPatch) => {
      onItemsChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    },
    [items, onItemsChange],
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
        setUndoAction({
          message: undoMessage,
          undo: async () => {
            applyLocalPatch(item.id, prev);
            await updatePantryItem(item.id, prev);
          },
        });
      }
    } catch {
      applyLocalPatch(item.id, prev);
      setNotice(t('No se pudo guardar el cambio.', 'Could not save the change.'));
    }
  };

  const handleStatusChange = (item: PantryItem, nextStatus: PantryStockStatus) => {
    const current = item.stockStatus ?? 'in_stock';
    if (current === nextStatus) return;
    const label = STATUS_META[nextStatus][isEs ? 'es' : 'en'];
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

  const handleRemove = async (item: PantryItem) => {
    const snapshot = items;
    onItemsChange(items.filter((x) => x.id !== item.id));
    if (selectedId === item.id) setSelectedId(null);
    try {
      await removePantryItem(item.id);
      setUndoAction({
        message: t(`${item.name} eliminado.`, `${item.name} removed.`),
        undo: async () => {
          const restored = await addPantryItem(item.name, {
            expiresAt: item.expiresAt ?? null,
            quantity: item.quantity ?? null,
            location: item.location ?? null,
            stockStatus: item.stockStatus ?? 'in_stock',
            numericQty: item.numericQty ?? null,
            unit: item.unit ?? null,
            minQty: item.minQty ?? null,
            catalogFoodId: item.catalogFoodId ?? null,
            category: item.category ?? null,
          });
          onItemsChange([...snapshot.filter((x) => x.id !== item.id), restored].sort((a, b) => a.name.localeCompare(b.name)));
        },
      });
    } catch {
      onItemsChange(snapshot);
      setNotice(t('No se pudo eliminar el alimento.', 'Could not remove item.'));
    }
  };

  // Duplicate preview for bulk add
  const bulkCandidates = useMemo(() => {
    const fromText = parseBulkPantryInput(bulkText);
    const merged = new Map<string, string>();
    for (const name of [...selectedSuggestions, ...fromText]) {
      const k = pantryNameKey(name);
      if (k && !merged.has(k)) merged.set(k, name);
    }
    return [...merged.values()];
  }, [bulkText, selectedSuggestions]);

  const bulkSplit = useMemo(
    () => splitPantryDuplicates(bulkCandidates, items),
    [bulkCandidates, items],
  );

  const catalogMatches = useMemo(() => {
    const q = pantryNameKey(catalogQuery);
    if (!q) return [];
    return FOOD_DATABASE.filter((f) => pantryNameKey(getFoodName(f, isEs ? 'es' : 'en')).includes(q) || pantryNameKey(f.name).includes(q)).slice(0, 8);
  }, [catalogQuery, isEs]);

  const handleBulkSave = async () => {
    if (bulkSplit.fresh.length === 0) return;
    setAddBusy(true);
    try {
      const payload = bulkSplit.fresh.map((name) => {
        const match = findFoodCatalogMatch(name);
        const category = inferPantryCategory(name, match?.id);
        const location = batchLocation || suggestLocationForCategory(category);
        return {
          name,
          location: location || null,
          stockStatus: 'in_stock' as const,
          catalogFoodId: match?.id ?? null,
          category,
        };
      });
      const added = await addPantryItemsBulk(payload);
      const byId = new Map(items.map((x) => [x.id, x]));
      for (const a of added) byId.set(a.id, a);
      onItemsChange([...byId.values()].sort((a, b) => a.name.localeCompare(b.name)));
      setBulkText('');
      setSelectedSuggestions([]);
      setCatalogQuery('');
      setBarcodeNotice(null);
      setAddOpen(false);
      setNotice(
        added.length === 1
          ? t(`Se añadió ${added[0].name}.`, `Added ${added[0].name}.`)
          : t(`Se añadieron ${added.length} alimentos.`, `Added ${added.length} items.`),
      );
    } catch {
      setNotice(t('No se pudieron guardar los alimentos.', 'Could not save items.'));
    } finally {
      setAddBusy(false);
    }
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const names = parseBulkPantryInput(quickInput);
    if (names.length === 0) return;
    const { fresh, duplicates } = splitPantryDuplicates(names, items);
    setQuickInput('');
    if (fresh.length === 0) {
      setNotice(t('Ya tienes estos alimentos en tu cocina.', 'These items are already in your kitchen.'));
      return;
    }
    try {
      const added = await addPantryItemsBulk(
        fresh.map((name) => {
          const match = findFoodCatalogMatch(name);
          const category = inferPantryCategory(name, match?.id);
          return {
            name,
            location: suggestLocationForCategory(category),
            stockStatus: 'in_stock' as const,
            catalogFoodId: match?.id ?? null,
            category,
          };
        }),
      );
      const byId = new Map(items.map((x) => [x.id, x]));
      for (const a of added) byId.set(a.id, a);
      onItemsChange([...byId.values()].sort((a, b) => a.name.localeCompare(b.name)));
      if (duplicates.length > 0) {
        setNotice(
          t(
            `Añadidos ${added.length}. Ya estaban: ${duplicates.join(', ')}.`,
            `Added ${added.length}. Already saved: ${duplicates.join(', ')}.`,
          ),
        );
      }
    } catch {
      setNotice(t('No se pudo añadir el alimento.', 'Could not add item.'));
    }
  };

  const handleBarcodeDetected = async (code: string) => {
    setBarcodeLoading(true);
    setBarcodeNotice(null);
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
      setBulkText((prev) => (prev.trim() ? `${prev.trim()}, ${productName}` : productName));
      setBarcodeNotice(
        t(
          `Identificado: ${productName}. Revísalo y pulsa Guardar (no registra una comida).`,
          `Identified: ${productName}. Review and tap Save (does not log a meal).`,
        ),
      );
      setAddOpen(true);
    } catch {
      setBarcodeNotice(
        t(
          'No pudimos consultar el código ahora. Escríbelo manualmente.',
          'Could not look up the barcode right now. Enter it manually.',
        ),
      );
    } finally {
      setBarcodeLoading(false);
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
      setNotice(result.syncState === 'error' ? t('No se pudo sincronizar. Revisa Compras.', 'Could not sync. Check Shopping.') : result.syncState === 'pending' ? t('Añadido a Compras, pendiente de sincronización.', 'Added to Shopping, pending sync.') : t('Añadido a Compras.', 'Added to Shopping.'));
    } catch {
      setNotice(t('No se pudo añadir a Compras.', 'Could not add to Shopping.'));
    }
    setTimeout(() => setShoppingAddedKey((k) => (k === item.id ? null : k)), 2500);
  };

  if (isGuest) {
    return (
      <section className="rounded-[28px] bg-card p-6 sm:p-8 flex flex-col items-center text-center gap-3">
        <span className="size-12 rounded-2xl bg-rosa-soft text-vino flex items-center justify-center">
          <Icon name="kitchen" size={24} />
        </span>
        <h2 className="text-lg font-semibold text-foreground">{t('Mi cocina visual', 'My visual kitchen')}</h2>
        <p className="text-sm text-muted-foreground max-w-md text-pretty">
          {t(
            'Crea una cuenta para guardar lo que tienes en tu refri, congelador y despensa y ver recetas al instante.',
            'Create an account to save what is in your fridge, freezer, and pantry and find matching recipes.',
          )}
        </p>
        {onPromptSignup && (
          <button
            type="button"
            onClick={onPromptSignup}
            className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
          >
            {t('Crear cuenta gratis', 'Create free account')}
          </button>
        )}
      </section>
    );
  }

  const toggleSuggestion = (name: string) => {
    setSelectedSuggestions((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name],
    );
  };

  return (
    <section
      aria-labelledby={compact ? 'planner-kitchen-title' : 'kitchen-title'}
      className={`rounded-[28px] bg-card flex flex-col gap-4 ${compact ? 'p-4 sm:p-5' : 'p-4 sm:p-6'}`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2
              id={compact ? 'planner-kitchen-title' : 'kitchen-title'}
              className={`${compact ? 'text-lg' : 'text-xl sm:text-2xl'} font-semibold text-foreground tracking-tight`}
            >
              {t('Mi cocina', 'My kitchen')}
            </h2>
            <span className="px-2.5 py-0.5 rounded-full bg-muted text-xs font-semibold text-foreground tabular-nums">
              {items.length}
            </span>
          </div>
          {!compact && (
            <p className="text-sm text-muted-foreground mt-0.5 text-pretty">
              {t(
                'Organiza tu refri, congelador y despensa. Lo agotado o vencido se excluye de las sugerencias.',
                'Organize your fridge, freezer, and pantry. Out-of-stock or expired items are excluded from suggestions.',
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            aria-label={t('Importar recibo o foto del refri', 'Import receipt or fridge photo')}
            className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-muted hover:bg-rosa-soft text-xs sm:text-sm font-semibold text-foreground transition-colors cursor-pointer"
          >
            <Icon name="receipt_long" size={18} />
            <span className={compact ? 'sr-only sm:not-sr-only' : ''}>{t('Importar', 'Import')}</span>
          </button>
          <button
            type="button"
            onClick={() => { setBarcodeNotice(null); setScannerOpen(true); }}
            aria-label={t('Escanear código de barras', 'Scan barcode')}
            className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-muted hover:bg-rosa-soft text-xs sm:text-sm font-semibold text-foreground transition-colors cursor-pointer"
          >
            <Icon name="qr_code_scanner" size={18} />
            <span className={compact ? 'sr-only sm:not-sr-only' : ''}>{t('Código', 'Barcode')}</span>
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            <Icon name="add" size={18} />
            {t('Añadir varios', 'Add items')}
          </button>
        </div>
      </div>

      {/* Quick inline comma-separated add */}
      <form onSubmit={handleQuickAddSubmit} className="flex gap-2">
        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          placeholder={t('Ej. lechuga, tomates, huevos, arroz', 'e.g. lettuce, tomatoes, eggs, rice')}
          aria-label={t('Añadir alimentos separados por coma', 'Add comma-separated items')}
          className="flex-1 min-w-0 min-h-11 rounded-full bg-muted px-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <button
          type="submit"
          className="min-h-11 px-4 rounded-full bg-foreground text-background text-sm font-semibold shrink-0 hover:opacity-90 transition-opacity cursor-pointer"
        >
          {t('Añadir', 'Add')}
        </button>
      </form>

      {/* Notice / barcode feedback */}
      {(notice || barcodeNotice) && (
        <p role="status" className="text-xs sm:text-sm font-medium text-vino bg-rosa-soft rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2">
          <span>{barcodeNotice ?? notice}</span>
          <button
            type="button"
            aria-label={t('Cerrar aviso', 'Dismiss notice')}
            onClick={() => { setNotice(null); setBarcodeNotice(null); }}
            className="grid size-8 place-items-center rounded-full hover:bg-card/60 cursor-pointer shrink-0"
          >
            <Icon name="close" size={15} />
          </button>
        </p>
      )}

      {/* Search & filters */}
      <div className="flex flex-col gap-2.5">
        <div className="relative">
          <Icon name="search" size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Buscar en mi cocina…', 'Search my kitchen…')}
            aria-label={t('Buscar en mi cocina', 'Search my kitchen')}
            className="w-full min-h-10 rounded-full bg-muted pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        {/* Location tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5" role="group" aria-label={t('Ubicación', 'Location')}>
          <button
            type="button"
            onClick={() => setLocationFilter('all')}
            aria-pressed={locationFilter === 'all'}
            className={`min-h-10 px-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              locationFilter === 'all' ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-rosa-soft'
            }`}
          >
            {t('Todos', 'All')} ({items.length})
          </button>
          {PANTRY_LOCATIONS.map((loc) => (
            <button
              key={loc}
              type="button"
              onClick={() => setLocationFilter(loc)}
              aria-pressed={locationFilter === loc}
              className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                locationFilter === loc ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-rosa-soft'
              }`}
            >
              <Icon name={LOCATION_META[loc].icon} size={15} />
              {LOCATION_META[loc][isEs ? 'es' : 'en']}
              {counts.byLoc[loc] > 0 && <span className="tabular-nums opacity-75">{counts.byLoc[loc]}</span>}
            </button>
          ))}
          {counts.unclassified > 0 && (
            <button
              type="button"
              onClick={() => setLocationFilter('unclassified')}
              aria-pressed={locationFilter === 'unclassified'}
              className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                locationFilter === 'unclassified' ? 'bg-foreground text-background' : 'bg-muted text-foreground hover:bg-rosa-soft'
              }`}
            >
              {t('Sin clasificar', 'Unclassified')} ({counts.unclassified})
            </button>
          )}
        </div>

        {/* Special status chips + category chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
          <button
            type="button"
            onClick={() => setSpecialFilter(specialFilter === 'soon' ? 'none' : 'soon')}
            aria-pressed={specialFilter === 'soon'}
            className={`inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              specialFilter === 'soon'
                ? 'bg-durazno-soft border-[1.5px] border-durazno text-durazno-ink'
                : 'bg-muted border-transparent text-foreground hover:bg-durazno-soft/70'
            }`}
          >
            <Icon name="schedule" size={14} />
            {t('Usar pronto', 'Use soon')}
            {counts.soon > 0 && <span className="tabular-nums">({counts.soon})</span>}
          </button>

          {counts.expired > 0 && (
            <button
              type="button"
              onClick={() => setSpecialFilter(specialFilter === 'expired' ? 'none' : 'expired')}
              aria-pressed={specialFilter === 'expired'}
              className={`inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                specialFilter === 'expired'
                  ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                  : 'bg-muted border-transparent text-foreground hover:bg-rosa-soft/70'
              }`}
            >
              <Icon name="event_busy" size={14} />
              {t('Por revisar', 'Expired')} ({counts.expired})
            </button>
          )}

          {counts.low > 0 && (
            <button
              type="button"
              onClick={() => setSpecialFilter(specialFilter === 'low' ? 'none' : 'low')}
              aria-pressed={specialFilter === 'low'}
              className={`inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                specialFilter === 'low'
                  ? 'bg-durazno-soft border-[1.5px] border-durazno text-durazno-ink'
                  : 'bg-muted border-transparent text-foreground hover:bg-durazno-soft/70'
              }`}
            >
              {t('Queda poco', 'Low')} ({counts.low})
            </button>
          )}

          {counts.out > 0 && (
            <button
              type="button"
              onClick={() => setSpecialFilter(specialFilter === 'out' ? 'none' : 'out')}
              aria-pressed={specialFilter === 'out'}
              className={`inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                specialFilter === 'out'
                  ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                  : 'bg-muted border-transparent text-foreground hover:bg-muted/80'
              }`}
            >
              {t('Se acabó', 'Out')} ({counts.out})
            </button>
          )}

          {!compact &&
            PANTRY_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
                aria-pressed={categoryFilter === cat}
                className={`inline-flex items-center gap-1 min-h-9 px-3 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold'
                    : 'bg-card border-border-separator text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon name={CATEGORY_META[cat].icon} size={13} />
                {CATEGORY_META[cat][isEs ? 'es' : 'en']}
              </button>
            ))}
        </div>
      </div>

      {/* States: loading / error / empty / filtered empty / grid */}
      {status === 'loading' ? (
        <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 rounded-2xl bg-muted animate-pulse" />
          ))}
        </div>
      ) : status === 'error' ? (
        <div role="alert" className="rounded-2xl bg-muted p-5 flex flex-col items-center text-center gap-2">
          <Icon name="cloud_off" size={24} className="text-muted-foreground" />
          <p className="text-sm text-foreground font-medium">
            {t('No pudimos cargar tu cocina.', 'We could not load your kitchen.')}
          </p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold cursor-pointer"
            >
              {t('Reintentar', 'Retry')}
            </button>
          )}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-muted/60 p-6 flex flex-col items-center text-center gap-3">
          <span className="size-12 rounded-2xl bg-card text-vino flex items-center justify-center">
            <Icon name="kitchen" size={24} />
          </span>
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-foreground">
              {t('Tu cocina está vacía', 'Your kitchen is empty')}
            </p>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-sm">
              {t(
                'Añade lo que tienes en casa para ver recetas posibles y descontarlo de tus compras.',
                'Add what you have at home to see matching recipes and skip it on your shopping list.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {QUICK_VISUAL_SUGGESTIONS.slice(0, 6).map((sug) => {
              const label = sug[isEs ? 'es' : 'en'];
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    void addPantryItem(label, {
                      location: sug.location,
                      stockStatus: 'in_stock',
                    }).then((saved) => {
                      onItemsChange([...items, saved].sort((a, b) => a.name.localeCompare(b.name)));
                    });
                  }}
                  className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-card hover:bg-rosa-soft text-xs font-semibold text-foreground transition-colors cursor-pointer"
                >
                  <Icon name="add" size={14} />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-muted/60 p-5 flex flex-col items-center text-center gap-2">
          <p className="text-sm text-muted-foreground">
            {t('No hay alimentos con estos filtros.', 'No items match these filters.')}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setLocationFilter('all');
              setCategoryFilter('all');
              setSpecialFilter('none');
            }}
            className="min-h-10 px-4 rounded-full bg-card text-foreground text-xs font-semibold hover:bg-rosa-soft transition-colors cursor-pointer"
          >
            {t('Limpiar filtros', 'Clear filters')}
          </button>
        </div>
      ) : (
        <div
          className={`grid gap-2.5 ${
            compact
              ? 'grid-cols-1 max-h-[26rem] overflow-y-auto pr-0.5'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {filteredItems.map((item) => {
            const st = STATUS_META[item.stockStatus];
            const qtyLabel = formatPantryQuantity(item, isEs);
            const loc = item.location ? LOCATION_META[item.location] : null;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 flex items-center gap-3 transition-colors ${
                  item.stockStatus === 'out'
                    ? 'bg-muted/50 border-border/60 opacity-80'
                    : 'bg-muted/40 border-border-separator/70 hover:bg-muted/80'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-primary rounded-xl"
                >
                  <KitchenThumb
                    name={item.name}
                    catalogFoodId={item.catalogFoodId}
                    category={item.category}
                    size={compact ? 'sm' : 'md'}
                  />
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <span className={`text-sm font-semibold truncate ${item.stockStatus === 'out' ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                      {item.name}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${st.cls}`}>
                        <Icon name={st.icon} size={12} />
                        {st[isEs ? 'es' : 'en']}
                      </span>
                      {qtyLabel && (
                        <span className="text-xs font-medium text-foreground tabular-nums">{qtyLabel}</span>
                      )}
                      {loc && (
                        <span className="text-xs text-muted-foreground">{loc[isEs ? 'es' : 'en']}</span>
                      )}
                      {item.expired && item.stockStatus !== 'out' && (
                        <span className="px-2 py-0.5 rounded-full bg-rosa-soft text-vino text-[11px] font-semibold">
                          {t('Vencido', 'Expired')}
                        </span>
                      )}
                      {item.expiringSoon && !item.expired && item.stockStatus !== 'out' && (
                        <span className="px-2 py-0.5 rounded-full bg-durazno-soft text-durazno-ink text-[11px] font-semibold">
                          {t('Usar pronto', 'Use soon')}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next: PantryStockStatus =
                      item.stockStatus === 'in_stock' ? 'low' : item.stockStatus === 'low' ? 'out' : 'in_stock';
                    handleStatusChange(item, next);
                  }}
                  aria-label={t(`Cambiar estado de ${item.name}`, `Change status for ${item.name}`)}
                  title={t('Cambiar estado', 'Change status')}
                  className="grid size-10 place-items-center rounded-full bg-card hover:bg-rosa-soft text-muted-foreground hover:text-vino transition-colors cursor-pointer shrink-0"
                >
                  <Icon name="sync_alt" size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer links */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-separator/60">
          <Link
            href="/nutrition?tab=recipes&filter=pantry"
            className="inline-flex items-center gap-1.5 min-h-10 text-sm font-semibold text-vino hover:underline"
          >
            <Icon name="menu_book" size={17} />
            {t('Ver recetas con mi cocina', 'See recipes with my kitchen')}
            <Icon name="arrow_forward" size={15} />
          </Link>
          {compact ? (
            <Link
              href="/nutrition?tab=kitchen"
              className="inline-flex items-center gap-1 min-h-10 text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline"
            >
              {t('Abrir vista completa', 'Open full kitchen')}
            </Link>
          ) : (
            <Link
              href="/nutrition?tab=pantry"
              className="inline-flex items-center gap-1.5 min-h-10 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
            >
              <Icon name="auto_awesome" size={14} />
              {t('Generar con IA', 'Generate with AI')}
            </Link>
          )}
        </div>
      )}

      {/* Quick detail dialog */}
      <dialog
        ref={detailDialogRef}
        onCancel={() => setSelectedId(null)}
        aria-labelledby="kitchen-detail-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[88dvh] rounded-[28px] border border-border-separator bg-card text-foreground p-5 sm:p-6 overscroll-contain backdrop:bg-black/60"
      >
        {selectedItem && (() => {
          const cat: PantryCategory = selectedItem.category ?? inferPantryCategory(selectedItem.name, selectedItem.catalogFoodId);
          const currentStatus: PantryStockStatus = selectedItem.stockStatus ?? 'in_stock';
          const currentExpired = isExpiredDate(selectedItem.expiresAt, today);
          const currentSoon = isExpiringInWindow(selectedItem.expiresAt, today);
          return (
            <div className="flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <KitchenThumb name={selectedItem.name} catalogFoodId={selectedItem.catalogFoodId} category={cat} size="lg" />
                <div className="flex-1 min-w-0">
                  <h3 id="kitchen-detail-title" className="text-lg font-semibold text-foreground leading-tight">
                    {selectedItem.name}
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {CATEGORY_META[cat][isEs ? 'es' : 'en']}
                    {currentExpired && ` · ${t('Vencido — por revisar', 'Expired — review')}`}
                    {currentSoon && !currentExpired && ` · ${t('Usar pronto', 'Use soon')}`}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('Cerrar', 'Close')}
                  onClick={() => setSelectedId(null)}
                  className="grid size-10 place-items-center rounded-full hover:bg-muted text-muted-foreground cursor-pointer shrink-0"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>

              {/* 1-tap stock status */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">{t('Estado', 'Status')}</span>
                <div className="grid grid-cols-3 gap-2">
                  {PANTRY_STOCK_STATUSES.map((stKey) => {
                    const meta = STATUS_META[stKey];
                    const active = currentStatus === stKey;
                    return (
                      <button
                        key={stKey}
                        type="button"
                        onClick={() => handleStatusChange(selectedItem, stKey)}
                        aria-pressed={active}
                        className={`min-h-11 px-2 rounded-full border text-xs font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          active ? `${meta.cls} border-[1.5px]` : 'bg-muted border-transparent text-foreground hover:bg-muted/80'
                        }`}
                      >
                        <Icon name={meta.icon} size={14} />
                        {meta[isEs ? 'es' : 'en']}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity controls */}
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-muted-foreground">{t('Cantidad (opcional)', 'Quantity (optional)')}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={t('Menos cantidad', 'Decrease quantity')}
                    onClick={() => handleStepQty(selectedItem, -1)}
                    className="grid size-10 place-items-center rounded-full bg-muted hover:bg-rosa-soft text-foreground cursor-pointer shrink-0"
                  >
                    <Icon name="remove" size={16} />
                  </button>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={selectedItem.numericQty ?? ''}
                    placeholder="—"
                    aria-label={t('Cantidad numérica', 'Numeric quantity')}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === '') {
                        void patchItemWithUndo(selectedItem, { numericQty: null, quantity: null });
                        return;
                      }
                      const num = Number(raw);
                      if (!Number.isFinite(num) || num < 0) return;
                      const unit = selectedItem.unit ?? 'u';
                      void patchItemWithUndo(selectedItem, {
                        numericQty: num,
                        unit,
                        quantity: `${num} ${unit}`,
                      });
                    }}
                    className="w-24 min-h-10 rounded-full bg-muted px-3 text-center text-sm font-semibold tabular-nums text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                  <select
                    value={selectedItem.unit ?? 'u'}
                    aria-label={t('Unidad', 'Unit')}
                    onChange={(e) => {
                      const unit = e.target.value;
                      const qty = selectedItem.numericQty;
                      void patchItemWithUndo(selectedItem, {
                        unit,
                        ...(qty != null ? { quantity: `${qty} ${unit}` } : {}),
                      });
                    }}
                    className="flex-1 min-w-0 min-h-10 rounded-full bg-muted px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    {PANTRY_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={t('Más cantidad', 'Increase quantity')}
                    onClick={() => handleStepQty(selectedItem, 1)}
                    className="grid size-10 place-items-center rounded-full bg-muted hover:bg-rosa-soft text-foreground cursor-pointer shrink-0"
                  >
                    <Icon name="add" size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">{t('Nota de cantidad', 'Quantity note')}</span>
                    <input
                      type="text"
                      defaultValue={selectedItem.quantity ?? ''}
                      key={`q-${selectedItem.id}-${selectedItem.quantity ?? ''}`}
                      placeholder={t('Ej. media bolsa', 'e.g. half bag')}
                      onBlur={(e) => {
                        const val = e.target.value.trim() || null;
                        if (val === (selectedItem.quantity ?? null)) return;
                        const parsed = parseQuantityText(val);
                        void patchItemWithUndo(selectedItem, {
                          quantity: val,
                          ...(parsed.numericQty != null ? { numericQty: parsed.numericQty, unit: parsed.unit } : {}),
                        });
                      }}
                      className="min-h-10 rounded-full bg-muted px-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-medium text-muted-foreground">{t('Mínimo en casa', 'Minimum at home')}</span>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={selectedItem.minQty ?? ''}
                      placeholder="—"
                      onChange={(e) => {
                        const raw = e.target.value;
                        const minQty = raw === '' ? null : Number(raw);
                        if (minQty != null && (!Number.isFinite(minQty) || minQty < 0)) return;
                        void patchItemWithUndo(selectedItem, { minQty });
                      }}
                      className="min-h-10 rounded-full bg-muted px-3 text-xs text-foreground tabular-nums placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                    />
                  </label>
                </div>
              </div>

              {/* Location move */}
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">{t('Ubicación', 'Location')}</span>
                <div className="flex flex-wrap gap-1.5">
                  {[...PANTRY_LOCATIONS, null].map((loc) => {
                    const key = loc ?? 'unclassified';
                    const active = (selectedItem.location ?? null) === loc;
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => void patchItemWithUndo(selectedItem, { location: loc })}
                        className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-full border text-xs font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                            : 'bg-muted border-transparent text-foreground hover:bg-rosa-soft/60'
                        }`}
                      >
                        <Icon name={LOCATION_META[key].icon} size={14} />
                        {LOCATION_META[key][isEs ? 'es' : 'en']}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Expiry date */}
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-muted-foreground">{t('Caducidad (opcional)', 'Expiry date (optional)')}</span>
                <input
                  type="date"
                  value={selectedItem.expiresAt ?? ''}
                  onChange={(e) => void patchItemWithUndo(selectedItem, { expiresAt: e.target.value || null })}
                  className="min-h-10 rounded-full bg-muted px-4 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </label>

              {/* Quick actions */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border-separator/60">
                <button
                  type="button"
                  onClick={() => handleAddToShopping(selectedItem)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3 rounded-full bg-muted hover:bg-rosa-soft text-xs font-semibold text-foreground transition-colors cursor-pointer"
                >
                  <Icon name={shoppingAddedKey === selectedItem.id ? 'check' : 'shopping_cart'} size={16} />
                  {shoppingAddedKey === selectedItem.id ? t('Listo', 'Added') : t('Añadir a compras', 'Add to list')}
                </button>
                <Link
                  href={`/nutrition?tab=recipes&ingredients=${encodeURIComponent(selectedItem.name)}&match=all`}
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary-hover transition-colors"
                >
                  <Icon name="menu_book" size={16} />
                  {t('Ver recetas', 'See recipes')}
                </Link>
              </div>

              <button
                type="button"
                onClick={() => void handleRemove(selectedItem)}
                className="min-h-10 rounded-full text-xs font-semibold text-muted-foreground hover:text-destructive hover:bg-muted transition-colors cursor-pointer"
              >
                {t('Eliminar de mi cocina', 'Remove from kitchen')}
              </button>
            </div>
          );
        })()}
      </dialog>

      {/* Multi-add dialog */}
      <dialog
        ref={addDialogRef}
        onCancel={() => setAddOpen(false)}
        aria-labelledby="kitchen-add-title"
        className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[88dvh] rounded-[28px] border border-border-separator bg-card text-foreground p-5 sm:p-6 overscroll-contain backdrop:bg-black/60"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id="kitchen-add-title" className="text-lg font-semibold text-foreground">
              {t('Añadir a mi cocina', 'Add to my kitchen')}
            </h3>
            <button
              type="button"
              aria-label={t('Cerrar', 'Close')}
              onClick={() => setAddOpen(false)}
              className="grid size-10 place-items-center rounded-full hover:bg-muted text-muted-foreground cursor-pointer"
            >
              <Icon name="close" size={18} />
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="bulk-pantry-input" className="text-xs font-semibold text-muted-foreground">
              {t('Escribe varios separados por coma', 'Enter several separated by commas')}
            </label>
            <textarea
              id="bulk-pantry-input"
              rows={2}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={t('Ej. lechuga, tomates, huevos, arroz', 'e.g. lettuce, tomatoes, eggs, rice')}
              className="w-full rounded-2xl bg-muted p-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            />
          </div>

          {/* Optional barcode button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={barcodeLoading}
              onClick={() => { setBarcodeNotice(null); setScannerOpen(true); }}
              className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-muted hover:bg-rosa-soft text-xs font-semibold text-foreground cursor-pointer disabled:opacity-50"
            >
              <Icon name="qr_code_scanner" size={16} />
              {barcodeLoading ? t('Buscando…', 'Looking up…') : t('Escanear código', 'Scan barcode')}
            </button>
            <span className="text-xs text-muted-foreground">
              {t('Identifica el producto sin registrar una comida.', 'Identifies the product without logging a meal.')}
            </span>
          </div>

          {barcodeNotice && (
            <p role="status" className="text-xs text-vino bg-rosa-soft rounded-2xl px-3.5 py-2">
              {barcodeNotice}
            </p>
          )}

          {/* Location selector for this batch */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">
              {t('Ubicación inicial (opcional)', 'Initial location (optional)')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={batchLocation === ''}
                onClick={() => setBatchLocation('')}
                className={`min-h-9 px-3 rounded-full border text-xs font-semibold cursor-pointer ${
                  batchLocation === '' ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-muted border-transparent text-foreground'
                }`}
              >
                {t('Automática', 'Auto')}
              </button>
              {PANTRY_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  aria-pressed={batchLocation === loc}
                  onClick={() => setBatchLocation(loc)}
                  className={`inline-flex items-center gap-1 min-h-9 px-3 rounded-full border text-xs font-semibold cursor-pointer ${
                    batchLocation === loc ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino' : 'bg-muted border-transparent text-foreground'
                  }`}
                >
                  <Icon name={LOCATION_META[loc].icon} size={14} />
                  {LOCATION_META[loc][isEs ? 'es' : 'en']}
                </button>
              ))}
            </div>
          </div>

          {/* Search FOOD_DATABASE */}
          <div className="flex flex-col gap-2">
            <input
              type="search"
              value={catalogQuery}
              onChange={(e) => setCatalogQuery(e.target.value)}
              placeholder={t('Buscar en el catálogo de alimentos…', 'Search food catalog…')}
              className="w-full min-h-10 rounded-full bg-muted px-4 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            {catalogMatches.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {catalogMatches.map((food) => {
                  const label = getFoodName(food, isEs ? 'es' : 'en').replace(/\(.*?\)/g, '').trim();
                  const active = selectedSuggestions.includes(label);
                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => toggleSuggestion(label)}
                      className={`inline-flex items-center gap-1.5 min-h-9 pl-1 pr-3 rounded-full border text-xs font-medium cursor-pointer ${
                        active ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold' : 'bg-muted border-transparent text-foreground'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/img-element */}
                      <img src={getFoodImageUrl(food)} alt="" loading="lazy" className="size-6 rounded-full object-cover" />
                      <span className="truncate max-w-[140px]">{label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Visual quick picks */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">{t('Selección rápida', 'Quick picks')}</span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_VISUAL_SUGGESTIONS.map((sug) => {
                const label = sug[isEs ? 'es' : 'en'];
                const alreadyExists = items.some((x) => pantryNameKey(x.name) === pantryNameKey(label));
                const active = selectedSuggestions.includes(label);
                return (
                  <button
                    key={label}
                    type="button"
                    disabled={alreadyExists}
                    onClick={() => toggleSuggestion(label)}
                    className={`inline-flex items-center gap-1.5 min-h-9 pl-1 pr-3 rounded-full border text-xs font-medium cursor-pointer disabled:opacity-45 disabled:cursor-default ${
                      active ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino font-semibold' : 'bg-muted border-transparent text-foreground hover:bg-rosa-soft/60'
                    }`}
                  >
                    <KitchenThumb name={label} category={inferPantryCategory(label)} size="sm" />
                    <span>{label}</span>
                    {alreadyExists && <Icon name="check" size={12} />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duplicate preview before saving */}
          {bulkCandidates.length > 0 && (
            <div className="rounded-2xl bg-muted/70 p-3 flex flex-col gap-1 text-xs">
              <span className="font-semibold text-foreground">
                {t(`Se añadirán ${bulkSplit.fresh.length} nuevos`, `Will add ${bulkSplit.fresh.length} new`)}
              </span>
              {bulkSplit.duplicates.length > 0 && (
                <span className="text-durazno-ink">
                  {t(
                    `Ya están en tu cocina (no se sobrescriben): ${bulkSplit.duplicates.join(', ')}`,
                    `Already in kitchen (kept unchanged): ${bulkSplit.duplicates.join(', ')}`,
                  )}
                </span>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="min-h-11 px-4 rounded-full bg-muted text-sm font-semibold text-foreground cursor-pointer"
            >
              {t('Cancelar', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={addBusy || bulkSplit.fresh.length === 0}
              onClick={() => void handleBulkSave()}
              className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {addBusy
                ? t('Guardando…', 'Saving…')
                : t(`Guardar (${bulkSplit.fresh.length})`, `Save (${bulkSplit.fresh.length})`)}
            </button>
          </div>
        </div>
      </dialog>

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
        onOpenManual={() => setAddOpen(true)}
        onConfirmed={({ addedCount, privateRestockCount, replayed }) => {
          if (replayed) {
            setNotice(t('Esta operación ya estaba registrada.', 'This operation was already recorded.'));
          } else {
            const parts: string[] = [];
            if (addedCount > 0) parts.push(t(`${addedCount} revisados en cocina`, `${addedCount} reviewed in kitchen`));
            if (privateRestockCount > 0) parts.push(t(`${privateRestockCount} enviados a Compras`, `${privateRestockCount} sent to Shopping`));
            if (parts.length) setNotice(parts.join(' · '));
          }
          onRetry?.();
        }}
      />

      {/* Undo snackbar */}
      {undoAction && (
        <div
          role="status"
          className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-[58] max-w-[calc(100vw-2rem)] pl-4 pr-2 py-2 rounded-full border border-durazno/50 bg-card flex items-center gap-3 text-sm font-medium text-foreground"
        >
          <span className="truncate">{undoAction.message}</span>
          <button
            type="button"
            onClick={() => {
              const fn = undoAction.undo;
              setUndoAction(null);
              void fn();
            }}
            className="inline-flex items-center gap-1 min-h-9 px-3.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold cursor-pointer shrink-0"
          >
            <Icon name="undo" size={14} />
            {t('Deshacer', 'Undo')}
          </button>
        </div>
      )}
    </section>
  );
};
