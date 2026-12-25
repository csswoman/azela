'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import type { WeekHabitOccurrence } from '@/lib/today/todayAgenda';

/** Habits of a day: tap one to mark it, or use its arrow to move it to another day just this once. */
export const HabitChips: React.FC<{
  isEs: boolean; habits: WeekHabitOccurrence[]; stacked?: boolean;
  onToggle: (occ: WeekHabitOccurrence) => void; onMove: (occ: WeekHabitOccurrence) => void;
}> = ({ isEs, habits, stacked, onToggle, onMove }) => (
  <ul className={stacked ? 'flex flex-col gap-1' : 'flex flex-wrap gap-1.5'}>
    {habits.map((occ) => (
      <li key={`${occ.habit.id}-${occ.originDate}`}
        className={`flex min-w-0 max-w-full items-center rounded-full transition-colors ${occ.done ? 'bg-verde-soft-alt text-verde-ink' : 'bg-secondary text-foreground'}`}>
        <button type="button" role="checkbox" aria-checked={occ.done} title={occ.habit.name}
          aria-label={isEs ? `Marcar ${occ.habit.name}` : `Mark ${occ.habit.name}`}
          onClick={() => onToggle(occ)}
          className={`flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-full text-left font-medium cursor-pointer ${stacked ? 'pl-2.5 text-[13px]' : 'pl-3.5 text-sm'}`}>
          <Icon name={occ.done ? 'check_circle' : 'circle'} size={stacked ? 16 : 18} weight={occ.done ? 'fill' : 'regular'} />
          <span className="truncate">{occ.habit.name}</span>
        </button>
        <button type="button" onClick={() => onMove(occ)}
          aria-label={isEs ? `Mover ${occ.habit.name} a otro día` : `Move ${occ.habit.name} to another day`}
          title={occ.moved ? (isEs ? 'Movido solo esta vez' : 'Moved just this once') : undefined}
          className={`grid min-h-11 shrink-0 place-items-center rounded-full cursor-pointer hover:text-vino ${stacked ? 'w-8' : 'w-10'} ${occ.moved ? 'text-vino' : 'text-muted-foreground'}`}>
          <Icon name="move_day" size={15} />
        </button>
      </li>
    ))}
  </ul>
);
