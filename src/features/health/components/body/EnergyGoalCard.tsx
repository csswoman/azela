'use client';

import React, { useId, useState } from 'react';
import type { BodyProfile } from '@/hooks/useBodyProfile';
import { MIN_DAILY_CALORIES } from '@/lib/body/goals';
import { Icon } from '@/components/ui/Icon';
import { parseNum } from '@/features/health/pmos/shared';

const MAX = 4000;
const STEP = 50;
/** Where + and − start when there is no goal yet. */
const FIRST = 1800;
const ARC = 'M20 130A110 110 0 0 1 240 130';
const round = 'grid size-[3.25rem] place-items-center rounded-full bg-card text-foreground transition-colors hover:bg-segmented cursor-pointer disabled:opacity-40 disabled:cursor-default';

/** Optional daily calories, as a dial. The number can also be typed. */
export const EnergyGoalCard: React.FC<{
  isEn: boolean; value: number | null; saveProfile: (patch: Partial<BodyProfile>) => Promise<boolean>; className?: string;
}> = ({ isEn, value, saveProfile, className = '' }) => {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const number = (n: number) => n.toLocaleString(isEn ? 'en-US' : 'es-ES', { useGrouping: true, minimumFractionDigits: 0 }).replace(/^(\d)(\d{3})$/, isEn ? '$1,$2' : '$1.$2');

  const save = async (next: number | null) => {
    if (next === value) return;
    setFailed(!(await saveProfile({ calorieGoal: next })));
  };
  const bump = (d: number) => {
    if (value == null) { void save(FIRST); return; }
    const next = value + d;
    void save(next < MIN_DAILY_CALORIES ? null : Math.min(MAX, next));
  };
  const commit = () => {
    if (draft == null) return;
    const typed = parseNum(draft);
    setDraft(null);
    if (draft.trim() === '') void save(null);
    else if (typed != null) void save(Math.max(MIN_DAILY_CALORIES, Math.min(MAX, Math.round(typed))));
  };

  const share = value == null ? 0 : Math.min(1, (value - MIN_DAILY_CALORIES) / (MAX - MIN_DAILY_CALORIES));
  const angle = Math.PI * (1 - share);

  return (
    <section aria-labelledby={id} className={`rounded-card bg-durazno-soft p-5 sm:p-6 min-w-0 flex flex-col gap-4 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-xl font-semibold tracking-tight text-foreground">{isEn ? 'Daily energy goal' : 'Meta diaria de energía'}</h2>
        <span className="text-sm text-muted-foreground">{isEn ? 'Optional' : 'Opcional'}</span>
      </div>
      <div className="relative m-auto w-full max-w-[17.5rem]">
        <svg viewBox="0 0 260 144" aria-hidden="true" className="block w-full overflow-visible">
          <path d={ARC} fill="none" stroke="var(--card)" strokeWidth="16" strokeLinecap="round" />
          {value != null && (
            <>
              {share > 0 && <path d={ARC} fill="none" stroke="var(--durazno)" strokeWidth="16" strokeLinecap="round" pathLength={100} strokeDasharray={`${share * 100} 200`} />}
              <circle cx={130 + 110 * Math.cos(angle)} cy={130 - 110 * Math.sin(angle)} r="13" fill="var(--foreground)" stroke="var(--card)" strokeWidth="4" />
            </>
          )}
        </svg>
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center text-sm text-muted-foreground">
          <input
            aria-label={isEn ? 'Daily energy goal in kcal' : 'Meta diaria de energía en kcal'}
            type="text"
            inputMode="numeric"
            value={draft ?? (value == null ? '' : number(value))}
            placeholder={isEn ? 'No goal' : 'Sin meta'}
            onFocus={() => setDraft(value == null ? '' : String(value))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            className={`w-40 rounded-xl bg-transparent text-center font-semibold leading-tight tracking-tight text-foreground tabular-nums placeholder:text-foreground focus:outline-none focus:ring-2 focus:ring-primary ${value == null && draft == null ? 'text-2xl' : 'text-[2.5rem]'}`}
          />
          {value != null ? (isEn ? 'kcal a day' : 'kcal al día') : ' '}
        </div>
      </div>
      <div className="flex justify-center gap-3">
        <button type="button" onClick={() => bump(-STEP)} disabled={value == null} aria-label={isEn ? 'Decrease by 50 kcal' : 'Bajar 50 kcal'} className={round}><Icon name="remove" size={20} weight="bold" /></button>
        <button type="button" onClick={() => bump(STEP)} disabled={value != null && value >= MAX} aria-label={isEn ? 'Increase by 50 kcal' : 'Subir 50 kcal'} className={round}><Icon name="add" size={20} weight="bold" /></button>
      </div>
      <p role="status" className={`text-center text-sm text-pretty ${failed ? 'text-destructive' : 'text-muted-foreground'}`}>
        {failed
          ? isEn ? 'Could not save the goal.' : 'No se pudo guardar la meta.'
          : isEn
            ? `The minimum is ${number(MIN_DAILY_CALORIES)} kcal. Discuss lower targets with a health professional.`
            : `El mínimo es ${number(MIN_DAILY_CALORIES)} kcal. Consulta metas menores con un profesional de salud.`}
      </p>
    </section>
  );
};
