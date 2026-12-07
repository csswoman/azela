'use client';
import React, { useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { PHASE_STYLE } from '@/features/cycle/patterns/phaseStyle';
import type { Medication, MedicationLog } from '@/hooks/useMedications';
import {
  adherence, currentStreak, daySummary, dosesOn, findLog, formatTakenLabel, instructionLabel, monthGrid, parseLocalDate, toLocalISO,
  type DayStatus,
} from '@/lib/medications/schedule';
import {
  CYCLE_PHASE_LABELS, locateSideEffectCycle, type SideEffectCycleInput, type SideEffectCycleLocation,
} from '@/lib/pmos/sideEffects';

type Lang = 'es' | 'en';

const T = {
  es: {
    title: 'Calendario de tomas', all: 'Todas', month: 'Este mes', streak: 'Racha', days: (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`,
    prev: 'Mes anterior', next: 'Mes siguiente', weekdays: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
    legend: { full: 'Todas tomadas', partial: 'Incompleto', missed: 'No tomada', future: 'Programada' } as Record<string, string>,
    phases: { menstrual: 'Menstrual', follicular: 'Folicular', ovulation: 'Ovulación', luteal: 'Lútea' },
    nothing: 'No había tomas programadas este día.', future: 'Aún no llega este día.', taken: 'Tomada', notTaken: 'No tomada',
    markTaken: 'Marcar tomada', undo: 'Deshacer',
    cycleDay: (d: number) => `Día ${d}`,
    cycleDayFull: (d: number) => `Día ${d} del ciclo`,
    toggleError: 'No se pudo actualizar la toma. Inténtalo de nuevo.',
  },
  en: {
    title: 'Intake calendar', all: 'All', month: 'This month', streak: 'Streak', days: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
    prev: 'Previous month', next: 'Next month', weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    legend: { full: 'All taken', partial: 'Incomplete', missed: 'Missed', future: 'Scheduled' } as Record<string, string>,
    phases: { menstrual: 'Menstrual', follicular: 'Follicular', ovulation: 'Ovulation', luteal: 'Luteal' },
    nothing: 'No intakes were scheduled this day.', future: 'This day has not arrived yet.', taken: 'Taken', notTaken: 'Not taken',
    markTaken: 'Mark taken', undo: 'Undo',
    cycleDay: (d: number) => `Day ${d}`,
    cycleDayFull: (d: number) => `Cycle day ${d}`,
    toggleError: 'Could not update this dose. Please try again.',
  },
};

const CELL: Record<DayStatus, string> = {
  full: 'bg-leaf text-card',
  partial: 'bg-sun/80 text-foreground',
  missed: 'bg-destructive/15 text-destructive',
  pending: 'bg-secondary text-foreground',
  future: 'bg-transparent text-foreground',
  none: 'bg-transparent text-muted-foreground/60',
};

interface Props {
  lang: Lang;
  medications: Medication[];
  logs: MedicationLog[];
  today: string;
  view: { year: number; month: number };
  onMonth: (year: number, month: number) => void;
  onToggle: (medId: string, time: string, taken: boolean, date: string) => Promise<void> | void;
  cycleCtx?: SideEffectCycleInput | null;
}

export const MedicationCalendar: React.FC<Props> = ({ lang, medications, logs, today, view, onMonth, onToggle, cycleCtx }) => {
  const t = T[lang];
  const [filter, setFilter] = useState<string>('all');
  const [selected, setSelected] = useState<string>(today);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [toggleError, setToggleError] = useState(false);
  const meds = filter === 'all' ? medications : medications.filter((m) => m.id === filter);

  const weeks = useMemo(() => monthGrid(view.year, view.month), [view]);
  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { month: 'long', year: 'numeric' });
  const from = toLocalISO(new Date(view.year, view.month, 1));
  const to = toLocalISO(new Date(view.year, view.month + 1, 0));
  const stats = adherence(meds, logs, from, to, today);
  const streak = currentStreak(meds, logs, today);
  const isCurrentMonth = today.startsWith(from.slice(0, 7));

  const cycleMap = useMemo(() => {
    const map = new Map<string, SideEffectCycleLocation | null>();
    if (!cycleCtx) return map;
    for (const week of weeks) {
      for (const date of week) {
        if (date && date <= today) {
          map.set(date, locateSideEffectCycle(date, cycleCtx));
        }
      }
    }
    return map;
  }, [cycleCtx, weeks, today]);

  const hasAnyCyclePhase = useMemo(
    () => Array.from(cycleMap.values()).some((loc) => loc?.phase != null),
    [cycleMap],
  );

  const selectedCycle = useMemo(() => {
    if (selected > today) return null;
    if (cycleMap.has(selected)) return cycleMap.get(selected) ?? null;
    return cycleCtx ? locateSideEffectCycle(selected, cycleCtx) : null;
  }, [cycleCtx, cycleMap, selected, today]);

  const selectedDoses = dosesOn(meds, selected);
  const selectedLabel = parseLocalDate(selected).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <section className="bg-card rounded-2xl border border-border shadow-sm p-5 sm:p-6 flex flex-col gap-5" aria-labelledby="med-cal-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="med-cal-title" className="text-foreground font-bold text-lg flex items-center gap-2">
          <Icon name="calendar_month" size={22} className="text-primary" /> {t.title}
        </h2>
        <div className="flex gap-4 text-sm">
          {stats.pct !== null && (
            <div className="text-right">
              <p className="text-muted-foreground text-xs">{isCurrentMonth ? t.month : monthLabel}</p>
              <p className="font-bold text-foreground">{stats.pct}% <span className="font-normal text-muted-foreground text-xs">({stats.taken}/{stats.total})</span></p>
            </div>
          )}
          {streak > 0 && (
            <div className="text-right">
              <p className="text-muted-foreground text-xs">{t.streak}</p>
              <p className="font-bold text-foreground flex items-center gap-1 justify-end">
                <Icon name="local_fire_department" size={16} className="text-coral" /> {t.days(streak)}
              </p>
            </div>
          )}
        </div>
      </div>

      {medications.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {[{ id: 'all', name: t.all }, ...medications].map((m) => (
            <button key={m.id} type="button" onClick={() => setFilter(m.id)} aria-pressed={filter === m.id}
              className={`min-h-10 px-3.5 rounded-full text-xs font-bold whitespace-nowrap border transition-colors ${filter === m.id ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary text-foreground border-border hover:border-primary/50'}`}>
              {m.name}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between">
        <button type="button" onClick={() => onMonth(view.year, view.month - 1)} aria-label={t.prev} className="size-10 inline-flex items-center justify-center rounded-full hover:bg-secondary text-foreground">
          <Icon name="chevron_left" size={20} />
        </button>
        <p className="font-bold text-foreground capitalize">{monthLabel}</p>
        <button type="button" onClick={() => onMonth(view.year, view.month + 1)} aria-label={t.next} className="size-10 inline-flex items-center justify-center rounded-full hover:bg-secondary text-foreground">
          <Icon name="chevron_right" size={20} />
        </button>
      </div>

      <div role="grid" className="flex flex-col gap-1.5">
        <div role="row" className="grid grid-cols-7 gap-1.5">
          {t.weekdays.map((d, i) => <span key={i} role="columnheader" className="text-center text-xs font-bold text-muted-foreground">{d}</span>)}
        </div>
        {weeks.map((week, wi) => (
          <div key={wi} role="row" className="grid grid-cols-7 gap-1.5">
            {week.map((date, di) => {
              if (!date) return <span key={di} />;
              const s = daySummary(meds, logs, date, today);
              const isToday = date === today;
              const isSel = date === selected;
              const loc = date <= today ? (cycleMap.get(date) ?? null) : null;
              const phase = loc?.phase ?? null;
              const phaseLabel = phase ? CYCLE_PHASE_LABELS[phase][lang] : null;
              return (
                <button key={date} type="button" role="gridcell" aria-selected={isSel} onClick={() => { setSelected(date); setToggleError(false); }}
                  aria-label={[
                    date,
                    s.total ? `${s.taken}/${s.total}` : '—',
                    loc ? (phaseLabel ? `${t.cycleDay(loc.cycleDay)} · ${phaseLabel}` : t.cycleDayFull(loc.cycleDay)) : null,
                  ].filter(Boolean).join(', ')}
                  className={`relative aspect-square max-h-12 w-full rounded-xl text-sm font-semibold flex flex-col items-center justify-center transition-all ${CELL[s.status]} ${isSel ? 'ring-2 ring-primary ring-offset-2 ring-offset-card' : isToday ? 'ring-2 ring-primary/40' : ''}`}>
                  <span className="leading-none">{Number(date.slice(8))}</span>
                  {phase ? (
                    <span
                      data-phase={phase}
                      className="mt-0.5 inline-flex items-center justify-center leading-none"
                      style={s.status === 'full' ? undefined : { color: 'var(--phase)' }}
                      aria-hidden="true"
                    >
                      <Icon name={PHASE_STYLE[phase].icon} size={11} />
                    </span>
                  ) : (s.status === 'future' || s.status === 'pending') ? (
                    <span className="mt-1 h-0.5 w-3 rounded-full bg-primary/60" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {(['full', 'partial', 'missed'] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5"><span className={`size-3 rounded ${CELL[k].split(' ')[0]}`} />{t.legend[k]}</span>
          ))}
          <span className="flex items-center gap-1.5"><span className="h-0.5 w-3 rounded-full bg-primary/60" />{t.legend.future}</span>
        </div>
        {hasAnyCyclePhase && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {(['menstrual', 'follicular', 'ovulation', 'luteal'] as const).map((p) => (
              <span key={p} data-phase={p} className="inline-flex items-center gap-1">
                <Icon name={PHASE_STYLE[p].icon} size={13} style={{ color: 'var(--phase)' }} />
                {t.phases[p]}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border pt-4 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-foreground capitalize">{selectedLabel}</p>
          {selectedCycle && (
            selectedCycle.phase ? (
              <span
                data-phase={selectedCycle.phase}
                className="inline-flex items-center gap-1 rounded-full bg-phase-soft px-2.5 py-1 text-xs font-semibold"
                style={{ color: 'var(--phase)' }}
              >
                <Icon name={PHASE_STYLE[selectedCycle.phase].icon} size={13} />
                {t.cycleDay(selectedCycle.cycleDay)} · {CYCLE_PHASE_LABELS[selectedCycle.phase][lang]}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                {t.cycleDayFull(selectedCycle.cycleDay)}
              </span>
            )
          )}
        </div>
        {toggleError && <p role="alert" className="text-xs text-destructive">{t.toggleError}</p>}
        {selectedDoses.length === 0 && <p className="text-sm text-muted-foreground">{t.nothing}</p>}
        {selected > today && selectedDoses.length > 0 && <p className="text-xs text-muted-foreground">{t.future}</p>}
        {selectedDoses.map(({ med, time }) => {
          const key = `${med.id}-${time}`;
          const log = findLog(logs, med.id, selected, time);
          const taken = !!log?.taken;
          const instruction = instructionLabel(med.time_instructions?.[time], lang);
          const editable = selected <= today;
          const takenLabel = taken && log?.taken_at
            ? formatTakenLabel(log.taken_at, selected, lang)
            : editable
              ? (taken ? t.taken : t.notTaken)
              : null;
          return (
            <div key={key} className="flex items-center gap-3 py-1">
              <Icon name={taken ? 'check_circle' : 'radio_button_unchecked'} size={20} weight={taken ? 'fill' : 'regular'}
                className={taken ? 'text-leaf' : 'text-muted-foreground'} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{time} · {med.name}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {[instruction, takenLabel].filter(Boolean).join(' · ')}
                </p>
              </div>
              {editable && (
                <button
                  type="button"
                  disabled={busyKey === key}
                  onClick={async () => {
                    setBusyKey(key);
                    setToggleError(false);
                    try {
                      await onToggle(med.id, time, !taken, selected);
                    } catch {
                      setToggleError(true);
                    } finally {
                      setBusyKey(null);
                    }
                  }}
                  aria-label={`${taken ? t.undo : t.markTaken} ${med.name} ${time}`}
                  className={`min-h-10 shrink-0 text-xs font-bold px-3.5 rounded-full border transition-colors disabled:opacity-50 ${taken ? 'border-border text-muted-foreground hover:text-foreground' : 'border-primary text-primary hover:bg-primary/5'}`}
                >
                  {taken ? t.undo : t.markTaken}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default MedicationCalendar;
