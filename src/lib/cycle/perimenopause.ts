import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';

/**
 * Optional perimenopause observation log and summary (Phase 7 · P3).
 * Focuses on cycle variability, hot flashes, sleep and emotional wellbeing.
 * Does NOT diagnose or classify a stage; content requires professional review before publication.
 */

export interface PerimenopauseEntry {
  id: string;
  date: string; // YYYY-MM-DD
  /** Hot flash episodes recorded on this day (0 = explicitly none; null = not evaluated). */
  hotFlashes: number | null;
  /** Night sweats (true = present, false = explicitly none, null = not evaluated). */
  nightSweats: boolean | null;
  /** Sleep quality 1..5 (null = not evaluated). */
  sleepQuality: number | null;
  /** Emotional wellbeing 1..5 (null = not evaluated). */
  emotionalWellbeing: number | null;
  note?: string;
  createdAt: string;
}

export interface PerimenopauseSummary {
  entriesCount: number;
  variability: {
    cyclesCount: number;
    minDays: number | null;
    maxDays: number | null;
    spreadDays: number | null;
  };
  hotFlashes: {
    daysEvaluated: number;
    daysWithEpisodes: number;
    totalEpisodes: number | null;
  };
  nightSweats: {
    daysEvaluated: number;
    daysPresent: number;
  };
  sleepQuality: {
    n: number;
    avg: number | null;
  };
  emotionalWellbeing: {
    n: number;
    avg: number | null;
  };
  requiresProfessionalReview: true;
}

const STORAGE_KEY = 'perimenopause_entries_v1';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function sanitizePerimenopauseEntries(raw: unknown): PerimenopauseEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: PerimenopauseEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (!isIsoDate(r.date)) continue;

    const hotFlashes =
      typeof r.hotFlashes === 'number' && Number.isFinite(r.hotFlashes) && r.hotFlashes >= 0
        ? Math.round(r.hotFlashes)
        : null;
    const nightSweats = typeof r.nightSweats === 'boolean' ? r.nightSweats : null;
    const sleepQuality =
      typeof r.sleepQuality === 'number' && Number.isFinite(r.sleepQuality) && r.sleepQuality >= 1 && r.sleepQuality <= 5
        ? Math.round(r.sleepQuality)
        : null;
    const emotionalWellbeing =
      typeof r.emotionalWellbeing === 'number' &&
      Number.isFinite(r.emotionalWellbeing) &&
      r.emotionalWellbeing >= 1 &&
      r.emotionalWellbeing <= 5
        ? Math.round(r.emotionalWellbeing)
        : null;

    out.push({
      id: r.id,
      date: r.date,
      hotFlashes,
      nightSweats,
      sleepQuality,
      emotionalWellbeing,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 300) : undefined,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function readPerimenopauseEntries(userId: string | null | undefined): PerimenopauseEntry[] {
  return sanitizePerimenopauseEntries(readUserJson(userId ?? null, STORAGE_KEY));
}

export function savePerimenopauseEntry(
  userId: string | null | undefined,
  entry: PerimenopauseEntry,
): PerimenopauseEntry[] {
  const current = readPerimenopauseEntries(userId);
  const filtered = current.filter((e) => e.id !== entry.id);
  const next = sanitizePerimenopauseEntries([entry, ...filtered]);
  writeUserJson(userId ?? null, STORAGE_KEY, next);
  return next;
}

export function deletePerimenopauseEntry(
  userId: string | null | undefined,
  id: string,
): PerimenopauseEntry[] {
  const next = readPerimenopauseEntries(userId).filter((e) => e.id !== id);
  writeUserJson(userId ?? null, STORAGE_KEY, next);
  return next;
}

export function summarizePerimenopause(params: {
  entries: PerimenopauseEntry[];
  cycleLengthsDays: number[];
  from?: string;
  to?: string;
}): PerimenopauseSummary {
  const scoped = params.entries.filter(
    (e) => (!params.from || e.date >= params.from) && (!params.to || e.date <= params.to),
  );
  const validCycles = params.cycleLengthsDays.filter((d) => Number.isFinite(d) && d > 0);
  const minDays = validCycles.length ? Math.min(...validCycles) : null;
  const maxDays = validCycles.length ? Math.max(...validCycles) : null;

  let hfEvaluated = 0;
  let hfWithEpisodes = 0;
  let hfTotal = 0;
  let nsEvaluated = 0;
  let nsPresent = 0;
  let sleepN = 0;
  let sleepSum = 0;
  let emoN = 0;
  let emoSum = 0;

  for (const e of scoped) {
    if (e.hotFlashes != null) {
      hfEvaluated += 1;
      hfTotal += e.hotFlashes;
      if (e.hotFlashes > 0) hfWithEpisodes += 1;
    }
    if (e.nightSweats != null) {
      nsEvaluated += 1;
      if (e.nightSweats) nsPresent += 1;
    }
    if (e.sleepQuality != null) {
      sleepN += 1;
      sleepSum += e.sleepQuality;
    }
    if (e.emotionalWellbeing != null) {
      emoN += 1;
      emoSum += e.emotionalWellbeing;
    }
  }

  return {
    entriesCount: scoped.length,
    variability: {
      cyclesCount: validCycles.length,
      minDays,
      maxDays,
      spreadDays: minDays != null && maxDays != null ? maxDays - minDays : null,
    },
    hotFlashes: {
      daysEvaluated: hfEvaluated,
      daysWithEpisodes: hfWithEpisodes,
      totalEpisodes: hfEvaluated > 0 ? hfTotal : null,
    },
    nightSweats: {
      daysEvaluated: nsEvaluated,
      daysPresent: nsPresent,
    },
    sleepQuality: {
      n: sleepN,
      avg: sleepN > 0 ? Math.round((sleepSum / sleepN) * 10) / 10 : null,
    },
    emotionalWellbeing: {
      n: emoN,
      avg: emoN > 0 ? Math.round((emoSum / emoN) * 10) / 10 : null,
    },
    requiresProfessionalReview: true,
  };
}
