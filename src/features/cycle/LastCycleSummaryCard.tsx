'use client';
import Link from 'next/link';
import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { readDailyLogs } from '@/lib/sync/readRecords';
import { addDays, parseLocalDate, toISODate, type PeriodInput } from '@/lib/cycle/cycleEngine';
import type { BleedingSign } from '@/lib/cycle/bleeding';
import { buildLastCycleSummary } from '@/lib/cycle/lastCycleSummary';
import { readDiscoveryStates, updateDiscoveryState, type DiscoveryStateMap } from '@/lib/pmos/discoveryActions';
import { useSymptomDetails } from '@/features/health/pmos/useConfiguredSymptoms';
import { useAppStore } from '@/stores/appStore';
import { Icon } from '@/components/ui/Icon';
import type { DailyLog, PMOSSymptomEntry } from '@/types';
import { INTERFERENCE_OPTIONS } from '@/lib/pmos/symptomTracking';
import type { Pregnancy } from '@/lib/cycle/pregnancy';
import type { CycleInterval } from '@/lib/cycle/patternsView';
import { Mood } from '@/types';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { card, primaryBtn, roundBtn } from '@/components/ui/classes';
import { TONES, type Tone } from '@/features/health/pmos/visuals';
import { MoodFace, PainFace } from './components/logVisuals';
import { MOOD_LABELS } from './components/MoodSelector';
import { symptomName } from './patterns/format';
import { daysText, fmtDay, fmtNum, IconDisc, signed, sub, Tile, title } from './view/shared';

interface LastCycleSummaryCardProps {
  periods: PeriodInput[];
  signs: BleedingSign[];
  pregnancies: Pregnancy[];
  /** Completed cycles the arrows move through, oldest first. */
  cycles: CycleInterval[];
  /** Start of the cycle to read; the one in progress is also valid. */
  picked: string | null;
  onPick: (start: string) => void;
  /** Goes to the calendar at a date, to add a period that was not logged. */
  onAddMissing: (cycle: CycleInterval) => void;
  lang: 'es' | 'en';
}

/** An interval this long may hide a period that was not logged. */
const LONG_GAP = 120;

interface Signal { id: string; tone: Tone; face: React.ReactNode; name: string; value: string | null; note: string | null }

/** One cycle at a time: how long it was, how it compares with the ones before and how it felt. */
export const LastCycleSummaryCard: React.FC<LastCycleSummaryCardProps> = ({ periods, signs, pregnancies, cycles, picked, onPick, onAddMissing, lang }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { details: symptomDetails } = useSymptomDetails();
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [symptomEntries, setSymptomEntries] = useState<Partial<PMOSSymptomEntry>[]>([]);
  const [states, setStates] = useState<DiscoveryStateMap>({});
  const [showDismissed, setShowDismissed] = useState(false);

  useEffect(() => {
    setStates(readDiscoveryStates(userId));
  }, [userId]);

  // Far enough back for the oldest cycle in the chart and the three before it.
  const since = useMemo(() => {
    const starts = Array.from(new Set(periods.map((p) => p.start_date.slice(0, 10)))).sort();
    const recent = toISODate(addDays(new Date(), -240));
    const oldest = starts[Math.max(0, starts.indexOf(cycles[0]?.start ?? '') - 3)] ?? recent;
    return oldest < recent ? oldest : recent;
  }, [periods, cycles]);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!userId || periods.length === 0) return;
      const today = toISODate(new Date());
      const [logsRes, symRes] = await Promise.all([
        readDailyLogs(userId, since, today),
        supabase
          .from('pmos_symptoms')
          .select('date,acne,fatigue,hirsutism,hair_loss,mood_swings,bloating,symptom_scores')
          .eq('user_id', userId)
          .gte('date', since)
          .order('date', { ascending: true }),
      ]);
      if (!active) return;
      if (!logsRes.error && logsRes.data) setDailyLogs(logsRes.data as DailyLog[]);
      if (!symRes.error && symRes.data) setSymptomEntries(symRes.data as Partial<PMOSSymptomEntry>[]);
    }
    void load();
    return () => { active = false; };
  }, [userId, periods, since]);

  const at = cycles.findIndex((c) => c.start === picked);
  const cycle = at >= 0 ? cycles[at] : null;
  const summary = useMemo(
    // Leaving out what came later makes the chosen cycle the last closed one.
    () => buildLastCycleSummary({
      periods: cycle ? periods.filter((p) => p.start_date.slice(0, 10) <= cycle.next) : periods,
      signs, dailyLogs, symptomEntries, symptomDetails, pregnancies, lang,
    }),
    [periods, cycle, signs, dailyLogs, symptomEntries, symptomDetails, pregnancies, lang],
  );
  const open = useMemo(() => buildLastCycleSummary({ periods, signs: [], dailyLogs: [], lang }).openCycle, [periods, lang]);
  if (!open) return null;

  const closed = cycle ? summary.closedCycle : null;
  const { comparison } = summary;
  const patterns = closed ? summary.patterns : [];
  const isLast = at === cycles.length - 1;
  const order = [...cycles.map((c) => c.start), open.startDate];
  const position = cycle ? at : order.length - 1;

  const toggleSave = (id: string) => setStates(updateDiscoveryState(userId, id, { saved: !states[id]?.saved, dismissed: false }));
  const toggleDismiss = (id: string) => setStates(updateDiscoveryState(userId, id, { dismissed: !states[id]?.dismissed }));
  const dismissedCount = patterns.filter((p) => states[p.id]?.dismissed).length;
  const visible = showDismissed ? patterns : patterns.filter((p) => !states[p.id]?.dismissed);

  const inDays = (n: number) => (n ? (es ? `en ${daysText(n, lang)}` : `on ${daysText(n, lang)}`) : null);
  const versus = (delta: number | null | undefined, unit = '') => (delta == null ? '' : signed(delta, lang) === '0' ? (es ? ', igual' : ', same') : `, ${signed(delta, lang)}${unit}`);
  const bleedNow = periods.find((p) => p.start_date.slice(0, 10) === (closed?.startDate ?? open.startDate));
  const bleeding = closed ? closed.bleedingDays : bleedNow?.end_date ? Math.round((parseLocalDate(bleedNow.end_date).getTime() - parseLocalDate(bleedNow.start_date).getTime()) / 86400000) + 1 : null;
  const length = closed?.lengthDays ?? open.dayCount;
  const mood = closed?.mood.topMood as Mood | null | undefined;
  const signals: Signal[] = closed ? [
    { id: 'pain', tone: 'rosa', face: <PainFace pain={closed.pain.max} className="size-9" />, name: es ? 'Dolor máximo' : 'Peak pain', value: closed.pain.max === null ? null : `${closed.pain.max}/10`, note: (inDays(closed.pain.evaluatedDays) ?? '') + versus(comparison?.painMaxDelta) },
    { id: 'interference', tone: 'durazno', face: <Icon name="pause" size={22} />, name: es ? 'Interferencia' : 'Interference', value: closed.interference.max === null ? null : INTERFERENCE_OPTIONS.find((o) => o.value === closed.interference.max)?.[lang] ?? null, note: inDays(closed.interference.evaluatedDays) },
    { id: 'mood', tone: 'agua', face: mood && Object.values(Mood).includes(mood) ? <MoodFace mood={mood} filled className="size-9" /> : <Icon name="mood" size={22} />, name: es ? 'Ánimo frecuente' : 'Most common mood', value: mood ? MOOD_LABELS[lang][mood] ?? mood : null, note: inDays(closed.mood.evaluatedDays) },
    { id: 'energy', tone: 'verde', face: <Icon name="bolt" size={22} />, name: es ? 'Energía media' : 'Average energy', value: closed.energy.avg === null ? null : `${fmtNum(closed.energy.avg, lang)}/10`, note: (inDays(closed.energy.evaluatedDays) ?? '') + versus(comparison?.energyDelta) },
    { id: 'sleep', tone: 'lila', face: <Icon name="bedtime" size={22} />, name: es ? 'Sueño medio' : 'Average sleep', value: closed.sleep.avg === null ? null : `${fmtNum(closed.sleep.avg, lang)} h`, note: (inDays(closed.sleep.evaluatedDays) ?? '') + versus(comparison?.sleepDelta, ' h') },
  ] : [];
  const longer = (comparison?.lengthDelta ?? 0) > 0;

  return (
    <section aria-labelledby="cycle-summary-title" className={`${card} flex flex-col gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="cycle-summary-title" className={title} aria-live="polite">
            {!closed ? (es ? 'Ciclo actual' : 'Current cycle') : isLast ? (es ? 'Mi último ciclo' : 'My last cycle') : es ? `Ciclo del ${fmtDay(closed.startDate, lang)}` : `Cycle from ${fmtDay(closed.startDate, lang)}`}
          </h2>
          <p className={sub}>
            {closed
              ? `${fmtDay(closed.startDate, lang)} ${es ? 'al' : 'to'} ${fmtDay(closed.endDate, lang)}, ${es ? 'ciclo cerrado' : 'closed cycle'}`
              : es ? `Empezó el ${fmtDay(open.startDate, lang)}` : `Started on ${fmtDay(open.startDate, lang)}`}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {closed && (
            <button type="button" onClick={() => onPick(open.startDate)} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:bg-segmented">
              <Icon name="schedule" size={18} />{es ? `Actual, día ${open.dayCount}` : `Current, day ${open.dayCount}`}
            </button>
          )}
          {order.length > 1 && (
            <>
              <button type="button" disabled={position === 0} onClick={() => onPick(order[position - 1])} aria-label={es ? 'Ciclo anterior' : 'Previous cycle'} className={roundBtn}><Icon name="chevron_left" size={18} /></button>
              <button type="button" disabled={position === order.length - 1} onClick={() => onPick(order[position + 1])} aria-label={es ? 'Ciclo siguiente' : 'Next cycle'} className={roundBtn}><Icon name="chevron_right" size={18} /></button>
            </>
          )}
        </div>
      </div>

      <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-8">
        <div className="flex items-center gap-4">
          <ProgressRing value={bleeding ?? 0} goal={length} stroke="stroke-rosa" track="stroke-rosa-soft" className="size-[136px]">
            {!closed && <span className="text-sm text-muted-foreground">{es ? 'Día' : 'Day'}</span>}
            <b className="text-[42px] font-semibold leading-none tracking-[-0.04em] text-foreground tabular-nums">{length}</b>
            <span className="mt-0.5 text-sm text-muted-foreground">{closed ? (es ? 'días' : 'days') : es ? 'en curso' : 'so far'}</span>
          </ProgressRing>
          <dl className="grid min-w-0 flex-1 gap-2">
            <Tile tone="rosa" icon="water_drop" value={bleeding === null ? (es ? 'Sin fecha de fin' : 'No end date') : es ? `${daysText(bleeding, lang)} de regla` : `${daysText(bleeding, lang)} of period`}>
              {!closed || comparison?.bleedingDaysDelta == null ? (es ? 'Sangrado' : 'Bleeding') : comparison.bleedingDaysDelta === 0 ? (es ? 'igual que antes' : 'same as before') : es ? `${signed(comparison.bleedingDaysDelta, lang)} días que antes` : `${signed(comparison.bleedingDaysDelta, lang)} days than before`}
            </Tile>
            {!closed ? <Tile tone="lila" icon="calendar" value={es ? 'Sigue abierto' : 'Still open'}>{es ? 'Se compara al cerrar' : 'Compared once it closes'}</Tile> : comparison?.lengthDelta != null && (
              <Tile tone="lila" icon={longer ? 'trending_up' : comparison.lengthDelta < 0 ? 'trending_down' : 'check_circle'} value={comparison.lengthDelta === 0 ? (es ? 'Igual' : 'Same') : es ? `${daysText(Math.abs(comparison.lengthDelta), lang)} ${longer ? 'más' : 'menos'}` : `${daysText(Math.abs(comparison.lengthDelta), lang)} ${longer ? 'longer' : 'shorter'}`}>
                {comparison.comparableCount === 1 ? (es ? 'que el previo' : 'than the one before') : es ? `que los ${comparison.comparableCount} previos` : `than the ${comparison.comparableCount} before`}
              </Tile>
            )}
          </dl>
        </div>

        {closed ? (
          <div className="min-w-0">
            <h3 className="mb-2 text-[15px] font-semibold text-foreground">{es ? 'Cómo estuviste en este ciclo' : 'How you were in this cycle'}</h3>
            <dl className="grid grid-cols-6 gap-2 sm:grid-cols-5">
              {signals.map((s, i) => (
                <div key={s.id} className={`flex min-w-0 flex-col items-center rounded-[20px] px-1 py-3 text-center sm:col-span-1 ${i < 3 ? 'col-span-2' : 'col-span-3'} ${s.value ? TONES[s.tone].soft : 'bg-secondary'}`}>
                  <span aria-hidden="true" className={`mb-1.5 grid size-11 place-items-center rounded-full bg-card ${s.value ? TONES[s.tone].ink : 'text-muted-foreground'}`}>{s.face}</span>
                  <dt className="text-[13px] leading-tight text-muted-foreground">{s.name}</dt>
                  <dd className={`mt-0.5 leading-tight tabular-nums ${s.value ? 'text-base font-semibold text-foreground' : 'text-sm text-muted-foreground'}`}>{s.value ?? (es ? 'Sin datos' : 'No data')}</dd>
                  {s.value && s.note && <dd className="mt-0.5 text-[13px] leading-tight text-muted-foreground">{s.note}</dd>}
                </div>
              ))}
            </dl>
            {closed.topSymptoms.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
                <span className="mr-1 text-muted-foreground">{es ? 'Síntomas frecuentes' : 'Frequent symptoms'}</span>
                {closed.topSymptoms.map((s) => (
                  <span key={s.key} className="rounded-full bg-rosa-soft px-3 py-1.5 font-medium text-vino">{symptomName(s.key, lang)} <span className="font-normal text-muted-foreground tabular-nums">{s.count} {es ? 'de' : 'of'} {s.evaluatedDays}</span></span>
                ))}
              </div>
            )}
            {signals.every((s) => !s.value) && (
              <p className={`${sub} mt-3`}>
                {es ? 'Estos datos salen de tu registro diario. ' : 'These come from your daily log. '}
                <Link href="/log" className="font-semibold text-vino underline-offset-4 hover:underline">{es ? 'Registrar cómo estoy hoy' : 'Log how I am today'}</Link>
              </p>
            )}
            {comparison?.coverageCaveat && <p className="mt-3 rounded-2xl bg-durazno-soft px-4 py-3 text-sm text-durazno-ink">{comparison.coverageCaveat}</p>}
          </div>
        ) : (
          <p className={sub}>{es
            ? 'Cuando registres el inicio de tu siguiente regla verás aquí el resumen completo y los cambios respecto a tus ciclos anteriores.'
            : 'When you log the start of your next period you will see the full summary here, and what changed from your earlier cycles.'}</p>
        )}
      </div>

      {cycle && cycle.length > LONG_GAP && (
        <div className="flex flex-wrap items-center gap-3 rounded-[20px] bg-durazno-soft p-4">
          <IconDisc tone="durazno" icon="help" onTint />
          <p className="min-w-0 flex-[1_1_220px] text-sm text-foreground"><b className="block text-[15px] font-semibold">{es ? '¿Faltó registrar una regla?' : 'Is a period missing?'}</b>{es ? `Un intervalo de ${cycle.length} días puede ser más de un ciclo. No lo usamos para estimar tus fechas.` : `A gap of ${cycle.length} days can be more than one cycle. We leave it out of your estimates.`}</p>
          <button type="button" onClick={() => onAddMissing(cycle)} className={primaryBtn}>{es ? 'Añadirla en el calendario' : 'Add it on the calendar'}</button>
        </div>
      )}

      {patterns.length > 0 && (
        <div className="rounded-[20px] bg-lila-soft p-4">
          <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-3">
            <h3 className="text-[15px] font-semibold text-foreground">{es ? 'Patrones de este ciclo' : 'Patterns from this cycle'}</h3>
            {dismissedCount > 0 && (
              <button type="button" onClick={() => setShowDismissed((v) => !v)} className="-my-2.5 min-h-11 cursor-pointer text-sm font-semibold text-lila-ink underline-offset-4 hover:underline">
                {showDismissed ? (es ? 'Ocultar descartados' : 'Hide dismissed') : es ? `Ver descartados (${dismissedCount})` : `Show dismissed (${dismissedCount})`}
              </button>
            )}
          </div>
          {visible.length === 0 ? <p className={sub}>{es ? 'Descartaste los patrones de este ciclo.' : 'You dismissed the patterns from this cycle.'}</p> : (
            <ul className="mt-2 grid gap-x-8 gap-y-3 lg:grid-cols-2">
              {visible.map((p) => {
                const st = states[p.id];
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <IconDisc tone="lila" onTint icon={{ duration: longer ? 'trending_up' : 'trending_down', pain: 'bolt', interference: 'pause', symptom: 'grain', energy: 'bolt', sleep: 'bedtime' }[p.category]} />
                    <p className="min-w-0 flex-[1_1_180px] text-[15px] font-semibold leading-snug text-foreground">{p.text}<span className="block text-[13px] font-normal text-muted-foreground">{p.detail}</span></p>
                    <span className="flex items-center gap-1">
                      <button type="button" aria-pressed={!!st?.saved} onClick={() => toggleSave(p.id)} className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors ${st?.saved ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-segmented'}`}>
                        {st?.saved && <Icon name="check" size={16} />}{st?.saved ? (es ? 'Guardado' : 'Saved') : es ? 'Guardar' : 'Save'}
                      </button>
                      <button type="button" onClick={() => toggleDismiss(p.id)} className="min-h-11 cursor-pointer rounded-full px-3 text-sm font-semibold text-lila-ink underline-offset-4 hover:underline">{st?.dismissed ? (es ? 'Restaurar' : 'Restore') : es ? 'Descartar' : 'Dismiss'}</button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {closed && <p className="text-[13px] text-muted-foreground">{es ? 'Si editas las fechas de cualquier regla, este resumen se recalcula solo.' : 'If you edit any period dates, this summary recalculates by itself.'}</p>}
    </section>
  );
};

export default LastCycleSummaryCard;
