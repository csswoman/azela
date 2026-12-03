import React from 'react';
import { Icon } from '@/components/ui/Icon';
import type { PhaseKey } from '@/lib/cycle/patterns';
import { PHASE_STYLE, phaseGradient } from './phaseStyle';

interface PhaseIconProps {
  phase: PhaseKey;
  /** Disc diameter in px. */
  size?: number;
  className?: string;
}

/** Phase symbol on a soft gradient disc (drop, leaf, sun, moon). Decorative: pair it with the phase name. */
export const PhaseIcon: React.FC<PhaseIconProps> = ({ phase, size = 40, className = '' }) => (
  <span
    aria-hidden="true"
    className={`shrink-0 inline-flex items-center justify-center rounded-full text-white ${className}`}
    style={{ width: size, height: size, backgroundImage: phaseGradient(phase, '160deg') }}
  >
    <Icon name={PHASE_STYLE[phase].icon} size={Math.round(size * 0.5)} weight="bold" />
  </span>
);
