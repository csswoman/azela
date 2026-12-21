import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import type { InterferenceLevel, SymptomDetailsByDate } from '@/lib/pmos/symptomTracking';

export type ReliefMeasure =
  | 'heat'
  | 'rest'
  | 'movement'
  | 'stretching'
  | 'usual_medication'
  | 'other';

export type ReliefTiming = 'before' | 'onset' | 'during' | 'after';

export type PerceivedRelief = 'none' | 'a_little' | 'moderate' | 'a_lot' | 'resolved';

export interface PainReliefEpisode {
  id: string;
  date: string; // YYYY-MM-DD
  initialPain: number; // 0..10
  interference?: InterferenceLevel;
  measures: ReliefMeasure[];
  otherNote?: string;
  timing: ReliefTiming;
  perceivedRelief?: PerceivedRelief | null;
  afterPain?: number | null; // 0..10
  followUpNote?: string;
  createdAt: string;
  updatedAt?: string;
}

export const RELIEF_MEASURES: ReliefMeasure[] = [
  'heat',
  'rest',
  'movement',
  'stretching',
  'usual_medication',
  'other',
];

export const RELIEF_TIMINGS: ReliefTiming[] = ['before', 'onset', 'during', 'after'];

export const PERCEIVED_RELIEF_LEVELS: PerceivedRelief[] = [
  'none',
  'a_little',
  'moderate',
  'a_lot',
  'resolved',
];

export const RELIEF_MEASURE_LABELS: Record<ReliefMeasure, { es: string; en: string; icon: string }> = {
  heat: { es: 'Calor', en: 'Heat', icon: 'local_fire_department' },
  rest: { es: 'Descanso', en: 'Rest', icon: 'bedtime' },
  movement: { es: 'Movimiento suave', en: 'Gentle movement', icon: 'directions_walk' },
  stretching: { es: 'Estiramientos', en: 'Stretching', icon: 'self_improvement' },
  usual_medication: { es: 'Medicación habitual', en: 'Usual medication', icon: 'medication' },
  other: { es: 'Otra medida', en: 'Other measure', icon: 'more_horiz' },
};

export const RELIEF_TIMING_LABELS: Record<ReliefTiming, { es: string; en: string }> = {
  before: { es: 'Antes de empezar', en: 'Before it started' },
  onset: { es: 'Al inicio', en: 'At onset' },
  during: { es: 'Durante el episodio', en: 'During the episode' },
  after: { es: 'Después del pico', en: 'After the peak' },
};

export const PERCEIVED_RELIEF_LABELS: Record<PerceivedRelief, { es: string; en: string }> = {
  none: { es: 'Sin alivio', en: 'No relief' },
  a_little: { es: 'Poco alivio', en: 'A little relief' },
  moderate: { es: 'Alivio moderado', en: 'Moderate relief' },
  a_lot: { es: 'Mucho alivio', en: 'A lot of relief' },
  resolved: { es: 'Desapareció', en: 'Resolved' },
};

const STORAGE_KEY = 'pain_relief_episodes';
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isEpisodePending(episode: Pick<PainReliefEpisode, 'perceivedRelief' | 'afterPain'>): boolean {
  return episode.perceivedRelief == null && episode.afterPain == null;
}

export function isHelpfulRelief(level: PerceivedRelief | null | undefined): boolean {
  return level === 'moderate' || level === 'a_lot' || level === 'resolved';
}

export function sanitizePainReliefEpisodes(raw: unknown): PainReliefEpisode[] {
  if (!Array.isArray(raw)) return [];
  const out: PainReliefEpisode[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    if (typeof o.id !== 'string' || !o.id) continue;
    if (typeof o.date !== 'string' || !ISO_RE.test(o.date)) continue;
    const initialPain = Number(o.initialPain);
    if (!Number.isFinite(initialPain) || initialPain < 0 || initialPain > 10) continue;
    const measures = Array.isArray(o.measures)
      ? Array.from(
          new Set(
            o.measures.filter((m): m is ReliefMeasure =>
              typeof m === 'string' && RELIEF_MEASURES.includes(m as ReliefMeasure),
            ),
          ),
        )
      : [];
    if (measures.length === 0) continue;
    const timing =
      typeof o.timing === 'string' && RELIEF_TIMINGS.includes(o.timing as ReliefTiming)
        ? (o.timing as ReliefTiming)
        : 'during';
    const interference =
      o.interference === 0 || o.interference === 1 || o.interference === 2 || o.interference === 3
        ? o.interference
        : undefined;
    const perceivedRelief =
      typeof o.perceivedRelief === 'string' &&
      PERCEIVED_RELIEF_LEVELS.includes(o.perceivedRelief as PerceivedRelief)
        ? (o.perceivedRelief as PerceivedRelief)
        : null;
    const afterPainNum = o.afterPain == null ? null : Number(o.afterPain);
    const afterPain =
      afterPainNum != null && Number.isFinite(afterPainNum) && afterPainNum >= 0 && afterPainNum <= 10
        ? Math.round(afterPainNum)
        : null;

    out.push({
      id: o.id,
      date: o.date,
      initialPain: Math.round(initialPain),
      interference,
      measures,
      otherNote: typeof o.otherNote === 'string' ? o.otherNote.slice(0, 160) : undefined,
      timing,
      perceivedRelief,
      afterPain,
      followUpNote: typeof o.followUpNote === 'string' ? o.followUpNote.slice(0, 240) : undefined,
      createdAt: typeof o.createdAt === 'string' ? o.createdAt : new Date().toISOString(),
      updatedAt: typeof o.updatedAt === 'string' ? o.updatedAt : undefined,
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function readPainReliefEpisodes(userId: string | null): PainReliefEpisode[] {
  return sanitizePainReliefEpisodes(readUserJson(userId, STORAGE_KEY));
}

export function savePainReliefEpisode(
  userId: string | null,
  episode: PainReliefEpisode,
): PainReliefEpisode[] {
  const current = readPainReliefEpisodes(userId);
  const idx = current.findIndex((e) => e.id === episode.id);
  const next = [...current];
  const clean: PainReliefEpisode = {
    ...episode,
    otherNote: episode.otherNote?.trim().slice(0, 160) || undefined,
    followUpNote: episode.followUpNote?.trim().slice(0, 240) || undefined,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) next[idx] = clean;
  else next.unshift(clean);
  const sanitized = sanitizePainReliefEpisodes(next);
  writeUserJson(userId, STORAGE_KEY, sanitized);
  return sanitized;
}

export function deletePainReliefEpisode(
  userId: string | null,
  episodeId: string,
): PainReliefEpisode[] {
  const next = readPainReliefEpisodes(userId).filter((e) => e.id !== episodeId);
  writeUserJson(userId, STORAGE_KEY, next);
  return next;
}

export interface MeasureLibraryItem {
  measure: ReliefMeasure;
  occasions: number;
  respondedCount: number;
  pendingCount: number;
  helpfulCount: number;
  combinedCount: number;
  avgPainDrop: number | null;
}

export interface ComboLibraryItem {
  key: string;
  measures: ReliefMeasure[];
  occasions: number;
  respondedCount: number;
  pendingCount: number;
  helpfulCount: number;
}

export interface ReliefLibrarySummary {
  totalEpisodes: number;
  respondedEpisodes: number;
  pendingEpisodes: number;
  combinedEpisodes: number;
  byMeasure: MeasureLibraryItem[];
  combinations: ComboLibraryItem[];
}

export function buildReliefLibrary(episodes: PainReliefEpisode[]): ReliefLibrarySummary {
  const measureMap = new Map<
    ReliefMeasure,
    {
      occasions: number;
      respondedCount: number;
      pendingCount: number;
      helpfulCount: number;
      combinedCount: number;
      painDrops: number[];
    }
  >();
  const comboMap = new Map<
    string,
    {
      measures: ReliefMeasure[];
      occasions: number;
      respondedCount: number;
      pendingCount: number;
      helpfulCount: number;
    }
  >();

  let respondedEpisodes = 0;
  let pendingEpisodes = 0;
  let combinedEpisodes = 0;

  for (const ep of episodes) {
    const pending = isEpisodePending(ep);
    if (pending) pendingEpisodes++;
    else respondedEpisodes++;

    const isCombined = ep.measures.length >= 2;
    if (isCombined) combinedEpisodes++;

    const helpful = !pending && (isHelpfulRelief(ep.perceivedRelief) || (ep.afterPain != null && ep.initialPain - ep.afterPain >= 2));
    const drop = !pending && ep.afterPain != null ? ep.initialPain - ep.afterPain : null;

    for (const m of ep.measures) {
      const bucket = measureMap.get(m) ?? {
        occasions: 0,
        respondedCount: 0,
        pendingCount: 0,
        helpfulCount: 0,
        combinedCount: 0,
        painDrops: [],
      };
      bucket.occasions++;
      if (pending) bucket.pendingCount++;
      else bucket.respondedCount++;
      if (helpful) bucket.helpfulCount++;
      if (isCombined) bucket.combinedCount++;
      if (drop != null) bucket.painDrops.push(drop);
      measureMap.set(m, bucket);
    }

    if (isCombined) {
      const sortedMeasures = [...ep.measures].sort();
      const key = sortedMeasures.join('+');
      const combo = comboMap.get(key) ?? {
        measures: sortedMeasures,
        occasions: 0,
        respondedCount: 0,
        pendingCount: 0,
        helpfulCount: 0,
      };
      combo.occasions++;
      if (pending) combo.pendingCount++;
      else combo.respondedCount++;
      if (helpful) combo.helpfulCount++;
      comboMap.set(key, combo);
    }
  }

  const byMeasure: MeasureLibraryItem[] = Array.from(measureMap.entries())
    .map(([measure, b]) => ({
      measure,
      occasions: b.occasions,
      respondedCount: b.respondedCount,
      pendingCount: b.pendingCount,
      helpfulCount: b.helpfulCount,
      combinedCount: b.combinedCount,
      avgPainDrop: b.painDrops.length
        ? Math.round((b.painDrops.reduce((s, v) => s + v, 0) / b.painDrops.length) * 10) / 10
        : null,
    }))
    .sort((a, b) => b.occasions - a.occasions || b.helpfulCount - a.helpfulCount);

  const combinations: ComboLibraryItem[] = Array.from(comboMap.entries())
    .map(([key, c]) => ({ key, ...c }))
    .sort((a, b) => b.occasions - a.occasions || b.helpfulCount - a.helpfulCount);

  return {
    totalEpisodes: episodes.length,
    respondedEpisodes,
    pendingEpisodes,
    combinedEpisodes,
    byMeasure,
    combinations,
  };
}

export interface ActivityImpactSummary {
  highInterferenceDays: number;
  evaluatedDays: number;
  episodeCount: number;
  pendingCount: number;
  topMeasure: ReliefMeasure | null;
  visitQuestion: string | null;
}

export function summarizeActivityImpact(
  episodes: PainReliefEpisode[],
  symptomDetails: SymptomDetailsByDate,
  lang: 'es' | 'en',
): ActivityImpactSummary {
  const es = lang === 'es';
  const highDates = new Set<string>();
  const evaluatedDates = new Set<string>();

  for (const [date, map] of Object.entries(symptomDetails)) {
    if (!map) continue;
    const levels = Object.values(map)
      .map((d) => d?.interference)
      .filter((v): v is InterferenceLevel => v === 0 || v === 1 || v === 2 || v === 3);
    if (levels.length > 0) {
      evaluatedDates.add(date);
      if (Math.max(...levels) >= 2) highDates.add(date);
    }
  }
  for (const ep of episodes) {
    if (ep.interference != null) {
      evaluatedDates.add(ep.date);
      if (ep.interference >= 2) highDates.add(ep.date);
    }
  }

  const lib = buildReliefLibrary(episodes);
  const topMeasure = lib.byMeasure[0]?.measure ?? null;

  let visitQuestion: string | null = null;
  if (highDates.size > 0 || lib.totalEpisodes > 0) {
    const parts: string[] = [];
    if (highDates.size > 0) {
      parts.push(
        es
          ? `en ${highDates.size} ${highDates.size === 1 ? 'día' : 'días'} el dolor o los síntomas interfirieron bastante o mucho en mis actividades`
          : `on ${highDates.size} ${highDates.size === 1 ? 'day' : 'days'} pain or symptoms interfered quite a bit or a lot with my activities`,
      );
    }
    if (topMeasure) {
      parts.push(
        es
          ? `lo que más he probado es ${RELIEF_MEASURE_LABELS[topMeasure].es.toLowerCase()}`
          : `what I tried most is ${RELIEF_MEASURE_LABELS[topMeasure].en.toLowerCase()}`,
      );
    }
    visitQuestion = es
      ? `He registrado que ${parts.join(' y ')}. ¿Qué opciones de alivio o evaluación recomiendas?`
      : `I logged that ${parts.join(' and ')}. What relief options or evaluation do you recommend?`;
  }

  return {
    highInterferenceDays: highDates.size,
    evaluatedDays: evaluatedDates.size,
    episodeCount: lib.totalEpisodes,
    pendingCount: lib.pendingEpisodes,
    topMeasure,
    visitQuestion,
  };
}
