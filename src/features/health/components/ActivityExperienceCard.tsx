'use client';

import React, { useMemo } from 'react';
import { computeActivityExperience, type ExperienceGroupKey } from '@/lib/exercise/adaptiveMovement';
import type { WorkoutLog } from '@/hooks/useWorkoutLogs';
import { FEELINGS, feelingLabel } from './journal/shared';
import { Glyph, TintIcon, card, type Tint } from './movement/ui';

const GROUP_STYLE: Record<ExperienceGroupKey, { icon: string; tint: Tint; es: string; en: string }> = {
  strength: { icon: 'fitness_center', tint: 'lila', es: 'Fuerza', en: 'Strength' },
  walk: { icon: 'directions_walk', tint: 'verde', es: 'Caminata', en: 'Walk' },
  mobility: { icon: 'self_improvement', tint: 'rosa', es: 'Yoga y movilidad', en: 'Yoga & mobility' },
  cardio: { icon: 'directions_run', tint: 'durazno', es: 'Cardio', en: 'Cardio' },
  dance: { icon: 'music_note', tint: 'rosa', es: 'Baile', en: 'Dance' },
  other: { icon: 'more_horiz', tint: 'plain', es: 'Otro', en: 'Other' },
};

/** Activities placed over a five-face scale by how they usually felt. */
export const ActivityExperienceCard: React.FC<{ logs: WorkoutLog[]; isEs: boolean }> = ({ logs, isEs }) => {
  const summary = useMemo(() => computeActivityExperience(logs, 3), [logs]);
  const withEnergy = summary.items.filter((i) => i.avgEnergyBefore != null && i.avgEnergyAfter != null);
  const num = (n: number) => n.toLocaleString(isEs ? 'es' : 'en');
  return (
    <section aria-labelledby="feels-title" className={`${card} flex flex-col gap-4 min-w-0`}>
      <h2 id="feels-title" className="text-xl font-semibold tracking-tight text-foreground">{isEs ? 'Qué te sienta mejor' : 'What feels best for you'}</h2>
      {!summary.enoughData ? (
        <p className="text-sm text-muted-foreground text-pretty max-w-prose">
          {isEs
            ? `Cuando registres al menos ${summary.minRequired} entrenamientos con cómo te sentiste (llevas ${summary.totalLogs}), verás aquí cuáles te sientan mejor.`
            : `Once you log at least ${summary.minRequired} workouts with how you felt (${summary.totalLogs} so far), you will see here which ones feel best.`}
        </p>
      ) : (
        <ol className="grid grid-cols-5 gap-1 items-end text-center">
          {FEELINGS.map((f) => {
            const here = summary.items.filter((i) => Math.min(5, Math.max(1, Math.round(i.avgFeeling))) === f.value);
            return (
              <li key={f.value} className="flex flex-col items-center gap-2 min-w-0">
                {here.map((i) => (
                  <div key={i.key} className="flex flex-col items-center gap-1 w-full">
                    <TintIcon icon={GROUP_STYLE[i.key].icon} tint={GROUP_STYLE[i.key].tint} />
                    <span className="text-xs sm:text-sm font-semibold text-foreground leading-tight">{GROUP_STYLE[i.key][isEs ? 'es' : 'en']}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{i.count} {i.count === 1 ? (isEs ? 'vez' : 'time') : (isEs ? 'veces' : 'times')}</span>
                  </div>
                ))}
                <span className={`flex flex-col items-center gap-0.5 pt-1 text-xs ${here.length ? 'text-vino font-semibold' : 'text-muted-foreground'}`}>
                  <Glyph name={f.icon} className="!text-3xl" />
                  {feelingLabel(f.value, isEs)}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {summary.enoughData && withEnergy.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-sm text-foreground">
          {withEnergy.map((i) => (
            <li key={i.key} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-secondary tabular-nums">
              <Glyph name="bolt" className="!text-lg text-durazno-ink" />
              {GROUP_STYLE[i.key][isEs ? 'es' : 'en']}: {isEs ? `energía de ${num(i.avgEnergyBefore!)} a ${num(i.avgEnergyAfter!)}` : `energy from ${num(i.avgEnergyBefore!)} to ${num(i.avgEnergyAfter!)}`}
            </li>
          ))}
        </ul>
      )}
      {summary.enoughData && <p className="text-sm text-muted-foreground">{isEs ? 'Sale de tus propios registros. No demuestra una causa.' : 'It comes from your own logs. It does not prove a cause.'}</p>}
    </section>
  );
};

export default ActivityExperienceCard;
