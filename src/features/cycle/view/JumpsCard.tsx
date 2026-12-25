import React from 'react';
import { card } from '@/components/ui/classes';
import { onSolid } from '@/features/cycle/components/logVisuals';
import { MAX_REGULAR_DIFFERENCE, type VariabilityEvolution } from '@/lib/cycle/cycleAnalysis';
import { jumpScale } from '@/lib/cycle/cycleView';
import { daysText, fmtNum, signed, sub, Tile, title, type Lang } from './shared';

/** Change from one cycle to the next: the bigger the circle, the bigger the jump. */
export const JumpsCard: React.FC<{ lang: Lang; variability: VariabilityEvolution; className?: string }> = ({ lang, variability, className = '' }) => {
  const es = lang === 'es';
  const { steps, avgJump, maxJump, trend } = variability;
  const largest = Math.max(maxJump ?? 0, MAX_REGULAR_DIFFERENCE + 1);
  const heading = {
    decreasing: es ? 'Tu variabilidad ha bajado' : 'Your variability has narrowed',
    increasing: es ? 'Tus ciclos han variado más' : 'Your cycles have varied more',
    stable: es ? 'Tu variabilidad sigue parecida' : 'Your variability stays about the same',
    notEnough: es ? 'Tu variabilidad' : 'Your variability',
  }[trend];
  return (
    <section className={`${card} flex min-w-0 flex-col ${className}`} aria-labelledby="cycle-jumps-title">
      <h2 id="cycle-jumps-title" className={title}>{heading}</h2>
      <p className={`${sub} mt-1`}>{es ? 'Diferencia en días entre un ciclo y el siguiente' : 'Difference in days between one cycle and the next'}</p>
      <ul className="my-auto flex flex-wrap items-end justify-center gap-x-2 gap-y-4 py-5">
        {steps.map((s) => {
          const size = Math.round(jumpScale(s.jump, largest) * 104);
          return (
            <li key={s.index} className="flex min-w-[60px] flex-col items-center gap-1.5 text-[13px] text-muted-foreground tabular-nums">
              <span className={`grid place-items-center rounded-full font-semibold ${s.jump > MAX_REGULAR_DIFFERENCE ? 'bg-durazno text-[#2A1A22]' : `bg-verde ${onSolid}`}`} style={{ width: size, height: size, fontSize: Math.max(15, Math.round(size * 0.27)) }}>{signed(s.delta, lang)}</span>
              {s.prev} {es ? 'a' : 'to'} {s.current}
            </li>
          );
        })}
      </ul>
      <dl className="grid grid-cols-2 gap-2">
        <Tile tone="durazno" icon="swap_horiz" value={avgJump === null ? '–' : avgJump === Math.round(avgJump) ? daysText(avgJump, lang) : `${fmtNum(avgJump, lang)} ${es ? 'días' : 'days'}`}>{es ? 'Salto medio' : 'Average jump'}</Tile>
        <Tile tone="verde" icon="check_circle" value={es ? `Hasta ${MAX_REGULAR_DIFFERENCE} días` : `Up to ${MAX_REGULAR_DIFFERENCE} days`}>{es ? 'Lo regular' : 'Regular'}</Tile>
      </dl>
    </section>
  );
};
