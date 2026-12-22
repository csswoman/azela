'use client';

import { useEffect, useState } from 'react';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import type { DerivedActivitySources } from '@/lib/habits/habits';

export function useHabitActivitySources(userId: string | null, today: string): DerivedActivitySources {
  const { logs } = useWorkoutLogs();
  const revision = useRecordsRevision();
  const [sleep, setSleep] = useState<Record<string, number | null>>({});
  useEffect(() => {
    let active = true;
    setSleep({});
    if (userId) void readDailyLogs(userId, today, today).then((result) => {
      if (active) setSleep(Object.fromEntries(result.data.map((row) => [row.date, row.sleep_hours == null ? null : Number(row.sleep_hours)])));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [userId, today, revision]);
  return { workouts: logs, sleepHoursByDate: sleep };
}
