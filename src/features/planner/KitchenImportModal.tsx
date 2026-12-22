'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { makeThumbnail } from '@/hooks/useMealAnalyses';
import { analyzeKitchenImage } from '@/services/geminiService';
import { AiConsentDeclinedError } from '@/lib/ai/consent';
import {
  addManualShoppingItem,
  applyInventoryOperation,
  listInventoryMovements,
} from '@/services/shoppingService';
import {
  buildImportInventoryPayload,
  buildReceiptFingerprint,
  clampCropBox,
  DEFAULT_CROP_BOX,
  findDuplicateReceiptMovement,
  parseKitchenImportResponse,
  reconcileImportCandidates,
  type KitchenImportMode,
  type PantryLookupItem,
  type ReceiptCropBox,
  type ReconciledImportCandidate,
} from '@/lib/planner/kitchenImport';
import { PANTRY_LOCATIONS, PANTRY_UNITS, type PantryLocation } from '@/lib/planner/pantry';
import type { InventoryMovementRecord } from '@/lib/planner/shopping';
import { weekStartOf } from '@/lib/planner/week';

export interface KitchenImportModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: KitchenImportMode;
  pantryItems: PantryLookupItem[];
  checkedShoppingKeys?: Set<string>;
  weekStart?: string;
  isEs: boolean;
  isGuest?: boolean;
  onPromptSignup?: () => void;
  onConfirmed?: (summary: { addedCount: number; privateRestockCount: number; replayed: boolean }) => void;
  /** Optional fallback callback to open manual entry directly. */
  onOpenManual?: () => void;
}

const LOCATION_LABELS: Record<PantryLocation, { es: string; en: string }> = {
  fridge: { es: 'Refri', en: 'Fridge' },
  freezer: { es: 'Congelador', en: 'Freezer' },
  pantry: { es: 'Despensa', en: 'Pantry' },
};

/** Crops a data URL image in memory using percentage offsets and returns a fresh JPEG data URL. */
function cropImageDataUrl(dataUrl: string, crop: ReceiptCropBox, quality = 0.8): Promise<string> {
  if (crop.top === 0 && crop.bottom === 0 && crop.left === 0 && crop.right === 0) {
    return Promise.resolve(dataUrl);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const sx = Math.round((img.width * crop.left) / 100);
        const sy = Math.round((img.height * crop.top) / 100);
        const sw = Math.max(1, Math.round((img.width * (100 - crop.left - crop.right)) / 100));
        const sh = Math.max(1, Math.round((img.height * (100 - crop.top - crop.bottom)) / 100));
        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not crop image'));
    img.src = dataUrl;
  });
}

export const KitchenImportModal: React.FC<KitchenImportModalProps> = ({
  open,
  onClose,
  initialMode = 'receipt',
  pantryItems,
  checkedShoppingKeys = new Set<string>(),
  weekStart = weekStartOf(),
  isEs,
  isGuest = false,
  onPromptSignup,
  onConfirmed,
  onOpenManual,
}) => {
  const t = useCallback((es: string, en: string) => (isEs ? es : en), [isEs]);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<KitchenImportMode>(initialMode);
  const [rawImageUrl, setRawImageUrl] = useState<string | null>(null);
  const [crop, setCrop] = useState<ReceiptCropBox>(DEFAULT_CROP_BOX);
  const [showCrop, setShowCrop] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [rows, setRows] = useState<ReconciledImportCandidate[]>([]);
  const [recentMovements, setRecentMovements] = useState<InventoryMovementRecord[]>([]);
  const [analyzedOnce, setAnalyzedOnce] = useState(false);

  const resetState = useCallback(() => {
    // Drop image from memory immediately on close/clear.
    setRawImageUrl(null);
    setCrop(DEFAULT_CROP_BOX);
    setShowCrop(false);
    setAnalyzing(false);
    setSaving(false);
    setError(null);
    setWarnings([]);
    setRows([]);
    setAnalyzedOnce(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setMode(initialMode);
      if (!dialog.open) dialog.showModal();
      if (!isGuest) {
        listInventoryMovements(30).then(setRecentMovements).catch(() => setRecentMovements([]));
      }
    } else {
      if (dialog.open) dialog.close();
      resetState();
    }
  }, [open, initialMode, isGuest, resetState]);

  const fingerprint = useMemo(
    () =>
      mode === 'receipt' && rows.length > 0
        ? buildReceiptFingerprint(rows.map((r) => ({ name: r.name, quantity: r.confirmQty, unit: r.confirmUnit })))
        : '',
    [mode, rows],
  );

  const duplicateMovement = useMemo(
    () => (fingerprint ? findDuplicateReceiptMovement(fingerprint, recentMovements) : null),
    [fingerprint, recentMovements],
  );

  const selectedCount = useMemo(() => rows.filter((r) => r.selected).length, [rows]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setWarnings([]);
    setRows([]);
    setAnalyzedOnce(false);
    if (!file.type.startsWith('image/')) {
      setError(t('Selecciona una imagen válida.', 'Select a valid image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setError(t('No se pudo leer la imagen.', 'Could not read the image.'));
        return;
      }
      const compressed = await makeThumbnail(dataUrl, 1280, 0.78);
      setRawImageUrl(compressed ?? dataUrl);
      setCrop(DEFAULT_CROP_BOX);
      setShowCrop(mode === 'receipt');
    };
    reader.onerror = () => setError(t('No se pudo leer la imagen.', 'Could not read the image.'));
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!rawImageUrl) return;
    if (isGuest) {
      onPromptSignup?.();
      return;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(
        t(
          'Sin conexión. Puedes añadir los productos manualmente mientras tanto.',
          'You are offline. You can add items manually in the meantime.',
        ),
      );
      return;
    }

    setAnalyzing(true);
    setError(null);
    setWarnings([]);
    try {
      const payloadImage = await cropImageDataUrl(rawImageUrl, crop);
      const reply = await analyzeKitchenImage(payloadImage, mode, isEs ? 'es' : 'en');
      const parsed = parseKitchenImportResponse(reply, mode);
      setAnalyzedOnce(true);

      if (parsed.incomplete) {
        setWarnings(parsed.warnings);
        setError(
          t(
            'La lectura quedó incompleta. Puedes intentar con otra foto más nítida o añadir los productos manualmente.',
            'Reading was incomplete. Try a clearer photo or add items manually.',
          ),
        );
        return;
      }

      const reconciled = reconcileImportCandidates(parsed.candidates, {
        mode,
        pantryItems,
        checkedShoppingKeys,
      });
      setRows(reconciled);
      setWarnings(parsed.warnings);
      if (reconciled.length === 0) {
        setError(
          t(
            'No se detectaron productos legibles. No se modificó tu cocina.',
            'No legible items were detected. Nothing in your kitchen was modified.',
          ),
        );
      }
    } catch (err) {
      if (err instanceof AiConsentDeclinedError) {
        setError(
          t(
            'Permiso de IA no aceptado. Puedes usar el alta manual sin enviar imágenes.',
            'AI permission declined. You can use manual entry without sending images.',
          ),
        );
      } else {
        setError(
          err instanceof Error && err.message
            ? err.message
            : t(
                'No se pudo analizar la imagen. Puedes añadir los productos manualmente.',
                'Could not analyze the image. You can add items manually.',
              ),
        );
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const updateRow = (id: string, patch: Partial<ReconciledImportCandidate>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleConfirmBatch = async () => {
    if (isGuest) {
      onPromptSignup?.();
      return;
    }
    const { entries, privateRestockItems } = buildImportInventoryPayload(rows, mode);
    if (entries.length === 0 && privateRestockItems.length === 0) {
      setError(t('Selecciona al menos un producto para confirmar.', 'Select at least one item to confirm.'));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      let replayed = false;
      if (entries.length > 0) {
        const suffix =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID().slice(0, 8)
            : Date.now().toString(36);
        const operationId =
          mode === 'receipt'
            ? `purchase-${fingerprint || 'rcpt'}-${duplicateMovement ? suffix : '1'}`
            : `kitchen-photo-${suffix}`;
        const title =
          mode === 'receipt'
            ? `${t('Recibo importado', 'Imported receipt')} (${fingerprint})`
            : t('Revisión desde foto de cocina', 'Kitchen photo review');

        const res = await applyInventoryOperation({
          operationId,
          kind: mode === 'receipt' ? 'purchase_confirm' : 'manual_adjust',
          weekStart,
          title,
          entries,
        });
        replayed = res.replayed;
      }

      for (const priv of privateRestockItems) {
        await addManualShoppingItem({
          weekStart,
          label: priv.label,
          source: 'restock',
          quantity: priv.quantity,
          unit: priv.unit,
          department: 'Cuidado personal',
          isPrivate: true,
          extraPurchase: true,
        });
      }

      onConfirmed?.({
        addedCount: entries.length,
        privateRestockCount: privateRestockItems.length,
        replayed,
      });
      onClose();
    } catch {
      setError(
        t(
          'No se pudo guardar el lote. Revisa tu conexión o inténtalo de nuevo.',
          'Could not save the batch. Check your connection or try again.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="kitchen-import-title"
      className="w-[min(100vw-1rem,40rem)] max-h-[92dvh] rounded-3xl border border-border-separator bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-xs"
    >
      <div className="flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border-separator px-5 py-4">
          <div className="min-w-0">
            <h2 id="kitchen-import-title" className="text-lg font-bold text-foreground">
              {t('Importar recibo o foto', 'Import receipt or photo')}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t(
                'La imagen se procesa temporalmente y no se guarda por defecto. Nada cambia hasta confirmar.',
                'The image is processed temporarily and not stored by default. Nothing changes until you confirm.',
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Cerrar', 'Close')}
            className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-foreground hover:bg-rosa-soft cursor-pointer"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Differentiated mode selector */}
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Tipo de imagen', 'Image type')}>
            {(
              [
                {
                  id: 'receipt' as KitchenImportMode,
                  icon: 'receipt_long',
                  label: t('Recibo de compra', 'Grocery receipt'),
                  hint: t('Propone sumar compras', 'Proposes adding purchases'),
                },
                {
                  id: 'kitchen' as KitchenImportMode,
                  icon: 'kitchen',
                  label: t('Foto del refri / cocina', 'Fridge / kitchen photo'),
                  hint: t('Solo revisa lo visible', 'Reviews visible items only'),
                },
              ]
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setMode(opt.id);
                    setRows([]);
                    setAnalyzedOnce(false);
                    setError(null);
                    setShowCrop(opt.id === 'receipt' && !!rawImageUrl);
                  }}
                  className={`flex flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-primary bg-rosa-soft/60 text-foreground'
                      : 'border-border-separator bg-muted/40 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                    <Icon name={opt.icon} size={18} className={active ? 'text-primary' : ''} />
                    {opt.label}
                  </span>
                  <span className="text-xs">{opt.hint}</span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-muted-foreground">
            {t('¿Quieres registrar un plato que comiste?', 'Want to log a meal you ate?')}{' '}
            <Link
              href="/nutrition?tab=analyze"
              onClick={onClose}
              className="font-semibold text-primary hover:underline"
            >
              {t('Ir a Analizar plato', 'Go to Analyze meal')}
            </Link>
          </p>

          {/* Upload / camera */}
          <div className="space-y-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="sr-only"
              id="kitchen-import-file"
            />
            {!rawImageUrl ? (
              <label
                htmlFor="kitchen-import-file"
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border-separator bg-muted/30 px-4 py-8 text-center hover:bg-muted/60 cursor-pointer transition-colors"
              >
                <Icon name="photo_camera" size={28} className="text-primary" />
                <span className="text-sm font-semibold text-foreground">
                  {mode === 'receipt'
                    ? t('Subir o tomar foto del recibo', 'Upload or snap receipt photo')
                    : t('Subir o tomar foto de tu cocina', 'Upload or snap kitchen photo')}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(
                    'Podrás recortar datos personales antes de enviar.',
                    'You can crop out personal details before sending.',
                  )}
                </span>
              </label>
            ) : (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-2xl border border-border-separator bg-muted max-h-64 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/img-element */}
                  <img
                    src={rawImageUrl}
                    alt={mode === 'receipt' ? t('Vista previa del recibo', 'Receipt preview') : t('Vista previa de cocina', 'Kitchen preview')}
                    className="max-h-64 w-auto object-contain"
                  />
                  {/* Visual crop mask */}
                  {(crop.top > 0 || crop.bottom > 0 || crop.left > 0 || crop.right > 0) && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute border-2 border-primary bg-primary/10"
                      style={{
                        top: `${crop.top}%`,
                        bottom: `${crop.bottom}%`,
                        left: `${crop.left}%`,
                        right: `${crop.right}%`,
                      }}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCrop((v) => !v)}
                    className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-muted hover:bg-rosa-soft text-xs font-semibold text-foreground cursor-pointer"
                  >
                    <Icon name="crop" size={16} />
                    {showCrop ? t('Ocultar recorte', 'Hide crop') : t('Recortar datos personales', 'Crop personal data')}
                  </button>
                  <button
                    type="button"
                    onClick={resetState}
                    className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full bg-muted hover:bg-rosa-soft text-xs font-semibold text-foreground cursor-pointer"
                  >
                    <Icon name="delete_outline" size={16} />
                    {t('Quitar imagen', 'Clear image')}
                  </button>
                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={handleAnalyze}
                    className="ml-auto inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
                  >
                    <Icon name="auto_awesome" size={16} />
                    {analyzing ? t('Analizando…', 'Analyzing…') : t('Detectar productos', 'Detect items')}
                  </button>
                </div>

                {showCrop && (
                  <div className="rounded-2xl bg-muted/50 p-3 space-y-2 border border-border-separator">
                    <p className="text-xs font-medium text-foreground">
                      {t(
                        'Recorta bordes con tarjeta, nombre, dirección o fidelidad antes de enviar.',
                        'Crop edges with card digits, name, address, or loyalty ID before sending.',
                      )}
                    </p>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-muted-foreground">
                      {(
                        [
                          { key: 'top' as const, label: t('Arriba', 'Top') },
                          { key: 'bottom' as const, label: t('Abajo', 'Bottom') },
                          { key: 'left' as const, label: t('Izquierda', 'Left') },
                          { key: 'right' as const, label: t('Derecha', 'Right') },
                        ]
                      ).map((side) => (
                        <label key={side.key} className="flex flex-col gap-1">
                          <span className="flex justify-between">
                            <span>{side.label}</span>
                            <span className="tabular-nums">{crop[side.key]}%</span>
                          </span>
                          <input
                            type="range"
                            min={0}
                            max={45}
                            value={crop[side.key]}
                            onChange={(e) =>
                              setCrop((prev) => clampCropBox({ ...prev, [side.key]: Number(e.target.value) }))
                            }
                            className="accent-primary"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Errors / warnings */}
          {error && (
            <div role="alert" className="rounded-2xl bg-rosa-soft px-4 py-3 text-xs sm:text-sm text-vino space-y-2">
              <p>{error}</p>
              {onOpenManual && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenManual();
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold underline cursor-pointer"
                >
                  <Icon name="edit" size={14} />
                  {t('Usar alta manual', 'Use manual entry')}
                </button>
              )}
            </div>
          )}

          {duplicateMovement && (
            <div role="status" className="rounded-2xl bg-durazno-soft px-4 py-3 text-xs sm:text-sm text-durazno-ink flex items-start gap-2">
              <Icon name="warning" size={18} className="shrink-0 mt-0.5" />
              <span>
                {t(
                  'Este recibo se parece a una compra ya confirmada recientemente. Revisa antes de sumar de nuevo.',
                  'This receipt matches a recently confirmed purchase. Double-check before adding it again.',
                )}
              </span>
            </div>
          )}

          {warnings.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {t('Avisos:', 'Notes:')} {warnings.join(' · ')}
            </p>
          )}

          {/* Reconciled editable candidates */}
          {rows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  {t('Candidatos detectados', 'Detected candidates')} ({selectedCount}/{rows.length})
                </h3>
                {mode === 'kitchen' && (
                  <span className="text-xs text-muted-foreground">
                    {t('Lo que no aparece en la foto no se borra.', 'Unseen items are never removed.')}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {rows.map((row) => (
                  <div
                    key={row.id}
                    className={`rounded-2xl border p-3 space-y-2 transition-colors ${
                      row.selected ? 'border-primary/40 bg-card' : 'border-border-separator bg-muted/30 opacity-85'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                        aria-label={t(`Incluir ${row.name}`, `Include ${row.name}`)}
                        className="mt-1 size-4 shrink-0 accent-primary"
                      />
                      <div className="min-w-0 flex-1 space-y-2">
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) => updateRow(row.id, { name: e.target.value })}
                          aria-label={t('Nombre del producto', 'Item name')}
                          className="w-full min-h-9 rounded-xl bg-muted px-3 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                        />
                        <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                          {row.matchedPantry && (
                            <span className="rounded-full bg-verde-soft px-2 py-0.5 text-verde-ink">
                              {t('En cocina', 'In kitchen')}: {row.matchedPantry.name}
                            </span>
                          )}
                          {row.matchedCheckedShopping && (
                            <span className="rounded-full bg-agua-soft px-2 py-0.5 text-agua-ink">
                              {t('Marcado en compras', 'Checked in shopping')}
                            </span>
                          )}
                          {row.uncertain && (
                            <span className="rounded-full bg-durazno-soft px-2 py-0.5 text-durazno-ink">
                              {t('Dudoso · revisar', 'Uncertain · review')}
                            </span>
                          )}
                          {row.isNonFood && (
                            <span className="rounded-full bg-lila-soft px-2 py-0.5 text-lila-ink">
                              {t('Higiene · privado', 'Hygiene · private')}
                            </span>
                          )}
                          {row.needsQtyReview && row.confirmQty === null && (
                            <span className="rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
                              {t('Cantidad no legible', 'Qty unreadable')}
                            </span>
                          )}
                        </div>
                        {row.note && <p className="text-xs text-muted-foreground">{row.note}</p>}

                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder={t('Cant.', 'Qty')}
                            value={row.confirmQty ?? ''}
                            onChange={(e) =>
                              updateRow(row.id, {
                                confirmQty: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            aria-label={t('Cantidad', 'Quantity')}
                            className="min-h-9 rounded-xl bg-muted px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                          />
                          <select
                            value={row.confirmUnit ?? ''}
                            onChange={(e) => updateRow(row.id, { confirmUnit: e.target.value || null })}
                            aria-label={t('Unidad', 'Unit')}
                            className="min-h-9 rounded-xl bg-muted px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                          >
                            <option value="">{t('Sin unidad', 'No unit')}</option>
                            {PANTRY_UNITS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                          {!row.isNonFood ? (
                            <select
                              value={row.location ?? ''}
                              onChange={(e) =>
                                updateRow(row.id, {
                                  location: (e.target.value || null) as PantryLocation | null,
                                })
                              }
                              aria-label={t('Ubicación', 'Location')}
                              className="min-h-9 rounded-xl bg-muted px-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                            >
                              <option value="">{t('Sin ubicar', 'No location')}</option>
                              {PANTRY_LOCATIONS.map((loc) => (
                                <option key={loc} value={loc}>
                                  {isEs ? LOCATION_LABELS[loc].es : LOCATION_LABELS[loc].en}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="flex items-center justify-center rounded-xl bg-lila-soft/60 px-2 text-[11px] font-semibold text-lila-ink">
                              {t('A Compras', 'To Shopping')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {analyzedOnce && rows.length === 0 && !error && (
            <p className="text-xs text-muted-foreground text-center py-2">
              {t('Sin productos para confirmar.', 'No items to confirm.')}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-separator px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-full border border-border-separator px-5 text-sm font-semibold text-foreground hover:bg-muted cursor-pointer"
          >
            {t('Cancelar', 'Cancel')}
          </button>
          {rows.length > 0 && (
            <button
              type="button"
              disabled={saving || selectedCount === 0}
              onClick={handleConfirmBatch}
              className="min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {saving
                ? t('Guardando…', 'Saving…')
                : mode === 'receipt'
                  ? t(`Confirmar compra (${selectedCount})`, `Confirm purchase (${selectedCount})`)
                  : t(`Confirmar visibles (${selectedCount})`, `Confirm visible (${selectedCount})`)}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
};
