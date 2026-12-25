'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { addDays, toISODate } from '@/lib/cycle/cycleEngine';
import {
  CYCLE_WINDOW_LABELS,
  LOW_MOOD_KEY,
  PATTERN_MIN_CYCLES,
  PREMENSTRUAL_DAYS,
  readAnticipationFeedback,
  resolveRecurringSymptoms,
  saveAnticipationFeedback,
  type AnticipationFeedbackEntry,
  type CycleWindowKey,
  type SymptomDay,
} from '@/lib/cycle/premenstrual';
import { Icon } from '@/components/ui/Icon';
import { linkBtn } from '@/components/ui/classes';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { SYMPTOMS } from './components/SymptomGrid';
import { sub, title } from './view/shared';

/** Moments of the cycle shown before "see the rest". */
const WINDOWS_SHOWN = 2;

const COPY = {
  es: {
    title: 'Síntomas que se repiten',
    missing: (n: number) => (n === 1 ? 'Te falta un ciclo para ver qué síntomas se repiten' : `Te faltan ${n} ciclos para ver qué síntomas se repiten`),
    body: 'Observaciones repetidas por momento del ciclo según tus registros.',
    cycles: (n: number, total: number) => `${n} de ${total} ciclos`,
    none: 'Todavía no hay síntomas repetidos con suficiente respaldo en tus registros.',
    needData: `Registra cómo te sientes en distintos momentos del ciclo. Con ${PATTERN_MIN_CYCLES} ciclos con datos ya podemos compararlos.`,
    tip: 'Anticipar sirve para planear descanso y apoyos. Si el ánimo bajo interfiere con tu vida, coméntalo con un profesional.',
    lowMood: 'Ánimo bajo',
    cta: 'Registrar cómo estoy',
    notThisTime: 'Esta vez no me ocurrió',
    dismiss: 'Retirar anticipación',
    feedbackSaved: 'Preferencia guardada.',
  },
  en: {
    title: 'Symptoms that repeat',
    missing: (n: number) => (n === 1 ? 'One more cycle to see which symptoms repeat' : `${n} more cycles to see which symptoms repeat`),
    body: 'Repeated observations by cycle window based on your entries.',
    cycles: (n: number, total: number) => `${n} of ${total} cycles`,
    none: 'No repeated symptoms have enough backing in your logs yet.',
    needData: `Log how you feel at different points of your cycle. With ${PATTERN_MIN_CYCLES} cycles of entries we can compare them.`,
    tip: 'Anticipation helps plan rest and support. If low mood disrupts daily life, mention it to a clinician.',
    lowMood: 'Low mood',
    cta: 'Log how I am',
    notThisTime: 'Did not happen this time',
    dismiss: 'Remove anticipation',
    feedbackSaved: 'Preference saved.',
  },
};

const WINDOW_ORDER: CycleWindowKey[] = ['premenstrual', 'menstrual', 'follicular', 'midcycle'];

/** Recurring symptoms across cycle windows, with per-window thresholds and dismissal controls. */
const PremenstrualPatternCard: React.FC<{ periodStarts: string[]; lang: 'es' | 'en' }> = ({ periodStarts, lang }) => {
  const recordsRevision = useRecordsRevision();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const c = COPY[lang];
  const [logs, setLogs] = useState<SymptomDay[] | null>(null);
  const [feedback, setFeedback] = useState<AnticipationFeedbackEntry[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setFeedback(readAnticipationFeedback(userId));
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (!uid) { setLogs([]); return; }
      const { data } = await readDailyLogs(uid, toISODate(addDays(new Date(), -160)), toISODate(new Date()), false);
      if (!cancelled) setLogs((data as SymptomDay[] | null) ?? []);
    })().catch(() => { if (!cancelled) setLogs([]); });
    return () => { cancelled = true; };
  }, [recordsRevision]);

  const currentCycleStart = useMemo(
    () => (periodStarts.length ? [...periodStarts].map((s) => s.slice(0, 10)).sort().at(-1) ?? null : null),
    [periodStarts],
  );

  const recurring = useMemo(
    () => (logs ? resolveRecurringSymptoms({ logs, periodStarts, recent: 4, feedback, currentCycleStart }) : null),
    [logs, periodStarts, feedback, currentCycleStart],
  );

  const [showAll, setShowAll] = useState(false);
  if (!recurring) return null;

  const maxChecked = Math.max(
    ...WINDOW_ORDER.map((w) => recurring.byWindow[w].cyclesChecked),
    0,
  );
  const label = (key: string) =>
    key === LOW_MOOD_KEY ? c.lowMood : lang === 'es' ? SYMPTOMS.find((s) => s.key === key)?.es ?? key : key;

  const handleFeedback = (key: string, win: CycleWindowKey, status: 'not_this_time' | 'dismissed') => {
    const next = saveAnticipationFeedback(userId, {
      key,
      window: win,
      status,
      cycleStart: status === 'not_this_time' ? currentCycleStart : null,
    });
    setFeedback(next);
    setToast(c.feedbackSaved);
    window.setTimeout(() => setToast(null), 2200);
  };

  const windowsWithItems = WINDOW_ORDER.filter((w) => recurring.byWindow[w].items.length > 0);

  const shown = showAll ? windowsWithItems : windowsWithItems.slice(0, WINDOWS_SHOWN);
  const small = 'min-h-11 cursor-pointer rounded-full bg-card px-3 text-[13px] sm:px-4 sm:text-sm font-medium text-foreground transition-colors hover:bg-segmented';
  return (
    <section className="flex h-full flex-col gap-3 rounded-card bg-lila-soft p-5 sm:p-6" aria-labelledby="cycle-repeat-title">
      {maxChecked < PATTERN_MIN_CYCLES ? (
        <>
          <div className="flex items-center gap-4">
            <ProgressRing value={maxChecked} goal={PATTERN_MIN_CYCLES} stroke="stroke-lila" track="stroke-card" className="size-[92px]"><b className="text-xl font-semibold text-foreground tabular-nums">{maxChecked}/{PATTERN_MIN_CYCLES}</b></ProgressRing>
            <h2 id="cycle-repeat-title" className={title}>{c.missing(PATTERN_MIN_CYCLES - maxChecked)}</h2>
          </div>
          <p className={sub}>{c.needData}</p>
          <Link href="/log" className="mt-auto inline-flex min-h-11 items-center self-start rounded-full bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-segmented">{c.cta}</Link>
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="cycle-repeat-title" className={title}>{c.title}</h2>
            {toast && <span role="status" className="text-sm font-semibold text-lila-ink">{toast}</span>}
          </div>
          {windowsWithItems.length === 0 ? <p className={sub}>{c.none}</p> : (
            <>
              <p className={sub}>{c.body} {lang === 'es' ? `La ventana premenstrual son los ${PREMENSTRUAL_DAYS} días antes de la regla.` : `The premenstrual window is the ${PREMENSTRUAL_DAYS} days before your period.`}</p>
              <div className={`grid gap-x-6 gap-y-4 ${shown.length > 1 ? 'lg:grid-cols-2' : ''}`}>
              {shown.map((win) => (
                <div key={win} className="min-w-0">
                  <h3 className="mb-2 text-[15px] font-semibold text-foreground">{CYCLE_WINDOW_LABELS[win][lang]}</h3>
                  <ul className="flex flex-col gap-3">
                    {recurring.byWindow[win].items.map((item) => (
                      <li key={item.key} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <ProgressRing value={item.cycles} goal={item.cyclesChecked} stroke="stroke-lila" track="stroke-card" width={12} className="size-11"><span className="text-[13px] font-semibold text-foreground tabular-nums">{item.cycles}/{item.cyclesChecked}</span></ProgressRing>
                        <p className="min-w-0 flex-[1_1_120px] text-[15px] font-semibold leading-tight text-foreground">{label(item.key)}<span className="block text-[13px] font-normal text-muted-foreground">{c.cycles(item.cycles, item.cyclesChecked)}</span></p>
                        <span className="flex flex-wrap gap-1.5">
                          <button type="button" onClick={() => handleFeedback(item.key, win, 'not_this_time')} className={small}>{c.notThisTime}</button>
                          <button type="button" onClick={() => handleFeedback(item.key, win, 'dismissed')} className={small}>{c.dismiss}</button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              </div>
              {windowsWithItems.length > WINDOWS_SHOWN && (
                <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)} className={`${linkBtn} self-start`}>
                  {showAll ? (lang === 'es' ? 'Ver menos' : 'Show less') : lang === 'es' ? 'Ver el resto del ciclo' : 'See the rest of the cycle'}<Icon name={showAll ? 'expand_less' : 'expand_more'} size={16} />
                </button>
              )}
              <p className="mt-auto text-[13px] text-muted-foreground">{c.tip}</p>
            </>
          )}
        </>
      )}
    </section>
  );
};

export default PremenstrualPatternCard;
