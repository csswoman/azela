import { METFORMIN_PATTERN } from './metformin';
import { estimateCycle, LUTEAL_LENGTH } from '@/lib/cycle/cycleEngine';
import type { CycleSign } from '@/lib/cycle/fertilitySigns';
import type { Pregnancy } from '@/lib/cycle/pregnancy';
import type { PhaseKey } from '@/lib/cycle/patterns';
import { ovulationHistory } from './cycleStatus';

/** Side-effect chips by type of medication. Free text is never stored; only these keys. */
export type EffectKey =
  | 'nausea' | 'diarrhea' | 'stomach_pain' | 'metallic_taste' | 'bloating' | 'dizziness' | 'frequent_urination'
  | 'breast_tenderness' | 'irregular_bleeding' | 'spotting' | 'headache' | 'mood_changes' | 'fatigue' | 'other';
export const EFFECT_LABELS: Record<EffectKey, { es: string; en: string }> = {
  nausea: { es: 'Náuseas', en: 'Nausea' },
  diarrhea: { es: 'Diarrea', en: 'Diarrhoea' },
  stomach_pain: { es: 'Dolor de estómago', en: 'Stomach pain' },
  metallic_taste: { es: 'Sabor metálico', en: 'Metallic taste' },
  bloating: { es: 'Hinchazón', en: 'Bloating' },
  dizziness: { es: 'Mareo', en: 'Dizziness' },
  frequent_urination: { es: 'Orinar más seguido', en: 'Frequent urination' },
  breast_tenderness: { es: 'Sensibilidad en los pechos', en: 'Breast tenderness' },
  irregular_bleeding: { es: 'Sangrado irregular', en: 'Irregular bleeding' },
  spotting: { es: 'Manchado', en: 'Spotting' },
  headache: { es: 'Dolor de cabeza', en: 'Headache' },
  mood_changes: { es: 'Cambios de ánimo', en: 'Mood changes' },
  fatigue: { es: 'Cansancio', en: 'Fatigue' },
  other: { es: 'Otro', en: 'Other' },
};
const BY_TYPE: { test: RegExp; effects: EffectKey[] }[] = [
  { test: METFORMIN_PATTERN, effects: ['nausea', 'diarrhea', 'stomach_pain', 'metallic_taste', 'bloating', 'fatigue'] },
  { test: /espironolact|spironolact/i, effects: ['dizziness', 'frequent_urination', 'breast_tenderness', 'irregular_bleeding', 'headache', 'fatigue'] },
  { test: /anticonceptiv|contracept|p[ií]ldora|\bpill\b/i, effects: ['spotting', 'nausea', 'headache', 'breast_tenderness', 'mood_changes', 'bloating'] },
];
const GENERIC: EffectKey[] = ['nausea', 'headache', 'dizziness', 'fatigue', 'stomach_pain', 'mood_changes'];
export function effectOptions(medicationName: string): EffectKey[] {
  const list = BY_TYPE.find((b) => b.test.test(medicationName))?.effects ?? GENERIC;
  return [...list, 'other'];
}
export const SEVERITY_LABELS = {
  1: { es: 'Leve', en: 'Mild' },
  2: { es: 'Moderado', en: 'Moderate' },
  3: { es: 'Fuerte', en: 'Strong' },
} as const;
export function effectLabel(key: string, lang: 'es' | 'en'): string {
  return (EFFECT_LABELS as Record<string, { es: string; en: string }>)[key]?.[lang] ?? key;
}

export const CYCLE_PHASE_LABELS: Record<PhaseKey, { es: string; en: string }> = {
  menstrual: { es: 'fase menstrual', en: 'menstrual phase' },
  follicular: { es: 'fase folicular', en: 'follicular phase' },
  ovulation: { es: 'ovulación', en: 'ovulation' },
  luteal: { es: 'fase lútea', en: 'luteal phase' },
};

export interface SideEffectCycleInput {
  periodStarts: string[];
  periodRuns?: { start_date: string; end_date: string | null }[];
  signs?: CycleSign[];
  pregnancies?: Pregnancy[];
  configuredCycleLength?: number | null;
  hormonal?: boolean;
  today?: string;
}

export interface SideEffectCycleLocation {
  cycleStart: string;
  cycleDay: number;
  phase: PhaseKey | null;
}

const DAY_MS = 86_400_000;
const parseIso = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const diffDays = (a: string, b: string) => Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / DAY_MS);

/**
 * Associates a side-effect date with its cycle day and cycle phase.
 * Uses confirmed ovulation when available; for closed cycles or active cycles within
 * expected bounds falls back to calendar estimation. Avoids guessing a phase in stalled
 * long cycles or during hormonal contraception / pregnancy.
 */
export function locateSideEffectCycle(date: string, ctx: SideEffectCycleInput): SideEffectCycleLocation | null {
  const iso = date.slice(0, 10);
  if (ctx.hormonal || !ctx.periodStarts.length) return null;
  const pregnancies = ctx.pregnancies ?? [];
  if (pregnancies.some((p) => {
    const st = p.start_date.slice(0, 10);
    const en = p.end_date?.slice(0, 10);
    return iso >= st && (!en || iso <= en);
  })) {
    return null;
  }

  const starts = [...new Set(ctx.periodStarts.map((s) => s.slice(0, 10)))].sort();
  let cycleStart: string | null = null;
  let nextStart: string | null = null;
  for (const s of starts) {
    if (s <= iso) cycleStart = s;
    else { nextStart = s; break; }
  }
  if (!cycleStart) return null;

  const cycleDay = diffDays(cycleStart, iso) + 1;
  const runs = ctx.periodRuns ?? starts.map((start_date) => ({ start_date, end_date: null }));
  const estimate = estimateCycle(runs, ctx.configuredCycleLength, pregnancies);
  const run = runs.find((r) => r.start_date.slice(0, 10) === cycleStart);
  const runLen = run?.end_date ? diffDays(cycleStart, run.end_date.slice(0, 10)) + 1 : null;
  const periodLength = runLen != null && runLen >= 1 && runLen <= 14 ? runLen : estimate.periodLength;

  const ovCycle = ctx.signs?.length
    ? ovulationHistory(starts, ctx.signs, ctx.today ?? (iso > starts[starts.length - 1] ? iso : starts[starts.length - 1]), starts.length)
      .find((c) => c.start === cycleStart)
    : undefined;

  if (ovCycle?.status === 'confirmed' && ovCycle.ovulationDate) {
    const phase: PhaseKey = cycleDay <= periodLength ? 'menstrual'
      : iso < ovCycle.ovulationDate ? 'follicular'
      : diffDays(ovCycle.ovulationDate, iso) <= 1 ? 'ovulation'
      : 'luteal';
    return { cycleStart, cycleDay, phase };
  }

  if (nextStart) {
    const len = diffDays(cycleStart, nextStart);
    if (len < 15 || len > 120) return { cycleStart, cycleDay, phase: null };
    const ovDay = Math.max(periodLength + 3, len - LUTEAL_LENGTH + 1);
    const phase: PhaseKey = cycleDay <= periodLength ? 'menstrual'
      : cycleDay < ovDay ? 'follicular'
      : cycleDay <= ovDay + 1 ? 'ovulation'
      : 'luteal';
    return { cycleStart, cycleDay, phase };
  }

  const hasBaseline = starts.length >= 2 || (ctx.configuredCycleLength != null && ctx.configuredCycleLength > 0);
  if (!hasBaseline || cycleDay > estimate.longestExpected) {
    return { cycleStart, cycleDay, phase: null };
  }
  const phase: PhaseKey = cycleDay <= periodLength ? 'menstrual'
    : cycleDay < estimate.ovulationDay ? 'follicular'
    : cycleDay <= estimate.ovulationDay + 1 ? 'ovulation'
    : 'luteal';
  return { cycleStart, cycleDay, phase };
}
