'use client';

import React from 'react';

/** One choice out of a few, all in view. Slides sideways when the labels do not fit. */
export function SegmentedControl<T extends string>({ label, value, options, onChange, dense = false, className = '' }: {
  label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void;
  /** Less side padding, for narrow columns. */
  dense?: boolean; className?: string;
}) {
  return (
    <div className={`max-w-full overflow-x-auto scrollbar-hide rounded-full bg-segmented ${className}`}>
      <div role="group" aria-label={label} className="flex min-w-max gap-0.5 p-1">
        {options.map((o) => (
          <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
            className={`flex-1 min-h-11 ${dense ? 'px-2.5' : 'px-3 sm:px-4'} rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer ${value === o.id ? 'bg-foreground text-background font-semibold' : 'font-medium text-foreground hover:bg-card/60'}`}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
