import React from 'react';
import type { PhaseKey } from '@/lib/cycle/patterns';
import { PhaseIcon } from './PhaseIcon';
import type { PatternsText } from './patternsText';

/** General guidance for the current phase, tinted with the phase color. */
export const PhaseTipCard: React.FC<{ tx: PatternsText; phase: PhaseKey }> = ({ tx, phase }) => (
  <section
    data-phase={phase}
    className="rounded-[28px] p-5 sm:p-7 flex flex-col gap-4 bg-card"
    style={{ backgroundImage: 'linear-gradient(135deg, var(--card) 35%, var(--phase-soft))' }}
    aria-labelledby="patterns-tip-title"
  >
    <div className="flex items-center gap-3">
      <PhaseIcon phase={phase} size={40} />
      <h2 id="patterns-tip-title" className="text-foreground text-xl font-semibold tracking-tight text-balance">{tx.tipTitle}</h2>
    </div>
    <p className="text-base text-foreground/90 leading-relaxed text-pretty">{tx.phaseTips[phase]}</p>
    <p className="text-xs text-text-tertiary">{tx.tipFoot}</p>
  </section>
);
