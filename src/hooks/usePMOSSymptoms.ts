'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { savePMOSEntryOffline, getUnsyncedPMOSEntries } from '@/lib/offlineHelpers';
import { syncAll } from '@/hooks/useOfflineSync';
import type { PMOSSymptomEntry } from '@/types';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { scoresFromEntry, validScores, SYMPTOM_KEYS, SKIN_AREAS, type SymptomScores } from '@/lib/pmos/symptomCatalog';

export function usePMOSSymptoms(days = 400) {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const live = useRef(userId); live.current = userId;
  const request = useRef(0);
  const [entries, setEntries] = useState<PMOSSymptomEntry[]>([]);
  const [todayEntry, setTodayEntry] = useState<PMOSSymptomEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  const loadEntries = useCallback(async () => {
    const token = ++request.current;
    setEntries([]); setTodayEntry(null);
    if (!authReady || !userId) { setLoading(false); return; }
    setLoading(true); setError(false);
    const today = toISODate(new Date());
    const from = new Date(); from.setDate(from.getDate() - days);
    const fromDate = toISODate(from);
    try {
      const { data, error: remoteError } = await supabase.from('pcos_symptoms').select('*')
        .eq('user_id', userId).gte('date', fromDate).lte('date', today).order('date');
      const pending = await getUnsyncedPMOSEntries(userId, fromDate);
      let all = remoteError ? [] : ((data as PMOSSymptomEntry[]) ?? []);
      all = all.filter((e) => !pending.some((p) => p.date === e.date));
      for (const p of pending.filter((p) => p.date <= today)) all.push({
        id: `local-${p.id}`, user_id: p.userId, date: p.date, acne: p.acne, fatigue: p.fatigue,
        hirsutism: p.hirsutism, hair_loss: p.hairLoss, mood_swings: p.moodSwings, bloating: p.bloating,
        symptom_scores: p.symptomScores, skin_areas: p.skinAreas, skin_notes: p.skinNotes,
      });
      if (live.current !== userId || token !== request.current) return;
      all.sort((a, b) => a.date.localeCompare(b.date));
      setEntries(all); setTodayEntry(all.find((e) => e.date === today) ?? null);
      setError(!!remoteError);
    } catch { if (live.current === userId && token === request.current) setError(true); }
    finally { if (live.current === userId && token === request.current) setLoading(false); }
  }, [userId, authReady, days]);

  useEffect(() => {
    void loadEntries();
    const refresh = () => { void loadEntries(); };
    window.addEventListener(TODAY_CHANGED_EVENT, refresh);
    return () => { ++request.current; window.removeEventListener(TODAY_CHANGED_EVENT, refresh); };
  }, [loadEntries]);

  const entryFor = useCallback(
    (date: string) => entries.find((e) => e.date === date) ?? null,
    [entries],
  );

  const saveForDate = async (
    targetDate: string,
    values: SymptomScores,
    skin?: { areas: string[]; notes: string },
  ): Promise<boolean> => {
    if (!userId || live.current !== userId) return false;
    setSaving(true); setError(false);
    try {
      const existing = entries.find((e) => e.date === targetDate) ?? null;
      const scores = validScores(values);
      const legacy = (key: keyof SymptomScores) => scores[key] ?? scoresFromEntry(existing ?? {})[key] ?? 0;
      await savePMOSEntryOffline({
        userId, date: targetDate,
        acne: legacy('acne'), fatigue: legacy('fatigue'), hirsutism: legacy('hirsutism'),
        hairLoss: legacy('hair_loss'), moodSwings: legacy('mood_swings'), bloating: legacy('bloating'),
        symptomScores: scores,
        skinAreas: (skin?.areas ?? existing?.skin_areas ?? []).filter((area) => area in SKIN_AREAS),
        skinNotes: (skin?.notes ?? existing?.skin_notes ?? '').slice(0, 2000),
      });
      // A missing migration must leave the complete new payload queued, never retry without its scores.
      if (navigator.onLine) { try { await syncAll(); } catch { /* local save remains durable */ } }
      if (live.current !== userId) return false;
      window.dispatchEvent(new Event(TODAY_CHANGED_EVENT));
      return true;
    } catch { if (live.current === userId) setError(true); return false; }
    finally { if (live.current === userId) setSaving(false); }
  };

  const saveToday = (values: SymptomScores, skin?: { areas: string[]; notes: string }) =>
    saveForDate(toISODate(new Date()), values, skin);

  const alerts = SYMPTOM_KEYS.filter((key) => {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 6);
    const values = entries.filter((e) => e.date >= toISODate(cutoff))
      .flatMap((e) => { const score = scoresFromEntry(e)[key]; return score == null ? [] : [score]; });
    return values.length >= 7 && values.reduce((a, b) => a + b, 0) / values.length >= 2;
  });
  return { entries, todayEntry, entryFor, loading, saving, saveToday, saveForDate, alerts, SYMPTOM_KEYS, error, reload: loadEntries };
}
