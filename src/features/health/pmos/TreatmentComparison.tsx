'use client';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { Icon } from '@/components/ui/Icon';
import { supabase } from '@/lib/supabase';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { compareTreatment, validDate, TREATMENTS_CHANGED_EVENT, type TreatmentAnchor } from '@/lib/pmos/treatmentComparison';
import { symptomLabel } from '@/lib/pmos/symptomCatalog';

const DAYS = 28;
const MAX_CHIPS = 6;

const Bar = ({ label, value, n, after }: { label: string; value: number | null; n: number; after?: boolean }) => (
  <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-center gap-3 text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="h-2.5 rounded-full bg-secondary overflow-hidden" aria-hidden="true">
      {value != null && <span className={`block h-full rounded-full ${after ? 'bg-primary' : 'bg-border-empty'}`} style={{ width: `${Math.max(2, (value / 3) * 100)}%` }} />}
    </span>
    <span className="text-right tabular-nums text-muted-foreground" title={`n=${n}`}>{value == null ? '—' : value.toFixed(1)}</span>
  </div>
);

function Comparison({ userId, lang }: { userId: string | null; lang: 'es' | 'en' }) {
  const es = lang === 'es';
  const { entries, loading: symptomsLoading, error: symptomError } = usePMOSSymptoms();
  const [anchors, setAnchors] = useState<TreatmentAnchor[]>([]);
  const [selected, setSelected] = useState('');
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
  const comparison = anchor ? compareTreatment(entries, anchor, anchors, today, DAYS) : null;
  const rows = comparison?.rows ?? [];
  const short = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');
  const kindIcon = (a: TreatmentAnchor) => a.kind === 'care' ? 'drop' : 'medication';
  const kind = (a: TreatmentAnchor) => a.kind === 'care' ? (es ? 'Cuidado de piel' : 'Skin care') : a.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change') : (es ? 'Inicio de medicación' : 'Medication start');
  if (!userId) return null;
  const shown = anchors.slice(0, MAX_CHIPS);

  return (
    <section aria-labelledby="treatment-compare-title" className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
      <div>
        <h2 id="treatment-compare-title" className="text-foreground text-xl font-semibold tracking-tight">{es ? 'Antes y después de un cambio' : 'Before and after a change'}</h2>
        <p className="text-sm text-muted-foreground">{es ? `Promedio de tus síntomas ${DAYS / 7} semanas antes y ${DAYS / 7} semanas después` : `Average of your symptoms ${DAYS / 7} weeks before and ${DAYS / 7} weeks after`}</p>
      </div>
      {(error || symptomError) && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos cargar todos los datos. Revisa tu conexión.' : 'Could not load all data. Check your connection.'}</p>}
      {loading || symptomsLoading ? <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando comparación…' : 'Loading comparison…'}</p> : !anchors.length ? (
        <div className="flex flex-col gap-2 text-sm text-muted-foreground rounded-2xl bg-secondary p-4">
          <p>{es ? 'Añade una fecha de inicio a tu medicación, producto o rutina para comparar tus registros.' : 'Add a start date to a medication, product or routine to compare records.'}</p>
          <Link href="/medications" className="self-start inline-flex min-h-10 items-center font-semibold text-vino hover:underline">{es ? 'Ver mi medicación' : 'View medication'}</Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Cambio registrado' : 'Recorded change'}>
            {shown.map((a) => (
              <button key={a.id} type="button" aria-pressed={a.id === selected} onClick={() => setSelected(a.id)} title={kind(a)}
                className={`inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold border transition-colors ${a.id === selected ? 'bg-rosa-soft border-primary/50 text-vino' : 'bg-card border-border text-foreground hover:border-primary/40'}`}>
                <Icon name={kindIcon(a)} size={16} /> {a.label} · {es ? 'desde' : 'from'} {short(a.date)}
              </button>
            ))}
            {anchors.length > MAX_CHIPS && (
              <select value={shown.some((a) => a.id === selected) ? '' : selected} onChange={(e) => e.target.value && setSelected(e.target.value)}
                aria-label={es ? 'Más cambios' : 'More changes'} className="min-h-11 rounded-full border border-border bg-card px-4 text-sm text-foreground">
                <option value="">{es ? 'Más…' : 'More…'}</option>
                {anchors.slice(MAX_CHIPS).map((a) => <option key={a.id} value={a.id}>{a.label} · {short(a.date)}</option>)}
              </select>
            )}
          </div>
          {!comparison ? (
            <p role="status" className="text-sm text-muted-foreground">{es ? 'La fecha está en el futuro o no es válida. La comparación estará disponible desde el inicio registrado.' : 'The date is in the future or invalid. Comparison is available from the recorded start.'}</p>
          ) : !rows.length ? (
            <p role="status" className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{es ? 'Aún no tienes síntomas registrados en estas fechas.' : 'No symptoms recorded on these dates yet.'}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {rows.map((r) => (
                <li key={r.key} className="flex flex-col gap-1.5">
                  <h3 className="text-sm font-semibold text-foreground">{symptomLabel(r.key, lang)}</h3>
                  <Bar label={es ? 'Antes' : 'Before'} value={r.before.average} n={r.before.n} />
                  <Bar label={es ? 'Después' : 'After'} value={r.after.average} n={r.after.n} after />
                  {r.delta == null && <p className="text-xs text-muted-foreground">{es ? 'Faltan registros: se necesitan 3 días a cada lado.' : 'More records needed: 3 days on each side.'}</p>}
                </li>
              ))}
            </ul>
          )}
          {comparison && comparison.concurrent.length > 0 && (
            <details>
              <summary className="min-h-10 cursor-pointer text-sm font-semibold text-foreground">{es ? 'Otros cambios en este periodo' : 'Other changes in this period'} ({comparison.concurrent.length})</summary>
              <ul className="space-y-1 text-sm text-muted-foreground">{comparison.concurrent.map((a) => <li key={a.id}>{short(a.date)} · {a.label} · {kind(a)}</li>)}</ul>
            </details>
          )}
        </>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {es
          ? 'Escala de 0 a 3. Son observaciones personales: no prueban que un tratamiento causó el cambio ni sugieren cambiarlo. Los días sin registro no cuentan como 0.'
          : 'Scale 0 to 3. These are personal observations: they do not prove a treatment caused a change or suggest changing it. Days without a record are not counted as 0.'}
      </p>
    </section>
  );
}

export default function TreatmentComparison({ lang, revision }: { lang: 'es' | 'en'; revision?: string }) {
  return <AccountScope>{(userId) => <Comparison key={`${userId}:${revision ?? ''}`} userId={userId} lang={lang} />}</AccountScope>;
}
