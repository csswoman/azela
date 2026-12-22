'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { MealAnalysis } from '@/lib/nutrition/mealAnalysis';
import type { SatietyLevel } from '@/lib/nutrition/mealFeedback';
import type { MealSlot } from '@/lib/planner/week';
import {
  effectiveDate,
  localDateFromIso,
  type MealIntakeRecord,
  type MealIntakeSource,
  type MealIntakeStatus,
} from '@/lib/nutrition/mealIntake';
import { MEAL_INTAKE_CHANGED_EVENT, RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';

export interface SavedMealAnalysis extends MealIntakeRecord {
  id: string;
  created_at: string;
  thumbnail: string | null;
  result: MealAnalysis | null;
  raw: string | null;
}

export interface SaveMealInput {
  thumbnail: string | null;
  result: MealAnalysis | null;
  raw: string;
  status?: MealIntakeStatus;
  consumed_date?: string | null;
  consumed_time?: string | null;
  slot?: MealSlot | null;
  source?: MealIntakeSource;
  title?: string | null;
  servings?: number;
  plan_entry_id?: string | null;
  operation_key?: string | null;
  feeling?: SatietyLevel | null;
  notes?: string | null;
}

export interface UpdateMealInput {
  status?: MealIntakeStatus;
  consumed_date?: string | null;
  consumed_time?: string | null;
  slot?: MealSlot | null;
  title?: string | null;
  servings?: number;
  plan_entry_id?: string | null;
  feeling?: SatietyLevel | null;
  notes?: string | null;
}

const LEGACY_SELECT = 'id, created_at, thumbnail, result, raw';
const EXTENDED_SELECT =
  'id, created_at, thumbnail, result, raw, status, consumed_date, consumed_time, slot, source, title, servings, plan_entry_id, operation_key, feeling, notes';
const EXTENDED_RANGE_SELECT =
  'id, created_at, result, raw, status, consumed_date, consumed_time, slot, source, title, servings, plan_entry_id, operation_key, feeling, notes';
const LEGACY_RANGE_SELECT = 'id, created_at, result, raw';
const LIMIT = 50;

function isSchemaMissingError(error: unknown): boolean {
  const e = error as { code?: string; message?: string } | null;
  const code = String(e?.code ?? '');
  const msg = String(e?.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === '42P01' ||
    code === 'PGRST204' ||
    code === 'PGRST205' ||
    msg.includes('column') && msg.includes('does not exist') ||
    msg.includes('could not find')
  );
}

function emitMealIntakeChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(MEAL_INTAKE_CHANGED_EVENT));
}

function normalizeRow(row: SavedMealAnalysis): SavedMealAnalysis {
  return {
    ...row,
    servings: row.servings != null ? Number(row.servings) : 1,
    status: row.status ?? 'legacy',
    source: row.source ?? 'legacy',
  };
}

/**
 * Fetches meal intakes for a local date range WITHOUT thumbnails.
 * Uses consumed_date when the migration is applied, and falls back to created_at filtering otherwise.
 * Safe for weekly/monthly/progress summaries without hitting the 50-row recent list cap.
 */
export async function readMealIntakeRange(
  userId: string,
  fromDate: string,
  toDate: string,
): Promise<MealIntakeRecord[]> {
  if (!userId) return [];
  // Fetch slightly wider created_at bounds for legacy rows without consumed_date (local timezone buffer ±1 day).
  const start = new Date(`${fromDate}T00:00:00`);
  start.setDate(start.getDate() - 1);
  const end = new Date(`${toDate}T23:59:59`);
  end.setDate(end.getDate() + 1);

  const extended = await supabase
    .from('meal_analyses')
    .select(EXTENDED_RANGE_SELECT)
    .eq('user_id', userId)
    .or(`and(consumed_date.gte.${fromDate},consumed_date.lte.${toDate}),and(consumed_date.is.null,created_at.gte.${start.toISOString()},created_at.lte.${end.toISOString()})`)
    .order('created_at', { ascending: false });

  if (!extended.error) {
    return ((extended.data ?? []) as unknown as SavedMealAnalysis[])
      .map(normalizeRow)
      .filter((row) => {
        const day = effectiveDate(row);
        return day >= fromDate && day <= toDate;
      });
  }

  if (!isSchemaMissingError(extended.error)) return [];

  const legacy = await supabase
    .from('meal_analyses')
    .select(LEGACY_RANGE_SELECT)
    .eq('user_id', userId)
    .gte('created_at', start.toISOString())
    .lte('created_at', end.toISOString())
    .order('created_at', { ascending: false });

  if (legacy.error) return [];
  return ((legacy.data ?? []) as unknown as SavedMealAnalysis[])
    .map((row) => ({ ...row, thumbnail: null, status: 'legacy' as const, source: 'legacy' as const, servings: 1 }))
    .filter((row) => {
      const day = localDateFromIso(row.created_at);
      return day >= fromDate && day <= toDate;
    });
}

/**
 * Meal analyses & confirmed meal intakes saved by the signed-in user, newest first.
 * Falls back transparently if migration 20261231000000_meal_intake_log.sql is not yet applied.
 */
export function useMealAnalyses() {
  const [items, setItems] = useState<SavedMealAnalysis[]>([]);
  const [available, setAvailable] = useState(false);
  const [schemaExtended, setSchemaExtended] = useState(false);
  const [loading, setLoading] = useState(true);
  const activeUserRef = useRef<string | null>(null);
  const inFlightKeysRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user?.id ?? null;
    if (!uid) {
      activeUserRef.current = null;
      setItems([]);
      setAvailable(false);
      setSchemaExtended(false);
      setLoading(false);
      return;
    }
    activeUserRef.current = uid;

    const extRes = await supabase
      .from('meal_analyses')
      .select(EXTENDED_SELECT)
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(LIMIT);

    if (activeUserRef.current !== uid) return;

    if (!extRes.error) {
      setAvailable(true);
      setSchemaExtended(true);
      setItems(((extRes.data ?? []) as unknown as SavedMealAnalysis[]).map(normalizeRow));
      setLoading(false);
      return;
    }

    if (!isSchemaMissingError(extRes.error)) {
      setAvailable(false);
      setLoading(false);
      return;
    }

    const legacyRes = await supabase
      .from('meal_analyses')
      .select(LEGACY_SELECT)
      .eq('user_id', uid)
      .order('created_at', { ascending: false })
      .limit(LIMIT);

    if (activeUserRef.current !== uid) return;
    setAvailable(!legacyRes.error);
    setSchemaExtended(false);
    if (!legacyRes.error) {
      setItems(((legacyRes.data ?? []) as SavedMealAnalysis[]).map(normalizeRow));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const onRefresh = () => { void load(); };
    window.addEventListener(MEAL_INTAKE_CHANGED_EVENT, onRefresh);
    window.addEventListener(RECORDS_REFRESH_EVENT, onRefresh);
    return () => {
      window.removeEventListener(MEAL_INTAKE_CHANGED_EVENT, onRefresh);
      window.removeEventListener(RECORDS_REFRESH_EVENT, onRefresh);
    };
  }, [load]);

  /** Saves one analysis or intake and puts it at the top of the list. Returns the saved record or null. */
  const save = useCallback(async (input: SaveMealInput): Promise<SavedMealAnalysis | null> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const opKey = input.operation_key?.trim() || null;
    if (opKey) {
      if (inFlightKeysRef.current.has(opKey)) return null;
      inFlightKeysRef.current.add(opKey);
    }

    try {
      const cleanTitle = input.title?.trim() ? input.title.trim().slice(0, 160) : null;
      const cleanRaw = input.result ? null : input.raw.slice(0, 20000) || null;
      if (!input.result && !cleanRaw && !cleanTitle) return null;

      if (schemaExtended) {
        const row = {
          user_id: session.user.id,
          thumbnail: input.thumbnail,
          result: input.result,
          raw: cleanRaw,
          status: input.status ?? 'confirmed',
          consumed_date: input.consumed_date ?? null,
          consumed_time: input.consumed_time ?? null,
          slot: input.slot ?? null,
          source: input.source ?? 'manual',
          title: cleanTitle,
          servings: input.servings != null && input.servings > 0 ? Math.min(50, input.servings) : 1,
          plan_entry_id: input.plan_entry_id ?? null,
          operation_key: opKey,
          feeling: input.feeling ?? null,
          notes: input.notes?.trim() ? input.notes.trim().slice(0, 500) : null,
        };
        const { data, error } = await supabase
          .from('meal_analyses')
          .insert(row)
          .select(EXTENDED_SELECT)
          .single();

        if (!error && data) {
          const saved = normalizeRow(data as unknown as SavedMealAnalysis);
          setItems((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)].slice(0, LIMIT));
          emitMealIntakeChanged();
          return saved;
        }
        // Idempotency: duplicate operation_key returns the existing record instead of failing/duplicating.
        if (error?.code === '23505' && opKey) {
          const existing = await supabase
            .from('meal_analyses')
            .select(EXTENDED_SELECT)
            .eq('user_id', session.user.id)
            .eq('operation_key', opKey)
            .maybeSingle();
          if (!existing.error && existing.data) {
            return normalizeRow(existing.data as unknown as SavedMealAnalysis);
          }
          return null;
        }
        if (!isSchemaMissingError(error)) return null;
      }

      // Legacy fallback: requires result or raw.
      const fallbackResult = input.result ?? (cleanTitle ? {
        name: cleanTitle,
        summary: '',
        foods: [],
        calories: null,
        macros: null,
        micronutrients: [],
        score: null,
        protein: null,
        suggestions: [],
      } : null);
      if (!fallbackResult && !cleanRaw) return null;

      const { data, error } = await supabase
        .from('meal_analyses')
        .insert({
          user_id: session.user.id,
          thumbnail: input.thumbnail,
          result: fallbackResult,
          raw: fallbackResult ? null : cleanRaw,
        })
        .select(LEGACY_SELECT)
        .single();

      if (error || !data) return null;
      const saved = normalizeRow(data as SavedMealAnalysis);
      setItems((prev) => [saved, ...prev].slice(0, LIMIT));
      emitMealIntakeChanged();
      return saved;
    } finally {
      if (opKey) inFlightKeysRef.current.delete(opKey);
    }
  }, [schemaExtended]);

  /** Updates an existing intake or analysis row in place. */
  const update = useCallback(async (id: string, patch: UpdateMealInput): Promise<SavedMealAnalysis | null> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;

    if (!schemaExtended) return null;

    const payload: Record<string, unknown> = {};
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.consumed_date !== undefined) payload.consumed_date = patch.consumed_date;
    if (patch.consumed_time !== undefined) payload.consumed_time = patch.consumed_time;
    if (patch.slot !== undefined) payload.slot = patch.slot;
    if (patch.title !== undefined) payload.title = patch.title?.trim() ? patch.title.trim().slice(0, 160) : null;
    if (patch.servings !== undefined) payload.servings = Math.max(0.25, Math.min(50, patch.servings));
    if (patch.plan_entry_id !== undefined) payload.plan_entry_id = patch.plan_entry_id;
    if (patch.feeling !== undefined) payload.feeling = patch.feeling;
    if (patch.notes !== undefined) payload.notes = patch.notes?.trim() ? patch.notes.trim().slice(0, 500) : null;

    const { data, error } = await supabase
      .from('meal_analyses')
      .update(payload)
      .eq('id', id)
      .eq('user_id', session.user.id)
      .select(EXTENDED_SELECT)
      .single();

    if (error || !data) return null;
    const updated = normalizeRow(data as unknown as SavedMealAnalysis);
    setItems((prev) => prev.map((a) => (a.id === id ? updated : a)));
    emitMealIntakeChanged();
    return updated;
  }, [schemaExtended]);

  /** Confirms a preliminary AI analysis in place so it counts as intake without duplicating the row. */
  const confirm = useCallback(async (id: string, patch: Omit<UpdateMealInput, 'status'> = {}) => {
    return update(id, { ...patch, status: 'confirmed' });
  }, [update]);

  const remove = useCallback(async (id: string): Promise<SavedMealAnalysis | null> => {
    const removed = items.find((a) => a.id === id) ?? null;
    setItems((prev) => prev.filter((a) => a.id !== id));
    const { error } = await supabase.from('meal_analyses').delete().eq('id', id);
    if (error) {
      await load();
      return null;
    }
    emitMealIntakeChanged();
    return removed;
  }, [items, load]);

  return { items, available, schemaExtended, loading, save, update, confirm, remove, reload: load };
}

/** Downscales a photo (data URL) to a JPEG data URL for the history list and the detail photo. */
export function makeThumbnail(dataUrl: string, maxSide = 720, quality = 0.72): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}
