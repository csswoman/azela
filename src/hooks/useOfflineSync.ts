'use client';

import { useEffect, useCallback, useRef } from 'react';
import { useRecordEventBridge } from '@/hooks/useRecordsRevision';
import { gardenMeta } from '@/lib/garden/state';
import { syncGarden } from '@/lib/garden/sync';
import { db } from '@/lib/offlineDb';
import { getPendingSyncCount } from '@/lib/offlineHelpers';
import { isMissingRpc } from '@/lib/health/records';
import { supabase } from '@/lib/supabase';
import { dailyLogPatch } from '@/lib/sync/readRecords';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { matchPlannedWorkoutForLog } from '@/lib/exercise/trainingStats';

const stressRpcRetryAt = new Map<string, number>();

async function syncDailyLogs(uid: string) {
  const pending = await db.dailyLogs
    .filter((r) => (!r.synced || r.dirtyFields?.includes('stress')) && r.userId === uid)
    .toArray();
  for (const log of pending) {
    if (Date.now() < (stressRpcRetryAt.get(uid) ?? 0) && log.dirtyFields?.length &&
      log.dirtyFields.every((field) => field === 'stress')) {
      continue;
    }
    const patch = dailyLogPatch(log);
    let { error } = await supabase.rpc('sync_owned_daily_log', {
      p_user_id: uid, p_date: log.date, p_patch: patch,
    });
    let stressStillPending = false;
    let usedLegacyRpc = false;
    if (error && isMissingRpc(error)) {
      usedLegacyRpc = true;
      const legacyPatch = { ...patch };
      stressStillPending = Object.prototype.hasOwnProperty.call(legacyPatch, 'stress');
      delete legacyPatch.stress;
      if (stressStillPending) stressRpcRetryAt.set(uid, Date.now() + 5 * 60_000);
      if (stressStillPending && Object.keys(legacyPatch).length === 0) {
        continue;
      }
      const fallback = await supabase.rpc('patch_daily_log', {
        p_date: log.date, p_patch: legacyPatch,
      });
      error = fallback.error;
      if (error) continue;
    } else if (!error && Object.prototype.hasOwnProperty.call(patch, 'stress')) {
      stressRpcRetryAt.delete(uid);
    }
    if (!error && log.id != null) {
      await db.transaction('rw', db.dailyLogs, async () => {
        const current = await db.dailyLogs.get(log.id!);
        if (current && (log.revision ? current.revision === log.revision : current.updatedAt === log.updatedAt)) {
          await db.dailyLogs.update(log.id!, {
            synced: !(usedLegacyRpc && stressStillPending),
            dirtyFields: usedLegacyRpc && stressStillPending ? ['stress'] : [],
          });
        }
      });
    }
  }
}

async function syncHabitLogs(uid: string) {
  const pending = await db.habitLogs.filter((r) => !r.synced && r.userId === uid).toArray();
  for (const log of pending) {
    const base = {
      user_id: log.userId,
      habit_id: log.habitId,
      date: log.date,
      value: log.value,
      completed: log.completed,
    };
    const extended = {
      ...base,
      ...(log.status !== undefined ? { status: log.status } : {}),
      ...(log.stepDetails !== undefined ? { step_details: log.stepDetails } : {}),
      ...(log.note !== undefined ? { note: log.note } : {}),
      ...(log.source !== undefined ? { source: log.source } : {}),
    };
    const hasExtended = Object.keys(extended).length > Object.keys(base).length;
    let { error } = await supabase.from('habit_logs').upsert(extended, { onConflict: 'user_id,habit_id,date' });
    if (error && hasExtended && /column|schema cache|does not exist/i.test(error.message ?? '')) {
      const retry = await supabase.from('habit_logs').upsert(base, { onConflict: 'user_id,habit_id,date' });
      error = retry.error;
    }
    if (!error && log.id != null) {
      await db.transaction('rw', db.habitLogs, async () => {
        const current = await db.habitLogs.get(log.id!);
        if (current && (log.revision ? current.revision === log.revision : !current.revision && current.updatedAt === log.updatedAt)) {
          await db.habitLogs.update(log.id!, { synced: true });
        }
      });
    }
  }
}

let symptomSync: Promise<void> = Promise.resolve();
async function syncPMOSEntries(uid: string) {
  const run = symptomSync.then(() => flushPMOSEntries(uid));
  symptomSync = run.catch(() => { /* retain the queue for the next retry */ });
  await run;
}
async function flushPMOSEntries(uid: string) {
  const pending = await db.pcosEntries.filter((r) => !r.synced && r.userId === uid).toArray();
  for (const entry of pending) {
    const { error } = await supabase.from('pcos_symptoms').upsert(
      {
        user_id: entry.userId,
        date: entry.date,
        acne: entry.acne,
        fatigue: entry.fatigue,
        hirsutism: entry.hirsutism,
        hair_loss: entry.hairLoss,
        mood_swings: entry.moodSwings,
        bloating: entry.bloating,
        ...(entry.symptomScores != null ? { symptom_scores: entry.symptomScores, skin_areas: entry.skinAreas ?? [], skin_notes: entry.skinNotes ?? '' } : {}),
      },
      { onConflict: 'user_id,date' },
    );
    if (!error && entry.id != null) {
      await db.transaction('rw', db.pcosEntries, async () => {
        const current = await db.pcosEntries.get(entry.id!);
        if (current && (entry.revision ? current.revision === entry.revision : current.updatedAt === entry.updatedAt)) await db.pcosEntries.update(entry.id!, { synced: true });
      });
    }
  }
}

async function syncWorkoutLogs(uid: string) {
  const pending = await db.workoutLogs.filter((r) => !r.synced && r.userId === uid).toArray();
  for (const log of pending) {
    const base = {
      id: log.remoteId,
      user_id: log.userId,
      date: log.date,
      exercise: log.exercise,
      sets: log.sets,
      weight_kg: log.weightKg,
      duration_minutes: log.durationMinutes,
      feeling: log.feeling,
      notes: log.notes,
      phase: log.phase,
    };
    const journal = {
      source: log.source ?? null,
      ref_id: log.refId ?? null,
      ref_name: log.refName ?? null,
      session_id: log.sessionId ?? null,
      set_details: log.setDetails ?? null,
    };
    let { error } = await supabase.from('workout_logs').upsert({ ...base, ...journal }, { onConflict: 'id' });
    // Database without the journal migration yet: save the core row so the log is never lost.
    if (error && (error.code === 'PGRST204' || error.code === '42703')) {
      if (log.coreSynced) continue;
      ({ error } = await supabase.from('workout_logs').upsert(base, { onConflict: 'id' }));
      if (!error && Object.values(journal).some((value) => value != null)) {
        if (log.id != null) await db.workoutLogs.update(log.id, { coreSynced: true });
        continue;
      }
    }
    if (!error && log.id != null && (log.source === 'video' || log.source === 'session' || log.source === 'program' || log.source === 'routine')) {
      const { data: plannedRows, error: fetchErr } = await supabase
        .from('workout_plan_entries')
        .select('id, plan_date, kind, video_id, title, done')
        .eq('user_id', uid)
        .eq('plan_date', log.date)
        .eq('done', false);
      if (fetchErr) continue;
      const matched = matchPlannedWorkoutForLog(
        { date: log.date, source: log.source, refId: log.refId ?? null, refName: log.refName ?? null, exercise: log.exercise },
        (plannedRows ?? []).map((r: any) => ({
          id: r.id,
          date: r.plan_date,
          kind: r.kind,
          videoId: r.video_id ?? null,
          title: r.title ?? '',
        })),
      );
      if (matched) {
        const planResult = await supabase
          .from('workout_plan_entries')
          .update({ done: true })
          .eq('user_id', uid)
          .eq('id', matched.id)
          .eq('done', false);
        if (planResult.error) continue;
      }
    }
    if (!error && log.id != null) {
      await db.transaction('rw', db.workoutLogs, async () => {
        const current = await db.workoutLogs.get(log.id!);
        if (current && current.updatedAt === log.updatedAt) {
          await db.workoutLogs.update(log.id!, { synced: true });
        }
      });
    }
  }
}
async function syncCycleSigns(uid: string) {
  const pending = await db.cycleSigns.filter((r) => !r.synced && r.userId === uid).toArray();
  for (const sign of pending) {
    const base = {
      user_id: sign.userId,
      date: sign.date,
      spotting: sign.spotting,
      bbt_celsius: sign.bbtCelsius,
      bbt_disturbed: sign.bbtDisturbed,
      cervical_mucus: sign.cervicalMucus,
      sex_count: sign.sexCount,
      sex_protection: sign.sexCount > 0 ? sign.sexProtection : null,
      notes: sign.notes,
      flow: sign.flow,
      clots: sign.clots,
      pain: sign.pain,
      updated_at: sign.updatedAt,
    };
    let res = sign.deleted
      ? await supabase.from('cycle_signs').delete().eq('user_id', sign.userId).eq('date', sign.date)
      : await supabase.from('cycle_signs').upsert({ ...base, lh_test: sign.lhTest, pregnancy_test: sign.pregnancyTest ?? null }, { onConflict: 'user_id,date' });
    // lh_test and the flow columns come from later migrations; save the rest if they are not applied yet.
    if (res.error && /lh_test|pregnancy_test|flow|clots|pain/.test(res.error.message ?? '') && !sign.deleted) {
      const { flow: _f, clots: _c, pain: _p, ...older } = base;
      res = await supabase.from('cycle_signs').upsert(older, { onConflict: 'user_id,date' });
    }
    if (!res.error && sign.id != null) {
      await db.transaction('rw', db.cycleSigns, async () => {
        const current = await db.cycleSigns.get(sign.id!);
        if (current && current.updatedAt === sign.updatedAt && current.revision === sign.revision) {
          await db.cycleSigns.update(sign.id!, { synced: true });
        }
      });
    }
  }
}
let dailySync: Promise<void> = Promise.resolve();

export async function syncDailyLogQueue() {
  const run = dailySync.then(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return;
    const uid = session.user.id;
    if (navigator.locks) {
      await navigator.locks.request(`cyclesync:daily-logs:${uid}`, () => syncDailyLogs(uid));
    } else {
      await syncDailyLogs(uid);
    }
  });
  dailySync = run.catch(() => {
    // Keep local rows pending and allow the next attempt to run.
  });
  await dailySync;
}

let recordSync: Promise<unknown> = Promise.resolve();

/** Serialize uploads and deletions so a pending upload cannot recreate a deleted workout. */
export function withRecordSync<T>(uid: string, action: () => Promise<T>): Promise<T> {
  const run = recordSync.then(() => navigator.locks
    ? navigator.locks.request('cyclesync:records:' + uid, action)
    : action());
  recordSync = run.catch(() => {});
  return run;
}

async function syncShoppingChecks(uid: string) {
  const pending = await db.shoppingChecks.filter((r) => !r.synced && r.userId === uid).toArray();
  for (const row of pending) {
    const res = row.checked
      ? await supabase.from('grocery_checks').upsert({
          user_id: uid,
          week_start: row.weekStart,
          item_key: row.itemKey,
        })
      : await supabase.from('grocery_checks').delete()
          .eq('user_id', uid)
          .eq('week_start', row.weekStart)
          .eq('item_key', row.itemKey);
    if (!res.error && row.id != null) {
      await db.transaction('rw', db.shoppingChecks, async () => {
        const current = await db.shoppingChecks.get(row.id!);
        if (current && current.revision === row.revision) {
          await db.shoppingChecks.update(row.id!, { synced: true });
        }
      });
    }
  }
}

async function syncShoppingItems(uid: string) {
  const pending = await db.shoppingItems.filter((r) => !r.synced && r.userId === uid).toArray();
  for (const row of pending) {
    const res = row.deleted
      ? await supabase.from('shopping_list_items').delete().eq('user_id', uid).eq('id', row.remoteId)
      : await supabase.from('shopping_list_items').upsert({
          id: row.remoteId,
          user_id: uid,
          week_start: row.weekStart,
          item_key: row.itemKey,
          label: row.label,
          source: row.source,
          quantity: row.quantity,
          unit: row.unit,
          department: row.department,
          checked: row.checked,
          is_private: row.isPrivate,
          extra_purchase: row.extraPurchase,
          recipe_ref: row.recipeRef ?? null,
          updated_at: row.updatedAt,
        });
    if (!res.error && row.id != null) {
      await db.transaction('rw', db.shoppingItems, async () => {
        const current = await db.shoppingItems.get(row.id!);
        if (current && current.revision === row.revision) {
          await db.shoppingItems.update(row.id!, { synced: true });
        }
      });
    }
  }
}

export async function syncInventoryOps(uid: string) {
  const pending = await db.inventoryOps.filter((r) => r.userId === uid && r.status !== 'synced').toArray();
  pending.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || Number(a.kind === 'undo') - Number(b.kind === 'undo'));
  for (const op of pending) {
    let entries = op.entries;
    let revertedId = op.revertedMovementId ?? null;
    if (op.kind === 'undo' && op.operationId.startsWith('undo-')) {
      const original = await db.inventoryOps.where('operationId').equals(op.operationId.slice(5)).first();
      if (original && original.userId === uid) {
        if (original.status !== 'synced' || !Array.isArray(original.receipt?.applied)) continue;
        entries = (original.receipt.applied as typeof entries).map((entry) => ({ ...entry, deltaQty: -entry.deltaQty }));
        revertedId = typeof original.receipt.movementId === 'string' ? original.receipt.movementId : null;
      }
    }
    const { data, error } = await supabase.rpc('apply_inventory_operation', {
      p_operation_id: op.operationId,
      p_kind: op.kind,
      p_week_start: op.weekStart,
      p_title: op.title,
      p_entries: entries,
      p_reverted_id: revertedId,
    });
    if (!error && op.id != null) {
      await db.inventoryOps.update(op.id, {
        status: 'synced',
        error: null,
        receipt: (data as Record<string, unknown> | null) ?? op.receipt ?? null,
        updatedAt: new Date().toISOString(),
      });
    } else if (error && op.id != null) {
      await db.inventoryOps.update(op.id, {
        status: 'error',
        error: error.message ?? 'Sync failed',
        updatedAt: new Date().toISOString(),
      });
    }
  }
}

export async function syncAll() {
  try {
    // Only the signed-in user's rows: RLS rejects other users' rows and they would retry forever.
    const { data: { session } } = await supabase.auth.getSession();
    const uid = session?.user.id;
    if (!uid) return;
    await withRecordSync(uid, async () => {
      const { data: { session: active } } = await supabase.auth.getSession();
      if (active?.user.id !== uid) return;
      if (gardenMeta(uid).dirty) await syncGarden(uid);
      await Promise.allSettled([
        syncDailyLogQueue(),
        syncHabitLogs(uid),
        syncPMOSEntries(uid),
        syncWorkoutLogs(uid),
        syncCycleSigns(uid),
        syncShoppingChecks(uid),
        syncShoppingItems(uid),
        syncInventoryOps(uid),
      ]);
    });
  } catch {
    // Will retry on next online event
  }
}

export function useOfflineSync() {
  useRecordEventBridge();
  const syncingRef = useRef(false);

  const handleSync = useCallback(async (refresh: boolean) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      if (!refresh) {
        const { data: { session } } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
        const uid = session?.user?.id;
        if (!uid || (!gardenMeta(uid).dirty && !(await getPendingSyncCount(uid).catch(() => 0)))) return;
      }
      await syncAll();
      window.dispatchEvent(new Event(RECORDS_REFRESH_EVENT));
    } finally {
      syncingRef.current = false;
    }
  }, []);

  useEffect(() => {
    const reconnect = () => { void handleSync(true); };
    window.addEventListener('online', reconnect);
    const retry = window.setInterval(() => {
      if (navigator.onLine && document.visibilityState === 'visible') void handleSync(false);
    }, 30_000);

    if (navigator.onLine) {
      void handleSync(false);
    }

    return () => {
      window.clearInterval(retry);
      window.removeEventListener('online', reconnect);
    };
  }, [handleSync]);
}
