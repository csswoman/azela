'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import type { Medication } from '@/hooks/useMedications';
import { instructionLabel } from '@/lib/medications/schedule';
import { focusRing, onSolid, type Lang } from './logVisuals';

interface DoseCapsulesProps {
  lang: Lang;
  doses: { med: Medication; time: string }[];
  isTaken: (medicationId: string, time: string) => boolean;
  disabled: boolean;
  onToggle: (medicationId: string, time: string, taken: boolean) => void;
}

/** Each dose is a two-part capsule: the time on one half, the medication on the other. Green once taken. */
export const DoseCapsules: React.FC<DoseCapsulesProps> = ({ lang, doses, isTaken, disabled, onToggle }) => (
  <ul className="grid gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(250px,1fr))]">
    {doses.map(({ med, time }) => {
      const taken = isTaken(med.id, time);
      const instruction = instructionLabel(med.time_instructions?.[time], lang);
      const detail = [med.dose, instruction?.toLowerCase()].filter(Boolean).join(', ');
      return (
        <li key={`${med.id}-${time}`}>
          <button type="button" disabled={disabled} aria-pressed={taken} aria-label={`${med.name} ${time}${detail ? `, ${detail}` : ''}`} onClick={() => onToggle(med.id, time, !taken)}
            className={`flex min-h-[68px] w-full cursor-pointer items-stretch overflow-hidden rounded-full text-left transition-colors disabled:cursor-default ${focusRing} ${taken ? 'bg-verde-soft' : 'bg-secondary hover:bg-segmented'}`}>
            <span className={`grid w-[34%] max-w-[120px] shrink-0 place-content-center text-xl font-semibold tracking-[-0.03em] tabular-nums transition-colors ${taken ? `bg-verde ${onSolid}` : 'bg-rosa/40 text-foreground'}`}>{time}</span>
            <span className="flex min-w-0 flex-1 flex-col justify-center py-1.5 pl-3.5 pr-1">
              <span className="text-[15px] font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">{med.name}</span>
              {detail && <span className="mt-0.5 text-[13px] leading-tight text-muted-foreground">{detail}</span>}
            </span>
            <span className={`mr-4 grid size-[30px] shrink-0 place-items-center self-center rounded-full ${taken ? `bg-verde ${onSolid}` : 'border-2 border-muted-foreground'}`}>{taken && <Icon name="check" size={18} weight="bold" />}</span>
          </button>
        </li>
      );
    })}
  </ul>
);
