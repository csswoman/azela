import type { CSSProperties } from 'react';
import type { Metric, PhaseKey } from '@/lib/cycle/patterns';

/** Icon and base color per phase; the same set the dashboard uses, with a leaf for follicular. */
export const PHASE_STYLE: Record<PhaseKey, { icon: string; color: string }> = {
  menstrual: { icon: 'water_drop', color: 'var(--rosa)' },
  follicular: { icon: 'eco', color: 'var(--verde)' },
  ovulation: { icon: 'wb_sunny', color: 'var(--vino)' },
  luteal: { icon: 'nightlight', color: 'var(--durazno)' },
};

/** Sets `--c` (the solid phase color, gray without a phase) for an element and its children. */
export const phaseVars = (phase: PhaseKey | null) => ({ '--c': phase ? PHASE_STYLE[phase].color : 'var(--text-tertiary)' }) as CSSProperties;

export const METRIC_ICON: Record<Metric, string> = {
  energy: 'bolt',
  sleep: 'bedtime',
  mood: 'mood',
};
