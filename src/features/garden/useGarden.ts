import { useEffect, useState } from 'react';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs, readHabitLogs, readWorkoutDatesWithStatus } from '@/lib/sync/readRecords';
import { sanitizeTrackingList } from '@/lib/tracking/types';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import {
  cacheHabitTypes,
  defaults,
  localGarden,
  markGardenPending,
  mergeGrowth,
  mergeReflections,
  type Layout,
} from '@/lib/garden/state';
import { syncGarden } from '@/lib/garden/sync';
import { daysByPlant, growth, parseArchive, indices, type Archive } from '@/lib/garden/growth';
import { addDays, weekStartOf, parseISODate } from '@/lib/planner/week';
import { supabase } from '@/lib/supabase';

async function readMonth(user: string, from: string, to: string) {
  const [daily, habits, workouts, types, care, starts, ends] = await Promise.all([
    readDailyLogs(user, from, to),
    readHabitLogs(user, from, to),
    readWorkoutDatesWithStatus(user, from, to),
    supabase.from('habits').select('id,type').eq('user_id', user),
    supabase
      .from('self_care_entries')
      .select('entry_date')
      .eq('user_id', user)
      .eq('kind', 'product')
      .gte('entry_date', from)
      .lte('entry_date', to),
    ...(['start_date', 'completed_at'] as const).map((field) =>
      supabase
        .from('custom_trackings')
        .select('id,start_date,completed_at')
        .eq('user_id', user)
        .gte(field, from)
        .lte(field, to),
    ),
  ]);
  const remote = [...(starts.data ?? []), ...(ends.data ?? [])];
  const local = sanitizeTrackingList(readUserJson(user, 'custom_trackings')).filter(
    (item) => !remote.some((row) => row.id === item.id),
  );
  return {
    partial: !!(
      daily.error ||
      habits.error ||
      workouts.error ||
      types.error ||
      care.error ||
      starts.error ||
      ends.error
    ),
    diary: daily.data,
    habits: habits.data,
    workouts: workouts.data,
    habitRows: types.error ? null : (types.data ?? []),
    care: (care.data ?? []).map((r) => r.entry_date),
    tracking: [
      ...remote.flatMap((r) => [r.start_date, r.completed_at]),
      ...local.flatMap((r) => [r.startDate, r.completedAt]),
    ].filter((d): d is string => typeof d === 'string'),
  };
}

export function useGarden(user: string, month: string, today: string) {
  const revision = useRecordsRevision();
  const [retry, refresh] = useState(0);
  const [snapshot, setSnapshot] = useState(() => localGarden(user));
  const [status, setStatus] = useState<{ partial: boolean; active: boolean[]; archive: Archive }>();
  const [returned, setReturned] = useState(false);
  const [storageWarning, setWarning] = useState(false);
  const [pending, setPending] = useState(false);
  const week = weekStartOf(parseISODate(today));
  const reflected = snapshot.reflections.some((day) => day >= week && day <= today);
  const current = today.slice(0, 7);

  useEffect(() => {
    const last = readUserJson(user, 'garden-visit');
    setReturned(typeof last === 'string' && last <= addDays(today, -3));
    const timer = setTimeout(() => writeUserJson(user, 'garden-visit', today), 500);
    const update = () => refresh((n) => n + 1);
    window.addEventListener('online', update);
    window.addEventListener('focus', update);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('focus', update);
    };
  }, [user, today]);

  useEffect(() => {
    let cancelled = false;
    const from = current + '-01';
    async function load() {
      const [data, history] = await Promise.all([
        readMonth(user, from, today),
        navigator.onLine
          ? Promise.resolve(supabase.rpc('garden_months', { before_date: from })).catch(() => null)
          : null,
      ]);
      if (cancelled) return;
      const types = data.habitRows
        ? cacheHabitTypes(user, data.habitRows)
        : ((readUserJson(user, 'garden-habit-types') ?? {}) as Record<string, string>);
      const local = localGarden(user);
      const days = daysByPlant({ ...data, types, reflections: local.reflections }, from, today);
      // Only the current month's day numbers are needed to merge offline entries without double counting.
      const cached = readUserJson(user, 'garden-days') as { month: string; days: number[][] } | null;
      if ((data.partial || !navigator.onLine) && cached?.month === current && Array.isArray(cached.days)) {
        days.forEach((set, i) => {
          const saved = cached.days[i];
          if (Array.isArray(saved))
            for (const n of saved)
              if (Number.isInteger(n) && n > 0 && n <= Number(today.slice(-2)))
                set.add(current + '-' + String(n).padStart(2, '0'));
        });
      }
      writeUserJson(user, 'garden-days', {
        month: current,
        days: days.map((set) => [...set].map((day) => Number(day.slice(-2)))),
      });
      const archive = mergeGrowth(local.growth, parseArchive(history?.data));
      const { next } = growth(
        archive,
        current,
        days.map((set) => set.size),
      );
      if (JSON.stringify(next) !== JSON.stringify(local.growth)) {
        writeUserJson(user, 'garden-growth', next);
        markGardenPending(user);
        if (JSON.stringify(localGarden(user).growth) !== JSON.stringify(next)) setWarning(true);
      }
      const active = days.map((set) => set.has(today));
      const partial = !!(data.partial || !history || history.error || !navigator.onLine);
      setStatus({ archive: next, active, partial });
      setPending(true);
      const ok = await syncGarden(user);
      if (cancelled) return;
      const synced = localGarden(user);
      setSnapshot(synced);
      setStatus({ archive: mergeGrowth(next, synced.growth), active, partial });
      setPending(!ok);
    }
    void load().catch(() => {
      if (!cancelled) {
        setPending(true);
        setStatus({ archive: localGarden(user).growth, active: [], partial: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user, current, today, revision, retry]);

  function change(key: string, value: unknown) {
    writeUserJson(user, key, value);
    if (JSON.stringify(readUserJson(user, key)) !== JSON.stringify(value)) {
      setWarning(true);
      return;
    }
    markGardenPending(user);
    setSnapshot(localGarden(user));
    setPending(true);
    void syncGarden(user).then((ok) => {
      setPending(!ok);
      if (ok) setSnapshot(localGarden(user));
    });
  }
  function reflect() {
    if (!reflected) change('garden-reflections', mergeReflections(localGarden(user).reflections, [today]));
  }
  const archive = mergeGrowth(snapshot.growth, status?.archive ?? {});
  const byMonth: Record<string, number> = {};
  for (const d of snapshot.reflections)
    if (d <= today) {
      const m = d.slice(0, 7);
      byMonth[m] = (byMonth[m] ?? 0) + 1;
    }
  for (const [m, n] of Object.entries(byMonth)) {
    archive[m] ??= indices.map(() => 0);
    archive[m][7] = Math.max(n, archive[m][7]);
  }
  const { stages, unlocked } = growth(
    archive,
    month,
    indices.map(() => 0),
  );
  const result = status
    ? {
        stages,
        unlocked,
        partial: status.partial,
        active: indices.map(
          (i) => month === current && (i === 7 ? snapshot.reflections.includes(today) : status.active[i]),
        ),
      }
    : undefined;
  return {
    result,
    returned,
    reflect,
    reflected,
    storageWarning,
    pending,
    layout: snapshot.layout ?? defaults,
    saveLayout: (v: Layout) => change('garden-layout', v),
    reload: () => refresh((n) => n + 1),
  };
}
