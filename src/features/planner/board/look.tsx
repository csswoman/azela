'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { BoardSlot } from '@/lib/planner/weekBoard';

/** Each slot keeps one colour everywhere: its petal, its icon and its row. */
export const SLOT: Record<BoardSlot, { es: string; en: string; icon: string; soft: string; ink: string; color: string }> = {
  workout: { es: 'Entreno', en: 'Workout', icon: 'fitness_center', soft: 'bg-lila-soft', ink: 'text-lila-ink', color: 'var(--lila)' },
  breakfast: { es: 'Desayuno', en: 'Breakfast', icon: 'free_breakfast', soft: 'bg-durazno-soft', ink: 'text-durazno-ink', color: 'var(--durazno)' },
  lunch: { es: 'Almuerzo', en: 'Lunch', icon: 'restaurant', soft: 'bg-rosa-soft', ink: 'text-vino', color: 'var(--rosa)' },
  snack: { es: 'Merienda', en: 'Snack', icon: 'cookie', soft: 'bg-verde-soft-alt', ink: 'text-verde-ink', color: 'var(--verde)' },
  dinner: { es: 'Cena', en: 'Dinner', icon: 'soup_kitchen', soft: 'bg-agua-soft', ink: 'text-agua-ink', color: 'var(--agua)' },
};

export const slotName = (slot: BoardSlot, isEs: boolean) => SLOT[slot][isEs ? 'es' : 'en'];

/** Check drawn over a finished item. Dark ink on the light pastel of dark mode. */
export const onSolid = 'text-white dark:text-[#2A1A22]';

/** Picture of a planned item. Without one, or if it fails to load, the slot's icon on its colour. */
export const SlotPhoto: React.FC<{ src?: string | null; slot: BoardSlot; icon?: string; iconSize?: number; className?: string }> = ({ src, slot, icon, iconSize = 24, className = '' }) => {
  const [failed, setFailed] = useState<string | null>(null);
  const look = SLOT[slot];
  const show = src && failed !== src;
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center overflow-hidden ${show ? 'bg-secondary' : `${look.soft} ${look.ink}`} ${className}`}>
      {show
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(src)} className="size-full min-h-0 object-cover" />
        : <Icon name={icon ?? look.icon} size={iconSize} />}
    </span>
  );
};

export const SlotIcon: React.FC<{ slot: BoardSlot; className?: string; size?: number }> = ({ slot, className = 'size-11', size = 20 }) => (
  <span aria-hidden className={`grid shrink-0 place-items-center rounded-full ${SLOT[slot].soft} ${SLOT[slot].ink} ${className}`}>
    <Icon name={SLOT[slot].icon} size={size} />
  </span>
);

export const DoneMark: React.FC<{ className?: string; size?: number }> = ({ className = 'size-7', size = 15 }) => (
  <span aria-hidden className={`absolute grid place-items-center rounded-full bg-verde ${onSolid} ${className}`}><Icon name="check" size={size} weight="bold" /></span>
);

/** Row with an icon, a title and a line of detail, for lists of choices. */
export const OptionRow: React.FC<{
  icon: string; soft: string; ink: string; title: string; detail?: string; onClick: () => void;
  selected?: boolean; disabled?: boolean;
}> = ({ icon, soft, ink, title, detail, onClick, selected, disabled }) => (
  <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected}
    className={`grid w-full grid-cols-[48px_minmax(0,1fr)] items-center gap-3.5 rounded-[26px] p-2.5 pr-4 text-left transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 ${selected ? 'bg-rosa-soft ring-2 ring-inset ring-rosa' : 'bg-secondary hover:bg-segmented'}`}>
    <span aria-hidden className={`grid size-12 place-items-center rounded-full ${selected ? 'bg-card' : soft} ${ink}`}><Icon name={icon} size={22} /></span>
    <span className="min-w-0">
      <span className="block font-semibold leading-snug text-foreground">{title}</span>
      {detail && <span className="block text-sm leading-snug text-muted-foreground">{detail}</span>}
    </span>
  </button>
);
