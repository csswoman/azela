'use client';
import React, { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { AccountScope } from '@/components/AccountScope';
import { Icon } from '@/components/ui/Icon';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  COMPARISON_WINDOWS, compareTreatment, parseComparisonWindow, type ComparisonWindow, type TreatmentAnchor,
} from '@/lib/pmos/treatmentComparison';
import { symptomLabel } from '@/lib/pmos/symptomCatalog';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { useAppStore } from '@/stores/appStore';

const WINDOW_STORAGE_NAME = 'treatment_comparison_days';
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

function useComparisonWindowPref(): [ComparisonWindow, (next: ComparisonWindow) => void] {
  const userId = useAppStore((s) => s.user?.id ?? null);
  const authReady = useAppStore((s) => s.authReady);
  const [days, setDaysState] = useState<ComparisonWindow>(28);

  useEffect(() => {
    if (!authReady) return;
    setDaysState(parseComparisonWindow(readUserJson(userId, WINDOW_STORAGE_NAME)));
  }, [authReady, userId]);

  const setDays = useCallback((next: ComparisonWindow) => {
    setDaysState(next);
    if (authReady) writeUserJson(userId, WINDOW_STORAGE_NAME, next);
  }, [authReady, userId]);

  return [days, setDays];
}

export function TreatmentComparisonPanel({ lang, data, initialAnchor }: {
  lang: 'es' | 'en';
  data: ReturnType<typeof useTreatmentAnchors>;
  initialAnchor?: string;
}) {
  const { anchors, loading, error } = data;
  const heading = useId();
  const es = lang === 'es';
  const { entries, loading: symptomsLoading, error: symptomError } = usePMOSSymptoms();
  const [days, setDays] = useComparisonWindowPref();
  const [requested, setRequested] = useState(initialAnchor ?? '');
  const selected = anchors.some((anchor) => anchor.id === requested) ? requested : anchors[0]?.id ?? '';
  const today = toISODate(new Date());
  const anchor = anchors.find((a) => a.id === selected);
  const comparison = anchor ? compareTreatment(entries, anchor, anchors, today, days) : null;
  const rows = comparison?.rows ?? [];
  const short = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString(es ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');
  const kindIcon = (a: TreatmentAnchor) => a.kind === 'care' ? 'drop' : 'medication';
  const kind = (a: TreatmentAnchor) => a.kind === 'care' ? (es ? 'Cuidado de piel' : 'Skin care') : a.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change') : (es ? 'Inicio de medicación' : 'Medication start');
  const shown = anchors.slice(0, MAX_CHIPS);

  return (
    <section aria-labelledby={heading} className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 id={heading} className="text-foreground text-xl font-semibold tracking-tight">{es ? 'Antes y después de un cambio' : 'Before and after a change'}</h2>
          <p className="text-sm text-muted-foreground">{es ? `Promedio de tus síntomas ${days / 7} semanas antes y ${days / 7} semanas después` : `Average of your symptoms ${days / 7} weeks before and ${days / 7} weeks after`}</p>
        </div>
        <div className="inline-flex shrink-0 self-start gap-1 rounded-full bg-secondary p-1" role="group" aria-label={es ? 'Ventana de comparación' : 'Comparison window'}>
          {COMPARISON_WINDOWS.map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={days === w}
              onClick={() => setDays(w)}
              className={`min-h-10 px-3.5 rounded-full text-sm font-semibold transition-colors ${days === w ? 'bg-foreground text-background' : 'text-foreground hover:bg-card'}`}
            >
              {es ? `${w} días` : `${w} days`}
            </button>
          ))}
        </div>
      </div>
      {(error || symptomError) && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos cargar todos los datos. Revisa tu conexión.' : 'Could not load all data. Check your connection.'}</p>}
      {loading || symptomsLoading ? <p role="status" className="text-sm text-muted-foreground">{es ? 'Cargando comparación…' : 'Loading comparison…'}</p> : error || symptomError ? null : !anchors.length ? (
        <div className="flex flex-col gap-2 text-sm text-muted-foreground rounded-2xl bg-secondary p-4">
          <p>{es ? 'Añade una fecha de inicio a tu medicación, producto o rutina para comparar tus registros.' : 'Add a start date to a medication, product or routine to compare records.'}</p>
          <Link href="/medications" className="self-start inline-flex min-h-10 items-center font-semibold text-vino hover:underline">{es ? 'Ver mi medicación' : 'View medication'}</Link>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Cambio registrado' : 'Recorded change'}>
            {shown.map((a) => (
              <button key={a.id} type="button" aria-pressed={a.id === selected} onClick={() => setRequested(a.id)} title={kind(a)}
                className={`inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full text-sm font-semibold border transition-colors ${a.id === selected ? 'bg-rosa-soft border-primary/50 text-vino' : 'bg-card border-border text-foreground hover:border-primary/40'}`}>
                <Icon name={kindIcon(a)} size={16} /> {a.label} · {es ? 'desde' : 'from'} {short(a.date)}
              </button>
            ))}
            {anchors.length > MAX_CHIPS && (
              <select value={shown.some((a) => a.id === selected) ? '' : selected} onChange={(e) => e.target.value && setRequested(e.target.value)}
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
  return <AccountScope>{(userId) => userId ? <AccountComparison key={revision} userId={userId} lang={lang} /> : null}</AccountScope>;
}

function AccountComparison({ userId, lang }: { userId: string; lang: 'es' | 'en' }) {
  const data = useTreatmentAnchors(userId);
  return <TreatmentComparisonPanel lang={lang} data={data} />;
}
