'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { Icon } from '@/components/ui/Icon';
import { addDays, toISODate } from '@/lib/cycle/cycleEngine';
import { LOW_MOOD_KEY, PATTERN_MIN_CYCLES, PREMENSTRUAL_DAYS, premenstrualPattern, type SymptomDay } from '@/lib/cycle/premenstrual';
import { SYMPTOMS } from './components/SymptomGrid';

const COPY = {
  es: {
    title: 'Tu patrón premenstrual',
    body: (n: number) => `Esto se repitió en los ${PREMENSTRUAL_DAYS} días antes de tu regla en ${n} ciclos:`,
    cycles: (n: number, total: number) => `${n} de ${total}`,
    none: 'Todavía no vemos un patrón que se repita antes de tu regla.',
    needData: `Registra cómo te sientes los ${PREMENSTRUAL_DAYS} días antes de tu regla y verás qué se repite en cada ciclo.`,
    progress: (n: number, total: number) => ({ count: `${n}`, of: `de ${total} ciclos` }),
    progressHint: `Necesitas al menos ${PATTERN_MIN_CYCLES} ciclos con registros`,
    tip: 'Saber qué esperar ayuda a planear: más descanso, comidas con proteína y menos compromisos esos días. Si el ánimo bajo te impide hacer tu vida, coméntalo: puede ser trastorno disfórico premenstrual y tiene tratamiento.',
    lowMood: 'Ánimo bajo',
    cta: 'Ir al registro diario',
  },
  en: {
    title: 'Your premenstrual pattern',
    body: (n: number) => `These repeated in the ${PREMENSTRUAL_DAYS} days before your period across ${n} cycles:`,
    cycles: (n: number, total: number) => `${n} of ${total}`,
    none: 'No pattern repeats before your period yet.',
    needData: `Log how you feel in the ${PREMENSTRUAL_DAYS} days before your period and you will see what repeats each cycle.`,
    progress: (n: number, total: number) => ({ count: `${n}`, of: `of ${total} cycles` }),
    progressHint: `You need at least ${PATTERN_MIN_CYCLES} cycles with logs`,
    tip: 'Knowing what to expect helps you plan: more rest, protein-rich meals and fewer commitments those days. If low mood gets in the way of your life, mention it: it can be premenstrual dysphoric disorder and it is treatable.',
    lowMood: 'Low mood',
    cta: 'Go to daily log',
  },
};

/** Symptoms that repeat before the period, for every profile. Reads the daily log of the last ~4 cycles. */
const PremenstrualPatternCard: React.FC<{ periodStarts: string[]; lang: 'es' | 'en' }> = ({ periodStarts, lang }) => {
  const recordsRevision = useRecordsRevision();
  const c = COPY[lang];
  const [logs, setLogs] = useState<SymptomDay[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) { setLogs([]); return; }
      const { data } = await readDailyLogs(uid, toISODate(addDays(new Date(), -130)), toISODate(new Date()), false);
      if (!cancelled) setLogs((data as SymptomDay[] | null) ?? []);
    })().catch(() => { if (!cancelled) setLogs([]); });
    return () => { cancelled = true; };
  }, [recordsRevision]);

  const pattern = useMemo(() => (logs ? premenstrualPattern(logs, periodStarts) : null), [logs, periodStarts]);
  if (!pattern) return null;
  const label = (key: string) => key === LOW_MOOD_KEY ? c.lowMood : lang === 'es' ? SYMPTOMS.find((s) => s.key === key)?.es ?? key : key;
  const progress = c.progress(pattern.cyclesChecked, PATTERN_MIN_CYCLES);

  return (
    <section className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4 h-full">
      <h3 className="text-foreground text-lg font-semibold tracking-tight flex items-center gap-2.5">
        <Icon name="plant" size={22} className="text-rosa" />
        {c.title}
      </h3>
      {pattern.cyclesChecked < PATTERN_MIN_CYCLES ? (
        <>
          <p className="text-[15px] text-muted-foreground leading-relaxed">{c.needData}</p>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-secondary px-4 py-3.5">
            <p className="text-foreground tabular-nums">
              <span className="text-2xl font-semibold tracking-tight">{progress.count}</span>
              <span className="ml-1 text-sm text-muted-foreground">{progress.of}</span>
            </p>
            <p className="text-sm text-muted-foreground">{c.progressHint}</p>
          </div>
          <Link
            href="/log"
            className="self-start inline-flex min-h-11 items-center rounded-full bg-primary hover:bg-primary-hover px-5 text-sm font-semibold text-primary-foreground transition-colors"
          >
            {c.cta}
          </Link>
        </>
      ) : pattern.symptoms.length === 0 ? (
        <p className="text-[15px] text-muted-foreground leading-relaxed">{c.none}</p>
      ) : (
        <>
          <p className="text-[15px] text-muted-foreground leading-relaxed">{c.body(pattern.cyclesChecked)}</p>
          <ul className="flex flex-wrap gap-2">
            {pattern.symptoms.map((s) => (
              <li key={s.key} className="text-sm font-semibold px-3.5 py-2 rounded-full bg-rosa-soft text-vino">
                {label(s.key)} <span className="font-medium text-muted-foreground">· {c.cycles(s.cycles, pattern.cyclesChecked)}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground leading-relaxed">{c.tip}</p>
        </>
      )}
    </section>
  );
};

export default PremenstrualPatternCard;
