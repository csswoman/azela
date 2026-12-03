'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry, symptomLabel, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { useConfiguredSymptoms } from './useConfiguredSymptoms';
import { toLocalISO } from '@/lib/medications/schedule';
import { shiftDate } from '@/lib/pmos/treatmentComparison';
import { LinkArrow, type Lang } from './ui';

/** Androgen-related signs logged in the daily log. */
const KEYS: SymptomKey[] = ['acne', 'hirsutism', 'hair_loss'];
const WINDOW = 30;
const SEV = [
  { cls: 'bg-rosa-light', es: ['leve', 'leves'], en: ['mild', 'mild'] },
  { cls: 'bg-primary', es: ['moderado', 'moderados'], en: ['moderate', 'moderate'] },
  { cls: 'bg-vino', es: ['intenso', 'intensos'], en: ['severe', 'severe'] },
] as const;

/** Days with each skin/hair sign in the last 30 days, by severity, against the 30 before. */
export const SymptomSignals: React.FC<{ lang: Lang }> = ({ lang }) => {
  const es = lang === 'es';
  const { entries, loading } = usePMOSSymptoms(2 * WINDOW + 1);
  const today = toLocalISO(new Date());
  const start = shiftDate(today, -(WINDOW - 1));
  const prevStart = shiftDate(today, -(2 * WINDOW - 1));
  const [configured] = useConfiguredSymptoms();
  const otherKeys = useMemo(() => configured.filter((k) => !KEYS.includes(k as SymptomKey)) as SymptomKey[], [configured]);

  const rows = useMemo(() => {
    const byDate = new Map<string, ReturnType<typeof scoresFromEntry>>();
    for (const e of entries) if (e.date) byDate.set(e.date.slice(0, 10), scoresFromEntry(e));
    const prevLogged = [...byDate.keys()].some((d) => d >= prevStart && d < start);
    return [...KEYS, ...otherKeys].map((key) => {
      const sev = [0, 0, 0];
      let prev = 0;
      for (const [date, s] of byDate) {
        const v = s[key];
        if (v == null || v < 1) continue;
        if (date >= start && date <= today) sev[v - 1] += 1;
        else if (date >= prevStart && date < start) prev += 1;
      }
      const days = sev[0] + sev[1] + sev[2];
      return { key, sev, days, delta: prevLogged ? days - prev : null };
    });
  }, [entries, start, prevStart, today, otherKeys]);
  const main = rows.slice(0, KEYS.length);
  const others = rows.slice(KEYS.length);

  const anyLogged = entries.some((e) => e.date && e.date.slice(0, 10) >= start);

  return (
    <section aria-labelledby="pmos-signals-title" className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
      <div>
        <h2 id="pmos-signals-title" className="text-foreground text-xl font-semibold tracking-tight">{es ? 'Señales de tu registro' : 'Signs in your log'}</h2>
        <p className="text-sm text-muted-foreground">{es ? 'Días con cada síntoma en los últimos 30 días, según tu Registro diario' : 'Days with each symptom in the last 30 days, from your daily log'}</p>
      </div>
      {loading ? <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p> : !anyLogged ? (
        <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">
          {es ? 'Aún no hay síntomas registrados este mes. Cuando registres acné, vello o caída de cabello en tu diario, aquí verás cuántos días aparecen.' : 'No symptoms logged this month yet. When you log acne, hair growth or hair loss in your daily log, you will see how many days they show up.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {main.map((r) => {
            const chip = r.delta == null ? null
              : r.delta < 0 ? { cls: 'bg-verde-soft text-verde-ink', icon: 'trending_down', text: es ? `${r.delta} días vs. mes anterior` : `${r.delta} days vs. last month` }
              : r.delta > 0 ? { cls: 'bg-durazno-soft text-durazno-ink', icon: 'trending_up', text: es ? `+${r.delta} días vs. mes anterior` : `+${r.delta} days vs. last month` }
              : { cls: 'bg-card text-foreground', icon: 'arrow_forward', text: es ? 'Igual que el mes anterior' : 'Same as last month' };
            const parts = r.sev.flatMap((n, i) => (n ? [`${n} ${SEV[i][lang][n === 1 ? 0 : 1]}`] : []));
            return (
              <li key={r.key} className="rounded-2xl bg-secondary p-4 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-foreground">{symptomLabel(r.key, lang)}</h3>
                  {chip && (
                    <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${chip.cls}`}>
                      <Icon name={chip.icon} size={14} /> {chip.text}
                    </span>
                  )}
                </div>
                <p className="text-foreground"><span className="text-3xl font-semibold tabular-nums">{r.days}</span> <span className="text-sm text-muted-foreground">{es ? `de ${WINDOW} días` : `of ${WINDOW} days`}</span></p>
                <div className="flex h-3 rounded-full bg-card overflow-hidden gap-0.5" aria-hidden="true">
                  {r.sev.map((n, i) => n > 0 && <span key={i} className={`h-full ${SEV[i].cls}`} style={{ width: `${(n / WINDOW) * 100}%` }} />)}
                </div>
                <p className="text-sm text-muted-foreground">{parts.length ? parts.join(' · ') : (es ? 'Ningún día este mes' : 'No days this month')}</p>
              </li>
            );
          })}
        </ul>
      )}
      {!loading && anyLogged && others.length > 0 && (
        <details className="group rounded-2xl bg-secondary">
          <summary className="flex items-center justify-between gap-2 min-h-12 px-4 cursor-pointer list-none text-sm font-semibold text-foreground">
            {es ? `Otros síntomas que registras (${others.length})` : `Other symptoms you log (${others.length})`}
            <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
          </summary>
          <ul className="px-4 pb-3 flex flex-col divide-y divide-border">
            {others.map((r) => (
              <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 py-2.5 text-sm">
                <span className="text-foreground font-medium truncate">{symptomLabel(r.key, lang)}</span>
                <span className="flex h-2 rounded-full bg-card overflow-hidden gap-0.5" aria-hidden="true">
                  {r.sev.map((n, i) => n > 0 && <span key={i} className={`h-full ${SEV[i].cls}`} style={{ width: `${(n / WINDOW) * 100}%` }} />)}
                </span>
                <span className="text-muted-foreground tabular-nums whitespace-nowrap">
                  {es ? `${r.days} de ${WINDOW} días` : `${r.days} of ${WINDOW} days`}
                  {r.delta != null && r.delta !== 0 && <span className={r.delta < 0 ? 'text-verde-ink' : 'text-durazno-ink'}> · {r.delta > 0 ? '+' : ''}{r.delta}</span>}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {SEV.map((s) => (
            <li key={s.cls} className="flex items-center gap-1.5"><span className={`size-3 rounded ${s.cls}`} aria-hidden="true" />{es ? s.es[0].replace(/^./, (c) => c.toUpperCase()) : s.en[0].replace(/^./, (c) => c.toUpperCase())}</li>
          ))}
        </ul>
        <Link href="/log?tab=symptoms" className="font-semibold text-vino hover:underline"><LinkArrow>{es ? 'Registrar hoy' : 'Log today'}</LinkArrow></Link>
      </div>
    </section>
  );
};

export default SymptomSignals;
