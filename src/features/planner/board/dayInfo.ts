import type { BloomTone } from '@/lib/cycle/bloom';

/** How a day is written across the planner. */
export interface DayInfo {
  iso: string;
  /** "Mié" */
  short: string;
  /** "Miércoles" */
  weekday: string;
  /** "miércoles 23" */
  label: string;
  /** "23 dic" */
  date: string;
  number: number;
  isToday: boolean;
  /** "miércoles 23, Fase Lútea: 4 planeados, 2 hechos" */
  summary: string;
  tone: BloomTone | null;
  phaseName?: string;
}
