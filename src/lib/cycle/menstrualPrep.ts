/**
 * Menstrual preparation notice (Fase 5).
 * Discrete, configurable in-PWA reminder. Omits exact dates whenever the interval is uncertain.
 */
import type { CycleEstimate } from './cycleEngine';

export type PrepProduct = 'pads' | 'tampons' | 'cup' | 'disc' | 'period_underwear' | 'liners';

export const PREP_PRODUCTS: PrepProduct[] = [
  'pads',
  'tampons',
  'cup',
  'disc',
  'period_underwear',
  'liners',
];

export const PREP_PRODUCT_LABELS: Record<PrepProduct, { es: string; en: string }> = {
  pads: { es: 'Compresas', en: 'Pads' },
  tampons: { es: 'Tampones', en: 'Tampons' },
  cup: { es: 'Copa menstrual', en: 'Menstrual cup' },
  disc: { es: 'Disco menstrual', en: 'Menstrual disc' },
  period_underwear: { es: 'Ropa menstrual', en: 'Period underwear' },
  liners: { es: 'Protectores', en: 'Liners' },
};

export interface MenstrualPrepConfig {
  enabled: boolean;
  /** Days before the expected window to surface the discrete in-PWA notice. */
  daysBefore: number;
  products: PrepProduct[];
  /** Optional free-text reminder of upcoming commitments (travel, exams, events). */
  upcomingCommitments: string;
}

export const DEFAULT_MENSTRUAL_PREP_CONFIG: MenstrualPrepConfig = {
  enabled: true,
  daysBefore: 4,
  products: ['pads'],
  upcomingCommitments: '',
};

const STORAGE_PREFIX = 'azela_menstrual_prep_v1:';

function storageKey(userId: string | null | undefined): string {
  return `${STORAGE_PREFIX}${userId || 'guest'}`;
}

export function sanitizeMenstrualPrepConfig(raw: unknown): MenstrualPrepConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MENSTRUAL_PREP_CONFIG };
  const r = raw as Record<string, unknown>;
  const validProducts = new Set<PrepProduct>(PREP_PRODUCTS);
  const products = Array.isArray(r.products)
    ? r.products.filter((p): p is PrepProduct => typeof p === 'string' && validProducts.has(p as PrepProduct))
    : [...DEFAULT_MENSTRUAL_PREP_CONFIG.products];
  const daysRaw = Number(r.daysBefore);
  const daysBefore = Number.isFinite(daysRaw) ? Math.min(10, Math.max(1, Math.round(daysRaw))) : 4;
  return {
    enabled: typeof r.enabled === 'boolean' ? r.enabled : DEFAULT_MENSTRUAL_PREP_CONFIG.enabled,
    daysBefore,
    products,
    upcomingCommitments: typeof r.upcomingCommitments === 'string' ? r.upcomingCommitments.slice(0, 240) : '',
  };
}

export function readMenstrualPrepConfig(userId: string | null | undefined): MenstrualPrepConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_MENSTRUAL_PREP_CONFIG };
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    return raw ? sanitizeMenstrualPrepConfig(JSON.parse(raw)) : { ...DEFAULT_MENSTRUAL_PREP_CONFIG };
  } catch {
    return { ...DEFAULT_MENSTRUAL_PREP_CONFIG };
  }
}

export function saveMenstrualPrepConfig(
  userId: string | null | undefined,
  config: MenstrualPrepConfig,
): MenstrualPrepConfig {
  const clean = sanitizeMenstrualPrepConfig(config);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(storageKey(userId), JSON.stringify(clean));
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}

export interface MenstrualPrepNotice {
  show: boolean;
  /** True when the interval is wide/irregular/low-confidence, so exact dates are intentionally omitted. */
  uncertainInterval: boolean;
  headline: string;
  timingNote: string;
  products: PrepProduct[];
  previousSymptoms: string[];
  reliefResources: string[];
  upcomingCommitments: string | null;
}

export function buildMenstrualPrepNotice(params: {
  config: MenstrualPrepConfig;
  estimate: Pick<CycleEstimate, 'irregular' | 'confidence' | 'shortestExpected' | 'longestExpected' | 'lengths'> | null;
  daysToPeriod: number | null;
  paused?: boolean;
  hormonalSuppressed?: boolean;
  predictionsDisabled?: boolean;
  previousSymptoms?: string[];
  reliefResources?: string[];
  lang: 'es' | 'en';
}): MenstrualPrepNotice {
  const {
    config,
    estimate,
    daysToPeriod,
    paused = false,
    hormonalSuppressed = false,
    predictionsDisabled = false,
    previousSymptoms = [],
    reliefResources = [],
    lang,
  } = params;
  const es = lang === 'es';

  const hidden: MenstrualPrepNotice = {
    show: false,
    uncertainInterval: true,
    headline: '',
    timingNote: '',
    products: config.products,
    previousSymptoms,
    reliefResources,
    upcomingCommitments: config.upcomingCommitments.trim() || null,
  };

  if (!config.enabled || paused || hormonalSuppressed || predictionsDisabled) {
    return hidden;
  }

  const spread = estimate ? estimate.longestExpected - estimate.shortestExpected : null;
  const uncertainInterval =
    !estimate ||
    estimate.irregular ||
    estimate.confidence === 'low' ||
    estimate.lengths.length < 3 ||
    (spread != null && spread > 7);

  // When reliable and far away, do not show yet.
  if (!uncertainInterval && daysToPeriod != null && daysToPeriod > config.daysBefore) {
    return hidden;
  }

  const headline = es ? 'Preparación suave' : 'Gentle preparation';
  const timingNote = uncertainInterval
    ? (es
        ? 'Tu intervalo es variable o aún hay pocos ciclos registrados. Omitimos fechas exactas para no generar falsas expectativas.'
        : 'Your interval is variable or there are few logged cycles yet. Exact dates are omitted to avoid false precision.')
    : daysToPeriod != null && daysToPeriod <= 0
      ? (es
          ? 'Tu ventana estimada ya está abierta. Ten a mano lo que sueles necesitar.'
          : 'Your estimated window is open. Keep what you usually need nearby.')
      : (es
          ? `Tu ventana estimada se acerca (en torno a ${daysToPeriod} ${daysToPeriod === 1 ? 'día' : 'días'}).`
          : `Your estimated window is coming up (around ${daysToPeriod} ${daysToPeriod === 1 ? 'day' : 'days'}).`);

  return {
    show: true,
    uncertainInterval,
    headline,
    timingNote,
    products: config.products,
    previousSymptoms: previousSymptoms.slice(0, 5),
    reliefResources: reliefResources.slice(0, 4),
    upcomingCommitments: config.upcomingCommitments.trim() || null,
  };
}
