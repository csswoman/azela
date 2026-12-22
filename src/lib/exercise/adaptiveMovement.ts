/**
 * Pure domain helpers for day-adaptive movement:
 * - Building gentle alternatives when a scheduled workout doesn't fit today's state.
 * - Encoding/parsing optional pre/post workout energy inside `workout_logs.notes`
 *   so everything works offline and without blocking on a schema migration.
 * - Aggregating personal activity experience once enough records exist,
 *   never treating rest days as failures or claiming causation.
 */

import type { WorkoutVideo } from '@/types/exercises';
import { activityCategory } from './activityCategory';
import type { ActivityLog } from './weeklyActivity';

export type AdaptiveChoice = 'keep' | 'shorten' | 'lighter' | 'mobility' | 'move' | 'rest';

export interface AdaptableWorkout {
  kind: 'video' | 'gym' | 'rest';
  videoId: string | null;
  title: string;
  durationMinutes: number | null;
}

export interface AdaptiveTarget {
  kind: 'video' | 'gym' | 'rest';
  videoId: string | null;
  title: string;
  durationMinutes: number | null;
}

/** Rounds minutes to a comfortable 5-min step, never below 10 min. */
export function clampAdaptiveMinutes(n: number): number {
  return Math.max(10, Math.round(n / 5) * 5);
}

/** Shortens a scheduled workout to ~60% (minimum 10 min, default 15 min if unknown). */
export function shortenDuration(durationMinutes: number | null): number {
  if (!durationMinutes || durationMinutes <= 0) return 15;
  if (durationMinutes <= 12) return 10;
  return clampAdaptiveMinutes(durationMinutes * 0.6);
}

/** Picks a gentler alternative video (low intensity, excluding current video if possible). */
export function pickLighterAlternative(
  workout: AdaptableWorkout,
  videos: WorkoutVideo[],
  lang: 'es' | 'en',
): AdaptiveTarget {
  const low = videos.filter((v) => v.intensity === 'low' && v.id !== workout.videoId);
  const preferred = low.find((v) => v.category !== 'gym') ?? low[0];
  if (preferred) {
    return {
      kind: 'video',
      videoId: preferred.id,
      title: preferred.title,
      durationMinutes: preferred.durationMinutes,
    };
  }
  return {
    kind: 'gym',
    videoId: null,
    title: lang === 'es' ? 'Caminata suave o cardio ligero' : 'Gentle walk or light cardio',
    durationMinutes: 20,
  };
}

/** Picks a mobility / stretching / yoga alternative. */
export function pickMobilityAlternative(
  workout: AdaptableWorkout,
  videos: WorkoutVideo[],
  lang: 'es' | 'en',
): AdaptiveTarget {
  const mobility = videos.filter(
    (v) =>
      v.id !== workout.videoId &&
      v.intensity === 'low' &&
      (v.category === 'yoga' || v.category === 'pilates' || /movilidad|estira|mobility|stretch|yoga/i.test(v.title)),
  );
  const pick = mobility[0];
  if (pick) {
    return {
      kind: 'video',
      videoId: pick.id,
      title: pick.title,
      durationMinutes: pick.durationMinutes,
    };
  }
  return {
    kind: 'gym',
    videoId: null,
    title: lang === 'es' ? 'Movilidad y estiramientos' : 'Mobility & stretching',
    durationMinutes: 15,
  };
}

export function buildShortenedWorkout(workout: AdaptableWorkout): AdaptiveTarget {
  const nextMinutes = shortenDuration(workout.durationMinutes);
  return {
    kind: workout.kind === 'rest' ? 'gym' : workout.kind,
    videoId: workout.videoId,
    title: workout.title,
    durationMinutes: nextMinutes,
  };
}

export function buildRestWorkout(lang: 'es' | 'en'): AdaptiveTarget {
  return {
    kind: 'rest',
    videoId: null,
    title: lang === 'es' ? 'Día de descanso' : 'Rest day',
    durationMinutes: null,
  };
}

/** Encodes optional pre/post energy (1-10) in workout notes without losing user text. */
const ENERGY_TAG_RE = /\[energ[íi]a:\s*(\d{1,2})\s*(?:→|->)\s*(\d{1,2})\]/i;
const ENERGY_SINGLE_BEFORE_RE = /\[energ[íi]a-antes:\s*(\d{1,2})\]/i;
const ENERGY_SINGLE_AFTER_RE = /\[energ[íi]a-despu[eé]s:\s*(\d{1,2})\]/i;

export function parseEnergyFromNotes(notes: string | null | undefined): {
  energyBefore: number | null;
  energyAfter: number | null;
  cleanNotes: string | null;
} {
  if (!notes) return { energyBefore: null, energyAfter: null, cleanNotes: null };
  let energyBefore: number | null = null;
  let energyAfter: number | null = null;
  let clean = notes;

  const pair = clean.match(ENERGY_TAG_RE);
  if (pair) {
    const b = Number(pair[1]);
    const a = Number(pair[2]);
    if (b >= 1 && b <= 10) energyBefore = b;
    if (a >= 1 && a <= 10) energyAfter = a;
    clean = clean.replace(ENERGY_TAG_RE, '').trim();
  } else {
    const mb = clean.match(ENERGY_SINGLE_BEFORE_RE);
    if (mb) {
      const b = Number(mb[1]);
      if (b >= 1 && b <= 10) energyBefore = b;
      clean = clean.replace(ENERGY_SINGLE_BEFORE_RE, '').trim();
    }
    const ma = clean.match(ENERGY_SINGLE_AFTER_RE);
    if (ma) {
      const a = Number(ma[1]);
      if (a >= 1 && a <= 10) energyAfter = a;
      clean = clean.replace(ENERGY_SINGLE_AFTER_RE, '').trim();
    }
  }

  clean = clean.replace(/(?:\s*·\s*)+$/g, '').replace(/^(?:\s*·\s*)+/g, '').trim();
  return { energyBefore, energyAfter, cleanNotes: clean || null };
}

export function formatNotesWithEnergy(
  note: string | null | undefined,
  energyBefore: number | null,
  energyAfter: number | null,
): string | null {
  const { cleanNotes } = parseEnergyFromNotes(note);
  const parts: string[] = [];
  if (cleanNotes) parts.push(cleanNotes);
  if (energyBefore != null && energyAfter != null) {
    parts.push(`[energía: ${energyBefore}→${energyAfter}]`);
  } else if (energyBefore != null) {
    parts.push(`[energía-antes: ${energyBefore}]`);
  } else if (energyAfter != null) {
    parts.push(`[energía-después: ${energyAfter}]`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

const DISTANCE_TAG_RE = /\[distancia:\s*([\d.,]+)\s*km\]/i;
const DISTANCE_COMPATIBLE_IDS = new Set(['walk', 'cardio', 'bike', 'swim']);

export function isDistanceCompatibleActivity(activityId: string): boolean {
  return DISTANCE_COMPATIBLE_IDS.has(activityId);
}

/** Reads optional distance in km encoded in `workout_logs.notes`. Never estimates missing data. */
export function parseDistanceFromNotes(notes: string | null | undefined): {
  distanceKm: number | null;
  cleanNotes: string | null;
} {
  if (!notes) return { distanceKm: null, cleanNotes: null };
  const match = notes.match(DISTANCE_TAG_RE);
  if (!match) return { distanceKm: null, cleanNotes: notes.trim() || null };
  const parsed = Number(match[1].replace(',', '.'));
  const distanceKm = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
  const clean = notes
    .replace(DISTANCE_TAG_RE, '')
    .replace(/(?:\s*·\s*)+$/g, '')
    .replace(/^(?:\s*·\s*)+/g, '')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .trim();
  return { distanceKm, cleanNotes: clean || null };
}

export function formatNotesWithDistance(
  note: string | null | undefined,
  distanceKm: number | null | undefined,
): string | null {
  const { cleanNotes } = parseDistanceFromNotes(note);
  const parts: string[] = [];
  if (cleanNotes) parts.push(cleanNotes);
  if (distanceKm != null && Number.isFinite(distanceKm) && distanceKm > 0) {
    const rounded = Math.round(distanceKm * 100) / 100;
    parts.push(`[distancia: ${rounded} km]`);
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export interface ExperienceLog extends ActivityLog {
  feeling: number;
  notes: string | null;
}

export type ExperienceGroupKey = 'strength' | 'walk' | 'mobility' | 'cardio' | 'dance' | 'other';

export interface ActivityExperienceStat {
  key: ExperienceGroupKey;
  label: { es: string; en: string };
  count: number;
  avgFeeling: number;
  energyPairs: number;
  avgEnergyBefore: number | null;
  avgEnergyAfter: number | null;
  avgEnergyDelta: number | null;
}

export interface ActivityExperienceSummary {
  totalLogs: number;
  minRequired: number;
  enoughData: boolean;
  items: ActivityExperienceStat[];
}

const GROUP_LABELS: Record<ExperienceGroupKey, { es: string; en: string }> = {
  strength: { es: 'Fuerza', en: 'Strength' },
  walk: { es: 'Caminata', en: 'Walking' },
  mobility: { es: 'Movilidad, yoga o pilates', en: 'Mobility, yoga or pilates' },
  cardio: { es: 'Cardio', en: 'Cardio' },
  dance: { es: 'Baile', en: 'Dance' },
  other: { es: 'Otro movimiento', en: 'Other movement' },
};

export function classifyActivityGroup(log: ExperienceLog): ExperienceGroupKey {
  const title = log.exercise.trim();
  if (/descanso|rest day/i.test(title)) return 'other';
  if (/movilidad|estira|mobility|stretch|yoga|pilates/i.test(title)) return 'mobility';
  if (/camin|walk|paseo/i.test(title)) return 'walk';
  if (/bail|danza|dance/i.test(title)) return 'dance';
  const cat = activityCategory([log], title);
  if (cat === 'strength') return 'strength';
  if (cat === 'yoga') return 'mobility';
  if (/cardio|corr|run|bici|bike|nata|swim|hiit/i.test(title)) return 'cardio';
  return 'other';
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Summarizes which activities the user tends to associate with a better feeling
 * and energy shift (before → after). Excludes rest days so resting never skews stats.
 */
export function computeActivityExperience(
  logs: ExperienceLog[],
  minRequired = 3,
): ActivityExperienceSummary {
  const valid = logs.filter(
    (l) => l.feeling >= 1 && l.feeling <= 5 && !/descanso|rest day/i.test(l.exercise),
  );

  const buckets = new Map<ExperienceGroupKey, { feelings: number[]; befores: number[]; afters: number[]; deltas: number[] }>();

  for (const log of valid) {
    const key = classifyActivityGroup(log);
    let b = buckets.get(key);
    if (!b) {
      b = { feelings: [], befores: [], afters: [], deltas: [] };
      buckets.set(key, b);
    }
    b.feelings.push(log.feeling);
    const { energyBefore, energyAfter } = parseEnergyFromNotes(log.notes);
    if (energyBefore != null && energyAfter != null) {
      b.befores.push(energyBefore);
      b.afters.push(energyAfter);
      b.deltas.push(energyAfter - energyBefore);
    }
  }

  const items: ActivityExperienceStat[] = Array.from(buckets.entries())
    .map(([key, b]) => {
      const avgFeeling = round1(b.feelings.reduce((s, x) => s + x, 0) / b.feelings.length);
      const energyPairs = b.deltas.length;
      const avgEnergyBefore = energyPairs ? round1(b.befores.reduce((s, x) => s + x, 0) / energyPairs) : null;
      const avgEnergyAfter = energyPairs ? round1(b.afters.reduce((s, x) => s + x, 0) / energyPairs) : null;
      const avgEnergyDelta = energyPairs ? round1(b.deltas.reduce((s, x) => s + x, 0) / energyPairs) : null;
      return {
        key,
        label: GROUP_LABELS[key],
        count: b.feelings.length,
        avgFeeling,
        energyPairs,
        avgEnergyBefore,
        avgEnergyAfter,
        avgEnergyDelta,
      };
    })
    .sort((a, b) => {
      const deltaA = a.avgEnergyDelta ?? -99;
      const deltaB = b.avgEnergyDelta ?? -99;
      if (b.avgFeeling !== a.avgFeeling) return b.avgFeeling - a.avgFeeling;
      if (deltaB !== deltaA) return deltaB - deltaA;
      return b.count - a.count;
    });

  return {
    totalLogs: valid.length,
    minRequired,
    enoughData: valid.length >= minRequired,
    items,
  };
}

export type SessionVersion = 'full' | 'short' | 'gentle' | 'rest';

export interface DailyStateCheck {
  energy: 'low' | 'medium' | 'high';
  pain: 'none' | 'mild' | 'high';
  rested: boolean;
  availableMinutes: number | null;
}

export interface SessionRecommendation {
  version: SessionVersion;
  label: { es: string; en: string };
  reason: { es: string; en: string };
}

/**
 * Recommends a session version solely from today's lived experience (energy, pain, rest, time).
 * Estimated cycle phase is intentionally never accepted here so it cannot override how you feel today.
 */
export function recommendSessionVersion(state: DailyStateCheck): SessionRecommendation {
  const shortTime = state.availableMinutes != null && state.availableMinutes > 0 && state.availableMinutes <= 20;

  if (state.pain === 'high' || (state.energy === 'low' && !state.rested)) {
    return {
      version: 'rest',
      label: { es: 'Descanso', en: 'Rest' },
      reason: {
        es: 'Con dolor intenso o poca energía tras descansar mal, descansar es la opción más cuidadosa hoy.',
        en: 'With high pain or low energy after poor rest, resting is the most supportive choice today.',
      },
    };
  }

  if (state.pain === 'mild' || state.energy === 'low' || !state.rested) {
    return {
      version: 'gentle',
      label: { es: 'Versión suave', en: 'Gentle version' },
      reason: {
        es: 'Prioriza movilidad, estiramientos o caminar a tu ritmo según cómo se siente tu cuerpo hoy.',
        en: 'Prioritize mobility, stretching, or walking at your own pace based on how your body feels today.',
      },
    };
  }

  if (shortTime) {
    return {
      version: 'short',
      label: { es: 'Versión corta', en: 'Short version' },
      reason: {
        es: 'Tienes poco tiempo disponible; una versión reducida encaja mejor con tu día.',
        en: 'You have limited time available; a shortened version fits your day better.',
      },
    };
  }

  return {
    version: 'full',
    label: { es: 'Versión completa', en: 'Full version' },
    reason: {
      es: 'Tu energía, descanso y tiempo permiten hacer la sesión completa si te apetece.',
      en: 'Your energy, rest, and time support the full session if you feel up for it.',
    },
  };
}
