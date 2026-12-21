import type { ContextCategory } from '@/lib/ai/contextSelection';
import { parseContextSelection } from '@/lib/ai/contextSelection';
import { LAB_MARKERS } from '@/lib/pmos/metrics';
import { scoresFromEntry, SYMPTOM_KEYS, symptomLabel, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { computeTrackingWindow, diffDaysInclusive } from '@/lib/tracking/window';
import type { CustomTracking, TrackingDataSource } from '@/lib/tracking/types';
import { DATA_SOURCE_LABELS } from '@/lib/tracking/types';
import type { PMOSSymptomEntry } from '@/types';

/**
 * Pure deterministic engine for Azela's verifiable AI assistant.
 * No network, database, or browser storage calls belong in this file.
 */

export const CALC_VERSION = 1;
export const MAX_WINDOW_DAYS = 90;
export const MAX_EXCLUSIONS = 200;

export type VerifiedLang = 'es' | 'en';

export type VerifiedIntent =
  | 'symptom_frequency'
  | 'energy_evolution'
  | 'since_last_visit'
  | 'pending_questions'
  | 'tracking_gaps';

export const VERIFIED_INTENTS: readonly VerifiedIntent[] = [
  'symptom_frequency',
  'energy_evolution',
  'since_last_visit',
  'pending_questions',
  'tracking_gaps',
] as const;

export const INTENT_LABELS: Record<VerifiedIntent, { es: string; en: string; icon: string }> = {
  symptom_frequency: {
    es: 'Frecuencia de síntomas',
    en: 'Symptom frequency',
    icon: 'vital_signs',
  },
  energy_evolution: {
    es: 'Evolución de energía',
    en: 'Energy evolution',
    icon: 'bolt',
  },
  since_last_visit: {
    es: 'Desde mi última consulta',
    en: 'Since my last visit',
    icon: 'clinical_notes',
  },
  pending_questions: {
    es: 'Preguntas pendientes',
    en: 'Pending questions',
    icon: 'help',
  },
  tracking_gaps: {
    es: 'Registros faltantes',
    en: 'Missing records',
    icon: 'fact_check',
  },
};

export interface VerifiedExclusions {
  dates: string[];
  rowKeys: string[];
}

export interface VerifiedRequest {
  intent: VerifiedIntent;
  /** Optional symptom key for `symptom_frequency`; when omitted, top symptoms are summarized. */
  symptomKey?: SymptomKey | null;
  startDate: string;
  endDate: string;
  compare: boolean;
  /** Confirmed reference date (YYYY-MM-DD, inclusive) for `since_last_visit`. */
  referenceDate?: string | null;
  confirmedAttended?: boolean;
  /** Tracking ID for `tracking_gaps`. */
  trackingId?: string | null;
  contextCategories: ContextCategory[];
  exclusions: VerifiedExclusions;
  language: VerifiedLang;
  timeZone?: string;
}

export interface DateWindow {
  startDate: string;
  endDate: string;
  days: number;
}

export interface CandidateRecord {
  id: string;
  date: string;
  sourceType:
    | 'pcos_symptom'
    | 'daily_energy'
    | 'appointment'
    | 'doctor_question'
    | 'lab_result'
    | 'period'
    | 'dose_change'
    | 'side_effect'
    | 'med_log'
    | 'bleeding'
    | 'workout'
    | 'meal';
  category: ContextCategory;
  label: string;
  summary: string;
  excluded: boolean;
}

export type FactStatus =
  | 'ok'
  | 'partial'
  | 'insufficient'
  | 'missing_permission'
  | 'error'
  | 'needs_confirmation';

export interface FactCoverage {
  evaluated: number;
  expected: number;
  excluded: number;
  missing: number;
  complete: boolean;
}

export interface FactItem {
  id: string;
  kind:
    | 'symptom_count'
    | 'symptom_comparison'
    | 'energy_avg'
    | 'energy_comparison'
    | 'visit_reference'
    | 'visit_change'
    | 'questions_count'
    | 'tracking_source'
    | 'tracking_status';
  window: 'current' | 'previous';
  label: string;
  valueText: string;
  explanationKey: string;
  status: FactStatus;
  coverage: FactCoverage;
  numeric?: {
    present?: number;
    evaluated?: number;
    avg?: number | null;
    previousAvg?: number | null;
    count?: number;
  };
  sourceIds: string[];
}

export interface SourceRef {
  id: string;
  type: CandidateRecord['sourceType'];
  date: string;
  role: 'positive' | 'negative' | 'evaluated' | 'reference' | 'context';
  label: string;
  valueText: string;
}

export type MissingReason =
  | 'no_evaluation'
  | 'excluded'
  | 'missing_permission'
  | 'local_pending'
  | 'read_error'
  | 'unconfirmed_visit'
  | 'truncated'
  | 'no_records';

export interface MissingDataNotice {
  reason: MissingReason;
  label: string;
}

export type SuggestedActionKind =
  | 'save_observation'
  | 'add_question'
  | 'create_task'
  | 'open_tracking'
  | 'start_tracking';

export interface SuggestedAction {
  id: string;
  kind: SuggestedActionKind;
  label: string;
  destination: string;
  draft: {
    title: string;
    body: string;
    symptomKey?: SymptomKey;
    startDate?: string;
    endDate?: string;
    daysPresent?: number;
    daysEvaluated?: number;
    dueDate?: string | null;
    observationKind?: 'medication_adjustment' | 'study_request' | 'general_indication' | 'referral';
  };
}

export interface GeminiFactSummary {
  id: string;
  kind: FactItem['kind'];
  window: FactItem['window'];
  status: FactStatus;
  complete: boolean;
  explanationKey: string;
  qualitativeSummary: string;
}

export interface GeminiFactsPayload {
  intent: VerifiedIntent;
  language: VerifiedLang;
  hideNumbers: boolean;
  compare: boolean;
  hasUsefulEvidence: boolean;
  allowedFactIds: string[];
  allowedNoteKeys: string[];
  facts: GeminiFactSummary[];
  caveatCodes: MissingReason[];
}

export interface VerifiedResult {
  intent: VerifiedIntent;
  language: VerifiedLang;
  window: DateWindow;
  previousWindow: DateWindow | null;
  effectiveCategories: ContextCategory[];
  hideNumbers: boolean;
  referenceDate: string | null;
  candidates: CandidateRecord[];
  /** Proposed past appointments (date + specialty only, never notes or doctor name). */
  appointmentProposals: { id: string; date: string; label: string }[];
  /** Available custom trackings (id + title + status) for selection. */
  trackingOptions: { id: string; title: string; status: string }[];
  facts: FactItem[];
  sources: SourceRef[];
  missingData: MissingDataNotice[];
  suggestedActions: SuggestedAction[];
  /** Direct deterministic text without calling Gemini. */
  text: string;
  geminiPayload: GeminiFactsPayload;
  explanationStatus: 'direct' | 'assisted' | 'fallback';
  previewToken?: string;
  /** Server-only digest fingerprint for preview verification. */
  fingerprint?: string;
}

export interface RawVerifiedData {
  today: string;
  hideNumbers: boolean;
  readErrors: string[];
  truncatedSources: string[];
  pcosRows: (Partial<PMOSSymptomEntry> & { id?: string; date: string })[];
  dailyLogs: { id?: string; date: string; energy_level: number | null; sleep_hours?: number | null }[];
  appointments: { id: string; date: string; time?: string | null; specialty?: string | null }[];
  doctorQuestions: { id: string; question: string; done: boolean; created_at: string }[];
  labs: { id?: string; marker: string; value: number; date: string }[];
  periods: { id?: string; start_date: string; end_date?: string | null }[];
  medications: { id: string; name: string; dose?: string | null }[];
  doseChanges: { id?: string; medication_id: string; date: string; dose: string }[];
  sideEffects: { id?: string; medication_id?: string; date: string; effect: string; severity: number }[];
  medLogs: { id?: string; medication_id: string; date: string; taken: boolean }[];
  bleedingDates: { id?: string; date: string }[];
  workoutDates: { id?: string; date: string }[];
  mealDates: { id?: string; date: string }[];
  customTrackings: CustomTracking[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ROW_KEY_RE = /^[a-z0-9_:-]{1,120}$/i;

export function isValidIsoDate(v: unknown): v is string {
  if (typeof v !== 'string' || !DATE_RE.test(v)) return false;
  const parsed = Date.parse(`${v}T12:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === v;
}

export function addUtcDays(iso: string, delta: number): string {
  const ms = Date.parse(`${iso}T12:00:00Z`);
  return new Date(ms + delta * 86_400_000).toISOString().slice(0, 10);
}

export function enumerateDates(start: string, end: string): string[] {
  if (!isValidIsoDate(start) || !isValidIsoDate(end) || end < start) return [];
  const out: string[] = [];
  let cur = start;
  while (cur <= end && out.length <= MAX_WINDOW_DAYS + 1) {
    out.push(cur);
    cur = addUtcDays(cur, 1);
  }
  return out;
}

export function previousWindowOf(start: string, end: string): DateWindow {
  const days = Math.max(1, diffDaysInclusive(start, end));
  const prevEnd = addUtcDays(start, -1);
  const prevStart = addUtcDays(prevEnd, -(days - 1));
  return { startDate: prevStart, endDate: prevEnd, days };
}

export type ParseRequestResult =
  | { ok: true; value: VerifiedRequest }
  | { ok: false; error: string };

/** Strictly validates a verified-query request before any database call. */
export function validateVerifiedRequest(raw: unknown, today: string): ParseRequestResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'invalid request body' };
  }
  const r = raw as Record<string, unknown>;
  const intent = r.intent;
  if (typeof intent !== 'string' || !VERIFIED_INTENTS.includes(intent as VerifiedIntent)) {
    return { ok: false, error: 'invalid intent' };
  }
  const sel = parseContextSelection(r.contextCategories);
  if (!sel.ok) return { ok: false, error: 'invalid contextCategories' };

  const language: VerifiedLang = r.language === 'en' ? 'en' : 'es';
  const compare = r.compare === true;
  const confirmedAttended = r.confirmedAttended === true;

  const startRaw = r.startDate;
  const endRaw = r.endDate;
  if (!isValidIsoDate(startRaw) || !isValidIsoDate(endRaw)) {
    return { ok: false, error: 'invalid date range' };
  }
  if (endRaw < startRaw) {
    return { ok: false, error: 'endDate must be >= startDate' };
  }
  const cappedEnd = endRaw > today ? today : endRaw;
  const effectiveStart = startRaw > cappedEnd ? cappedEnd : startRaw;
  const windowDays = diffDaysInclusive(effectiveStart, cappedEnd);
  if (windowDays < 1 || windowDays > MAX_WINDOW_DAYS) {
    return { ok: false, error: `window must be between 1 and ${MAX_WINDOW_DAYS} days` };
  }

  let symptomKey: SymptomKey | null = null;
  if (r.symptomKey !== undefined && r.symptomKey !== null && r.symptomKey !== '') {
    if (typeof r.symptomKey !== 'string' || !SYMPTOM_KEYS.includes(r.symptomKey as SymptomKey)) {
      return { ok: false, error: 'invalid symptomKey' };
    }
    symptomKey = r.symptomKey as SymptomKey;
  }

  let referenceDate: string | null = null;
  if (r.referenceDate !== undefined && r.referenceDate !== null && r.referenceDate !== '') {
    if (!isValidIsoDate(r.referenceDate) || r.referenceDate > today) {
      return { ok: false, error: 'invalid referenceDate' };
    }
    referenceDate = r.referenceDate;
  }

  let trackingId: string | null = null;
  if (r.trackingId !== undefined && r.trackingId !== null && r.trackingId !== '') {
    if (typeof r.trackingId !== 'string' || r.trackingId.length > 80) {
      return { ok: false, error: 'invalid trackingId' };
    }
    trackingId = r.trackingId;
  }

  const exRaw = (r.exclusions ?? {}) as Record<string, unknown>;
  const datesRaw = Array.isArray(exRaw.dates) ? exRaw.dates : [];
  const rowKeysRaw = Array.isArray(exRaw.rowKeys) ? exRaw.rowKeys : [];
  if (datesRaw.length > MAX_EXCLUSIONS || rowKeysRaw.length > MAX_EXCLUSIONS) {
    return { ok: false, error: 'too many exclusions' };
  }
  const dates = Array.from(new Set(datesRaw.filter(isValidIsoDate))).sort();
  const rowKeys = Array.from(
    new Set(rowKeysRaw.filter((k): k is string => typeof k === 'string' && SAFE_ROW_KEY_RE.test(k))),
  ).sort();

  const timeZone =
    typeof r.timeZone === 'string' && r.timeZone.length > 0 && r.timeZone.length <= 64
      ? r.timeZone
      : undefined;

  return {
    ok: true,
    value: {
      intent: intent as VerifiedIntent,
      symptomKey,
      startDate: effectiveStart,
      endDate: cappedEnd,
      compare,
      referenceDate,
      confirmedAttended,
      trackingId,
      contextCategories: sel.value,
      exclusions: { dates, rowKeys },
      language,
      timeZone,
    },
  };
}

/** Required category map per intent (none is ever auto-enabled). */
export function requiredCategoriesForIntent(intent: VerifiedIntent): ContextCategory[] {
  switch (intent) {
    case 'symptom_frequency':
    case 'energy_evolution':
      return ['symptoms'];
    case 'since_last_visit':
    case 'pending_questions':
    case 'tracking_gaps':
      return ['visits'];
  }
}

export const ALLOWED_NOTE_KEYS = [
  'none',
  'focus_coverage_gap',
  'suggest_doctor_prep',
  'highlight_comparison',
  'confirm_reference_visit',
  'note_missing_permissions',
] as const;
export type AllowedNoteKey = (typeof ALLOWED_NOTE_KEYS)[number];

const NOTE_TEXT: Record<AllowedNoteKey, { es: string; en: string }> = {
  none: { es: '', en: '' },
  focus_coverage_gap: {
    es: 'Faltan días evaluados en el periodo; conviene completar el seguimiento antes de sacar conclusiones.',
    en: 'Some days were not evaluated during the period; completing more logs helps before drawing conclusions.',
  },
  suggest_doctor_prep: {
    es: 'Puedes guardar este resumen o convertirlo en una pregunta para llevar a tu próxima consulta.',
    en: 'You can save this summary or turn it into a question for your next visit.',
  },
  highlight_comparison: {
    es: 'Los dos periodos se muestran por separado para que puedas comprobar la cobertura de cada uno.',
    en: 'Both periods are shown separately so you can check the coverage of each.',
  },
  confirm_reference_visit: {
    es: 'Confirma primero la fecha de tu última consulta atendida para calcular los cambios exactos.',
    en: 'Confirm the date of your last attended visit first to compute exact changes.',
  },
  note_missing_permissions: {
    es: 'Algunas categorías no están adjuntas, así que esos datos no se consultaron.',
    en: 'Some categories are not attached, so those records were not read.',
  },
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const inRange = (d: string, start: string, end: string) => d >= start && d <= end;

function isRowExcluded(ex: VerifiedExclusions, date: string, rowKey: string): boolean {
  return ex.dates.includes(date) || ex.rowKeys.includes(rowKey);
}

function qualitativeFrequency(present: number, evaluated: number, lang: VerifiedLang): string {
  const es = lang === 'es';
  if (evaluated === 0) return es ? 'Sin días evaluados' : 'No evaluated days';
  if (present === 0) return es ? 'No apareció en los días evaluados' : 'Did not appear on evaluated days';
  const r = present / evaluated;
  if (r < 0.25) return es ? 'Ocasional' : 'Occasional';
  if (r < 0.6) return es ? 'Varios días' : 'Several days';
  return es ? 'Frecuente' : 'Frequent';
}

function qualitativeEnergy(avg: number | null, lang: VerifiedLang): string {
  const es = lang === 'es';
  if (avg == null) return es ? 'Sin registros' : 'No records';
  if (avg < 4) return es ? 'Baja' : 'Low';
  if (avg < 7) return es ? 'Media' : 'Moderate';
  return es ? 'Alta' : 'High';
}

/** Shared deterministic symptom summary: matches `tracking/summary.ts` (0 = evaluated, null = absent, last row per date wins). */
export function summarizeSymptomPresence(
  entries: (Partial<PMOSSymptomEntry> & { id?: string; date: string })[],
  symptomKey: SymptomKey,
  startDate: string,
  endDate: string,
  exclusions: VerifiedExclusions,
): {
  presentDays: number;
  evaluatedDays: number;
  excludedDays: number;
  missingDays: number;
  expectedDays: number;
  byDate: { date: string; rowKey: string; value: number; excluded: boolean }[];
} {
  const latestByDate = new Map<string, { rowKey: string; value: number }>();
  const sorted = [...entries].sort((a, b) => {
    const dc = a.date.slice(0, 10).localeCompare(b.date.slice(0, 10));
    if (dc !== 0) return dc;
    return String(a.id ?? '').localeCompare(String(b.id ?? ''));
  });
  for (const row of sorted) {
    const d = row.date.slice(0, 10);
    if (!inRange(d, startDate, endDate)) continue;
    const scores = scoresFromEntry(row);
    const val = scores[symptomKey];
    if (typeof val !== 'number' || Number.isNaN(val)) continue;
    const rowKey = `pcos:${d}`;
    latestByDate.set(d, { rowKey, value: val });
  }

  const allDates = enumerateDates(startDate, endDate);
  let presentDays = 0;
  let evaluatedDays = 0;
  let excludedDays = 0;
  const byDate: { date: string; rowKey: string; value: number; excluded: boolean }[] = [];

  for (const d of allDates) {
    const hit = latestByDate.get(d);
    if (!hit) continue;
    const excluded = isRowExcluded(exclusions, d, hit.rowKey);
    byDate.push({ date: d, rowKey: hit.rowKey, value: hit.value, excluded });
    if (excluded) {
      excludedDays += 1;
    } else {
      evaluatedDays += 1;
      if (hit.value > 0) presentDays += 1;
    }
  }
  const missingDays = Math.max(0, allDates.length - evaluatedDays - excludedDays);
  return {
    presentDays,
    evaluatedDays,
    excludedDays,
    missingDays,
    expectedDays: allDates.length,
    byDate,
  };
}

/** Main pure computation entry point shared by preview and chat routes. */
export function computeVerifiedFacts(raw: RawVerifiedData, req: VerifiedRequest): VerifiedResult {
  const es = req.language === 'es';
  const hide = raw.hideNumbers;
  const win: DateWindow = {
    startDate: req.startDate,
    endDate: req.endDate,
    days: diffDaysInclusive(req.startDate, req.endDate),
  };
  const prevWin = req.compare ? previousWindowOf(req.startDate, req.endDate) : null;
  const hasCat = (c: ContextCategory) => req.contextCategories.includes(c);

  const candidates: CandidateRecord[] = [];
  const facts: FactItem[] = [];
  const sources: SourceRef[] = [];
  const missingData: MissingDataNotice[] = [];
  const suggestedActions: SuggestedAction[] = [];

  const appointmentProposals = raw.appointments
    .filter((a) => a.date.slice(0, 10) <= raw.today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10)
    .map((a) => ({
      id: `appointment:${a.id}`,
      date: a.date.slice(0, 10),
      label: a.specialty
        ? `${a.date.slice(0, 10)} · ${a.specialty}`
        : a.date.slice(0, 10),
    }));

  const trackingOptions = raw.customTrackings.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
  }));

  for (const errTable of raw.readErrors) {
    missingData.push({
      reason: 'read_error',
      label: es
        ? `No se pudo leer ${errTable}. Los cálculos afectados se han bloqueado.`
        : `Could not read ${errTable}. Affected calculations were blocked.`,
    });
  }
  for (const trunc of raw.truncatedSources) {
    missingData.push({
      reason: 'truncated',
      label: es
        ? `La consulta de ${trunc} alcanzó el límite máximo y puede estar incompleta.`
        : `The ${trunc} query hit its limit and may be incomplete.`,
    });
  }

  let effectiveRefDate: string | null = null;
  const addSource = (s: SourceRef) => {
    sources.push(s);
    return s.id;
  };
  const addCandidate = (c: CandidateRecord) => {
    if (!candidates.some((x) => x.id === c.id)) candidates.push(c);
  };

  // ── 1. SYMPTOM FREQUENCY ──────────────────────────────────────────────
  if (req.intent === 'symptom_frequency') {
    if (!hasCat('symptoms')) {
      missingData.push({
        reason: 'missing_permission',
        label: es
          ? 'Activa la categoría «Síntomas físicos» para calcular frecuencias.'
          : 'Enable the "Physical symptoms" category to compute frequencies.',
      });
      facts.push({
        id: 'f1',
        kind: 'symptom_count',
        window: 'current',
        label: es ? 'Frecuencia de síntomas' : 'Symptom frequency',
        valueText: es
          ? 'No se adjuntó la categoría de síntomas físicos.'
          : 'Physical symptoms category was not attached.',
        explanationKey: 'missing_permission',
        status: 'missing_permission',
        coverage: { evaluated: 0, expected: win.days, excluded: 0, missing: win.days, complete: false },
        sourceIds: [],
      });
    } else if (raw.readErrors.includes('pcos_symptoms')) {
      facts.push({
        id: 'f1',
        kind: 'symptom_count',
        window: 'current',
        label: es ? 'Frecuencia de síntomas' : 'Symptom frequency',
        valueText: es
          ? 'No fue posible consultar tus registros de síntomas en este momento.'
          : 'Could not read your symptom records right now.',
        explanationKey: 'read_error',
        status: 'error',
        coverage: { evaluated: 0, expected: win.days, excluded: 0, missing: win.days, complete: false },
        sourceIds: [],
      });
    } else {
      const scanStart = prevWin ? prevWin.startDate : win.startDate;
      // Build day candidates from pcosRows in scanned range (deduped by date, latest row wins).
      const rowsByDate = new Map<string, Partial<PMOSSymptomEntry> & { id?: string; date: string }>();
      for (const r of [...raw.pcosRows].sort((a, b) => a.date.localeCompare(b.date) || String(a.id ?? '').localeCompare(String(b.id ?? '')))) {
        const d = r.date.slice(0, 10);
        if (inRange(d, scanStart, win.endDate)) rowsByDate.set(d, r);
      }

      const targetKeys: SymptomKey[] = req.symptomKey
        ? [req.symptomKey]
        : (() => {
            // Rank symptoms by present days in current window.
            const scored = SYMPTOM_KEYS.map((k) => ({
              key: k,
              s: summarizeSymptomPresence(raw.pcosRows, k, win.startDate, win.endDate, req.exclusions),
            }))
              .filter((x) => x.s.presentDays > 0)
              .sort((a, b) => b.s.presentDays - a.s.presentDays || b.s.evaluatedDays - a.s.evaluatedDays)
              .slice(0, 5)
              .map((x) => x.key);
            return scored.length ? scored : ['fatigue'];
          })();

      for (const [d, row] of Array.from(rowsByDate.entries()).sort((a, b) => b[0].localeCompare(a[0]))) {
        const scores = scoresFromEntry(row);
        const active = Object.entries(scores)
          .filter(([k, v]) => typeof v === 'number' && v > 0 && (!req.symptomKey || k === req.symptomKey))
          .map(([k, v]) => (hide ? symptomLabel(k as SymptomKey, req.language) : `${symptomLabel(k as SymptomKey, req.language)} (${v}/3)`));
        const relevantKeys = req.symptomKey ? [req.symptomKey] : (Object.keys(scores) as SymptomKey[]);
        const hasAnyEvaluated = relevantKeys.some((k) => typeof scores[k] === 'number');
        if (!hasAnyEvaluated) continue;
        const rowKey = `pcos:${d}`;
        addCandidate({
          id: rowKey,
          date: d,
          sourceType: 'pcos_symptom',
          category: 'symptoms',
          label: es ? 'Registro de síntomas' : 'Symptom record',
          summary: active.length
            ? active.join(', ')
            : (es ? 'Evaluado sin síntoma activo' : 'Evaluated with no active symptom'),
          excluded: isRowExcluded(req.exclusions, d, rowKey),
        });
      }

      targetKeys.forEach((key, idx) => {
        const sName = symptomLabel(key, req.language);
        const cur = summarizeSymptomPresence(raw.pcosRows, key, win.startDate, win.endDate, req.exclusions);
        const curComplete = cur.evaluatedDays === win.days && cur.missingDays === 0 && cur.excludedDays === 0;
        const srcIds: string[] = [];
        for (const item of cur.byDate) {
          if (item.excluded) continue;
          const sid = addSource({
            id: `src:${key}:${item.date}`,
            type: 'pcos_symptom',
            date: item.date,
            role: item.value > 0 ? 'positive' : 'negative',
            label: sName,
            valueText: item.value > 0
              ? (hide ? (es ? 'Presente' : 'Present') : (es ? `Presente (${item.value}/3)` : `Present (${item.value}/3)`))
              : (es ? 'Evaluado: ausente' : 'Evaluated: absent'),
          });
          srcIds.push(sid);
        }

        const valueText = hide
          ? (cur.evaluatedDays === 0
            ? (es ? `${sName}: sin días evaluados en este periodo.` : `${sName}: no evaluated days in this period.`)
            : (es
              ? `${sName}: ${qualitativeFrequency(cur.presentDays, cur.evaluatedDays, 'es')}${curComplete ? '' : ' (registro incompleto)'}.`
              : `${sName}: ${qualitativeFrequency(cur.presentDays, cur.evaluatedDays, 'en')}${curComplete ? '' : ' (incomplete tracking)'}.`))
          : (cur.evaluatedDays === 0
            ? (es ? `${sName}: sin días evaluados en este periodo.` : `${sName}: no evaluated days in this period.`)
            : (es
              ? `Has registrado ${sName.toLowerCase()} en ${cur.presentDays} de ${cur.evaluatedDays} días evaluados.`
              : `You logged ${sName.toLowerCase()} on ${cur.presentDays} of ${cur.evaluatedDays} evaluated days.`));

        facts.push({
          id: `f${facts.length + 1}`,
          kind: 'symptom_count',
          window: 'current',
          label: sName,
          valueText,
          explanationKey: cur.evaluatedDays === 0 ? 'no_evaluation' : curComplete ? 'complete_frequency' : 'partial_frequency',
          status: cur.evaluatedDays === 0 ? 'insufficient' : curComplete ? 'ok' : 'partial',
          coverage: {
            evaluated: cur.evaluatedDays,
            expected: cur.expectedDays,
            excluded: cur.excludedDays,
            missing: cur.missingDays,
            complete: curComplete,
          },
          numeric: hide ? undefined : { present: cur.presentDays, evaluated: cur.evaluatedDays },
          sourceIds: srcIds,
        });

        if (idx === 0 && cur.missingDays > 0) {
          missingData.push({
            reason: 'no_evaluation',
            label: hide
              ? (es ? `Hay días sin evaluación de ${sName.toLowerCase()} en este periodo.` : `There are unevaluated days for ${sName.toLowerCase()} in this period.`)
              : (es
                ? `Faltan ${cur.missingDays} ${cur.missingDays === 1 ? 'día' : 'días'} sin evaluación de ${sName.toLowerCase()}.`
                : `${cur.missingDays} ${cur.missingDays === 1 ? 'day lacks' : 'days lack'} an evaluation for ${sName.toLowerCase()}.`),
          });
        }
        if (idx === 0 && cur.excludedDays > 0) {
          missingData.push({
            reason: 'excluded',
            label: hide
              ? (es ? 'Excluiste algunos registros de este cálculo.' : 'You excluded some records from this calculation.')
              : (es
                ? `Se excluyeron ${cur.excludedDays} ${cur.excludedDays === 1 ? 'día' : 'días'} por tu selección.`
                : `${cur.excludedDays} ${cur.excludedDays === 1 ? 'day was' : 'days were'} excluded by your selection.`),
          });
        }

        if (prevWin) {
          const prev = summarizeSymptomPresence(raw.pcosRows, key, prevWin.startDate, prevWin.endDate, req.exclusions);
          const prevComplete = prev.evaluatedDays === prevWin.days && prev.missingDays === 0 && prev.excludedDays === 0;
          const prevSrcIds: string[] = [];
          for (const item of prev.byDate) {
            if (item.excluded) continue;
            const sid = addSource({
              id: `src:prev:${key}:${item.date}`,
              type: 'pcos_symptom',
              date: item.date,
              role: item.value > 0 ? 'positive' : 'negative',
              label: `${sName} (${es ? 'anterior' : 'previous'})`,
              valueText: item.value > 0
                ? (hide ? (es ? 'Presente' : 'Present') : (es ? `Presente (${item.value}/3)` : `Present (${item.value}/3)`))
                : (es ? 'Evaluado: ausente' : 'Evaluated: absent'),
            });
            prevSrcIds.push(sid);
          }
          const bothComplete = curComplete && prevComplete;
          let cmpText: string;
          if (prev.evaluatedDays === 0) {
            cmpText = es
              ? `En el periodo anterior (${prevWin.startDate} – ${prevWin.endDate}) no hay días evaluados de ${sName.toLowerCase()}.`
              : `In the previous period (${prevWin.startDate} – ${prevWin.endDate}) there are no evaluated days for ${sName.toLowerCase()}.`;
          } else if (hide) {
            cmpText = bothComplete
              ? (cur.presentDays > prev.presentDays
                ? (es ? `En el periodo anterior la frecuencia fue menor (${qualitativeFrequency(prev.presentDays, prev.evaluatedDays, 'es')}).` : `In the previous period frequency was lower (${qualitativeFrequency(prev.presentDays, prev.evaluatedDays, 'en')}).`)
                : cur.presentDays < prev.presentDays
                  ? (es ? `En el periodo anterior la frecuencia fue mayor (${qualitativeFrequency(prev.presentDays, prev.evaluatedDays, 'es')}).` : `In the previous period frequency was higher (${qualitativeFrequency(prev.presentDays, prev.evaluatedDays, 'en')}).`)
                  : (es ? `La frecuencia cualitativa fue similar al periodo anterior.` : `Qualitative frequency was similar to the previous period.`))
              : (es
                ? `Periodo anterior: ${qualitativeFrequency(prev.presentDays, prev.evaluatedDays, 'es')}. Al haber días sin evaluar o excluidos, no se indica si aumentó o disminuyó.`
                : `Previous period: ${qualitativeFrequency(prev.presentDays, prev.evaluatedDays, 'en')}. Because days are unevaluated or excluded, no trend direction is stated.`);
          } else if (bothComplete) {
            const diff = cur.presentDays - prev.presentDays;
            const dir = diff > 0
              ? (es ? 'más días que en el periodo anterior' : 'more days than the previous period')
              : diff < 0
                ? (es ? 'menos días que en el periodo anterior' : 'fewer days than the previous period')
                : (es ? 'la misma cantidad de días que en el periodo anterior' : 'the same number of days as the previous period');
            cmpText = es
              ? `En el periodo anterior (${prevWin.startDate} – ${prevWin.endDate}) registraste ${sName.toLowerCase()} en ${prev.presentDays} de ${prev.evaluatedDays} días evaluados (${dir}).`
              : `In the previous period (${prevWin.startDate} – ${prevWin.endDate}) you logged ${sName.toLowerCase()} on ${prev.presentDays} of ${prev.evaluatedDays} evaluated days (${dir}).`;
          } else {
            cmpText = es
              ? `En el periodo anterior (${prevWin.startDate} – ${prevWin.endDate}) registraste ${sName.toLowerCase()} en ${prev.presentDays} de ${prev.evaluatedDays} días evaluados. Como faltan evaluaciones o hay exclusiones en alguno de los periodos, no se puede confirmar una tendencia.`
              : `In the previous period (${prevWin.startDate} – ${prevWin.endDate}) you logged ${sName.toLowerCase()} on ${prev.presentDays} of ${prev.evaluatedDays} evaluated days. Because evaluations are missing or excluded in one of the periods, no trend can be confirmed.`;
          }

          facts.push({
            id: `f${facts.length + 1}`,
            kind: 'symptom_comparison',
            window: 'previous',
            label: `${sName} · ${es ? 'Periodo anterior' : 'Previous period'}`,
            valueText: cmpText,
            explanationKey: bothComplete ? 'complete_comparison' : 'incomplete_comparison',
            status: prev.evaluatedDays === 0 ? 'insufficient' : bothComplete ? 'ok' : 'partial',
            coverage: {
              evaluated: prev.evaluatedDays,
              expected: prev.expectedDays,
              excluded: prev.excludedDays,
              missing: prev.missingDays,
              complete: prevComplete,
            },
            numeric: hide ? undefined : { present: prev.presentDays, evaluated: prev.evaluatedDays },
            sourceIds: prevSrcIds,
          });
        }

        if (idx === 0 && cur.presentDays > 0) {
          suggestedActions.push({
            id: `act-obs-${key}`,
            kind: 'save_observation',
            label: es ? 'Guardar para mi consulta' : 'Save for my visit',
            destination: es ? 'Observaciones de consulta (excluida inicialmente del PDF)' : 'Visit observations (excluded from PDF initially)',
            draft: {
              title: sName,
              body: es
                ? `Seguimiento de ${sName.toLowerCase()} entre ${win.startDate} y ${win.endDate}.`
                : `${sName} tracking between ${win.startDate} and ${win.endDate}.`,
              symptomKey: key,
              startDate: win.startDate,
              endDate: win.endDate,
              daysPresent: cur.presentDays,
              daysEvaluated: cur.evaluatedDays,
            },
          });
          suggestedActions.push({
            id: `act-q-${key}`,
            kind: 'add_question',
            label: es ? 'Añadir pregunta para mi especialista' : 'Add question for my specialist',
            destination: es ? 'Preguntas para mi consulta' : 'Doctor questions',
            draft: {
              title: es ? `Consulta sobre ${sName.toLowerCase()}` : `Question about ${sName.toLowerCase()}`,
              body: hide
                ? (es ? `He registrado ${sName.toLowerCase()} en este periodo. ¿Qué conviene revisar?` : `I logged ${sName.toLowerCase()} during this period. What should we review?`)
                : (es ? `Registré ${sName.toLowerCase()} en ${cur.presentDays} de ${cur.evaluatedDays} días evaluados. ¿Qué me recomiendas revisar?` : `I logged ${sName.toLowerCase()} on ${cur.presentDays} of ${cur.evaluatedDays} evaluated days. What should we review?`),
            },
          });
          suggestedActions.push({
            id: `act-task-${key}`,
            kind: 'create_task',
            label: es ? 'Crear tarea de seguimiento' : 'Create follow-up task',
            destination: es ? 'Tareas de seguimiento (guardado en este dispositivo)' : 'Follow-up tasks (saved on this device)',
            draft: {
              title: es ? `Observar evolución de ${sName.toLowerCase()}` : `Track ${sName.toLowerCase()} evolution`,
              body: '',
              dueDate: null,
            },
          });
        }
      });
    }
  }

  // ── 2. ENERGY EVOLUTION ───────────────────────────────────────────────
  if (req.intent === 'energy_evolution') {
    if (!hasCat('symptoms')) {
      missingData.push({
        reason: 'missing_permission',
        label: es
          ? 'Activa la categoría «Síntomas físicos» para revisar tu energía.'
          : 'Enable the "Physical symptoms" category to review your energy.',
      });
      facts.push({
        id: 'f1',
        kind: 'energy_avg',
        window: 'current',
        label: es ? 'Energía' : 'Energy',
        valueText: es ? 'Categoría de síntomas físicos no adjunta.' : 'Physical symptoms category not attached.',
        explanationKey: 'missing_permission',
        status: 'missing_permission',
        coverage: { evaluated: 0, expected: win.days, excluded: 0, missing: win.days, complete: false },
        sourceIds: [],
      });
    } else if (raw.readErrors.includes('daily_logs')) {
      facts.push({
        id: 'f1',
        kind: 'energy_avg',
        window: 'current',
        label: es ? 'Energía' : 'Energy',
        valueText: es ? 'No se pudo leer tu registro diario de energía.' : 'Could not read your daily energy logs.',
        explanationKey: 'read_error',
        status: 'error',
        coverage: { evaluated: 0, expected: win.days, excluded: 0, missing: win.days, complete: false },
        sourceIds: [],
      });
    } else {
      const scanStart = prevWin ? prevWin.startDate : win.startDate;
      const energyByDate = new Map<string, number>();
      for (const l of [...raw.dailyLogs].sort((a, b) => a.date.localeCompare(b.date) || String(a.id ?? '').localeCompare(String(b.id ?? '')))) {
        const d = l.date.slice(0, 10);
        if (!inRange(d, scanStart, win.endDate)) continue;
        if (typeof l.energy_level !== 'number' || Number.isNaN(l.energy_level)) continue;
        energyByDate.set(d, l.energy_level);
      }

      for (const [d, val] of Array.from(energyByDate.entries()).sort((a, b) => b[0].localeCompare(a[0]))) {
        const rowKey = `daily:${d}`;
        addCandidate({
          id: rowKey,
          date: d,
          sourceType: 'daily_energy',
          category: 'symptoms',
          label: es ? 'Energía diaria' : 'Daily energy',
          summary: hide ? qualitativeEnergy(val, req.language) : `${val}/10`,
          excluded: isRowExcluded(req.exclusions, d, rowKey),
        });
      }

      const calcWindow = (w: DateWindow, rolePrefix: string) => {
        const vals: number[] = [];
        const srcIds: string[] = [];
        let excluded = 0;
        for (const d of enumerateDates(w.startDate, w.endDate)) {
          const v = energyByDate.get(d);
          if (v === undefined) continue;
          const rowKey = `daily:${d}`;
          if (isRowExcluded(req.exclusions, d, rowKey)) {
            excluded += 1;
            continue;
          }
          vals.push(v);
          const sid = addSource({
            id: `${rolePrefix}:${d}`,
            type: 'daily_energy',
            date: d,
            role: 'evaluated',
            label: es ? 'Energía registrada' : 'Logged energy',
            valueText: hide ? qualitativeEnergy(v, req.language) : `${v}/10`,
          });
          srcIds.push(sid);
        }
        const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
        const missing = Math.max(0, w.days - vals.length - excluded);
        const complete = vals.length === w.days && missing === 0 && excluded === 0;
        return { vals, avg: avg != null ? round1(avg) : null, excluded, missing, complete, srcIds };
      };

      const cur = calcWindow(win, 'src:en');
      const curText = cur.avg == null
        ? (es ? 'No hay registros de energía en este periodo.' : 'There are no energy entries in this period.')
        : hide
          ? (es
            ? `Tu energía promedio fue ${qualitativeEnergy(cur.avg, 'es').toLowerCase()}${cur.complete ? '' : ' (registro parcial)'}.`
            : `Your average energy was ${qualitativeEnergy(cur.avg, 'en').toLowerCase()}${cur.complete ? '' : ' (partial tracking)'}.`)
          : (es
            ? `Tu promedio de energía fue ${cur.avg}/10 en ${cur.vals.length} de ${win.days} días.`
            : `Your average energy was ${cur.avg}/10 across ${cur.vals.length} of ${win.days} days.`);

      facts.push({
        id: 'f1',
        kind: 'energy_avg',
        window: 'current',
        label: es ? 'Energía promedio' : 'Average energy',
        valueText: curText,
        explanationKey: cur.vals.length < 3 ? 'insufficient_energy' : cur.complete ? 'complete_energy' : 'partial_energy',
        status: cur.vals.length === 0 ? 'insufficient' : cur.vals.length < 3 || !cur.complete ? 'partial' : 'ok',
        coverage: { evaluated: cur.vals.length, expected: win.days, excluded: cur.excluded, missing: cur.missing, complete: cur.complete },
        numeric: hide ? undefined : { avg: cur.avg, evaluated: cur.vals.length },
        sourceIds: cur.srcIds,
      });

      if (cur.missing > 0) {
        missingData.push({
          reason: 'no_evaluation',
          label: hide
            ? (es ? 'Hay días sin registro de energía en este periodo.' : 'There are days without energy logs in this period.')
            : (es ? `Faltan ${cur.missing} días sin registro de energía.` : `${cur.missing} days lack energy logs.`),
        });
      }
      if (cur.excluded > 0) {
        missingData.push({
          reason: 'excluded',
          label: hide
            ? (es ? 'Excluiste algunos registros de energía.' : 'You excluded some energy logs.')
            : (es ? `Excluiste ${cur.excluded} días de energía.` : `You excluded ${cur.excluded} energy days.`),
        });
      }

      if (prevWin) {
        const prev = calcWindow(prevWin, 'src:en:prev');
        const bothComplete = cur.complete && prev.complete && cur.avg != null && prev.avg != null;
        let cmpText: string;
        if (prev.avg == null) {
          cmpText = es ? 'Sin registros de energía en el periodo anterior.' : 'No energy logs in the previous period.';
        } else if (hide) {
          cmpText = bothComplete
            ? (es
              ? `Periodo anterior: ${qualitativeEnergy(prev.avg, 'es').toLowerCase()}. Actual: ${qualitativeEnergy(cur.avg, 'es').toLowerCase()}.`
              : `Previous period: ${qualitativeEnergy(prev.avg, 'en').toLowerCase()}. Current: ${qualitativeEnergy(cur.avg, 'en').toLowerCase()}.`)
            : (es
              ? `Periodo anterior: ${qualitativeEnergy(prev.avg, 'es').toLowerCase()}. Faltan días evaluados para confirmar una tendencia.`
              : `Previous period: ${qualitativeEnergy(prev.avg, 'en').toLowerCase()}. Unevaluated days prevent confirming a trend.`);
        } else {
          const delta = bothComplete && cur.avg != null ? round1(cur.avg - prev.avg) : null;
          cmpText = bothComplete && delta != null
            ? (es
              ? `Periodo anterior: ${prev.avg}/10 (${prev.vals.length}/${prevWin.days} días). Diferencia: ${delta > 0 ? '+' : ''}${delta}.`
              : `Previous period: ${prev.avg}/10 (${prev.vals.length}/${prevWin.days} days). Difference: ${delta > 0 ? '+' : ''}${delta}.`)
            : (es
              ? `Periodo anterior: ${prev.avg}/10 (${prev.vals.length}/${prevWin.days} días). Con datos incompletos no se concluye una tendencia.`
              : `Previous period: ${prev.avg}/10 (${prev.vals.length}/${prevWin.days} days). With incomplete data no trend is concluded.`);
        }
        facts.push({
          id: 'f2',
          kind: 'energy_comparison',
          window: 'previous',
          label: es ? 'Comparación de energía' : 'Energy comparison',
          valueText: cmpText,
          explanationKey: bothComplete ? 'complete_comparison' : 'incomplete_comparison',
          status: prev.avg == null ? 'insufficient' : bothComplete ? 'ok' : 'partial',
          coverage: { evaluated: prev.vals.length, expected: prevWin.days, excluded: prev.excluded, missing: prev.missing, complete: prev.complete },
          numeric: hide ? undefined : { avg: prev.avg, previousAvg: prev.avg, evaluated: prev.vals.length },
          sourceIds: prev.srcIds,
        });
      }

      if (cur.avg != null) {
        suggestedActions.push({
          id: 'act-q-energy',
          kind: 'add_question',
          label: es ? 'Añadir pregunta sobre mi energía' : 'Add question about my energy',
          destination: es ? 'Preguntas para mi consulta' : 'Doctor questions',
          draft: {
            title: es ? 'Evolución de energía' : 'Energy evolution',
            body: hide
              ? (es ? 'Quisiera comentar cómo ha variado mi energía recientemente.' : 'I would like to discuss how my energy has varied recently.')
              : (es ? `Mi energía promedió ${cur.avg}/10 en ${cur.vals.length} días registrados. ¿Qué conviene revisar?` : `My energy averaged ${cur.avg}/10 across ${cur.vals.length} logged days. What should we check?`),
          },
        });
      }
    }
  }

  // ── 3. SINCE LAST VISIT ───────────────────────────────────────────────
  if (req.intent === 'since_last_visit') {
    if (!hasCat('visits')) {
      missingData.push({
        reason: 'missing_permission',
        label: es
          ? 'Activa «Consultas y seguimientos» para consultar tu fecha de última cita.'
          : 'Enable "Visits and trackings" to check your last visit date.',
      });
      facts.push({
        id: 'f1',
        kind: 'visit_reference',
        window: 'current',
        label: es ? 'Última consulta' : 'Last visit',
        valueText: es ? 'No se adjuntó la categoría de consultas.' : 'Visits category was not attached.',
        explanationKey: 'missing_permission',
        status: 'missing_permission',
        coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
        sourceIds: [],
      });
    } else {
      for (const a of raw.appointments.filter((x) => x.date.slice(0, 10) <= raw.today)) {
        const d = a.date.slice(0, 10);
        const rowKey = `appointment:${a.id}`;
        addCandidate({
          id: rowKey,
          date: d,
          sourceType: 'appointment',
          category: 'visits',
          label: es ? 'Cita registrada' : 'Logged appointment',
          summary: a.specialty || (es ? 'Consulta' : 'Visit'),
          excluded: isRowExcluded(req.exclusions, d, rowKey),
        });
      }

      const validRef =
        req.confirmedAttended &&
        req.referenceDate &&
        isValidIsoDate(req.referenceDate) &&
        !req.exclusions.dates.includes(req.referenceDate);

      if (!validRef) {
        missingData.push({
          reason: 'unconfirmed_visit',
          label: es
            ? 'Una cita pasada no garantiza asistencia. Confirma la fecha de referencia para generar el resumen.'
            : 'A past appointment does not prove attendance. Confirm the reference date to generate the summary.',
        });
        facts.push({
          id: 'f1',
          kind: 'visit_reference',
          window: 'current',
          label: es ? 'Fecha de referencia pendiente' : 'Reference date pending',
          valueText: es
            ? 'Elige o confirma la fecha de tu última consulta atendida antes de revisar los cambios.'
            : 'Choose or confirm the date of your last attended visit before reviewing changes.',
          explanationKey: 'needs_confirmation',
          status: 'needs_confirmation',
          coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
          sourceIds: [],
        });
      } else {
        effectiveRefDate = req.referenceDate!;
        const refSrc = addSource({
          id: `src:ref:${effectiveRefDate}`,
          type: 'appointment',
          date: effectiveRefDate,
          role: 'reference',
          label: es ? 'Consulta de referencia' : 'Reference visit',
          valueText: es ? `Fecha confirmada: ${effectiveRefDate} (inclusiva)` : `Confirmed date: ${effectiveRefDate} (inclusive)`,
        });
        facts.push({
          id: 'f1',
          kind: 'visit_reference',
          window: 'current',
          label: es ? 'Desde la consulta' : 'Since visit',
          valueText: es
            ? `Cambios registrados desde el ${effectiveRefDate} (incluido) hasta el ${raw.today}.`
            : `Changes logged from ${effectiveRefDate} (inclusive) through ${raw.today}.`,
          explanationKey: 'visit_reference_ok',
          status: 'ok',
          coverage: { evaluated: 1, expected: 1, excluded: 0, missing: 0, complete: true },
          sourceIds: [refSrc],
        });

        const unchecked: string[] = [];
        if (!hasCat('labs')) unchecked.push(es ? 'Análisis' : 'Labs');
        if (!hasCat('cycle')) unchecked.push(es ? 'Ciclo' : 'Cycle');
        if (!hasCat('medications')) unchecked.push(es ? 'Medicación' : 'Medications');
        if (!hasCat('symptoms')) unchecked.push(es ? 'Síntomas' : 'Symptoms');
        if (unchecked.length) {
          missingData.push({
            reason: 'missing_permission',
            label: es
              ? `No se incluyeron por falta de selección: ${unchecked.join(', ')}.`
              : `Not included because unselected: ${unchecked.join(', ')}.`,
          });
        }

        if (hasCat('labs') && !raw.readErrors.includes('lab_results')) {
          const rows = raw.labs.filter((l) => {
            const d = l.date.slice(0, 10);
            const rk = `lab:${l.id ?? `${l.marker}:${d}`}`;
            if (!inRange(d, effectiveRefDate!, raw.today)) return false;
            addCandidate({
              id: rk,
              date: d,
              sourceType: 'lab_result',
              category: 'labs',
              label: es ? 'Análisis' : 'Lab result',
              summary: LAB_MARKERS.find((m) => m.key === l.marker)?.[es ? 'labelEs' : 'label'] ?? l.marker,
              excluded: isRowExcluded(req.exclusions, d, rk),
            });
            return !isRowExcluded(req.exclusions, d, rk);
          });
          if (rows.length > 0) {
            const sIds = rows.map((l, i) => addSource({
              id: `src:lab:${i}:${l.date.slice(0, 10)}`,
              type: 'lab_result',
              date: l.date.slice(0, 10),
              role: 'context',
              label: LAB_MARKERS.find((m) => m.key === l.marker)?.[es ? 'labelEs' : 'label'] ?? l.marker,
              valueText: hide ? (es ? 'Registrado' : 'Logged') : String(l.value),
            }));
            facts.push({
              id: `f${facts.length + 1}`,
              kind: 'visit_change',
              window: 'current',
              label: es ? 'Análisis nuevos' : 'New lab results',
              valueText: hide
                ? (es ? 'Se registraron nuevos análisis desde tu consulta.' : 'New lab results were logged since your visit.')
                : (es ? `${rows.length} ${rows.length === 1 ? 'análisis nuevo' : 'análisis nuevos'} registrados.` : `${rows.length} new ${rows.length === 1 ? 'lab result' : 'lab results'} logged.`),
              explanationKey: 'visit_labs',
              status: 'ok',
              coverage: { evaluated: rows.length, expected: rows.length, excluded: 0, missing: 0, complete: true },
              numeric: hide ? undefined : { count: rows.length },
              sourceIds: sIds,
            });
          }
        }

        if (hasCat('cycle') && !raw.readErrors.includes('periods')) {
          const rows = raw.periods.filter((p) => {
            const d = p.start_date.slice(0, 10);
            const rk = `period:${d}`;
            if (!inRange(d, effectiveRefDate!, raw.today)) return false;
            addCandidate({
              id: rk,
              date: d,
              sourceType: 'period',
              category: 'cycle',
              label: es ? 'Inicio de periodo' : 'Period start',
              summary: d,
              excluded: isRowExcluded(req.exclusions, d, rk),
            });
            return !isRowExcluded(req.exclusions, d, rk);
          });
          if (rows.length > 0) {
            const sIds = rows.map((p, i) => addSource({
              id: `src:per:${i}:${p.start_date.slice(0, 10)}`,
              type: 'period',
              date: p.start_date.slice(0, 10),
              role: 'context',
              label: es ? 'Inicio de regla' : 'Period start',
              valueText: p.start_date.slice(0, 10),
            }));
            facts.push({
              id: `f${facts.length + 1}`,
              kind: 'visit_change',
              window: 'current',
              label: es ? 'Periodos' : 'Periods',
              valueText: hide
                ? (es ? 'Se registraron nuevos periodos desde tu consulta.' : 'New periods were logged since your visit.')
                : (es ? `${rows.length} ${rows.length === 1 ? 'periodo iniciado' : 'periodos iniciados'}.` : `${rows.length} ${rows.length === 1 ? 'period started' : 'periods started'}.`),
              explanationKey: 'visit_periods',
              status: 'ok',
              coverage: { evaluated: rows.length, expected: rows.length, excluded: 0, missing: 0, complete: true },
              numeric: hide ? undefined : { count: rows.length },
              sourceIds: sIds,
            });
          }
        }

        if (hasCat('medications')) {
          if (!raw.readErrors.includes('medication_dose_changes')) {
            const doses = raw.doseChanges.filter((dc) => {
              const d = dc.date.slice(0, 10);
              const rk = `med_dose:${dc.id ?? `${dc.medication_id}:${d}`}`;
              if (!inRange(d, effectiveRefDate!, raw.today)) return false;
              const medName = raw.medications.find((m) => m.id === dc.medication_id)?.name ?? (es ? 'Medicación' : 'Medication');
              addCandidate({
                id: rk,
                date: d,
                sourceType: 'dose_change',
                category: 'medications',
                label: es ? 'Cambio de dosis' : 'Dose change',
                summary: hide ? medName : `${medName} (${dc.dose})`,
                excluded: isRowExcluded(req.exclusions, d, rk),
              });
              return !isRowExcluded(req.exclusions, d, rk);
            });
            if (doses.length > 0) {
              const sIds = doses.map((dc, i) => addSource({
                id: `src:dose:${i}:${dc.date.slice(0, 10)}`,
                type: 'dose_change',
                date: dc.date.slice(0, 10),
                role: 'context',
                label: raw.medications.find((m) => m.id === dc.medication_id)?.name ?? (es ? 'Cambio de dosis' : 'Dose change'),
                valueText: hide ? (es ? 'Ajuste registrado' : 'Adjustment logged') : dc.dose,
              }));
              facts.push({
                id: `f${facts.length + 1}`,
                kind: 'visit_change',
                window: 'current',
                label: es ? 'Cambios de dosis' : 'Dose changes',
                valueText: hide
                  ? (es ? 'Se registraron ajustes de dosis desde tu consulta.' : 'Dose adjustments were logged since your visit.')
                  : (es ? `${doses.length} ${doses.length === 1 ? 'cambio de dosis' : 'cambios de dosis'} registrados.` : `${doses.length} dose ${doses.length === 1 ? 'change' : 'changes'} logged.`),
                explanationKey: 'visit_doses',
                status: 'ok',
                coverage: { evaluated: doses.length, expected: doses.length, excluded: 0, missing: 0, complete: true },
                numeric: hide ? undefined : { count: doses.length },
                sourceIds: sIds,
              });
            }
          }
          if (!raw.readErrors.includes('medication_side_effects')) {
            const effects = raw.sideEffects.filter((se) => {
              const d = se.date.slice(0, 10);
              const rk = `side_effect:${se.id ?? `${se.effect}:${d}`}`;
              if (!inRange(d, effectiveRefDate!, raw.today)) return false;
              addCandidate({
                id: rk,
                date: d,
                sourceType: 'side_effect',
                category: 'medications',
                label: es ? 'Efecto secundario' : 'Side effect',
                summary: se.effect,
                excluded: isRowExcluded(req.exclusions, d, rk),
              });
              return !isRowExcluded(req.exclusions, d, rk);
            });
            if (effects.length > 0) {
              const sIds = effects.map((se, i) => addSource({
                id: `src:se:${i}:${se.date.slice(0, 10)}`,
                type: 'side_effect',
                date: se.date.slice(0, 10),
                role: 'context',
                label: es ? 'Efecto secundario' : 'Side effect',
                valueText: hide ? se.effect : `${se.effect} (${se.severity}/3)`,
              }));
              facts.push({
                id: `f${facts.length + 1}`,
                kind: 'visit_change',
                window: 'current',
                label: es ? 'Efectos secundarios' : 'Side effects',
                valueText: hide
                  ? (es ? 'Se anotaron efectos secundarios desde tu consulta.' : 'Side effects were noted since your visit.')
                  : (es ? `${effects.length} ${effects.length === 1 ? 'efecto secundario' : 'efectos secundarios'} registrados.` : `${effects.length} side ${effects.length === 1 ? 'effect' : 'effects'} logged.`),
                explanationKey: 'visit_side_effects',
                status: 'ok',
                coverage: { evaluated: effects.length, expected: effects.length, excluded: 0, missing: 0, complete: true },
                numeric: hide ? undefined : { count: effects.length },
                sourceIds: sIds,
              });
            }
          }
        }

        if (hasCat('symptoms') && !raw.readErrors.includes('pcos_symptoms')) {
          const daysWithSymptoms = raw.pcosRows.filter((r) => {
            const d = r.date.slice(0, 10);
            if (!inRange(d, effectiveRefDate!, raw.today)) return false;
            const active = Object.values(scoresFromEntry(r)).some((v) => typeof v === 'number' && v > 0);
            if (!active) return false;
            const rk = `pcos:${d}`;
            addCandidate({
              id: rk,
              date: d,
              sourceType: 'pcos_symptom',
              category: 'symptoms',
              label: es ? 'Síntomas registrados' : 'Symptoms logged',
              summary: d,
              excluded: isRowExcluded(req.exclusions, d, rk),
            });
            return !isRowExcluded(req.exclusions, d, rk);
          });
          if (daysWithSymptoms.length > 0) {
            const uniqueDates = Array.from(new Set(daysWithSymptoms.map((r) => r.date.slice(0, 10)))).sort();
            const sIds = uniqueDates.map((d) => addSource({
              id: `src:vsym:${d}`,
              type: 'pcos_symptom',
              date: d,
              role: 'positive',
              label: es ? 'Día con síntomas' : 'Day with symptoms',
              valueText: d,
            }));
            facts.push({
              id: `f${facts.length + 1}`,
              kind: 'visit_change',
              window: 'current',
              label: es ? 'Días con síntomas' : 'Days with symptoms',
              valueText: hide
                ? (es ? 'Registraste síntomas en varios días desde tu consulta.' : 'You logged symptoms on several days since your visit.')
                : (es ? `${uniqueDates.length} ${uniqueDates.length === 1 ? 'día con síntomas' : 'días con síntomas'} desde tu consulta.` : `${uniqueDates.length} ${uniqueDates.length === 1 ? 'day' : 'days'} with symptoms since your visit.`),
              explanationKey: 'visit_symptoms',
              status: 'ok',
              coverage: { evaluated: uniqueDates.length, expected: diffDaysInclusive(effectiveRefDate, raw.today), excluded: 0, missing: 0, complete: false },
              numeric: hide ? undefined : { count: uniqueDates.length },
              sourceIds: sIds,
            });
          }
        }

        if (facts.length === 1) {
          missingData.push({
            reason: 'no_records',
            label: es
              ? 'No se encontraron cambios registrados en las categorías seleccionadas desde esa fecha.'
              : 'No logged changes were found in the selected categories since that date.',
          });
        } else {
          suggestedActions.push({
            id: 'act-q-since',
            kind: 'add_question',
            label: es ? 'Preparar pregunta para mi próxima cita' : 'Prepare question for next visit',
            destination: es ? 'Preguntas para mi consulta' : 'Doctor questions',
            draft: {
              title: es ? 'Cambios desde mi última consulta' : 'Changes since my last visit',
              body: es
                ? `Desde mi consulta del ${effectiveRefDate} registré cambios en mi seguimiento. ¿Qué conviene revisar primero?`
                : `Since my visit on ${effectiveRefDate} I logged changes in my tracking. What should we review first?`,
            },
          });
        }
      }
    }
  }

  // ── 4. PENDING QUESTIONS ──────────────────────────────────────────────
  if (req.intent === 'pending_questions') {
    if (!hasCat('visits')) {
      missingData.push({
        reason: 'missing_permission',
        label: es ? 'Activa «Consultas y seguimientos» para ver tus preguntas pendientes.' : 'Enable "Visits and trackings" to view pending questions.',
      });
      facts.push({
        id: 'f1',
        kind: 'questions_count',
        window: 'current',
        label: es ? 'Preguntas pendientes' : 'Pending questions',
        valueText: es ? 'Categoría de consultas no adjunta.' : 'Visits category not attached.',
        explanationKey: 'missing_permission',
        status: 'missing_permission',
        coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
        sourceIds: [],
      });
    } else if (raw.readErrors.includes('doctor_questions')) {
      facts.push({
        id: 'f1',
        kind: 'questions_count',
        window: 'current',
        label: es ? 'Preguntas pendientes' : 'Pending questions',
        valueText: es ? 'No se pudo consultar la lista de preguntas.' : 'Could not read your doctor questions list.',
        explanationKey: 'read_error',
        status: 'error',
        coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
        sourceIds: [],
      });
    } else {
      const openInWindow = raw.doctorQuestions.filter((q) => {
        if (q.done) return false;
        const d = q.created_at.slice(0, 10);
        if (!inRange(d, win.startDate, win.endDate)) return false;
        const rk = `question:${q.id}`;
        addCandidate({
          id: rk,
          date: d,
          sourceType: 'doctor_question',
          category: 'visits',
          label: es ? 'Pregunta pendiente' : 'Pending question',
          summary: q.question.slice(0, 100),
          excluded: isRowExcluded(req.exclusions, d, rk),
        });
        return !isRowExcluded(req.exclusions, d, rk);
      });
      const srcIds = openInWindow.map((q) => addSource({
        id: `src:q:${q.id}`,
        type: 'doctor_question',
        date: q.created_at.slice(0, 10),
        role: 'context',
        label: es ? 'Pregunta abierta (texto solo visible para ti)' : 'Open question (visible only to you)',
        valueText: q.question,
      }));
      facts.push({
        id: 'f1',
        kind: 'questions_count',
        window: 'current',
        label: es ? 'Preguntas pendientes' : 'Pending questions',
        valueText: hide
          ? (openInWindow.length === 0
            ? (es ? 'No tienes preguntas pendientes creadas en este periodo.' : 'You have no pending questions created in this period.')
            : (es ? 'Tienes preguntas pendientes por resolver en tu próxima consulta (estado actual).' : 'You have open questions for your next visit (current status).'))
          : (openInWindow.length === 0
            ? (es ? 'No tienes preguntas pendientes creadas en este periodo.' : 'You have no pending questions created in this period.')
            : (es
              ? `Tienes ${openInWindow.length} ${openInWindow.length === 1 ? 'pregunta pendiente' : 'preguntas pendientes'} creadas entre ${win.startDate} y ${win.endDate} (estado actual).`
              : `You have ${openInWindow.length} pending ${openInWindow.length === 1 ? 'question' : 'questions'} created between ${win.startDate} and ${win.endDate} (current status).`)),
        explanationKey: openInWindow.length ? 'questions_found' : 'questions_empty',
        status: 'ok',
        coverage: { evaluated: openInWindow.length, expected: Math.max(1, openInWindow.length), excluded: 0, missing: 0, complete: true },
        numeric: hide ? undefined : { count: openInWindow.length },
        sourceIds: srcIds,
      });
      suggestedActions.push({
        id: 'act-add-q',
        kind: 'add_question',
        label: es ? 'Añadir otra pregunta' : 'Add another question',
        destination: es ? 'Preguntas para mi consulta' : 'Doctor questions',
        draft: { title: es ? 'Nueva pregunta para mi especialista' : 'New specialist question', body: '' },
      });
    }
  }

  // ── 5. TRACKING GAPS ──────────────────────────────────────────────────
  if (req.intent === 'tracking_gaps') {
    if (!hasCat('visits')) {
      missingData.push({
        reason: 'missing_permission',
        label: es ? 'Activa «Consultas y seguimientos» para revisar tus seguimientos.' : 'Enable "Visits and trackings" to review your trackings.',
      });
      facts.push({
        id: 'f1',
        kind: 'tracking_status',
        window: 'current',
        label: es ? 'Seguimiento' : 'Tracking',
        valueText: es ? 'Categoría de consultas y seguimientos no adjunta.' : 'Visits and trackings category not attached.',
        explanationKey: 'missing_permission',
        status: 'missing_permission',
        coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
        sourceIds: [],
      });
    } else if (raw.readErrors.includes('custom_trackings')) {
      facts.push({
        id: 'f1',
        kind: 'tracking_status',
        window: 'current',
        label: es ? 'Seguimiento' : 'Tracking',
        valueText: es ? 'No se pudo consultar tus seguimientos.' : 'Could not load your trackings.',
        explanationKey: 'read_error',
        status: 'error',
        coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
        sourceIds: [],
      });
    } else {
      const target = (req.trackingId ? raw.customTrackings.find((t) => t.id === req.trackingId) : null)
        ?? raw.customTrackings.find((t) => t.status === 'active')
        ?? raw.customTrackings[0]
        ?? null;
      if (!target) {
        missingData.push({
          reason: 'no_records',
          label: es ? 'No tienes seguimientos creados todavía.' : 'You do not have any trackings yet.',
        });
        facts.push({
          id: 'f1',
          kind: 'tracking_status',
          window: 'current',
          label: es ? 'Sin seguimiento activo' : 'No active tracking',
          valueText: es ? 'Crea un seguimiento para ver qué días y datos te faltan.' : 'Create a tracking to see which days and records are missing.',
          explanationKey: 'no_tracking',
          status: 'insufficient',
          coverage: { evaluated: 0, expected: 1, excluded: 0, missing: 1, complete: false },
          sourceIds: [],
        });
        suggestedActions.push({
          id: 'act-open-tracking',
          kind: 'start_tracking',
          label: es ? 'Iniciar un seguimiento' : 'Start a tracking',
          destination: '/tracking',
          draft: { title: es ? 'Ir a Mis seguimientos' : 'Open My trackings', body: '' },
        });
      } else {
        const tw = computeTrackingWindow(target, raw.today);
        const expected = Math.max(0, tw.elapsedDays);
        const localOnlySources: TrackingDataSource[] = ['photos', 'skincare', 'interference'];
        const countDates = (dates: string[]) =>
          new Set(dates.filter((d) => inRange(d.slice(0, 10), tw.startDate, tw.effectiveEndDate) && !req.exclusions.dates.includes(d.slice(0, 10)))).size;

        for (const source of target.dataSources) {
          const sLabel = DATA_SOURCE_LABELS[source][req.language];
          if (localOnlySources.includes(source)) {
            missingData.push({
              reason: 'local_pending',
              label: es
                ? `«${sLabel}» no se evalúa desde el servidor (datos locales o privados).`
                : `"${sLabel}" is not evaluated from the server (local or private data).`,
            });
            facts.push({
              id: `f${facts.length + 1}`,
              kind: 'tracking_source',
              window: 'current',
              label: sLabel,
              valueText: es ? `${sLabel}: revisión manual en la app.` : `${sLabel}: manual check in the app.`,
              explanationKey: 'local_only_source',
              status: 'partial',
              coverage: { evaluated: 0, expected, excluded: 0, missing: 0, complete: false },
              sourceIds: [],
            });
            continue;
          }

          let recorded = 0;
          let permitted = true;
          if (source === 'symptoms') {
            if (!hasCat('symptoms')) permitted = false;
            else recorded = countDates(raw.pcosRows.map((r) => r.date));
          } else if (source === 'energy') {
            if (!hasCat('symptoms')) permitted = false;
            else recorded = countDates(raw.dailyLogs.filter((l) => l.energy_level != null).map((l) => l.date));
          } else if (source === 'sleep') {
            if (!hasCat('symptoms')) permitted = false;
            else recorded = countDates(raw.dailyLogs.filter((l) => l.sleep_hours != null).map((l) => l.date));
          } else if (source === 'medications') {
            if (!hasCat('medications')) permitted = false;
            else recorded = countDates(raw.medLogs.filter((m) => m.taken).map((m) => m.date));
          } else if (source === 'side_effects') {
            if (!hasCat('medications')) permitted = false;
            else recorded = countDates(raw.sideEffects.map((s) => s.date));
          } else if (source === 'bleeding') {
            if (!hasCat('cycle')) permitted = false;
            else recorded = countDates(raw.bleedingDates.map((b) => b.date));
          } else if (source === 'activity') {
            if (!hasCat('nutrition')) permitted = false;
            else recorded = countDates(raw.workoutDates.map((w) => w.date));
          } else if (source === 'meals') {
            if (!hasCat('nutrition')) permitted = false;
            else recorded = countDates(raw.mealDates.map((m) => m.date));
          }

          if (!permitted) {
            facts.push({
              id: `f${facts.length + 1}`,
              kind: 'tracking_source',
              window: 'current',
              label: sLabel,
              valueText: es ? `${sLabel}: categoría no adjunta.` : `${sLabel}: category not attached.`,
              explanationKey: 'missing_permission',
              status: 'missing_permission',
              coverage: { evaluated: 0, expected, excluded: 0, missing: expected, complete: false },
              sourceIds: [],
            });
            continue;
          }
          const missing = Math.max(0, expected - recorded);
          const complete = expected > 0 && missing === 0;
          facts.push({
            id: `f${facts.length + 1}`,
            kind: 'tracking_source',
            window: 'current',
            label: sLabel,
            valueText: hide
              ? (es
                ? `${sLabel}: ${recorded === 0 ? 'sin registros aún' : complete ? 'registro completo' : 'registro parcial'}.`
                : `${sLabel}: ${recorded === 0 ? 'no entries yet' : complete ? 'complete' : 'partial'}.`)
              : (es
                ? `${sLabel}: ${recorded} de ${expected} días transcurridos${missing > 0 ? ` (faltan ${missing})` : ''}.`
                : `${sLabel}: ${recorded} of ${expected} elapsed days${missing > 0 ? ` (${missing} missing)` : ''}.`),
            explanationKey: complete ? 'tracking_complete' : 'tracking_gap',
            status: recorded === 0 ? 'insufficient' : complete ? 'ok' : 'partial',
            coverage: { evaluated: recorded, expected, excluded: 0, missing, complete },
            numeric: hide ? undefined : { present: recorded, evaluated: expected },
            sourceIds: [],
          });
        }
        suggestedActions.push({
          id: 'act-open-tracking',
          kind: 'open_tracking',
          label: es ? 'Abrir seguimiento' : 'Open tracking',
          destination: '/tracking',
          draft: { title: target.title, body: '' },
        });
      }
    }
  }

  const partialResult: Omit<VerifiedResult, 'text' | 'geminiPayload'> = {
    intent: req.intent,
    language: req.language,
    window: win,
    previousWindow: prevWin,
    effectiveCategories: req.contextCategories,
    hideNumbers: hide,
    referenceDate: effectiveRefDate,
    candidates,
    appointmentProposals,
    trackingOptions,
    facts,
    sources,
    missingData,
    suggestedActions,
    explanationStatus: 'direct',
  };

  const geminiPayload = buildGeminiFactsPayload(partialResult);
  const text = composeVerifiedText(partialResult, req.language);

  return {
    ...partialResult,
    text,
    geminiPayload,
    explanationStatus: 'direct',
  };
}

export function buildGeminiFactsPayload(
  res: Pick<VerifiedResult, 'intent' | 'language' | 'hideNumbers' | 'previousWindow' | 'facts' | 'missingData'>,
): GeminiFactsPayload {
  const hasUsefulEvidence = res.facts.some(
    (f) => f.status === 'ok' || f.status === 'partial',
  );
  // Ephemeral identifiers only (f1, f2, ...). NO raw dates, NO row IDs, NO free text.
  const summaries: GeminiFactSummary[] = res.facts.map((f) => ({
    id: f.id,
    kind: f.kind,
    window: f.window,
    status: f.status,
    complete: f.coverage.complete,
    explanationKey: f.explanationKey,
    qualitativeSummary:
      res.hideNumbers
        ? f.explanationKey
        : `${f.kind}:${f.window}:${f.status}:${f.coverage.complete ? 'complete' : 'partial'}`,
  }));
  const caveatCodes = Array.from(new Set(res.missingData.map((m) => m.reason)));
  return {
    intent: res.intent,
    language: res.language,
    hideNumbers: res.hideNumbers,
    compare: Boolean(res.previousWindow),
    hasUsefulEvidence,
    allowedFactIds: summaries.map((s) => s.id),
    allowedNoteKeys: [...ALLOWED_NOTE_KEYS],
    facts: summaries,
    caveatCodes,
  };
}

/** Validates Gemini's JSON strictly: only known ephemeral IDs, no duplicates, allowed noteKey only. */
export function validateGeminiSelection(
  rawText: string,
  allowedFactIds: string[],
  allowedNoteKeys: string[] = [...ALLOWED_NOTE_KEYS],
): { orderedFactIds: string[]; noteKey: AllowedNoteKey } | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    if (!Array.isArray(parsed.orderedFactIds) || parsed.orderedFactIds.length === 0) return null;
    const allowedSet = new Set(allowedFactIds);
    const seen = new Set<string>();
    const ordered: string[] = [];
    for (const id of parsed.orderedFactIds) {
      if (typeof id !== 'string' || !allowedSet.has(id) || seen.has(id)) return null;
      seen.add(id);
      ordered.push(id);
    }
    // Must cover every fact so Gemini cannot silently drop a caveat or comparison.
    for (const reqId of allowedFactIds) {
      if (!seen.has(reqId)) ordered.push(reqId);
    }
    const rawNote = parsed.noteKey;
    const noteKey =
      typeof rawNote === 'string' && allowedNoteKeys.includes(rawNote)
        ? (rawNote as AllowedNoteKey)
        : 'none';
    return { orderedFactIds: ordered, noteKey };
  } catch {
    return null;
  }
}

/** Composes the final verified text purely from Azela's deterministic facts & templates. */
export function composeVerifiedText(
  res: Pick<VerifiedResult, 'facts' | 'missingData' | 'intent'>,
  lang: VerifiedLang,
  orderedFactIds?: string[],
  noteKey?: AllowedNoteKey,
): string {
  const es = lang === 'es';
  const byId = new Map(res.facts.map((f) => [f.id, f]));
  const ordered = orderedFactIds?.length
    ? orderedFactIds.map((id) => byId.get(id)).filter((f): f is FactItem => Boolean(f))
    : res.facts;
  const lines: string[] = [];
  for (const f of ordered) {
    lines.push(f.valueText);
  }
  const note = noteKey ? NOTE_TEXT[noteKey]?.[lang] : '';
  if (note) lines.push(note);
  if (res.missingData.length > 0) {
    const header = es ? 'Información disponible / avisos:' : 'Available data / notices:';
    lines.push(`${header}\n${res.missingData.map((m) => `- ${m.label}`).join('\n')}`);
  }
  return lines.join('\n\n');
}
