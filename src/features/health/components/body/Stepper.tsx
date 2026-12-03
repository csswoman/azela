'use client';

import React, { useId, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { parseNum } from '@/features/health/pmos/shared';

interface StepperProps {
  label: React.ReactNode;
  /** Accessible name for the value and the buttons, e.g. "Peso". */
  name: string;
  value: number | null;
  onChange: (value: number | null) => void;
  step: number;
  min: number;
  max: number;
  unit: string;
  /** Value used by + / − when there is none yet. */
  startValue: number;
  /** Shown when value is null, e.g. "Sin meta". */
  emptyLabel?: string;
  /** Going below `min` with − clears the value instead of stopping (optional goals). */
  clearBelowMin?: boolean;
  decimals?: number;
  isEn: boolean;
  /** Shows a remove button at the end of the row. */
  onRemove?: () => void;
  removeLabel?: string;
  /** 'row': label inside a full-width pill. 'split': label on the left, compact pill on the right. */
  layout?: 'row' | 'split';
  /** Extra text after the label, e.g. "opcional". */
  hint?: string;
}

const stepBtn =
  'size-10 shrink-0 rounded-full bg-card shadow-xs hover:bg-accent text-foreground inline-flex items-center justify-center transition-colors disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';

const round = (n: number, decimals: number) => Math.round(n * 10 ** decimals) / 10 ** decimals;

/** Pill row with a label and − value + controls; the value can also be typed. */
export const Stepper: React.FC<StepperProps> = ({
  label, name, value, onChange, step, min, max, unit, startValue, emptyLabel, clearBelowMin, decimals = 1, isEn, onRemove, removeLabel, layout = 'row', hint,
}) => {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const fmt = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const clamp = (n: number) => Math.max(min, Math.min(max, round(n, decimals)));

  const bump = (dir: 1 | -1) => {
    if (value == null) { onChange(clamp(startValue)); return; }
    const next = round(value + dir * step, decimals);
    if (next < min && clearBelowMin) { onChange(null); return; }
    onChange(clamp(next));
  };

  const commit = () => {
    if (draft == null) return;
    const n = parseNum(draft);
    onChange(n == null ? (clearBelowMin || draft.trim() === '' ? null : value) : clamp(n));
    setDraft(null);
  };

  const shown = draft ?? (value == null ? '' : fmt(value));

  const split = layout === 'split';
  return (
    <div className={`flex items-center justify-between gap-2 min-w-0 ${split ? 'flex-wrap' : 'rounded-full bg-secondary p-1.5 pl-5'}`}>
      <label htmlFor={id} className={split ? 'text-base font-semibold text-foreground' : 'text-base text-muted-foreground truncate'}>
        {label}
        {hint && <span className="ml-2 text-sm font-normal text-muted-foreground">{hint}</span>}
      </label>
      <div className={`flex items-center gap-1 shrink-0 ${split ? 'rounded-full bg-secondary p-1.5' : ''}`}>
        <button
          type="button"
          onClick={() => bump(-1)}
          disabled={value == null || (!clearBelowMin && value <= min)}
          aria-label={isEn ? `Decrease ${name}` : `Disminuir ${name.toLowerCase()}`}
          className={stepBtn}
        >
          <Icon name="remove" size={16} weight="bold" />
        </button>
        <span className="flex items-baseline justify-center gap-1 px-1 min-w-[5.5rem]">
          <input
            id={id}
            type="text"
            inputMode="decimal"
            value={shown}
            placeholder={emptyLabel ?? '—'}
            onFocus={() => setDraft(value == null ? '' : String(value).replace('.', isEn ? '.' : ','))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
            className={`${value == null && draft == null && emptyLabel ? 'w-20 text-center' : 'w-14 text-right'} min-w-0 bg-transparent text-base font-semibold text-foreground tabular-nums placeholder:text-foreground rounded focus:outline-none focus:ring-2 focus:ring-primary`}
          />
          {(value != null || draft != null || !emptyLabel) && <span className="text-base font-semibold text-foreground">{unit}</span>}
        </span>
        <button
          type="button"
          onClick={() => bump(1)}
          disabled={value != null && value >= max}
          aria-label={isEn ? `Increase ${name}` : `Aumentar ${name.toLowerCase()}`}
          className={stepBtn}
        >
          <Icon name="add" size={16} weight="bold" />
        </button>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel}
            title={removeLabel}
            className="size-10 shrink-0 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent inline-flex items-center justify-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            <Icon name="close" size={16} weight="bold" />
          </button>
        )}
      </div>
    </div>
  );
};
