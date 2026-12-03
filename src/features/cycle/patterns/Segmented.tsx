import React from 'react';
import { Icon } from '@/components/ui/Icon';

interface SegmentedProps<T extends string | number> {
  label: string;
  value: T;
  options: { value: T; label: string; icon?: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Pill-shaped single choice (radiogroup) with arrow-key navigation. */
export function Segmented<T extends string | number>({ label, value, options, onChange, className = '' }: SegmentedProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`inline-flex items-center gap-1 rounded-full p-1 ${className}`}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const i = options.findIndex((o) => o.value === value);
        const next = options[(i + step + options.length) % options.length];
        onChange(next.value);
        e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus({ preventScroll: true });
      }}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            data-value={o.value}
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={`h-10 px-4 rounded-full inline-flex items-center gap-2 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              active ? 'bg-foreground text-background font-semibold' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {o.icon && <Icon name={o.icon} size={18} weight={active ? 'fill' : 'regular'} />}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
