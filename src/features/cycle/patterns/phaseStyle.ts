import type { Metric, PhaseKey } from '@/lib/cycle/patterns';

/** Icon and base color per phase; the same set the dashboard uses, with a leaf for follicular. */
export const PHASE_STYLE: Record<PhaseKey, { icon: string; color: string }> = {
  menstrual: { icon: 'water_drop', color: 'var(--rosa)' },
  follicular: { icon: 'eco', color: 'var(--verde)' },
  ovulation: { icon: 'wb_sunny', color: 'var(--rosa-light)' },
  luteal: { icon: 'nightlight', color: 'var(--durazno)' },
};

/** Soft top-to-bottom fill used for icon discs and bars. */
export const phaseGradient = (phase: PhaseKey, direction = 'to bottom') => {
  const c = PHASE_STYLE[phase].color;
  return `linear-gradient(${direction}, color-mix(in srgb, ${c} 62%, white), ${c})`;
};

export const METRIC_ICON: Record<Metric, string> = {
  energy: 'bolt',
  sleep: 'bedtime',
  mood: 'mood',
};
