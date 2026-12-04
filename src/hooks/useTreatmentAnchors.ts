'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { validDate, TREATMENTS_CHANGED_EVENT, type TreatmentAnchor } from '@/lib/pmos/treatmentComparison';

export function useTreatmentAnchors(userId: string | null) {
  const [anchors, setAnchors] = useState<TreatmentAnchor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true); setError(false);
    try {
      const [meds, changes, care] = await Promise.all([
        supabase.from('medications').select('id,name,start_date,active').eq('user_id', userId),
        supabase.from('medication_dose_changes').select('id,medication_id,date,dose').eq('user_id', userId),
        supabase.from('self_care_entries').select('id,title,kind,entry_date,end_date').eq('user_id', userId),
      ]);
      const missingChangesTable = changes.status === 404 || changes.error?.code === 'PGRST205' || changes.error?.code === '42P01';
      setError(!!(meds.error || (changes.error && !missingChangesTable) || care.error));
      const names = new Map((meds.data ?? []).map((m) => [m.id, m.name]));
      const next: TreatmentAnchor[] = [
        ...(meds.data ?? []).filter((m) => m.start_date && validDate(m.start_date)).map((m) => ({ id: `med:${m.id}`, sourceId: `med:${m.id}`, kind: 'medication' as const, label: m.name, date: m.start_date })),
        ...(changes.data ?? []).filter((c) => validDate(c.date) && names.has(c.medication_id)).map((c) => ({ id: `dose:${c.id}`, sourceId: `med:${c.medication_id}`, kind: 'dose' as const, label: `${names.get(c.medication_id)} · ${c.dose}`, date: c.date })),
        ...(care.data ?? []).filter((c) => c.entry_date && validDate(c.entry_date)).map((c) => ({ id: `care:${c.id}`, sourceId: `care:${c.id}`, kind: 'care' as const, label: c.title, date: c.entry_date, endDate: c.end_date })),
      ];
      next.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
      setAnchors(next);
    } catch { setError(true); setAnchors([]); }
    finally { setLoading(false); }
  }, [userId]);
  useEffect(() => { void load(); const listener = () => { void load(); }; window.addEventListener(TREATMENTS_CHANGED_EVENT, listener); return () => window.removeEventListener(TREATMENTS_CHANGED_EVENT, listener); }, [load]);
  return { anchors, loading, error };
}
