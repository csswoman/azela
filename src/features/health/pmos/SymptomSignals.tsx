'use client';
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, softBtn } from '@/components/ui/classes';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { toLocalISO } from '@/lib/medications/schedule';
import { symptomLabel, type SymptomKey } from '@/lib/pmos/symptomCatalog';
import { symptomDays } from '@/lib/pmos/symptomDays';
import { shiftDate } from '@/lib/pmos/treatmentComparison';
import { useConfiguredSymptoms } from './useConfiguredSymptoms';
import { CardHead, type Lang } from './ui';
import { DayDots, SeverityDot } from './visuals';

/** Androgen-related signs logged in the daily log. */
const KEYS: SymptomKey[] = ['acne', 'hirsutism', 'hair_loss'];
const WINDOW = 30;
const SEVERITY = {
  es: [['leve', 'leves'], ['moderado', 'moderados'], ['intenso', 'intensos']],
  en: [['mild', 'mild'], ['moderate', 'moderate'], ['severe', 'severe']],
};

/** One dot per day for each sign in the last 30 days, against the 30 before. */
export const SymptomSignals: React.FC<{ lang: Lang }> = ({ lang }) => {
  const es = lang === 'es';
  const { entries, loading } = usePMOSSymptoms(2 * WINDOW + 1);
  const [configured] = useConfiguredSymptoms();
  const [view, setView] = useState<'skin' | 'other'>('skin');
  const today = toLocalISO(new Date());
  const otherKeys = useMemo(() => configured.filter((k) => !KEYS.includes(k as SymptomKey)) as SymptomKey[], [configured]);
  const shown = view === 'other' && otherKeys.length ? otherKeys : KEYS;
  const rows = useMemo(() => symptomDays(entries, shown, today, WINDOW), [entries, shown, today]);
  const anyLogged = entries.some((e) => e.date && e.date.slice(0, 10) >= shiftDate(today, -(WINDOW - 1)));

  const change = (delta: number) => delta === 0 ? (es ? 'Igual que el mes anterior' : 'Same as last month')
    : es ? `${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'día' : 'días'} ${delta < 0 ? 'menos' : 'más'} que el mes anterior`
      : `${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'day' : 'days'} ${delta < 0 ? 'fewer' : 'more'} than last month`;

  return (
    <section aria-labelledby="pmos-signals-title" className={`${card} flex flex-col gap-4`}>
      <CardHead id="pmos-signals-title" title={es ? 'Señales de tu registro' : 'Signs in your log'} note={es ? 'Días con cada síntoma en los últimos 30' : 'Days with each symptom in the last 30'}
        action={<Link href="/log?tab=symptoms" className={softBtn}>{es ? 'Registrar' : 'Log'}</Link>} />
      {otherKeys.length > 0 && (
        <SegmentedControl<'skin' | 'other'> label={es ? 'Síntomas' : 'Symptoms'} value={view} onChange={setView}
          options={[{ id: 'skin', label: es ? 'Piel y vello' : 'Skin and hair' }, { id: 'other', label: es ? `Otros síntomas (${otherKeys.length})` : `Other symptoms (${otherKeys.length})` }]} />
      )}
      {loading ? <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p> : (
        <>
          <ul className="grid grid-cols-3 gap-x-3">
            {rows.map((r) => {
              const parts = r.severity.flatMap((n, i) => (n ? [`${n} ${SEVERITY[lang][i][n === 1 ? 0 : 1]}`] : []));
              const summary = parts.length ? parts.join(', ') : anyLogged ? (es ? 'Ningún día este mes' : 'No days this month') : (es ? 'Sin registros' : 'Nothing logged');
              return (
                <li key={r.key} className="row-span-4 grid min-w-0 grid-rows-subgrid pb-4 text-sm text-foreground">
                  <p><b className="text-[30px] font-semibold leading-none tracking-tight tabular-nums">{r.days}</b> <span className="text-[13px] text-muted-foreground">{es ? `de ${WINDOW} días` : `of ${WINDOW} days`}</span></p>
                  <h3 className="mt-0.5 font-semibold leading-tight">{symptomLabel(r.key, lang)}</h3>
                  <DayDots scores={r.cells.map((c) => c.score)} label={`${symptomLabel(r.key, lang)}: ${summary}`} />
                  <p className="mt-2 text-[13px] leading-snug text-muted-foreground">{summary}
                    {r.delta != null && <span className={`block ${r.delta < 0 ? 'text-verde-ink' : r.delta > 0 ? 'text-durazno-ink' : ''}`}>{change(r.delta)}</span>}
                  </p>
                </li>
              );
            })}
          </ul>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
            {SEVERITY[lang].map(([one], i) => <li key={one} className="flex items-center gap-1.5"><SeverityDot level={i + 1} className="size-3" />{one[0].toUpperCase() + one.slice(1)}</li>)}
          </ul>
          {!anyLogged && <p className="text-sm text-muted-foreground text-pretty">{es ? 'Cuando registres acné, vello o caída de cabello en tu diario, aquí verás qué días aparecen.' : 'When you log acne, hair growth or hair loss in your daily log, you will see which days they show up.'}</p>}
        </>
      )}
    </section>
  );
};

export default SymptomSignals;
