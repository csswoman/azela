import type { SymptomGroup, SymptomKey } from '@/lib/pmos/symptomCatalog';

/** The four categories stored in `daily_logs`. The other three come from their own tables. */
export type DailyCategory = 'mood' | 'energy' | 'sleep' | 'stress';
export const DAY_CATEGORIES = 7;

export interface DailyValues {
  mood?: unknown;
  energy?: number | null;
  sleepHours?: number | null;
  sleepQuality?: unknown;
  stress?: number | null;
  symptoms?: unknown;
  notes?: string | null;
}

/** Which of the four daily categories a record answers. */
export function dailyCategories(v: DailyValues): DailyCategory[] {
  const out: DailyCategory[] = [];
  if (v.mood != null) out.push('mood');
  if (v.energy != null) out.push('energy');
  if (v.sleepHours != null || v.sleepQuality != null) out.push('sleep');
  if (v.stress != null) out.push('stress');
  return out;
}

/** True when the record holds anything at all, including notes and older quick symptoms. */
export function hasDailyData(v: DailyValues): boolean {
  return dailyCategories(v).length > 0
    || (Array.isArray(v.symptoms) && v.symptoms.length > 0)
    || Boolean(v.notes?.trim());
}

/** Joins the saved and the on-device records of the same days. */
export function mergeDailyCategories(rows: { date: string; values: DailyValues }[]): Map<string, Set<DailyCategory>> {
  const out = new Map<string, Set<DailyCategory>>();
  for (const { date, values } of rows) {
    if (!hasDailyData(values)) continue;
    const set = out.get(date) ?? new Set<DailyCategory>();
    dailyCategories(values).forEach((c) => set.add(c));
    out.set(date, set);
  }
  return out;
}

/** Sleep hours stay between 0 and 24, in half hours. */
export const stepSleep = (hours: number, delta: number) => Math.min(24, Math.max(0, Math.round((hours + delta) * 2) / 2));

/** Energy is stored from 1 to 10 and shown as five bolts. */
export const energyBolts = (level: number) => Math.max(1, Math.min(5, Math.ceil(level / 2)));

const polar = (cx: number, cy: number, r: number, turn: number) => {
  const a = turn * 2 * Math.PI - Math.PI / 2;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const;
};
const at = (p: readonly [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

/** Point on a circle; `turn` goes from 0 (top) to 1, clockwise. */
export const pointOnCircle = (cx: number, cy: number, r: number, turn: number) => {
  const [x, y] = polar(cx, cy, r, turn);
  return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
};

/** Arc from one turn to another, clockwise. Turns can be negative. */
export function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  return `M${at(polar(cx, cy, r, from))}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(polar(cx, cy, r, to))}`;
}

/** Stress shapes: a smooth circle, a wavy one and a spiky one, in an 80 × 80 box. */
export function stressPath(level: 1 | 2 | 3): string {
  const [waves, depth] = ([[8, 0], [8, 2.6], [13, 6]] as const)[level - 1];
  const steps = 156;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const turn = i / steps;
    return `${i ? 'L' : 'M'}${at(polar(40, 40, 29 + depth * Math.cos(waves * turn * 2 * Math.PI), turn))}`;
  }).join('') + 'Z';
}

export const GROUP_TONE: Record<SymptomGroup, 'durazno' | 'lila' | 'verde' | 'rosa'> = {
  skin: 'durazno', wellbeing: 'lila', digestion: 'verde', body: 'rosa',
};

export const SYMPTOM_ICON: Record<SymptomKey, string> = {
  acne: 'grain', hirsutism: 'body_hair', hair_loss: 'hair', acanthosis: 'drop_half', oily_skin: 'water_drop', dry_skin: 'wb_sunny',
  skin_irritation: 'flame', post_acne_marks: 'healing', itching: 'hand_palm',
  fatigue: 'battery_low', mood_swings: 'wave_sine', anxiety: 'monitor_heart', low_mood: 'sentiment_very_dissatisfied', sleep_difficulty: 'bedtime', brain_fog: 'brain',
  bloating: 'wind', cravings: 'cookie', constipation: 'toilet', diarrhea: 'toilet_paper',
  headache: 'head', cramps: 'bolt', pelvic_pain: 'person_simple', breast_tenderness: 'favorite', hot_flushes: 'thermometer_hot',
};
