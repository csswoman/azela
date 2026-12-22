'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { pendingPhaseHabits, toPhaseKey } from '@/lib/cycle/phaseSuggestions';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  HABIT_ICON_CHOICES,
  HABIT_LINK_OPTIONS,
  HABIT_MODE_CHOICES,
  HABIT_TIME_CHOICES,
  isHabitPausedOn,
  resolveTrackingMode,
} from '@/lib/habits/habits';
import type { Habit, HabitTimeOfDay, HabitTrackingMode } from '@/types';
import type { HabitCreateInput, HabitUpdatePatch } from '@/hooks/useHabits';

type Lang = 'es' | 'en';

const PHASE_NAMES = {
  es: { menstrual: 'menstrual', follicular: 'folicular', ovulation: 'ovulatoria', luteal: 'lútea' },
  en: { menstrual: 'menstrual', follicular: 'follicular', ovulation: 'ovulatory', luteal: 'luteal' },
} as const;

const DAY_LABELS = {
  es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
  en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
} as const;

export interface HabitDialogProps {
  lang: Lang;
  existingNames: string[];
  habit?: Habit | null;
  onCreate?: (input: HabitCreateInput) => Promise<void>;
  onUpdate?: (habitId: string, patch: HabitUpdatePatch, effectiveFrom?: string) => Promise<void>;
  onPause?: (habitId: string, untilDate: string) => Promise<void>;
  onResume?: (habitId: string) => Promise<void>;
  onArchive?: (habitId: string) => Promise<void>;
  /** Legacy callback kept for backwards compatibility. */
  onAdd?: (name: string, goal: number, unit: string) => Promise<void>;
  onClose: () => void;
}

/** Shared create/edit dialog for habits, usable from Skincare and Home. */
export default function HabitDialog({
  lang,
  existingNames,
  habit = null,
  onCreate,
  onUpdate,
  onPause,
  onResume,
  onArchive,
  onAdd,
  onClose,
}: HabitDialogProps) {
  const es = lang === 'es';
  const today = toISODate(new Date());
  const isEditing = Boolean(habit);
  const defaultUnit = es ? 'veces' : 'times';

  const [name, setName] = useState(habit?.name ?? '');
  const [goal, setGoal] = useState(String(habit?.goal ?? 1));
  const [unit, setUnit] = useState(habit?.unit ?? defaultUnit);
  const [mode, setMode] = useState<HabitTrackingMode>(habit ? resolveTrackingMode(habit) : 'boolean');
  const [timeOfDay, setTimeOfDay] = useState<HabitTimeOfDay>(habit?.time_of_day ?? 'anytime');
  const [days, setDays] = useState<number[]>(habit?.days_of_week ?? []);
  const [weeklyTarget, setWeeklyTarget] = useState(String(habit?.weekly_target ?? 3));
  const [icon, setIcon] = useState(habit?.icon ?? 'star');
  const [effectiveFrom, setEffectiveFrom] = useState(habit?.effective_from ?? today);
  const [linkKey, setLinkKey] = useState(() => {
    if (!habit?.linked_activity_type) return '';
    return `${habit.linked_activity_type}:${habit.linked_activity_id ?? ''}`;
  });
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const { cycleInfo } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseKey = !isEditing && cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) })
    ? toPhaseKey(cycleInfo.phase)
    : null;
  const suggestions = phaseKey ? pendingPhaseHabits(phaseKey, existingNames) : [];

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)));
  };

  const resolveLink = () => {
    if (!linkKey) return { linked_activity_type: null, linked_activity_id: null, linked_activity_rule: null };
    const option = HABIT_LINK_OPTIONS.find((o) => `${o.type}:${o.id}` === linkKey);
    if (!option) return { linked_activity_type: null, linked_activity_id: null, linked_activity_rule: null };
    return {
      linked_activity_type: option.type,
      linked_activity_id: option.id,
      linked_activity_rule: option.rule,
    };
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving('form');
    setError(false);
    const numericGoal = Math.max(0.5, Number(goal) || 1);
    const cleanUnit = unit.trim() || defaultUnit;
    const link = resolveLink();

    try {
      if (isEditing && habit && onUpdate) {
        await onUpdate(
          habit.id,
          {
            name: name.trim(),
            goal: numericGoal,
            unit: cleanUnit,
            tracking_mode: mode,
            time_of_day: timeOfDay,
            days_of_week: days.length > 0 ? days : null,
            weekly_target: mode === 'weekly' ? Math.max(1, Math.min(7, Number(weeklyTarget) || 3)) : null,
            icon,
            ...link,
          },
          effectiveFrom || today,
        );
      } else if (onCreate) {
        await onCreate({
          name: name.trim(),
          goal: numericGoal,
          unit: cleanUnit,
          tracking_mode: mode,
          time_of_day: timeOfDay,
          days_of_week: days.length > 0 ? days : null,
          weekly_target: mode === 'weekly' ? Math.max(1, Math.min(7, Number(weeklyTarget) || 3)) : null,
          icon,
          effective_from: effectiveFrom || today,
          ...link,
        });
      } else if (onAdd) {
        await onAdd(name.trim(), numericGoal, cleanUnit);
      }
      onClose();
    } catch {
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  const addSuggested = async (key: string, n: string, g: number, u: string) => {
    setSaving(key);
    setError(false);
    try {
      if (onCreate) await onCreate({ name: n, goal: g, unit: u, tracking_mode: g > 1 ? 'quantity' : 'boolean' });
      else if (onAdd) await onAdd(n, g, u);
    } catch {
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  const handleLifecycle = async (action: 'pause' | 'resume' | 'archive') => {
    if (!habit) return;
    setSaving(action);
    setError(false);
    try {
      if (action === 'pause' && onPause) {
        const d = new Date(`${today}T12:00:00`);
        d.setDate(d.getDate() + 7);
        await onPause(habit.id, toISODate(d));
      } else if (action === 'resume' && onResume) {
        await onResume(habit.id);
      } else if (action === 'archive' && onArchive) {
        await onArchive(habit.id);
      }
      onClose();
    } catch {
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  const paused = habit ? isHabitPausedOn(habit, today) : false;
  const input = 'w-full px-4 min-h-11 bg-background border border-border rounded-xl text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary';

  const dialog = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="habit-dialog-title"
        className="bg-card border border-border rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-w-lg w-full sm:mx-4 max-h-[90dvh] overflow-y-auto scrollbar-hide flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id="habit-dialog-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">
            {isEditing ? (es ? 'Editar hábito' : 'Edit habit') : (es ? 'Añadir hábito' : 'Add habit')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={es ? 'Cerrar' : 'Close'}
            className="size-11 shrink-0 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-2xl bg-rosa-soft px-4 py-3 text-sm text-vino">
            {es ? 'No se pudo guardar el hábito. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not save the habit. Check your connection and try again.'}
          </p>
        )}

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="habit-name" className="block text-sm font-medium text-foreground mb-1">{es ? 'Nombre' : 'Name'}</label>
            <input
              id="habit-name"
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={input}
              placeholder={es ? 'ej., Caminar 20 minutos' : 'e.g., Walk 20 minutes'}
              maxLength={80}
            />
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-4">
            <div>
              <label htmlFor="habit-mode" className="block text-sm font-medium text-foreground mb-1">{es ? 'Cómo se mide' : 'Tracking mode'}</label>
              <select id="habit-mode" value={mode} onChange={(e) => setMode(e.target.value as HabitTrackingMode)} className={input}>
                {HABIT_MODE_CHOICES.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label[lang]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="habit-time" className="block text-sm font-medium text-foreground mb-1">{es ? 'Franja' : 'Time of day'}</label>
              <select id="habit-time" value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value as HabitTimeOfDay)} className={input}>
                {HABIT_TIME_CHOICES.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label[lang]}</option>
                ))}
              </select>
            </div>
          </div>

          {mode === 'weekly' && (
            <div>
              <label htmlFor="habit-weekly-target" className="block text-sm font-medium text-foreground mb-1">
                {es ? 'Días por semana (meta flexible)' : 'Days per week (flexible goal)'}
              </label>
              <input
                id="habit-weekly-target"
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(e.target.value)}
                type="number"
                min="1"
                max="7"
                inputMode="numeric"
                className={input}
              />
            </div>
          )}

          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4">
            <div>
              <label htmlFor="habit-goal" className="block text-sm font-medium text-foreground mb-1">
                {mode === 'scale' ? (es ? 'Niveles de escala' : 'Scale levels') : (es ? 'Meta diaria' : 'Daily goal')}
              </label>
              <input
                id="habit-goal"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                type="number"
                min="0.5"
                step="0.5"
                inputMode="decimal"
                className={input}
              />
            </div>
            <div>
              <label htmlFor="habit-unit" className="block text-sm font-medium text-foreground mb-1">{es ? 'Unidad' : 'Unit'}</label>
              <input
                id="habit-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className={input}
                placeholder={es ? 'ej., minutos, páginas, veces' : 'e.g., minutes, pages'}
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-foreground mb-1.5">{es ? 'Días previstos (vacío = todos)' : 'Scheduled days (empty = daily)'}</span>
            <div className="flex gap-1.5 flex-wrap">
              {DAY_LABELS[lang].map((label, idx) => {
                const dayNum = idx + 1;
                const active = days.includes(dayNum);
                return (
                  <button
                    key={dayNum}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleDay(dayNum)}
                    className={`size-10 rounded-full text-sm font-semibold transition-colors ${active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-4">
            <div>
              <label htmlFor="habit-link" className="block text-sm font-medium text-foreground mb-1">{es ? 'Vincular actividad' : 'Link activity'}</label>
              <select id="habit-link" value={linkKey} onChange={(e) => setLinkKey(e.target.value)} className={input}>
                <option value="">{es ? 'Manual (sin vínculo)' : 'Manual (unlinked)'}</option>
                {HABIT_LINK_OPTIONS.map((o) => (
                  <option key={`${o.type}:${o.id}`} value={`${o.type}:${o.id}`}>{o.label[lang]}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="habit-effective" className="block text-sm font-medium text-foreground mb-1">{es ? 'Vigente desde' : 'Effective from'}</label>
              <input id="habit-effective" type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} className={input} />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-foreground mb-1.5">{es ? 'Icono' : 'Icon'}</span>
            <div className="flex flex-wrap gap-1.5">
              {HABIT_ICON_CHOICES.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  aria-label={ic}
                  aria-pressed={icon === ic}
                  onClick={() => setIcon(ic)}
                  className={`size-10 rounded-full flex items-center justify-center transition-colors ${icon === ic ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-segmented'}`}
                >
                  <Icon name={ic} size={18} />
                </button>
              ))}
            </div>
          </div>

          <button type="submit" disabled={!name.trim() || saving !== null} className="cta-bloom min-h-11 rounded-full font-bold text-sm disabled:opacity-50">
            {saving === 'form'
              ? (es ? 'Guardando…' : 'Saving…')
              : isEditing
                ? (es ? 'Guardar cambios' : 'Save changes')
                : (es ? 'Añadir hábito' : 'Add habit')}
          </button>
        </form>

        {isEditing && habit && (
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            {paused ? (
              <button type="button" disabled={saving !== null} onClick={() => void handleLifecycle('resume')}
                className="min-h-10 rounded-full bg-muted px-4 text-sm font-semibold text-foreground hover:bg-segmented disabled:opacity-50">
                {es ? 'Reanudar' : 'Resume'}
              </button>
            ) : (
              onPause && (
                <button type="button" disabled={saving !== null} onClick={() => void handleLifecycle('pause')}
                  className="min-h-10 rounded-full bg-muted px-4 text-sm font-semibold text-foreground hover:bg-segmented disabled:opacity-50">
                  {es ? 'Pausar 7 días' : 'Pause 7 days'}
                </button>
              )
            )}
            {onArchive && (
              <button type="button" disabled={saving !== null} onClick={() => void handleLifecycle('archive')}
                className="min-h-10 rounded-full bg-rosa-soft px-4 text-sm font-semibold text-vino hover:opacity-90 disabled:opacity-50">
                {es ? 'Archivar' : 'Archive'}
              </button>
            )}
          </div>
        )}

        {phaseKey && suggestions.length > 0 && (
          <section data-phase={phaseKey} className="flex flex-col gap-3 border-t border-border pt-5" aria-labelledby="phase-habits-title">
            <div>
              <h3 id="phase-habits-title" className="text-base font-semibold text-foreground flex items-center gap-2">
                <Icon name="auto_awesome" size={18} className="text-phase" />
                {es ? `Sugeridos para tu fase ${PHASE_NAMES.es[phaseKey]}` : `Suggested for your ${PHASE_NAMES.en[phaseKey]} phase`}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{es ? 'Encajan con lo que tu cuerpo vive estos días.' : 'They fit what your body is going through these days.'}</p>
            </div>
            <ul className="flex flex-col gap-2">
              {suggestions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-phase-soft/60 px-4 py-3">
                  <Icon name={s.icon} size={20} className="text-phase shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{s.name[lang]}</p>
                    <p className="text-sm text-muted-foreground">{s.why[lang]}</p>
                  </div>
                  <button
                    type="button"
                    disabled={saving !== null}
                    onClick={() => void addSuggested(s.id, s.name[lang], s.goal, s.unit[lang])}
                    aria-label={`${es ? 'Añadir' : 'Add'} ${s.name[lang]}`}
                    className="size-11 shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-60"
                  >
                    <Icon name="add" size={20} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog;
}
