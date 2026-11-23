'use client';
import React, { useCallback, useEffect, useState, useId } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { supabase } from '@/lib/supabase';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { compareTreatment, validDate, TREATMENTS_CHANGED_EVENT, type TreatmentAnchor } from '@/lib/pmos/treatmentComparison';
import { symptomLabel, SYMPTOM_CATALOG } from '@/lib/pmos/symptomCatalog';

function Comparison({ userId, lang, skinOnly }: { userId: string | null; lang: 'es' | 'en'; skinOnly: boolean }) {
  const es = lang === 'es';
  const formId = useId();
  const { entries, loading: symptomsLoading, error: symptomError, reload } = usePMOSSymptoms();
  const [anchors, setAnchors] = useState<TreatmentAnchor[]>([]);
  const [selected, setSelected] = useState('');
  const [days, setDays] = useState<14 | 28 | 56>(28);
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
      if (meds.error || changes.error || care.error) { setError(true); setAnchors([]); return; }
      const names = new Map((meds.data ?? []).map((m) => [m.id, m.name]));
      const next: TreatmentAnchor[] = [
        ...(meds.data ?? []).filter((m) => m.start_date && validDate(m.start_date)).map((m) => ({ id: `med:${m.id}`, sourceId: `med:${m.id}`, kind: 'medication' as const, label: m.name, date: m.start_date })),
        ...(changes.data ?? []).filter((c) => validDate(c.date) && names.has(c.medication_id)).map((c) => ({ id: `dose:${c.id}`, sourceId: `med:${c.medication_id}`, kind: 'dose' as const, label: `${names.get(c.medication_id)} · ${c.dose}`, date: c.date })),
        ...(care.data ?? []).filter((c) => c.entry_date && validDate(c.entry_date)).map((c) => ({ id: `care:${c.id}`, sourceId: `care:${c.id}`, kind: 'care' as const, label: c.title, date: c.entry_date, endDate: c.end_date })),
      ];
      next.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
      setAnchors(next); setSelected((previous) => next.some((a) => a.id === previous) ? previous : next[0]?.id ?? '');
    } catch { setError(true); setAnchors([]); }
    finally { setLoading(false); }
  }, [userId]);
  useEffect(() => { void load(); const listener = () => { void load(); }; window.addEventListener(TREATMENTS_CHANGED_EVENT, listener); return () => window.removeEventListener(TREATMENTS_CHANGED_EVENT, listener); }, [load]);
  const today = toISODate(new Date());
  const anchor = anchors.find((a) => a.id === selected);
  const comparison = anchor ? compareTreatment(entries, anchor, anchors, today, days) : null;
  const rows = comparison?.rows.filter((r) => !skinOnly || SYMPTOM_CATALOG.some(([key, group]) => key === r.key && group === 'skin')) ?? [];
  const format = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(es ? 'es-PE' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' });
  const kind = (a: TreatmentAnchor) => a.kind === 'care' ? (es ? 'Cuidado de piel' : 'Skin care') : a.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change') : (es ? 'Inicio de medicación' : 'Medication start');
  const metric = (v: { n: number; average: number | null }) => v.average == null ? (es ? 'Sin registros' : 'No records') : `${v.average.toFixed(1)}/3 · n=${v.n}`;
  if (!userId) return null;
  return <section className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-label={es ? 'Antes y después' : 'Before and after'}>
    <div><h2 className="text-xl font-semibold text-foreground">{es ? 'Antes y después de un cambio' : 'Before and after a change'}</h2>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">{es ? 'Revisa tus síntomas alrededor del inicio de una medicación, cambio de dosis, producto o rutina. Son observaciones personales: no prueban que el tratamiento causó el cambio ni indican modificarlo.' : 'Review symptoms around a medication start, dose change, product or routine. These are personal observations: they do not prove that a treatment caused a change or suggest changing it.'}</p></div>
    <button type="button" onClick={() => { void load(); void reload(); }} className="min-h-11 text-sm font-semibold text-primary underline">{es ? 'Actualizar registros' : 'Refresh records'}</button>
    {(error || symptomError) && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos cargar todos los datos. Revisa tu conexión y vuelve a actualizar.' : 'Could not load all data. Check your connection and refresh.'}</p>}
    {loading || symptomsLoading ? <p role="status">{es ? 'Cargando comparación…' : 'Loading comparison…'}</p> : !anchors.length ? <div className="space-y-2 text-sm text-muted-foreground">
      <p>{es ? 'Añade una fecha de inicio a tu medicación, producto o rutina para comparar tus registros.' : 'Add a start date to a medication, product or routine to compare records.'}</p>
      <Link href="/medications" className="inline-flex min-h-11 items-center text-primary underline">{es ? 'Ver mi medicación' : 'View medication'}</Link>
    </div> : <>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          <label htmlFor={`${formId}-change`} className="text-sm text-foreground">{es ? 'Cambio registrado' : 'Recorded change'}</label>
          <select id={`${formId}-change`} value={selected} onChange={(e) => setSelected(e.target.value)} className="mt-1 min-h-12 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base">
            {anchors.map((a) => <option key={a.id} value={a.id}>{a.label} · {kind(a)} · {a.date}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${formId}-days`} className="text-sm text-foreground">{es ? 'Días a cada lado' : 'Days on each side'}</label>
          <select id={`${formId}-days`} value={days} onChange={(e) => setDays(Number(e.target.value) as 14 | 28 | 56)} className="mt-1 min-h-12 w-full rounded-xl border border-border bg-background px-3 text-base">{[14,28,56].map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </div>
      </div>
      {!comparison ? <p role="status" className="text-sm text-muted-foreground">{es ? 'La fecha está en el futuro o no es válida. La comparación estará disponible desde el inicio registrado.' : 'The date is in the future or invalid. Comparison is available from the recorded start.'}</p> : <>
        <p className="text-sm text-muted-foreground">{es ? 'Antes' : 'Before'}: {format(comparison.beforeStart)} – {format(comparison.beforeEnd)}. {es ? 'Después' : 'After'}: {format(comparison.afterStart)} – {format(comparison.afterEnd)}.</p>
        {comparison.nextChange && comparison.nextChange.date <= today && <p className="text-sm text-muted-foreground">{es ? 'El periodo posterior termina antes del siguiente cambio registrado para esta medicación.' : 'The after period ends before the next recorded change to this medication.'}</p>}
        {!rows.length ? <p role="status" className="text-sm text-muted-foreground">{es ? 'Aún no tienes síntomas registrados en estas fechas. Comienza con el registro de hoy.' : 'No symptoms recorded on these dates yet. Start with today’s check-in.'}</p> : <div className="overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" tabIndex={0} role="region" aria-label={es ? 'Tabla de comparación; desplaza para ver todas las columnas' : 'Comparison table; scroll to see all columns'}>
          <table className="w-full text-left text-sm text-foreground">
            <caption className="pb-3 text-left text-sm text-muted-foreground">{es ? 'Promedio de severidad percibida (0 a 3). n = días con ese síntoma marcado, incluido 0. Se necesitan al menos 3 días a cada lado para mostrar una diferencia.' : 'Average perceived severity (0 to 3). n = days rated for this symptom, including 0. At least 3 days on each side are needed to show a difference.'}</caption>
            <thead><tr className="border-b border-border">{(es ? ['Síntoma','Antes','Después','Diferencia'] : ['Symptom','Before','After','Difference']).map((t) => <th key={t} scope="col" className="px-2 py-3 font-semibold">{t}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r.key} className="border-b border-border"><th scope="row" className="px-2 py-3 font-medium">{symptomLabel(r.key, lang)}</th><td className="px-2 py-3 tabular-nums">{metric(r.before)}</td><td className="px-2 py-3 tabular-nums">{metric(r.after)}</td><td className="px-2 py-3 tabular-nums">{r.delta == null ? (es ? 'Faltan registros' : 'More records needed') : Math.abs(r.delta) < 0.05 ? (es ? 'Sin cambio' : 'No change') : `${r.delta > 0 ? '+' : ''}${r.delta.toFixed(1)}`}</td></tr>)}</tbody>
          </table>
        </div>}
        {!!comparison.concurrent.length && <details><summary className="min-h-11 cursor-pointer text-sm font-semibold text-foreground">{es ? 'Otros cambios en este periodo' : 'Other changes in this period'} ({comparison.concurrent.length})</summary><ul className="space-y-1 text-sm text-muted-foreground">{comparison.concurrent.map((a) => <li key={a.id}>{a.date} · {a.label} · {kind(a)}</li>)}</ul></details>}
        <p className="text-sm text-muted-foreground">{es ? 'Una diferencia negativa indica menor severidad registrada; una positiva, mayor. Los días sin registro no cuentan como 0. Esta ventana es descriptiva, no un plazo esperado de respuesta. El ciclo, otros productos y cambios cotidianos también pueden influir.' : 'A negative difference means lower recorded severity; a positive one means higher. Missing days are not zero. This window is descriptive, not an expected response time. Cycle context, other products and everyday changes may also influence symptoms.'}</p>
      </>}
    </>}
  </section>;
}
export default function TreatmentComparison({ lang, skinOnly = false, revision }: { lang: 'es' | 'en'; skinOnly?: boolean; revision?: string }) {
  return <AccountScope>{(userId) => <Comparison key={`${userId}:${revision ?? ''}`} userId={userId} lang={lang} skinOnly={skinOnly} />}</AccountScope>;
}
