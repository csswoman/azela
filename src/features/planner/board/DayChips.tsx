'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { primaryBtn } from '@/components/ui/classes';
import type { DayInfo } from './dayInfo';
import { onSolid } from './look';

interface Props {
  days: DayInfo[];
  /** What each day already has in this slot, by date. */
  taken: Record<string, string | undefined>;
  isEs: boolean;
  /** Days picked; leave out when a tap acts right away. */
  selected?: Set<string>;
  disabledDay?: string;
  busy?: boolean;
  onPick: (date: string) => void;
}

/** The seven days of the week as buttons. A dot marks the ones that already have something. */
export const DayChips: React.FC<Props> = ({ days, taken, isEs, selected, disabledDay, busy, onPick }) => (
  <div role="group" aria-label={isEs ? 'Días' : 'Days'} className="flex gap-1.5">
    {days.map((d) => {
      const on = !!selected?.has(d.iso);
      const has = taken[d.iso];
      return (
        <button key={d.iso} type="button" disabled={busy || disabledDay === d.iso} aria-pressed={selected ? on : undefined} onClick={() => onPick(d.iso)}
          aria-label={`${d.label}${has ? (isEs ? `, ya tiene ${has}` : `, already has ${has}`) : ''}`}
          className={`relative min-h-[52px] min-w-0 max-w-14 flex-1 rounded-[18px] pb-1.5 text-[13px] leading-tight transition-colors cursor-pointer disabled:cursor-default disabled:opacity-35 ${on ? `bg-rosa ${onSolid}` : 'bg-secondary text-muted-foreground hover:bg-segmented'}`}>
          {d.short}
          <span className={`block text-base font-semibold tabular-nums ${on ? '' : 'text-foreground'}`}>{d.number}</span>
          {has && <span aria-hidden className={`absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full ${on ? 'bg-current' : 'bg-durazno'}`} />}
        </button>
      );
    })}
  </div>
);

/** Bottom of the pickers: what was chosen, on which days, and the button that adds it. */
export const PickFooter: React.FC<Omit<Props, 'selected' | 'onPick'> & {
  selected: Set<string>; onChange: (next: Set<string>) => void;
  /** Name of what was chosen; empty while nothing is. */
  chosen: string;
  /** What to ask for while nothing is chosen. */
  missing: string;
  onConfirm: () => void;
}> = ({ selected, onChange, chosen, missing, onConfirm, ...chips }) => {
  const { isEs, taken } = chips;
  const n = selected.size;
  const replaced = [...selected].filter((d) => taken[d]).length;
  const toggle = (date: string) => {
    const next = new Set(selected);
    if (next.has(date)) next.delete(date); else next.add(date);
    onChange(next);
  };
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-0 flex-[999_1_300px]">
        <p aria-live="polite" className="mb-2 text-sm text-foreground text-pretty">
          {chosen && <strong className="font-semibold">{chosen}. </strong>}
          {isEs ? '¿Qué días?' : 'Which days?'}
          {replaced > 0 && <span className="text-muted-foreground"> {isEs
            ? replaced === 1 ? 'El día con punto ya tiene algo y se reemplaza.' : 'Los días con punto ya tienen algo y se reemplazan.'
            : replaced === 1 ? 'The day with a dot already has something, which gets replaced.' : 'Days with a dot already have something, which gets replaced.'}</span>}
        </p>
        <DayChips {...chips} selected={selected} onPick={toggle} />
      </div>
      <button type="button" disabled={!chosen || n === 0 || chips.busy} onClick={onConfirm} className={`${primaryBtn} min-h-[52px] flex-[1_1_208px]`}>
        {!chosen ? missing : n === 0 ? (isEs ? 'Elige un día' : 'Pick a day')
          : isEs ? `Añadir a ${n} ${n === 1 ? 'día' : 'días'}` : `Add to ${n} ${n === 1 ? 'day' : 'days'}`}
      </button>
    </div>
  );
};

export const pickerSearch = 'w-full min-h-12 rounded-full bg-secondary pl-11 pr-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary';
export const pickerChip = (on: boolean) =>
  `inline-flex shrink-0 items-center gap-1.5 min-h-11 px-4 rounded-full text-sm whitespace-nowrap transition-colors cursor-pointer ${on ? `bg-rosa font-semibold ${onSolid}` : 'bg-secondary font-medium text-foreground hover:bg-segmented'}`;
export const pickerRow = 'flex gap-2 overflow-x-auto scrollbar-hide -mx-4 px-4 sm:-mx-6 sm:px-6';

/** Card with a picture for the recipe and video grids. */
export const PickCard: React.FC<{ photo: React.ReactNode; title: string; detail?: string; selected: boolean; onClick: () => void }> = ({ photo, title, detail, selected, onClick }) => (
  <button type="button" aria-pressed={selected} onClick={onClick} className="group block w-full rounded-3xl text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
    <span className={`relative mb-2 block rounded-3xl ${selected ? 'ring-[3px] ring-rosa ring-offset-[3px] ring-offset-card' : ''}`}>
      {photo}
      {selected && <span aria-hidden className={`absolute right-2.5 top-2.5 grid size-8 place-items-center rounded-full bg-rosa ${onSolid}`}><Icon name="check" size={17} weight="bold" /></span>}
    </span>
    <span className="block text-[15px] font-semibold leading-tight text-foreground line-clamp-3">{title}</span>
    {detail && <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{detail}</span>}
  </button>
);
