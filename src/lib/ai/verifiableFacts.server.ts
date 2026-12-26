import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateJson } from '@/lib/ai/gemini.server';
import {
  ALLOWED_NOTE_KEYS,
  CALC_VERSION,
  computeVerifiedFacts,
  previousWindowOf,
  validateGeminiSelection,
  type AllowedNoteKey,
  type GeminiFactsPayload,
  type RawVerifiedData,
  type VerifiedRequest,
  type VerifiedResult,
} from '@/lib/ai/verifiableFacts';
import { sanitizeTrackingList } from '@/lib/tracking/types';
import { toLocalISO } from '@/lib/medications/schedule';

// Server-only: reads user-owned rows with explicit minimal columns and signs short-lived preview receipts.

const MAX_ROWS = 1000;
const TOKEN_TTL_MS = 15 * 60 * 1000;
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function tokenSecret(): string {
  const secret =
    process.env.PREVIEW_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.GEMINI_API_KEY;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('PREVIEW_TOKEN_SECRET, SUPABASE_SERVICE_ROLE_KEY, or GEMINI_API_KEY must be set in production');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function stableHash(value: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 32);
}

export function computeEvidenceFingerprint(res: VerifiedResult, req: VerifiedRequest, userId: string): string {
  return stableHash({
    v: CALC_VERSION,
    u: userId,
    req: {
      intent: req.intent,
      symptomKey: req.symptomKey ?? null,
      startDate: req.startDate,
      endDate: req.endDate,
      compare: req.compare,
      referenceDate: req.referenceDate ?? null,
      confirmedAttended: req.confirmedAttended ?? false,
      trackingId: req.trackingId ?? null,
      contextCategories: [...req.contextCategories].sort(),
      exclusions: {
        dates: [...req.exclusions.dates].sort(),
        rowKeys: [...req.exclusions.rowKeys].sort(),
      },
      language: req.language,
    },
    hideNumbers: res.hideNumbers,
    facts: res.facts.map((f) => ({
      id: f.id,
      status: f.status,
      coverage: f.coverage,
      valueText: f.valueText,
    })),
    candidates: res.candidates.map((c) => `${c.id}:${c.summary}:${c.excluded ? 1 : 0}`),
    sources: res.sources.map((s) => `${s.id}:${s.date}:${s.valueText}`),
    readErrors: res.missingData.filter((m) => m.reason === 'read_error').map((m) => m.label),
  });
}

export function signPreviewToken(fingerprint: string, userId: string, nowMs = Date.now()): string {
  const payload = Buffer.from(
    JSON.stringify({ u: userId, f: fingerprint, e: nowMs + TOKEN_TTL_MS, v: CALC_VERSION }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', tokenSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyPreviewToken(
  token: string,
  expectedUserId: string,
  expectedFingerprint: string,
  nowMs = Date.now(),
): { ok: true } | { ok: false; reason: 'invalid' | 'expired' | 'mismatch' } {
  if (typeof token !== 'string' || !token.includes('.')) return { ok: false, reason: 'invalid' };
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { ok: false, reason: 'invalid' };
  const expectedSig = crypto.createHmac('sha256', tokenSecret()).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, reason: 'invalid' };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      u?: string;
      f?: string;
      e?: number;
      v?: number;
    };
    if (parsed.v !== CALC_VERSION || parsed.u !== expectedUserId) return { ok: false, reason: 'mismatch' };
    if (typeof parsed.e !== 'number' || nowMs > parsed.e) return { ok: false, reason: 'expired' };
    if (parsed.f !== expectedFingerprint) return { ok: false, reason: 'mismatch' };
    return { ok: true };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

export function defaultTodayIso(): string {
  return toLocalISO(new Date());
}

/**
 * Loads only the minimal authorized columns for the verified intent and computes facts.
 * With an empty category selection, only `cycle_config.display_prefs` is queried.
 */
export async function loadAndComputeVerifiedFacts(
  supabase: SupabaseClient,
  userId: string,
  req: VerifiedRequest,
  today = defaultTodayIso(),
): Promise<VerifiedResult> {
  const has = (c: VerifiedRequest['contextCategories'][number]) => req.contextCategories.includes(c);
  const readErrors: string[] = [];
  const truncatedSources: string[] = [];

  const safeQuery = async (
    table: string,
    query: PromiseLike<{ data: unknown; error: unknown }>,
  ): Promise<Record<string, unknown>[]> => {
    try {
      const { data, error } = await query;
      if (error) {
        readErrors.push(table);
        return [];
      }
      const list = Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
      if (list.length >= MAX_ROWS) truncatedSources.push(table);
      return list;
    } catch {
      readErrors.push(table);
      return [];
    }
  };

  // Presentation preference only — if reading fails, fail safe to qualitative (hideNumbers = true).
  let hideNumbers = true;
  try {
    const { data: cfg, error } = await supabase
      .from('cycle_config')
      .select('display_prefs')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error) {
      hideNumbers = (cfg as { display_prefs?: { hideNumbers?: boolean } } | null)?.display_prefs?.hideNumbers === true;
    }
  } catch {
    hideNumbers = true;
  }

  const scanStart = req.compare
    ? previousWindowOf(req.startDate, req.endDate).startDate
    : req.startDate;
  const own = (table: string, cols: string) => supabase.from(table).select(cols).eq('user_id', userId);

  const raw: RawVerifiedData = {
    today,
    hideNumbers,
    readErrors,
    truncatedSources,
    pcosRows: [],
    dailyLogs: [],
    appointments: [],
    doctorQuestions: [],
    labs: [],
    periods: [],
    medications: [],
    doseChanges: [],
    sideEffects: [],
    medLogs: [],
    bleedingDates: [],
    workoutDates: [],
    mealDates: [],
    customTrackings: [],
  };

  const tasks: Promise<void>[] = [];

  if (req.intent === 'symptom_frequency' && has('symptoms')) {
    tasks.push(
      safeQuery(
        'pcos_symptoms',
        own('pcos_symptoms', 'id, date, acne, fatigue, hirsutism, hair_loss, mood_swings, bloating, symptom_scores')
          .gte('date', scanStart)
          .lte('date', req.endDate)
          .order('date', { ascending: true })
          .order('id', { ascending: true })
          .limit(MAX_ROWS),
      ).then((rows) => {
        raw.pcosRows = rows.map((r) => ({
          id: typeof r.id === 'string' ? r.id : undefined,
          date: String(r.date ?? '').slice(0, 10),
          acne: Number(r.acne ?? 0),
          fatigue: Number(r.fatigue ?? 0),
          hirsutism: Number(r.hirsutism ?? 0),
          hair_loss: Number(r.hair_loss ?? 0),
          mood_swings: Number(r.mood_swings ?? 0),
          bloating: Number(r.bloating ?? 0),
          symptom_scores: (r.symptom_scores && typeof r.symptom_scores === 'object'
            ? r.symptom_scores
            : null) as Record<string, number> | null,
        }));
      }),
    );
  }

  if (req.intent === 'energy_evolution' && has('symptoms')) {
    tasks.push(
      safeQuery(
        'daily_logs',
        own('daily_logs', 'id, date, energy_level')
          .gte('date', scanStart)
          .lte('date', req.endDate)
          .order('date', { ascending: true })
          .order('id', { ascending: true })
          .limit(MAX_ROWS),
      ).then((rows) => {
        raw.dailyLogs = rows.map((r) => ({
          id: typeof r.id === 'string' ? r.id : undefined,
          date: String(r.date ?? '').slice(0, 10),
          energy_level: r.energy_level == null ? null : Number(r.energy_level),
        }));
      }),
    );
  }

  if (req.intent === 'since_last_visit' && has('visits')) {
    // Only date, time, specialty — never doctor name, notes, or free-text summary.
    tasks.push(
      safeQuery(
        'appointments',
        own('appointments', 'id, date, time, specialty')
          .lte('date', today)
          .order('date', { ascending: false })
          .order('id', { ascending: true })
          .limit(50),
      ).then((rows) => {
        raw.appointments = rows.map((r) => ({
          id: String(r.id),
          date: String(r.date ?? '').slice(0, 10),
          time: typeof r.time === 'string' ? r.time.slice(0, 5) : null,
          specialty: typeof r.specialty === 'string' ? r.specialty : null,
        }));
      }),
    );

    if (req.confirmedAttended && req.referenceDate) {
      const ref = req.referenceDate;
      if (has('labs')) {
        tasks.push(
          safeQuery(
            'lab_results',
            own('lab_results', 'id, marker, value, date')
              .gte('date', ref)
              .lte('date', today)
              .order('date', { ascending: true })
              .order('id', { ascending: true })
              .limit(MAX_ROWS),
          ).then((rows) => {
            raw.labs = rows.map((r) => ({
              id: typeof r.id === 'string' ? r.id : undefined,
              marker: String(r.marker ?? ''),
              value: Number(r.value ?? 0),
              date: String(r.date ?? '').slice(0, 10),
            }));
          }),
        );
      }
      if (has('cycle')) {
        tasks.push(
          safeQuery(
            'periods',
            own('periods', 'id, start_date, end_date')
              .gte('start_date', ref)
              .lte('start_date', today)
              .order('start_date', { ascending: true })
              .order('id', { ascending: true })
              .limit(MAX_ROWS),
          ).then((rows) => {
            raw.periods = rows.map((r) => ({
              id: typeof r.id === 'string' ? r.id : undefined,
              start_date: String(r.start_date ?? '').slice(0, 10),
              end_date: r.end_date ? String(r.end_date).slice(0, 10) : null,
            }));
          }),
        );
      }
      if (has('medications')) {
        tasks.push(
          safeQuery(
            'medications',
            own('medications', 'id, name, dose').limit(50),
          ).then((rows) => {
            raw.medications = rows.map((r) => ({
              id: String(r.id),
              name: String(r.name ?? ''),
              dose: typeof r.dose === 'string' ? r.dose : null,
            }));
          }),
          safeQuery(
            'medication_dose_changes',
            own('medication_dose_changes', 'id, medication_id, date, dose')
              .gte('date', ref)
              .lte('date', today)
              .order('date', { ascending: true })
              .limit(MAX_ROWS),
          ).then((rows) => {
            raw.doseChanges = rows.map((r) => ({
              id: typeof r.id === 'string' ? r.id : undefined,
              medication_id: String(r.medication_id ?? ''),
              date: String(r.date ?? '').slice(0, 10),
              dose: String(r.dose ?? ''),
            }));
          }),
          safeQuery(
            'medication_side_effects',
            own('medication_side_effects', 'id, medication_id, date, effect, severity')
              .gte('date', ref)
              .lte('date', today)
              .order('date', { ascending: true })
              .limit(MAX_ROWS),
          ).then((rows) => {
            raw.sideEffects = rows.map((r) => ({
              id: typeof r.id === 'string' ? r.id : undefined,
              medication_id: typeof r.medication_id === 'string' ? r.medication_id : undefined,
              date: String(r.date ?? '').slice(0, 10),
              effect: String(r.effect ?? ''),
              severity: Number(r.severity ?? 0),
            }));
          }),
        );
      }
      if (has('symptoms')) {
        tasks.push(
          safeQuery(
            'pcos_symptoms',
            own('pcos_symptoms', 'id, date, acne, fatigue, hirsutism, hair_loss, mood_swings, bloating, symptom_scores')
              .gte('date', ref)
              .lte('date', today)
              .order('date', { ascending: true })
              .order('id', { ascending: true })
              .limit(MAX_ROWS),
          ).then((rows) => {
            raw.pcosRows = rows.map((r) => ({
              id: typeof r.id === 'string' ? r.id : undefined,
              date: String(r.date ?? '').slice(0, 10),
              acne: Number(r.acne ?? 0),
              fatigue: Number(r.fatigue ?? 0),
              hirsutism: Number(r.hirsutism ?? 0),
              hair_loss: Number(r.hair_loss ?? 0),
              mood_swings: Number(r.mood_swings ?? 0),
              bloating: Number(r.bloating ?? 0),
              symptom_scores: (r.symptom_scores && typeof r.symptom_scores === 'object'
                ? r.symptom_scores
                : null) as Record<string, number> | null,
            }));
          }),
        );
      }
    }
  }

  if (req.intent === 'pending_questions' && has('visits')) {
    tasks.push(
      safeQuery(
        'doctor_questions',
        own('doctor_questions', 'id, question, done, created_at')
          .eq('done', false)
          .order('created_at', { ascending: true })
          .limit(MAX_ROWS),
      ).then((rows) => {
        raw.doctorQuestions = rows.map((r) => ({
          id: String(r.id),
          question: String(r.question ?? ''),
          done: Boolean(r.done),
          created_at: String(r.created_at ?? ''),
        }));
      }),
    );
  }

  if (req.intent === 'tracking_gaps' && has('visits')) {
    const trackingRows = await safeQuery(
      'custom_trackings',
      own('custom_trackings', 'id, template_id, title, symptom_keys, data_sources, duration_value, duration_unit, start_date, status, completed_at, created_at')
        .order('created_at', { ascending: false })
        .limit(50),
    );
    raw.customTrackings = sanitizeTrackingList(
      trackingRows.map((r) => ({
        id: r.id,
        templateId: r.template_id,
        title: r.title,
        symptomKeys: r.symptom_keys,
        dataSources: r.data_sources,
        durationValue: r.duration_value,
        durationUnit: r.duration_unit,
        startDate: r.start_date,
        status: r.status,
        completedAt: r.completed_at ?? undefined,
        createdAt: r.created_at,
      })),
    );
    const target = (req.trackingId ? raw.customTrackings.find((t) => t.id === req.trackingId) : null)
      ?? raw.customTrackings.find((t) => t.status === 'active')
      ?? raw.customTrackings[0];
    if (target) {
      const start = target.startDate;
      if (has('symptoms') && target.dataSources.includes('symptoms')) {
        tasks.push(
          safeQuery(
            'pcos_symptoms',
            own('pcos_symptoms', 'date').gte('date', start).lte('date', today).order('date', { ascending: true }).limit(MAX_ROWS),
          ).then((rows) => {
            raw.pcosRows = rows.map((r) => ({ date: String(r.date ?? '').slice(0, 10) }));
          }),
        );
      }
      if (has('symptoms') && (target.dataSources.includes('energy') || target.dataSources.includes('sleep'))) {
        tasks.push(
          safeQuery(
            'daily_logs',
            own('daily_logs', 'date, energy_level, sleep_hours').gte('date', start).lte('date', today).order('date', { ascending: true }).limit(MAX_ROWS),
          ).then((rows) => {
            raw.dailyLogs = rows.map((r) => ({
              date: String(r.date ?? '').slice(0, 10),
              energy_level: r.energy_level == null ? null : Number(r.energy_level),
              sleep_hours: r.sleep_hours == null ? null : Number(r.sleep_hours),
            }));
          }),
        );
      }
      if (has('medications') && target.dataSources.includes('medications')) {
        tasks.push(
          safeQuery(
            'medication_logs',
            own('medication_logs', 'medication_id, date, taken').gte('date', start).lte('date', today).limit(MAX_ROWS),
          ).then((rows) => {
            raw.medLogs = rows.map((r) => ({
              medication_id: String(r.medication_id ?? ''),
              date: String(r.date ?? '').slice(0, 10),
              taken: Boolean(r.taken),
            }));
          }),
        );
      }
      if (has('medications') && target.dataSources.includes('side_effects')) {
        tasks.push(
          safeQuery(
            'medication_side_effects',
            own('medication_side_effects', 'date, effect, severity').gte('date', start).lte('date', today).limit(MAX_ROWS),
          ).then((rows) => {
            raw.sideEffects = rows.map((r) => ({
              date: String(r.date ?? '').slice(0, 10),
              effect: String(r.effect ?? ''),
              severity: Number(r.severity ?? 0),
            }));
          }),
        );
      }
      if (has('cycle') && target.dataSources.includes('bleeding')) {
        // Explicit flow column only — never sexual activity columns.
        tasks.push(
          safeQuery(
            'cycle_signs',
            own('cycle_signs', 'date, flow').gte('date', start).lte('date', today).not('flow', 'is', null).limit(MAX_ROWS),
          ).then((rows) => {
            raw.bleedingDates = rows.map((r) => ({ date: String(r.date ?? '').slice(0, 10) }));
          }),
        );
      }
      if (has('nutrition') && target.dataSources.includes('activity')) {
        tasks.push(
          safeQuery(
            'workout_plan_entries',
            own('workout_plan_entries', 'plan_date, done').eq('done', true).gte('plan_date', start).lte('plan_date', today).limit(MAX_ROWS),
          ).then((rows) => {
            raw.workoutDates = rows.map((r) => ({ date: String(r.plan_date ?? '').slice(0, 10) }));
          }),
        );
      }
      if (has('nutrition') && target.dataSources.includes('meals')) {
        tasks.push(
          safeQuery(
            'meal_plan_entries',
            own('meal_plan_entries', 'plan_date, done').eq('done', true).gte('plan_date', start).lte('plan_date', today).limit(MAX_ROWS),
          ).then((rows) => {
            raw.mealDates = rows.map((r) => ({ date: String(r.plan_date ?? '').slice(0, 10) }));
          }),
        );
      }
    }
  }

  await Promise.all(tasks);
  const result = computeVerifiedFacts(raw, req);
  const fingerprint = computeEvidenceFingerprint(result, req, userId);
  const previewToken = signPreviewToken(fingerprint, userId);
  return { ...result, fingerprint, previewToken };
}

/**
 * Bounded Gemini call: receives ONLY ephemeral fact IDs and qualitative status keys (no raw dates, row IDs, or free text).
 * Returns validated ordering + allowed note key, or null to fall back cleanly to the direct summary.
 */
export async function explainVerifiedFactsWithGemini(
  message: string,
  payload: GeminiFactsPayload,
  timeoutMs = 8000,
): Promise<{ orderedFactIds: string[]; noteKey: AllowedNoteKey } | null> {
  if (!payload.hasUsefulEvidence || payload.allowedFactIds.length === 0) return null;

  const prompt = [
    'You are ordering pre-calculated health summary facts for Azela.',
    'Do NOT invent facts, numbers, diagnoses, or free-form clinical text.',
    'Respond ONLY with a valid JSON object matching: {"orderedFactIds": string[], "noteKey": string}.',
    `Allowed orderedFactIds (use every ID at most once, include all): ${JSON.stringify(payload.allowedFactIds)}`,
    `Allowed noteKey values: ${JSON.stringify(ALLOWED_NOTE_KEYS)}`,
    `User question: ${JSON.stringify(message.slice(0, 500))}`,
    `Pre-calculated fact metadata: ${JSON.stringify(payload.facts)}`,
    `Caveat codes: ${JSON.stringify(payload.caveatCodes)}`,
  ].join('\n');

  try {
    const raw = await Promise.race([
      generateJson(prompt),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('timeout')), timeoutMs),
      ),
    ]);
    return validateGeminiSelection(raw, payload.allowedFactIds, payload.allowedNoteKeys);
  } catch {
    return null;
  }
}
