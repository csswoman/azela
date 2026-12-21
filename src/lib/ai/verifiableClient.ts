import { aiFetch } from '@/lib/ai/consent';
import { supabase } from '@/lib/supabase';
import type { VerifiedRequest, VerifiedResult } from '@/lib/ai/verifiableFacts';
import {
  inferFollowUpAction,
  readContinuityState,
  writeContinuityState,
  type VisitFollowUpTask,
} from '@/lib/pmos/visitContinuity';

/**
 * Client-side helpers for the verifiable assistant.
 * Preview never calls Gemini or requires AI consent.
 */

export async function fetchVerifiedPreview(
  req: VerifiedRequest,
  signal?: AbortSignal,
): Promise<VerifiedResult> {
  const response = await fetch('/api/ai/context-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    signal,
    body: JSON.stringify(req),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Preview failed (${response.status})`);
  }
  return data as VerifiedResult;
}

export class PreviewStaleError extends Error {
  constructor() {
    super('preview_stale');
    this.name = 'PreviewStaleError';
  }
}

export async function fetchVerifiedExplanation(
  req: VerifiedRequest,
  message: string,
  previewToken: string,
  signal?: AbortSignal,
): Promise<VerifiedResult> {
  const scopes = req.contextCategories.includes('wellbeing')
    ? (['chat', 'wellbeing'] as const)
    : (['chat'] as const);
  const response = await aiFetch(
    '/api/ai/chat',
    {
      signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        mode: 'verified',
        message,
        previewToken,
        ...req,
      }),
    },
    [...scopes],
  );
  const data = await response.json().catch(() => ({}));
  if (response.status === 409 && data?.code === 'preview_stale') {
    throw new PreviewStaleError();
  }
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `AI request failed (${response.status})`);
  }
  return data as VerifiedResult;
}

async function verifiedUserId(expectedUserId: string | null): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const uid = session?.user?.id ?? null;
  if (!uid) throw new Error('Inicia sesión para guardar este registro.');
  if (expectedUserId && uid !== expectedUserId) {
    throw new Error('La sesión cambió. Vuelve a revisar antes de guardar.');
  }
  return uid;
}

export interface SaveObservationDraft {
  symptomKey?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  daysPresent?: number | null;
  daysEvaluated?: number | null;
  question: string;
  kind?: 'medication_adjustment' | 'study_request' | 'general_indication' | 'referral' | null;
}

/** Saves an observation in `visit_observations` with `include_in_report = false` by default. */
export async function saveVerifiedObservation(
  expectedUserId: string | null,
  draft: SaveObservationDraft,
): Promise<void> {
  const uid = await verifiedUserId(expectedUserId);
  const hasSnapshot =
    Boolean(draft.symptomKey) &&
    Boolean(draft.startDate) &&
    Boolean(draft.endDate) &&
    typeof draft.daysPresent === 'number' &&
    typeof draft.daysEvaluated === 'number' &&
    draft.daysPresent >= 1 &&
    draft.daysEvaluated >= draft.daysPresent;

  const row = {
    user_id: uid,
    symptom_key: hasSnapshot ? draft.symptomKey : null,
    start_date: hasSnapshot ? draft.startDate : null,
    end_date: hasSnapshot ? draft.endDate : null,
    days_present: hasSnapshot ? draft.daysPresent : null,
    days_evaluated: hasSnapshot ? draft.daysEvaluated : null,
    question: draft.question.trim().slice(0, 500),
    kind: draft.kind ?? 'general_indication',
    include_in_report: false,
  };
  const { error } = await supabase.from('visit_observations').insert(row);
  if (error) throw new Error(error.message);
}

/** Inserts an open question into `doctor_questions`. */
export async function addVerifiedDoctorQuestion(
  expectedUserId: string | null,
  question: string,
): Promise<void> {
  const uid = await verifiedUserId(expectedUserId);
  const clean = question.trim().slice(0, 500);
  if (!clean) throw new Error('Escribe una pregunta antes de guardar.');
  const { error } = await supabase.from('doctor_questions').insert({
    user_id: uid,
    question: clean,
    done: false,
  });
  if (error) throw new Error(error.message);
}

/** Creates a local follow-up task using `visitContinuity.ts` (device-only notice shown before confirming). */
export function createVerifiedFollowUpTask(
  userId: string,
  draft: { title: string; dueDate?: string | null },
): VisitFollowUpTask {
  const cleanTitle = draft.title.trim().slice(0, 200);
  if (!cleanTitle) throw new Error('Escribe un título para la tarea.');
  const state = readContinuityState(userId);
  const duplicate = state.tasks.find(
    (t) => !t.done && t.title.toLowerCase() === cleanTitle.toLowerCase(),
  );
  if (duplicate) return duplicate;
  const task: VisitFollowUpTask = {
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    appointmentId: null,
    title: cleanTitle,
    actionType: inferFollowUpAction(cleanTitle),
    dueDate: draft.dueDate ?? null,
    done: false,
    createdAt: new Date().toISOString(),
  };
  writeContinuityState(userId, { ...state, tasks: [task, ...state.tasks] });
  return task;
}
