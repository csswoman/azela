'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { arcPath, pointOnCircle } from '@/lib/cycle/dailyLogView';
import { cardTitle, focusRing, onSolid, type Lang } from './logVisuals';

export interface SummaryItem {
  id: string;
  icon: string;
  /** Short name, shown while there is nothing logged. */
  label: string;
  /** Short value under the icon; null when not logged. */
  value: string | null;
  /** Full reading for screen readers. */
  description: string;
  tone: 'rosa' | 'durazno' | 'lila' | 'agua' | 'verde';
  onOpen: () => void;
}

/** Seven categories around a ring on wide screens, in a row elsewhere. Each one opens its card. */
export const SummaryRing: React.FC<{ lang: Lang; title: string; items: SummaryItem[]; status: React.ReactNode; note: string }> = ({ lang, title, items, status, note }) => {
  const n = items.length;
  const done = items.filter((i) => i.value).length;
  const of = lang === 'es' ? `de ${n}` : `of ${n}`;

  const button = (item: SummaryItem, className: string, style?: React.CSSProperties) => (
    <button key={item.id} type="button" onClick={item.onOpen} aria-label={item.description} style={{ '--c': `var(--${item.tone})`, ...style } as React.CSSProperties}
      className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl text-center text-[13px] leading-[1.15] ${focusRing} ${item.value ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'} ${className}`}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-full sm:size-11 ${item.value ? `bg-[var(--c)] ${onSolid}` : 'bg-secondary'}`}><Icon name={item.icon} size={20} /></span>
      <span className="hidden sm:block">{item.value ?? item.label}</span>
    </button>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="log-summary-title" className={cardTitle}>{title}</h2>
        <p className="text-sm text-muted-foreground xl:hidden"><b className="text-[28px] font-semibold leading-none tracking-[-0.04em] text-foreground tabular-nums">{done}</b> {of}</p>
      </div>

      <div className="mt-4 grid grid-cols-7 items-start xl:hidden">{items.map((i) => button(i, 'min-w-0'))}</div>

      <div className="relative mx-auto my-auto hidden h-[290px] w-[290px] xl:block">
        <svg viewBox="0 0 290 290" aria-hidden="true" fill="none" strokeWidth="9" strokeLinecap="round" className="absolute inset-0 size-full">
          {items.map((i, k) => (
            <path key={i.id} d={arcPath(145, 145, 54, (k - 0.5) / n + 0.018, (k + 0.5) / n - 0.018)} style={{ stroke: i.value ? `var(--${i.tone})` : 'var(--border-separator)' }} />
          ))}
        </svg>
        <p className="absolute inset-0 grid place-content-center text-center text-sm text-muted-foreground"><b className="text-4xl font-semibold leading-none tracking-[-0.04em] text-foreground tabular-nums">{done}</b>{of}</p>
        {items.map((i, k) => {
          const p = pointOnCircle(145, 138, 110, k / n);
          return button(i, 'absolute w-[84px] -translate-x-1/2', { left: p.x, top: p.y - 22 });
        })}
      </div>

      <div className="mt-4 flex flex-col gap-1 text-[13px] leading-snug text-muted-foreground">
        {status}
        <p className="text-[13px] leading-snug text-inherit">{note}</p>
      </div>
    </div>
  );
};
