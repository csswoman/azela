import { db, type OfflineDailyLog } from '@/lib/offlineDb';
import { emptyDailyLog, withHealthSleep } from '@/lib/health/dailyMeasurements';
import { supabase } from '@/lib/supabase';
import type { DailyLog, HabitLog, PMOSSymptomEntry } from '@/types';

export const DAILY_LOG_COLUMNS = {
  mood: 'mood', energyLevel: 'energy_level', sleepHours: 'sleep_hours', sleepQuality: 'sleep_quality',
  symptoms: 'symptoms', notes: 'notes', cravings: 'cravings', cravingIntensity: 'craving_intensity',
  motivation: 'motivation', stress: 'stress',
} as const satisfies Partial<Record<keyof OfflineDailyLog, string>>;

export function dailyLogPatch(log: OfflineDailyLog) {
  const fields = log.dirtyFields ?? Object.keys(DAILY_LOG_COLUMNS);
  return Object.fromEntries(Object.entries(DAILY_LOG_COLUMNS).flatMap(([local, remote]) => {
    const value = log[local as keyof typeof DAILY_LOG_COLUMNS];
    return fields.includes(local) && value !== undefined ? [[remote, value]] : [];
  }));
}

export async function readDailyLogs(userId: string, from: string, to: string, includeHealthSleep = true) {
  const [remote, health] = await Promise.all([
    supabase.from('daily_logs').select('*').eq('user_id', userId).gte('date', from).lte('date', to),
    includeHealthSleep
      ? supabase.from('health_data').select('date,sleep_duration_seconds').eq('user_id', userId).gte('date', from).lte('date', to)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const local = await db.dailyLogs.where('[userId+date]').between([userId, from], [userId, to], true, true).toArray();
  const byDate = new Map(((remote.data ?? []) as DailyLog[]).map((log) => [log.date, log]));
  for (const row of local) {
    if (row.synced && !row.dirtyFields?.length && !remote.error) continue;
    const current = byDate.get(row.date);
    const patch = dailyLogPatch(current || !remote.error ? row : { ...row, dirtyFields: undefined });
    const merged = { ...(current ?? emptyDailyLog(userId, row.date)), ...patch };
    if ('cravings' in patch && !('symptoms' in patch)) {
      merged.symptoms = merged.symptoms.filter((symptom) => symptom !== 'Sugar Cravings');
      if (row.cravings?.includes('sweet')) merged.symptoms.push('Sugar Cravings');
    }
    byDate.set(row.date, merged);
  }
  const manualData = [...byDate.values()];
  return { data: withHealthSleep(userId, manualData, health.data ?? []), manualData, error: remote.error ?? health.error };
}

export async function readPMOSSymptoms(userId: string, from: string, to: string) {
  const remote = await supabase.from('pcos_symptoms').select('*').eq('user_id', userId).gte('date', from).lte('date', to);
  const local = await db.pcosEntries.filter((row) => row.userId === userId && row.date >= from && row.date <= to && (!row.synced || !!remote.error)).toArray();
  const byDate = new Map(((remote.data ?? []) as PMOSSymptomEntry[]).map((row) => [row.date, row]));
  for (const row of local) byDate.set(row.date, {
    id: byDate.get(row.date)?.id ?? 'local-' + row.id, user_id: userId, date: row.date,
    acne: row.acne, fatigue: row.fatigue, hirsutism: row.hirsutism, hair_loss: row.hairLoss,
    mood_swings: row.moodSwings, bloating: row.bloating,
    symptom_scores: row.symptomScores ?? byDate.get(row.date)?.symptom_scores,
    skin_areas: row.skinAreas ?? byDate.get(row.date)?.skin_areas,
    skin_notes: row.skinNotes ?? byDate.get(row.date)?.skin_notes,
  });
  return { data: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), error: remote.error };
}

export async function readHabitLogs(userId: string, from: string, to: string) {
  const remote = await supabase.from('habit_logs').select('*').eq('user_id', userId).gte('date', from).lte('date', to);
  const local = await db.habitLogs.filter((row) => row.userId === userId && row.date >= from && row.date <= to && (!row.synced || !!remote.error)).toArray();
  const byDayAndHabit = new Map(((remote.data ?? []) as HabitLog[]).map((row) => [row.date + ':' + row.habit_id, row]));
  for (const row of local) byDayAndHabit.set(row.date + ':' + row.habitId, {
    id: 'local-' + row.id, user_id: userId, habit_id: row.habitId, date: row.date, value: row.value, completed: row.completed,
    ...(row.status !== undefined ? { status: row.status } : {}),
    ...(row.stepDetails !== undefined ? { step_details: row.stepDetails } : {}),
    ...(row.note !== undefined ? { note: row.note } : {}),
    ...(row.source !== undefined ? { source: row.source } : {}),
  });
  return { data: [...byDayAndHabit.values()].sort((a, b) => a.date.localeCompare(b.date)), error: remote.error };
}

export async function readWorkoutDates(userId: string, from: string, to: string) {
  return (await readWorkoutDatesWithStatus(userId, from, to)).data;
}

export async function readWorkoutDatesWithStatus(userId: string, from: string, to: string) {
  const remote = await supabase.from('workout_logs').select('date').eq('user_id', userId).gte('date', from).lte('date', to);
  const local = await db.workoutLogs.filter((row) => row.userId === userId && row.date >= from && row.date <= to && (!row.synced || !!remote.error)).toArray();
  const data = [...new Set([...(remote.data ?? []).map((row) => String(row.date).slice(0, 10)), ...local.map((row) => row.date)])].sort();
  return { data, error: remote.error };
}
