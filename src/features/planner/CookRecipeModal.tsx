'use client';

import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import {
  prepareCookUsage,
  type CookUsageRow,
  type InventoryMovementEntry,
  type ShoppingPantryInput,
} from '@/lib/planner/shopping';

interface CookRecipeModalProps {
  isEs: boolean;
  title: string;
  ingredients: string[];
  pantry: ShoppingPantryInput[];
  today: string;
  factor?: number;
  onConfirm: (entries: InventoryMovementEntry[], operationId: string) => Promise<void>;
  onClose: () => void;
}

export const CookRecipeModal: React.FC<CookRecipeModalProps> = ({
  isEs,
  title,
  ingredients,
  pantry,
  today,
  factor = 1,
  onConfirm,
  onClose,
}) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const initialRows = useMemo(
    () => prepareCookUsage(ingredients, pantry, factor, today),
    [ingredients, pantry, factor, today],
  );
  const [rows, setRows] = useState<CookUsageRow[]>(initialRows);
  const [busy, setBusy] = useState(false);
  const [opId] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? `cook-${crypto.randomUUID()}`
      : `cook-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  );

  const handleConfirm = async () => {
    const entries: InventoryMovementEntry[] = rows
      .filter((r) => r.deductQty > 0 && r.pantryName)
      .map((r) => ({
        name: r.pantryName!,
        itemKey: r.key,
        deltaQty: -Math.abs(r.deductQty),
        unit: r.unit === 'unit' ? 'u' : r.unit,
        location: null,
      }));
    if (entries.length === 0) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await onConfirm(entries, opId);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={t('Preparé esta receta', 'I cooked this recipe')}
      onClick={onClose}
    >
      <div
        className="bg-card border border-border-separator sm:rounded-card rounded-t-card w-full max-w-lg max-h-[88dvh] overflow-y-auto p-5 flex flex-col gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">{t('Preparé esta receta', 'I cooked this recipe')}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Cerrar', 'Close')}
            className="grid size-10 place-items-center rounded-full bg-muted text-foreground cursor-pointer"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          {t(
            'Confirma solo lo que usaste. No descontamos cantidades desconocidas ni dejamos existencias en negativo. Registrar «Comí una porción» sigue separado.',
            'Confirm only what you used. Unknown quantities are never auto-deducted and stock never goes negative. Logging "I ate a serving" stays separate.',
          )}
        </p>

        <ul className="flex flex-col gap-2">
          {rows.map((row, idx) => (
            <li key={row.key} className="rounded-2xl bg-muted p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-medium text-foreground block truncate">{row.label}</span>
                <span className="text-xs text-muted-foreground">
                  {row.haveQty != null
                    ? t(`En casa: ${row.haveQty} ${row.unit === 'unit' ? 'u' : row.unit ?? ''}`, `On hand: ${row.haveQty} ${row.unit === 'unit' ? 'pc' : row.unit ?? ''}`)
                    : row.pantryName
                      ? t('Cantidad desconocida · no se descuenta solo', 'Unknown quantity · manual only')
                      : t('No encontrado en tu cocina', 'Not found in your kitchen')}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="0"
                  max={row.haveQty != null ? row.haveQty : undefined}
                  step="any"
                  disabled={!row.pantryName}
                  value={row.deductQty}
                  onChange={(e) => {
                    const val = Math.max(0, Number(e.target.value) || 0);
                    const capped = row.haveQty != null ? Math.min(row.haveQty, val) : val;
                    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, deductQty: capped } : r)));
                  }}
                  aria-label={t(`Descontar ${row.label}`, `Deduct ${row.label}`)}
                  className="w-20 min-h-10 px-2.5 rounded-full bg-card text-xs text-foreground tabular-nums text-right disabled:opacity-50"
                />
                <span className="text-xs text-muted-foreground w-8">
                  {row.unit === 'unit' ? 'u' : row.unit ?? ''}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 px-4 rounded-full bg-muted text-sm font-semibold text-foreground cursor-pointer"
          >
            {t('Cancelar', 'Cancel')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 cursor-pointer"
          >
            {busy ? t('Guardando…', 'Saving…') : t('Confirmar uso', 'Confirm usage')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
