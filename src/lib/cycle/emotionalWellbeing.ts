/**
 * Voluntary emotional wellbeing & body confidence journal (Fase 5).
 * Excludes facial analysis and aesthetic scores.
 * Sensitive entries are NOT included in visit summaries by default (includeInVisitSummary defaults to false).
 */

export type WellbeingDimension =
  | 'mood'
  | 'irritability'
  | 'anxiety'
  | 'sensitivity'
  | 'focus'
  | 'interest'
  | 'confidence'
  | 'socialImpact';

export const WELLBEING_DIMENSIONS: WellbeingDimension[] = [
  'mood',
  'irritability',
  'anxiety',
  'sensitivity',
  'focus',
  'interest',
  'confidence',
  'socialImpact',
];

export const WELLBEING_DIMENSION_LABELS: Record<WellbeingDimension, { es: string; en: string }> = {
  mood: { es: 'Ánimo', en: 'Mood' },
  irritability: { es: 'Irritabilidad', en: 'Irritability' },
  anxiety: { es: 'Ansiedad', en: 'Anxiety' },
  sensitivity: { es: 'Sensibilidad', en: 'Sensitivity' },
  focus: { es: 'Concentración', en: 'Focus' },
  interest: { es: 'Interés', en: 'Interest' },
  confidence: { es: 'Confianza corporal', en: 'Body confidence' },
  socialImpact: { es: 'Impacto social o laboral', en: 'Social or work impact' },
};

export type PostPeriodEvolution = 'better' | 'same' | 'worse';

export const POST_PERIOD_EVOLUTION_LABELS: Record<PostPeriodEvolution, { es: string; en: string }> = {
  better: { es: 'Mejoró tras la regla', en: 'Improved after period' },
  same: { es: 'Siguió igual', en: 'Stayed the same' },
  worse: { es: 'Empeoró', en: 'Worsened' },
};

export interface EmotionalWellbeingEntry {
  id: string;
  date: string; // YYYY-MM-DD
  ratings: Partial<Record<WellbeingDimension, number | null>>; // Optional 1..5
  postPeriodEvolution: PostPeriodEvolution | null;
  whatHelped?: string;
  note?: string;
  /** Explicit opt-in for visit summary sharing. ALWAYS defaults to false. */
  includeInVisitSummary: boolean;
  createdAt: string;
}

const STORAGE_PREFIX = 'azela_emotional_wellbeing_v1:';
const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function sanitizeWellbeingEntries(raw: unknown): EmotionalWellbeingEntry[] {
  if (!Array.isArray(raw)) return [];
  const validEvo = new Set<PostPeriodEvolution>(['better', 'same', 'worse']);
  const out: EmotionalWellbeingEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || !r.id.trim()) continue;
    if (!isIsoDate(r.date)) continue;

    const ratings: Partial<Record<WellbeingDimension, number | null>> = {};
    if (r.ratings && typeof r.ratings === 'object') {
      const rr = r.ratings as Record<string, unknown>;
      for (const dim of WELLBEING_DIMENSIONS) {
        const val = rr[dim];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 1 && val <= 5) {
          ratings[dim] = Math.round(val);
        }
      }
    }

    const postPeriodEvolution = validEvo.has(r.postPeriodEvolution as PostPeriodEvolution)
      ? (r.postPeriodEvolution as PostPeriodEvolution)
      : null;

    out.push({
      id: r.id.trim(),
      date: r.date,
      ratings,
      postPeriodEvolution,
      whatHelped: typeof r.whatHelped === 'string' && r.whatHelped.trim() ? r.whatHelped.trim().slice(0, 240) : undefined,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 320) : undefined,
      // Strict default: never share unless explicitly opted in.
      includeInVisitSummary: r.includeInVisitSummary === true,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export function readWellbeingEntries(userId: string | null | undefined): EmotionalWellbeingEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? sanitizeWellbeingEntries(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export function saveWellbeingEntry(
  userId: string | null | undefined,
  entry: Omit<EmotionalWellbeingEntry, 'includeInVisitSummary'> & { includeInVisitSummary?: boolean },
): EmotionalWellbeingEntry[] {
  const safe: EmotionalWellbeingEntry = {
    ...entry,
    includeInVisitSummary: entry.includeInVisitSummary === true,
  };
  const current = readWellbeingEntries(userId);
  const next = sanitizeWellbeingEntries([safe, ...current.filter((e) => e.id !== safe.id)]);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function deleteWellbeingEntry(userId: string | null | undefined, id: string): EmotionalWellbeingEntry[] {
  const next = readWellbeingEntries(userId).filter((e) => e.id !== id);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

/**
 * Builds the private visit summary ONLY from entries where the user explicitly chose
 * `includeInVisitSummary: true`.
 */
export function buildPrivateWellbeingVisitSummary(
  entries: readonly EmotionalWellbeingEntry[],
  lang: 'es' | 'en',
): {
  sharedCount: number;
  entries: EmotionalWellbeingEntry[];
  highlights: string[];
} {
  const shared = entries.filter((e) => e.includeInVisitSummary === true);
  if (shared.length === 0) {
    return { sharedCount: 0, entries: [], highlights: [] };
  }
  const es = lang === 'es';
  const highlights: string[] = [];
  const helped = shared.map((e) => e.whatHelped).filter((v): v is string => !!v);
  if (helped.length > 0) {
    highlights.push(
      es
        ? `Qué ayudó: ${helped.slice(0, 3).join('; ')}`
        : `What helped: ${helped.slice(0, 3).join('; ')}`,
    );
  }
  const evolved = shared.filter((e) => e.postPeriodEvolution != null);
  if (evolved.length > 0) {
    const latest = evolved[0].postPeriodEvolution!;
    highlights.push(POST_PERIOD_EVOLUTION_LABELS[latest][lang]);
  }
  return { sharedCount: shared.length, entries: shared, highlights };
}
