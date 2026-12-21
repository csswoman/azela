import type { Metric, PhaseKey } from '@/lib/cycle/patterns';

/** Icon and base color per phase; the same set the dashboard uses, with a leaf for follicular. */
export const PHASE_STYLE: Record<PhaseKey, { icon: string; color: string }> = {
  menstrual: { icon: 'water_drop', color: 'var(--rosa)' },
  follicular: { icon: 'eco', color: 'var(--verde)' },
  ovulation: { icon: 'wb_sunny', color: 'var(--vino)' },
  luteal: { icon: 'nightlight', color: 'var(--durazno)' },
};

/** Flat phase fill color from DESIGN.md tokens. */
export const phaseFill = (phase: PhaseKey) => PHASE_STYLE[phase].color;

export const METRIC_ICON: Record<Metric, string> = {
  energy: 'bolt',
  sleep: 'bedtime',
  mood: 'mood',
};
