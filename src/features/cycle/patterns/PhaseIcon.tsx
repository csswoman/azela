import React from 'react';
import { Icon } from '@/components/ui/Icon';
import type { PhaseKey } from '@/lib/cycle/patterns';
import { PHASE_STYLE } from './phaseStyle';

interface PhaseIconProps {
  phase: PhaseKey;
  /** Disc diameter in px. */
  size?: number;
  className?: string;
}

/** Phase symbol on a flat soft-tinted disc (drop, leaf, sun, moon). Decorative: pair it with the phase name. */
export const PhaseIcon: React.FC<PhaseIconProps> = ({ phase, size = 40, className = '' }) => (
  <span
    aria-hidden="true"
    data-phase={phase}
    className={`shrink-0 inline-flex items-center justify-center rounded-full bg-phase-soft ${className}`}
    style={{ width: size, height: size, color: 'var(--phase)' }}
  >
    <Icon name={PHASE_STYLE[phase].icon} size={Math.round(size * 0.5)} weight="bold" />
  </span>
);
