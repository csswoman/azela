'use client';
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
import { interferenceLabel } from '@/lib/pmos/symptomTracking';

interface LastCycleSummaryCardProps {
  periods: PeriodInput[];
  signs: BleedingSign[];
  lang: 'es' | 'en';
}

const fmtDate = (iso: string, es: boolean) =>
  parseLocalDate(iso).toLocaleDateString(es ? 'es-ES' : 'en-US', { day: 'numeric', month: 'short' }).replace('.', '');

const fmtDelta = (val: number | null, unit = '') => {
  if (val == null) return null;
  if (val === 0) return `= 0${unit}`;
  return `${val > 0 ? '+' : ''}${val}${unit}`;
};

export const LastCycleSummaryCard: React.FC<LastCycleSummaryCardProps> = ({ periods, signs, lang }) => {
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

  useEffect(() => {
    let active = true;
    async function load() {
      if (!userId || periods.length === 0) return;
      const since = toISODate(addDays(new Date(), -240));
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
  }, [userId, periods]);

  const summary = useMemo(
    () =>
      buildLastCycleSummary({
        periods,
        signs,
        dailyLogs,
        symptomEntries,
        symptomDetails,
        lang,
      }),
    [periods, signs, dailyLogs, symptomEntries, symptomDetails, lang],
  );

  if (!summary.openCycle && !summary.closedCycle) return null;

  const { closedCycle, openCycle, comparison, patterns } = summary;

  const toggleSave = (id: string) => {
    const cur = states[id]?.saved;
    setStates(updateDiscoveryState(userId, id, { saved: !cur, dismissed: false }));
  };

  const toggleDismiss = (id: string) => {
    const cur = states[id]?.dismissed;
    setStates(updateDiscoveryState(userId, id, { dismissed: !cur }));
  };

  const visiblePatterns = showDismissed
    ? patterns
    : patterns.filter((p) => !states[p.id]?.dismissed);
  const dismissedCount = patterns.filter((p) => states[p.id]?.dismissed).length;

  return (
    <section
      aria-label={es ? 'Mi último ciclo' : 'My last cycle'}
      className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-full bg-rosa-soft text-vino flex items-center justify-center shrink-0">
            <Icon name="history" size={19} />
          </span>
          <div>
            <h2 className="text-foreground font-semibold text-lg leading-tight">
              {es ? 'Mi último ciclo' : 'My last cycle'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {closedCycle
                ? `${fmtDate(closedCycle.startDate, es)} – ${fmtDate(closedCycle.endDate, es)} · ${es ? 'Ciclo cerrado' : 'Closed cycle'}`
                : es
                  ? 'Solo cuentas con un ciclo abierto todavía'
                  : 'You only have an open cycle so far'}
            </p>
          </div>
        </div>
        {openCycle && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
            <Icon name="schedule" size={14} />
            {es ? `Actual abierto · día ${openCycle.dayCount}` : `Current open · day ${openCycle.dayCount}`}
          </span>
        )}
      </div>

      {!closedCycle && openCycle && (
        <p className="rounded-2xl bg-secondary px-4 py-3 text-sm text-muted-foreground leading-relaxed">
          {es
            ? `Tu ciclo iniciado el ${fmtDate(openCycle.startDate, true)} sigue abierto (no se presenta como completo). Cuando registres el inicio del siguiente periodo verás el resumen completo y podrás comparar cambios.`
            : `Your cycle started on ${fmtDate(openCycle.startDate, false)} is still open (it is not shown as completed). When you log the start of your next period, you will see the full summary and comparisons.`}
        </p>
      )}

      {closedCycle && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-secondary p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Duración' : 'Length'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">
                {closedCycle.lengthDays} {es ? 'días' : 'days'}
              </p>
              {comparison?.lengthDelta != null && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {fmtDelta(comparison.lengthDelta, es ? ' d' : ' d')} {es ? 'vs previos' : 'vs prior'}
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-secondary p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Sangrado' : 'Bleeding'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">
                {closedCycle.bleedingDays != null
                  ? `${closedCycle.bleedingDays} ${es ? 'días' : 'days'}`
                  : es ? 'Sin fin' : 'No end date'}
              </p>
              {comparison?.bleedingDaysDelta != null && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  {fmtDelta(comparison.bleedingDaysDelta, ' d')}
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-secondary p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Dolor máx.' : 'Peak pain'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums mt-0.5">
                {closedCycle.pain.max != null ? `${closedCycle.pain.max}/10` : '—'}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {closedCycle.pain.evaluatedDays > 0
                  ? (es ? `${closedCycle.pain.evaluatedDays} d evaluados` : `${closedCycle.pain.evaluatedDays} d evaluated`)
                  : (es ? 'Sin evaluar' : 'Not evaluated')}
              </p>
            </div>

            <div className="rounded-2xl bg-secondary p-3.5">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Interferencia' : 'Interference'}</p>
              <p className="text-lg font-semibold text-foreground mt-0.5 leading-tight">
                {closedCycle.interference.max != null
                  ? interferenceLabel(closedCycle.interference.max, lang)
                  : '—'}
              </p>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {closedCycle.interference.evaluatedDays > 0
                  ? (es ? `${closedCycle.interference.evaluatedDays} d evaluados` : `${closedCycle.interference.evaluatedDays} d evaluated`)
                  : (es ? 'Sin evaluar' : 'Not evaluated')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
            <div className="rounded-2xl bg-secondary px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{es ? 'Ánimo frecuente' : 'Top mood'}</span>
              <span className="font-semibold text-foreground truncate">{closedCycle.mood.topMood ?? '—'}</span>
            </div>
            <div className="rounded-2xl bg-secondary px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{es ? 'Energía' : 'Energy'}</span>
              <span className="font-semibold text-foreground tabular-nums">
                {closedCycle.energy.avg != null ? `${closedCycle.energy.avg}/5` : '—'}
                {comparison?.energyDelta != null && (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">({fmtDelta(comparison.energyDelta)})</span>
                )}
              </span>
            </div>
            <div className="rounded-2xl bg-secondary px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-muted-foreground">{es ? 'Sueño' : 'Sleep'}</span>
              <span className="font-semibold text-foreground tabular-nums">
                {closedCycle.sleep.avg != null ? `${closedCycle.sleep.avg} h` : '—'}
                {comparison?.sleepDelta != null && (
                  <span className="ml-1 text-xs font-normal text-muted-foreground">({fmtDelta(comparison.sleepDelta, 'h')})</span>
                )}
              </span>
            </div>
          </div>

          {closedCycle.topSymptoms.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground mr-1">
                {es ? 'Síntomas frecuentes:' : 'Frequent symptoms:'}
              </span>
              {closedCycle.topSymptoms.map((s) => (
                <span
                  key={s.key}
                  className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-foreground"
                >
                  {s.label}
                  <span className="text-muted-foreground tabular-nums">
                    {s.count}/{s.evaluatedDays}
                  </span>
                </span>
              ))}
            </div>
          )}

          {comparison?.coverageCaveat && (
            <p className="text-xs text-durazno-ink bg-durazno-soft rounded-2xl px-3.5 py-2.5">
              {comparison.coverageCaveat}
            </p>
          )}

          {patterns.length > 0 && (
            <div className="flex flex-col gap-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {es ? 'Patrones de este ciclo' : 'Patterns from this cycle'}
                </h3>
                {dismissedCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowDismissed((v) => !v)}
                    className="text-xs font-semibold text-vino hover:underline cursor-pointer"
                  >
                    {showDismissed
                      ? (es ? 'Ocultar descartados' : 'Hide dismissed')
                      : (es ? `Ver descartados (${dismissedCount})` : `Show dismissed (${dismissedCount})`)}
                  </button>
                )}
              </div>

              {visiblePatterns.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {es ? 'Descartaste los patrones de este ciclo.' : 'You dismissed the patterns from this cycle.'}
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {visiblePatterns.map((p) => {
                    const st = states[p.id];
                    return (
                      <li
                        key={p.id}
                        className="rounded-2xl border border-border bg-secondary/60 px-3.5 py-3 flex flex-wrap items-start justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground">{p.text}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{p.detail}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleSave(p.id)}
                            aria-pressed={Boolean(st?.saved)}
                            className={`min-h-8 px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                              st?.saved
                                ? 'bg-primary text-primary-foreground'
                                : 'bg-card border border-border text-foreground hover:bg-segmented'
                            }`}
                          >
                            {st?.saved ? (es ? 'Guardado' : 'Saved') : (es ? 'Guardar' : 'Save')}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDismiss(p.id)}
                            className="min-h-8 px-2.5 rounded-full text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-card transition-colors cursor-pointer"
                          >
                            {st?.dismissed ? (es ? 'Restaurar' : 'Restore') : (es ? 'Descartar' : 'Dismiss')}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          <p className="text-[11px] text-muted-foreground">
            {es
              ? 'Si editas las fechas de cualquier regla, este resumen se recalcula automáticamente.'
              : 'If you edit any period dates, this summary recalculates automatically.'}
          </p>
        </>
      )}
    </section>
  );
};

export default LastCycleSummaryCard;
