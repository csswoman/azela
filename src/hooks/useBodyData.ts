'use client';
import { useCallback, useMemo } from 'react';
import { usePMOSMetrics } from '@/hooks/usePMOSMetrics';
import { useBodyProfile } from '@/hooks/useBodyProfile';
import { BODY_KEYS, bodyEditPatch, type BodyValues } from '@/lib/body/progress';

import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import { weightSeries } from '@/lib/health/dailyMeasurements';

export type SaveResult = { ok: true; updated: boolean } | { ok: false; message: string | null };

/**
 * The one place weight and body data come from:
 * - readings (weight and measurements over time) live in `pmos_metrics`;
 * - height, starting weight and goals live in the body profile.
 * The current weight is always the latest weight logged, so Nutrition, the
 * planner, My progress and the PMOS kit all show the same number.
 */
export function useBodyData() {
  const metrics = usePMOSMetrics();
  const body = useBodyProfile();
  const { entries } = metrics;
  const weights = useMemo(() => weightSeries(entries, metrics.healthWeights), [entries, metrics.healthWeights]);
  const current = weights.at(-1) ?? null;

  /** The first weight ever logged becomes the starting point, unless one was set by hand. */
  const rememberStart = useCallback(async (date: string, kg: number | null | undefined, hadWeight: boolean) => {
    if (kg != null && !hadWeight && !body.profile.startWeightKg) await body.save({ startWeightKg: kg, startDate: date });
  }, [body]);

  /**
   * Saves measures for a day. A day keeps one body reading: when it already has
   * one, the new values are merged into it instead of adding a duplicate.
   */
  const saveMeasures = useCallback(async (date: string, values: BodyValues): Promise<SaveResult> => {
    const patch: BodyValues = {};
    for (const key of BODY_KEYS) if (values[key] != null) patch[key] = values[key];
    const hadWeight = entries.some((e) => e.weight_kg != null);
    const result = await metrics.saveBody(date, patch);
    if (result.ok) await rememberStart(date, patch.weight_kg, hadWeight);
    return result;
  }, [entries, metrics, rememberStart]);

  const editEntry = useCallback((original: PMOSMetricEntry, date: string, values: BodyValues): Promise<SaveResult> =>
    metrics.saveBody(date, bodyEditPatch(original, values), original.id), [metrics]);

  return {
    entries,
    loading: metrics.loading,
    saving: metrics.saving,
    error: metrics.error,
    /** Latest weight logged, or null before the first one. */
    currentWeight: current,
    weights,
    saveMeasures,
    editEntry,
    removeEntry: metrics.removeBody,
    profile: body.profile,
    profileLoading: body.loading,
    profileAvailable: body.available,
    signedIn: body.signedIn,
    saveProfile: body.save,
  };
}
