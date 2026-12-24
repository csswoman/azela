'use client';

import React, { useId } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { MeasureKey, ProgressPoint } from '@/lib/body/progress';
import { BodySilhouette } from './BodySilhouette';
import { fmtNum, measureLabel } from './measureText';

/** Where each measure is taken: side of its button, height of the button, and the tape on the body. */
const SPOTS: { key: Exclude<MeasureKey, 'weight_kg'>; side: 'left' | 'right'; top: number; x: number; y: number; r: number }[] = [
  { key: 'chest_cm', side: 'left', top: 122, x: 220, y: 122, r: 57 },
  { key: 'arm_cm', side: 'right', top: 122, x: 299, y: 142, r: 13 },
  { key: 'abdomen_cm', side: 'left', top: 226, x: 220, y: 226, r: 63 },
  { key: 'waist_cm', side: 'right', top: 190, x: 220, y: 186, r: 46 },
  { key: 'thigh_cm', side: 'left', top: 330, x: 184, y: 336, r: 35 },
  { key: 'hip_cm', side: 'right', top: 272, x: 220, y: 268, r: 72 },
];

interface Props {
  isEn: boolean;
  series: Record<MeasureKey, ProgressPoint[]>;
  selected: MeasureKey;
  onSelect: (key: MeasureKey) => void;
  /** The current weight was read from Health Connect. */
  weightFromHealth: boolean;
  className?: string;
}

/** Latest value of each measure on the body. Choosing one shows how it changed. */
export const MeasureFigure: React.FC<Props> = ({ isEn, series, selected, onSelect, weightFromHealth, className = '' }) => {
  const id = useId();
  const latest = (key: MeasureKey) => series[key].at(-1)?.value;
  const add = isEn ? 'Add' : 'Añadir';
  const weight = latest('weight_kg');
  const onWeight = selected === 'weight_kg';

  return (
    <section aria-labelledby={id} className={`rounded-card bg-rosa-soft p-5 sm:p-6 min-w-0 flex flex-col gap-4 ${className}`}>
      <h2 id={id} className="text-xl font-semibold tracking-tight text-foreground">{isEn ? 'Your measurements' : 'Tus medidas'}</h2>
      <div role="group" aria-labelledby={id} className="contents">
        <div className="relative m-auto aspect-[440/410] w-full max-w-[440px]">
          <svg viewBox="0 0 440 410" aria-hidden="true" className="absolute inset-0 size-full">
            <BodySilhouette fill="color-mix(in oklab, var(--rosa) 38%, var(--card))" />
            {SPOTS.map((s) => {
              const on = selected === s.key;
              const color = on ? 'var(--foreground)' : 'var(--vino)';
              const left = s.side === 'left';
              return (
                <g key={s.key} stroke={color} fill="none">
                  <path d={`M${s.x - s.r} ${s.y}Q${s.x} ${s.y + s.r * 0.24} ${s.x + s.r} ${s.y}`} strokeWidth={on ? 5 : 2.5} strokeLinecap="round" strokeDasharray={on ? undefined : '1 6'} />
                  <path d={`M${left ? s.x - s.r : s.x + s.r} ${s.y}L${left ? 92 : 348} ${s.top}`} strokeWidth={on ? 2 : 1} opacity={on ? 1 : 0.45} />
                </g>
              );
            })}
          </svg>
          {SPOTS.map((s) => {
            const value = latest(s.key);
            const on = selected === s.key;
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={on}
                onClick={() => onSelect(s.key)}
                style={{ top: `${(s.top / 410) * 100}%` }}
                className={`absolute w-[21%] min-w-[4.75rem] min-h-[3.125rem] -translate-y-1/2 rounded-2xl px-2 py-1 text-[13px] leading-tight transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${s.side === 'left' ? 'left-0 text-left' : 'right-0 text-right'} ${on ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-card'}`}
              >
                {measureLabel(s.key, isEn)}
                <b className={`block text-[17px] font-semibold tracking-tight whitespace-nowrap tabular-nums ${on ? '' : 'text-foreground'}`}>{value != null ? `${fmtNum(value, isEn)} cm` : add}</b>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-pressed={onWeight}
          onClick={() => onSelect('weight_kg')}
          className={`flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${onWeight ? 'bg-foreground text-background' : 'bg-card text-muted-foreground'}`}
        >
          <span className="flex items-center gap-2.5">
            <Icon name="monitor_weight" size={22} />
            <span>{measureLabel('weight_kg', isEn)}{weight != null && weightFromHealth && <span className="block text-[13px]">Health Connect</span>}</span>
          </span>
          <b className={`text-3xl font-semibold leading-none tracking-tight tabular-nums ${onWeight ? '' : 'text-foreground'}`}>{weight != null ? `${fmtNum(weight, isEn)} kg` : add}</b>
        </button>
      </div>
    </section>
  );
};
