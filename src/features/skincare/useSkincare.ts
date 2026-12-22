'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { TREATMENTS_CHANGED_EVENT } from '@/lib/pmos/treatmentComparison';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { parseProduct, type RoutineTime, type SkinProduct, type SkinZone, ZONE_KEYS } from '@/lib/skincare/skincare';

const BASE_COLUMNS = 'id,title,details,category,concentration,routine_times,zones,entry_date,end_date,paused_at,morning_position,evening_position';
const EXTENDED_COLUMNS = `${BASE_COLUMNS},brand,opened_at,expires_at,frequency,remaining_amount,rating,custom_icon`;

const EXTENDED_KEYS = ['brand', 'opened_at', 'expires_at', 'frequency', 'remaining_amount', 'rating', 'custom_icon'] as const;

function isMissingColumnError(error: unknown): boolean {
  const err = error as { code?: string; message?: string } | null;
  const code = String(err?.code ?? '');
  const msg = String(err?.message ?? '');
  return code === '42703' || code === 'PGRST204' || /column|schema cache|does not exist/i.test(msg);
}

function stripExtendedFields<T extends Record<string, unknown>>(row: T): Record<string, unknown> {
  const copy = { ...row };
  for (const k of EXTENDED_KEYS) delete copy[k];
  return copy;
}

/** Free-text morning/evening routines saved with the earlier self-care form. */
export interface RoutineNote { id: string; kind: RoutineTime; title: string; details: string }

export type ProductInput = Pick<
  SkinProduct,
  | 'title'
  | 'details'
  | 'category'
  | 'concentration'
  | 'routine_times'
  | 'zones'
  | 'entry_date'
  | 'end_date'
  | 'brand'
  | 'opened_at'
  | 'expires_at'
  | 'frequency'
  | 'remaining_amount'
  | 'rating'
  | 'custom_icon'
>;

/** Products (`self_care_entries` of kind 'product') and the zones a user cares for. */
export function useSkincare(userId: string | null) {
  const [products, setProducts] = useState<SkinProduct[]>([]);
  const [zones, setZones] = useState<SkinZone[]>([]);
  const [notes, setNotes] = useState<RoutineNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const seq = useRef(0);
  const seedingRef = useRef(false);

  const load = useCallback(async () => {
    const token = ++seq.current;
    if (!userId) { setLoading(false); return; }
    setError(false);
    let p = await supabase.from('self_care_entries').select(EXTENDED_COLUMNS).eq('user_id', userId).eq('kind', 'product').order('created_at');
    if (p.error && isMissingColumnError(p.error)) {
      p = await supabase.from('self_care_entries').select(BASE_COLUMNS).eq('user_id', userId).eq('kind', 'product').order('created_at') as typeof p;
    }
    const [n, z] = await Promise.all([
      supabase.from('self_care_entries').select('id,kind,title,details').eq('user_id', userId).in('kind', ['morning', 'evening']).order('created_at'),
      supabase.from('skin_care_zones').select('zones').eq('user_id', userId).maybeSingle(),
    ]);
    if (token !== seq.current) return;
    if (p.error) setError(true);
    else setProducts((p.data ?? []).map((row) => parseProduct(row as Record<string, unknown>)));
    if (!n.error) setNotes((n.data ?? []) as RoutineNote[]);
    if (!z.error) setZones(((z.data?.zones as string[] | undefined) ?? []).filter((v): v is SkinZone => ZONE_KEYS.includes(v as SkinZone)));
    setLoading(false);
  }, [userId]);

  useEffect(() => { void load(); return () => { seq.current++; }; }, [load]);

  const seedDefaultBasics = useCallback(async (lang: 'es' | 'en' = 'es') => {
    if (!userId || seedingRef.current) return false;
    seedingRef.current = true;
    const today = toISODate(new Date());
    const es = lang === 'es';
    const basics = [
      {
        user_id: userId,
        kind: 'product' as const,
        title: es ? 'Limpiador facial' : 'Facial cleanser',
        details: '',
        category: 'cleanser' as const,
        concentration: '',
        routine_times: ['morning', 'evening'] as RoutineTime[],
        zones: ['face'] as SkinZone[],
        entry_date: today,
        end_date: null,
        morning_position: 0,
        evening_position: 0,
      },
      {
        user_id: userId,
        kind: 'product' as const,
        title: es ? 'Hidratante' : 'Moisturizer',
        details: '',
        category: 'hydration' as const,
        concentration: '',
        routine_times: ['morning', 'evening'] as RoutineTime[],
        zones: ['face'] as SkinZone[],
        entry_date: today,
        end_date: null,
        morning_position: 1,
        evening_position: 1,
      },
      {
        user_id: userId,
        kind: 'product' as const,
        title: es ? 'Protector solar' : 'Sunscreen',
        details: '',
        category: 'sunscreen' as const,
        concentration: '',
        routine_times: ['morning'] as RoutineTime[],
        zones: ['face'] as SkinZone[],
        entry_date: today,
        end_date: null,
        morning_position: 2,
        evening_position: null,
      },
    ];
    try {
      const { error: e } = await supabase.from('self_care_entries').insert(basics);
      if (e) { setError(true); return false; }
      try { window.localStorage.setItem(`azela_skin_basics_seeded_${userId}`, '1'); } catch { /* ignore */ }
      await load();
      window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
      return true;
    } finally {
      seedingRef.current = false;
    }
  }, [userId, load]);

  useEffect(() => {
    if (!userId || loading || error || products.length > 0 || seedingRef.current) return;
    try {
      if (window.localStorage.getItem(`azela_skin_basics_seeded_${userId}`)) return;
    } catch { /* ignore */ }
    const docLang = typeof document !== 'undefined' && document.documentElement.lang?.startsWith('en') ? 'en' : 'es';
    void seedDefaultBasics(docLang);
  }, [userId, loading, error, products.length, seedDefaultBasics]);

  /** Runs a write, reloads, and tells the before/after comparison that anchors changed. */
  const write = useCallback(async (run: () => PromiseLike<{ error: unknown }>) => {
    setError(false);
    const { error: e } = await run();
    if (e) { setError(true); return false; }
    await load();
    window.dispatchEvent(new Event(TREATMENTS_CHANGED_EVENT));
    return true;
  }, [load]);

  const saveProduct = useCallback((input: ProductInput, id?: string) => {
    if (!userId) return Promise.resolve(false);
    const row = { ...input, user_id: userId, kind: 'product' as const };
    return write(async () => {
      const res = id
        ? await supabase.from('self_care_entries').update(row).eq('id', id).eq('user_id', userId)
        : await supabase.from('self_care_entries').insert(row);
      if (res.error && isMissingColumnError(res.error)) {
        const base = stripExtendedFields(row);
        return id
          ? supabase.from('self_care_entries').update(base).eq('id', id).eq('user_id', userId)
          : supabase.from('self_care_entries').insert(base);
      }
      return res;
    });
  }, [userId, write]);

  const patchProduct = useCallback((id: string, patch: Partial<SkinProduct>) => {
    if (!userId) return Promise.resolve(false);
    // Optimistic so arrows and pause feel instant.
    setProducts((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    return write(async () => {
      const res = await supabase.from('self_care_entries').update(patch).eq('id', id).eq('user_id', userId);
      if (res.error && isMissingColumnError(res.error)) {
        const base = stripExtendedFields(patch as Record<string, unknown>);
        if (Object.keys(base).length === 0) return { error: null };
        return supabase.from('self_care_entries').update(base).eq('id', id).eq('user_id', userId);
      }
      return res;
    });
  }, [userId, write]);

  const deleteProduct = useCallback((id: string) => {
    if (!userId) return Promise.resolve(false);
    return write(() => supabase.from('self_care_entries').delete().eq('id', id).eq('user_id', userId));
  }, [userId, write]);

  const setPositions = useCallback(async (time: RoutineTime, changes: { id: string; position: number }[]) => {
    if (!userId || !changes.length) return;
    const column = time === 'morning' ? 'morning_position' : 'evening_position';
    setProducts((list) => list.map((p) => {
      const c = changes.find((x) => x.id === p.id);
      return c ? { ...p, [column]: c.position } : p;
    }));
    const results = await Promise.all(changes.map((c) =>
      supabase.from('self_care_entries').update({ [column]: c.position }).eq('id', c.id).eq('user_id', userId)));
    if (results.some((r) => r.error)) { setError(true); await load(); }
  }, [userId, load]);

  const toggleZone = useCallback(async (zone: SkinZone) => {
    if (!userId) return;
    const next = zones.includes(zone) ? zones.filter((z) => z !== zone) : [...zones, zone];
    setZones(next);
    const { error: e } = await supabase.from('skin_care_zones').upsert({ user_id: userId, zones: next, updated_at: new Date().toISOString() });
    if (e) { setError(true); await load(); }
  }, [userId, zones, load]);

  return { products, zones, notes, loading, error, reload: load, saveProduct, patchProduct, deleteProduct, setPositions, toggleZone, seedDefaultBasics };
}
