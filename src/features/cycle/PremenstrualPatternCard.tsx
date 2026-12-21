'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/stores/appStore';
import { Icon } from '@/components/ui/Icon';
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
import { SYMPTOMS } from './components/SymptomGrid';

const COPY = {
  es: {
    title: 'Síntomas habituales',
    body: 'Observaciones repetidas por momento del ciclo según tus registros evaluables:',
    cycles: (n: number, total: number) => `${n} de ${total} ciclos`,
    none: 'Todavía no hay síntomas repetidos con suficiente respaldo en tus registros.',
    needData: `Registra cómo te sientes en distintos momentos del ciclo (al menos ${PATTERN_MIN_CYCLES} ciclos con datos) para ver qué se repite.`,
    progress: (n: number, total: number) => ({ count: `${n}`, of: `de ${total} ciclos` }),
    progressHint: `Mínimo ${PATTERN_MIN_CYCLES} ciclos evaluables por ventana`,
    tip: 'Anticipar sirve para planear descanso y apoyos. Si el ánimo bajo interfiere con tu vida, coméntalo con un profesional.',
    lowMood: 'Ánimo bajo',
    cta: 'Ir al registro diario',
    notThisTime: 'Esta vez no me ocurrió',
    dismiss: 'Retirar anticipación',
    feedbackSaved: 'Preferencia guardada.',
  },
  en: {
    title: 'Usual symptoms',
    body: 'Repeated observations by cycle window based on your evaluable logs:',
    cycles: (n: number, total: number) => `${n} of ${total} cycles`,
    none: 'No repeated symptoms have enough backing in your logs yet.',
    needData: `Log how you feel at different points of your cycle (at least ${PATTERN_MIN_CYCLES} cycles with logs) to see what repeats.`,
    progress: (n: number, total: number) => ({ count: `${n}`, of: `of ${total} cycles` }),
    progressHint: `Minimum ${PATTERN_MIN_CYCLES} evaluable cycles per window`,
    tip: 'Anticipation helps plan rest and support. If low mood disrupts daily life, mention it to a clinician.',
    lowMood: 'Low mood',
    cta: 'Go to daily log',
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

  const progress = c.progress(maxChecked, PATTERN_MIN_CYCLES);
  const windowsWithItems = WINDOW_ORDER.filter((w) => recurring.byWindow[w].items.length > 0);

  return (
    <section className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4 h-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-foreground text-lg font-semibold tracking-tight flex items-center gap-2.5">
          <Icon name="insights" size={22} className="text-rosa" />
          {c.title}
        </h3>
        {toast && <span className="text-xs font-medium text-verde-ink">{toast}</span>}
      </div>

      {maxChecked < PATTERN_MIN_CYCLES ? (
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
      ) : windowsWithItems.length === 0 ? (
        <p className="text-[15px] text-muted-foreground leading-relaxed">{c.none}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {c.body} {lang === 'es' ? `(ventana premenstrual: ${PREMENSTRUAL_DAYS} días antes)` : `(premenstrual window: ${PREMENSTRUAL_DAYS} days before)`}
          </p>
          <div className="flex flex-col gap-3">
            {windowsWithItems.map((win) => (
              <div key={win} className="rounded-2xl bg-secondary p-3.5 flex flex-col gap-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {CYCLE_WINDOW_LABELS[win][lang]}
                </p>
                <ul className="flex flex-col gap-2">
                  {recurring.byWindow[win].items.map((item) => (
                    <li key={`${win}-${item.key}`} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold px-3 py-1.5 rounded-full bg-rosa-soft text-vino">
                        {label(item.key)}{' '}
                        <span className="font-medium text-muted-foreground">· {c.cycles(item.cycles, item.cyclesChecked)}</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleFeedback(item.key, win, 'not_this_time')}
                          className="min-h-8 px-2.5 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground bg-card border border-border transition-colors cursor-pointer"
                        >
                          {c.notThisTime}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(item.key, win, 'dismissed')}
                          className="min-h-8 px-2.5 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground bg-card border border-border transition-colors cursor-pointer"
                        >
                          {c.dismiss}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{c.tip}</p>
        </>
      )}
    </section>
  );
};

export default PremenstrualPatternCard;
