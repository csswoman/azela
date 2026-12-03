import type { DailyLog } from '@/types';

export interface DailyHealthMeasurement {
  date: string;
  sleep_duration_seconds?: number | null;
  weight_kg?: number | null;
}

/** The diary's explicit duration takes priority over imported or older manual health records. */
export function resolveSleepSeconds(diaryHours: number | null | undefined, healthSeconds: number | null | undefined) {
  if (diaryHours != null) return Math.round(Number(diaryHours) * 3600);
  return healthSeconds != null && healthSeconds > 0 ? healthSeconds : null;
}

export function emptyDailyLog(userId: string, date: string): DailyLog {
  return { id: 'local-' + date, user_id: userId, date, mood: null, energy_level: null, sleep_hours: null,
    sleep_quality: null, symptoms: [], notes: null, created_at: '' };
}

export function withHealthSleep(userId: string, logs: DailyLog[], health: DailyHealthMeasurement[]): DailyLog[] {
  const byDate = new Map(logs.map((log) => [log.date, log]));
  for (const item of health) {
    const log = byDate.get(item.date);
    const seconds = resolveSleepSeconds(log?.sleep_hours, item.sleep_duration_seconds);
    if (seconds != null) byDate.set(item.date, { ...(log ?? { ...emptyDailyLog(userId, item.date), health_sleep_only: true }), sleep_hours: seconds / 3600 });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Keep measurements in their original tables. Manual weight wins for the same date. */
export function weightSeries(manual: DailyHealthMeasurement[], imported: DailyHealthMeasurement[]) {
  const weights = new Map<string, { date: string; value: number; source: 'manual' | 'health' }>();
  for (const [source, readings] of [['health', imported], ['manual', manual]] as const) {
    for (const row of readings) {
      const value = Number(row.weight_kg);
      if (Number.isFinite(value) && value > 0) weights.set(row.date, { date: row.date, value, source });
    }
  }
  return [...weights.values()].sort((a, b) => a.date.localeCompare(b.date));
}
