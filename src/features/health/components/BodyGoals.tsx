'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import type { BodyProfile } from '@/hooks/useBodyProfile';
import { FOCUS_HABITS, MIN_DAILY_CALORIES, validCalorieGoal, weightGoalProgress, type FocusHabitKey } from '@/lib/body/goals';
import { Icon } from '@/components/ui/Icon';
import { parseNum, todayLocal } from '@/features/health/pmos/shared';
import { Stepper } from './body/Stepper';
import { fmtNum } from './body/measureText';

interface BodyGoalsProps {
  isEn: boolean;
  profile: BodyProfile;
  saveProfile: (patch: Partial<BodyProfile>) => Promise<boolean>;
  /** Starting and latest weight, when there is at least one entry. */
  startKg: number | null;
  startDate: string | null;
  currentKg: number | null;
  /** The profile can be saved (signed in and loaded). */
  profileAvailable: boolean;
  /** Opens an editor from outside (e.g. the Goal tile); `n` changes on every request. */
  request?: { what: 'goal' | 'start'; n: number } | null;
}

const fieldClass =
  'w-28 min-h-11 bg-card rounded-full px-4 text-base text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary';
const linkClass = 'min-h-10 text-sm font-semibold text-vino hover:underline underline-offset-4';

export const BodyGoals: React.FC<BodyGoalsProps> = ({ isEn, profile, saveProfile, startKg, startDate, currentKg, profileAvailable, request }) => {
  const lang = isEn ? 'en' : 'es';
  const id = useId();
  const [editing, setEditing] = useState<'goal' | 'start' | null>(null);
  const [draft, setDraft] = useState('');
  const [startDraft, setStartDraft] = useState({ kg: '', date: '' });
  const [msg, setMsg] = useState<string | null>(null);
  const [calorieMsg, setCalorieMsg] = useState('');
  const sectionRef = useRef<HTMLElement>(null);
  const goalInput = useRef<HTMLInputElement>(null);
  const startInput = useRef<HTMLInputElement>(null);
  const focusOnOpen = useRef(false);

  const goal = profile.goalWeightKg;

  const openGoal = () => { setDraft(goal ? String(goal) : ''); setMsg(null); setEditing('goal'); };
  const openStart = () => { setStartDraft({ kg: String(startKg ?? ''), date: startDate ?? todayLocal() }); setMsg(null); setEditing('start'); };

  // A tile asked to edit the goal or the start: open that editor, bring it into view and focus it.
  useEffect(() => {
    if (!request) return;
    if (request.what === 'goal') openGoal(); else openStart();
    focusOnOpen.current = true;
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new request reopens the editor
  }, [request?.n]);
  useEffect(() => {
    if (!focusOnOpen.current || editing == null) return;
    focusOnOpen.current = false;
    (editing === 'goal' ? goalInput : startInput).current?.focus({ preventScroll: true });
  }, [editing]);

  const clearGoal = async () => {
    const ok = await saveProfile({ goalWeightKg: null });
    if (!ok) setMsg(isEn ? 'Could not remove your goal.' : 'No se pudo quitar tu meta.');
    else { setDraft(''); setEditing(null); }
  };
  const progress = goal && startKg && currentKg ? weightGoalProgress(startKg, currentKg, goal) : null;
  const focus = new Set(profile.focusHabits);
  const kg = (n: number) => `${fmtNum(n, isEn)} kg`;

  const saveGoal = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const value = parseNum(draft);
    if (value == null || value < 30 || value > 250) {
      setMsg(isEn ? 'Enter a weight between 30 and 250 kg.' : 'Escribe un peso entre 30 y 250 kg.');
      return;
    }
    setMsg(null);
    const ok = await saveProfile({ goalWeightKg: value });
    if (!ok) setMsg(isEn ? 'Could not save your goal. Check your session and try again.' : 'No se pudo guardar tu meta. Revisa tu sesión e inténtalo de nuevo.');
    else setEditing(null);
  };

  const saveStart = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const value = parseNum(startDraft.kg);
    if (value == null || value < 30 || value > 250 || !startDraft.date) {
      setMsg(isEn ? 'Enter a weight between 30 and 250 kg and a date.' : 'Escribe un peso entre 30 y 250 kg y una fecha.');
      return;
    }
    setMsg(null);
    const ok = await saveProfile({ startWeightKg: value, startDate: startDraft.date });
    if (!ok) setMsg(isEn ? 'Could not save your starting weight.' : 'No se pudo guardar tu peso inicial.');
    else setEditing(null);
  };

  const saveCalories = async (value: number | null) => {
    if (value !== null && !validCalorieGoal(value)) {
      setCalorieMsg(isEn
        ? 'Use at least 1,200 kcal per day. Discuss lower targets with a health professional.'
        : 'Usa al menos 1.200 kcal al día. Consulta metas menores con un profesional de salud.');
      return;
    }
    const ok = await saveProfile({ calorieGoal: value });
    setCalorieMsg(ok ? '' : (isEn ? 'Could not save the goal.' : 'No se pudo guardar la meta.'));
  };

  const toggleFocus = (key: FocusHabitKey) => {
    const next = focus.has(key) ? profile.focusHabits.filter((k) => k !== key) : [...profile.focusHabits, key];
    void saveProfile({ focusHabits: next });
  };

  /** Position (0–100) of a weight on the start → goal bar. */
  const at = (w: number) => (startKg && goal ? Math.max(0, Math.min(100, ((startKg - w) / (startKg - goal)) * 100)) : 0);

  return (
    <section ref={sectionRef} aria-labelledby={`${id}-title`} className="bg-card rounded-3xl p-5 sm:p-7 flex flex-col gap-6 min-w-0 scroll-mt-6">
      <h2 id={`${id}-title`} className="text-foreground text-xl font-semibold tracking-tight">
        {isEn ? 'My goals' : 'Mis metas'}
      </h2>

      {/* Weight goal */}
      <div className="rounded-2xl bg-secondary p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h3 className="flex items-center gap-2.5 text-base font-semibold text-foreground">
            <Icon name="flag" size={20} weight="regular" className="text-vino" />
            {isEn ? 'Weight goal' : 'Meta de peso'}
          </h3>
          {progress && editing == null && (
            <p className="text-sm text-muted-foreground tabular-nums">
              {progress.reached
                ? (isEn ? 'Goal reached' : 'Meta alcanzada')
                : (isEn ? `${kg(progress.remaining)} to go` : `${kg(progress.remaining)} por recorrer`)}
            </p>
          )}
        </div>

        {editing === 'start' ? (
          <form onSubmit={saveStart} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">
              {isEn ? 'Starting weight (kg)' : 'Peso inicial (kg)'}
              <input ref={startInput} inputMode="decimal" value={startDraft.kg} onChange={(e) => setStartDraft((d) => ({ ...d, kg: e.target.value }))} className={fieldClass} />
            </label>
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">
              {isEn ? 'Date' : 'Fecha'}
              <input type="date" max={todayLocal()} value={startDraft.date} onChange={(e) => setStartDraft((d) => ({ ...d, date: e.target.value }))} className={`${fieldClass} w-44`} />
            </label>
            <button type="submit" className="min-h-11 px-5 rounded-full bg-vino text-card text-sm font-semibold hover:opacity-90">
              {isEn ? 'Save start' : 'Guardar inicio'}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="min-h-11 px-3 text-sm text-muted-foreground hover:text-foreground">
              {isEn ? 'Cancel' : 'Cancelar'}
            </button>
          </form>
        ) : editing === 'goal' || !goal ? (
          <form onSubmit={saveGoal} className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm text-muted-foreground">
              {isEn ? 'Goal weight (kg)' : 'Peso meta (kg)'}
              <input
                ref={goalInput}
                inputMode="decimal"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={startKg ? String(Math.round(startKg * 0.95)) : ''}
                className={fieldClass}
              />
            </label>
            <button type="submit" className="min-h-11 px-5 rounded-full bg-vino text-card text-sm font-semibold hover:opacity-90">
              {isEn ? 'Save goal' : 'Guardar meta'}
            </button>
            {goal && (
              <>
                <button type="button" onClick={() => setEditing(null)} className="min-h-11 px-3 text-sm text-muted-foreground hover:text-foreground">
                  {isEn ? 'Cancel' : 'Cancelar'}
                </button>
                <button type="button" onClick={() => void clearGoal()} className="min-h-11 px-3 text-sm text-destructive hover:underline underline-offset-4">
                  {isEn ? 'Remove goal' : 'Quitar meta'}
                </button>
              </>
            )}
            {!goal && startKg && (
              <p className="basis-full rounded-xl bg-verde-soft px-4 py-3 text-sm text-foreground text-pretty">
                {isEn
                  ? `Tip: losing 5% (${kg(Math.round(startKg * 0.95))} for you) already improves cycles and insulin. Start there.`
                  : `Tip: bajar un 5 % (${kg(Math.round(startKg * 0.95))} en tu caso) ya mejora los ciclos y la insulina. Empieza por ahí.`}
              </p>
            )}
          </form>
        ) : progress && startKg ? (
          <>
            <div className="flex flex-col gap-2">
              <div
                className="relative h-2.5 rounded-full bg-card"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress.percent}
                aria-valuetext={isEn ? `${progress.percent}% of the way, now ${kg(currentKg!)}` : `${progress.percent} % del camino, ahora ${kg(currentKg!)}`}
                aria-label={isEn ? 'Progress toward goal weight' : 'Avance hacia tu peso meta'}
              >
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress.percent}%` }} />
                {progress.firstMilestoneKg != null && (
                  <span
                    aria-hidden
                    className="absolute -top-1.5 h-[1.375rem] w-0.5 -translate-x-1/2 rounded-full bg-verde"
                    style={{ left: `${at(progress.firstMilestoneKg)}%` }}
                  />
                )}
                <span
                  aria-hidden
                  className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-card"
                  style={{ left: `${progress.percent}%` }}
                />
              </div>
              <div className="flex justify-between gap-2 text-sm text-muted-foreground tabular-nums">
                <span>{isEn ? 'Start' : 'Inicio'} {kg(startKg)}</span>
                {progress.firstMilestoneKg != null ? (
                  <span className="font-semibold text-leaf text-center">{isEn ? 'First milestone' : 'Primer hito'} {kg(progress.firstMilestoneKg)}</span>
                ) : (
                  <span className="font-semibold text-foreground text-center">{isEn ? 'Now' : 'Ahora'} {kg(currentKg!)}</span>
                )}
                <span className="text-right">{isEn ? 'Goal' : 'Meta'} {kg(goal)}</span>
              </div>
            </div>
            {progress.firstMilestoneKg != null && (
              <p className="rounded-xl bg-verde-soft px-4 py-3 text-sm text-foreground text-pretty">
                {progress.firstMilestoneReached
                  ? (isEn
                      ? `You passed the first milestone (${kg(progress.firstMilestoneKg)}, 5% less). That is when cycles and insulin start to improve.`
                      : `Pasaste el primer hito (${kg(progress.firstMilestoneKg)}, 5 % menos). Ahí es cuando los ciclos y la insulina empiezan a mejorar.`)
                  : (isEn
                      ? `Losing 5% (${kg(progress.firstMilestoneKg)}) can already improve your cycles and insulin.`
                      : `Bajar un 5 % (${kg(progress.firstMilestoneKg)}) ya puede mejorar tus ciclos y tu insulina.`)}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {isEn ? `Goal: ${kg(goal)}. Log your weight to see your progress.` : `Meta: ${kg(goal)}. Registra tu peso para ver tu avance.`}
          </p>
        )}

        {editing == null && (goal || profileAvailable) && (
          <div className="flex flex-wrap gap-x-5">
            {goal && (
              <button type="button" onClick={openGoal} className={linkClass}>
                {isEn ? 'Change my goal' : 'Cambiar mi meta'}
              </button>
            )}
            {profileAvailable && (
              <button
                type="button"
                onClick={openStart}
                className={linkClass}
              >
                {startKg ? (isEn ? 'Change starting weight' : 'Cambiar peso inicial') : (isEn ? 'Set a starting weight' : 'Indicar peso inicial')}
              </button>
            )}
          </div>
        )}
        {msg && <p role="status" className="text-sm text-destructive">{msg}</p>}
      </div>

      {/* Daily energy goal */}
      <div className="flex flex-col gap-1">
        <Stepper
          layout="split"
          label={isEn ? 'Daily energy goal' : 'Meta diaria de energía'}
          hint={isEn ? 'optional' : 'opcional'}
          name={isEn ? 'energy goal' : 'Meta de energía'}
          value={profile.calorieGoal ?? null}
          onChange={(v) => void saveCalories(v)}
          step={50}
          min={MIN_DAILY_CALORIES}
          max={4000}
          startValue={1800}
          clearBelowMin
          emptyLabel={isEn ? 'No goal' : 'Sin meta'}
          unit="kcal"
          decimals={0}
          isEn={isEn}
        />
        {calorieMsg && <p role="status" className="text-sm text-destructive text-right">{calorieMsg}</p>}
      </div>

      {/* Habit goals */}
      <div className="flex flex-col gap-3">
        <h3 className="text-base font-semibold text-foreground">{isEn ? 'Habits I want to build' : 'Hábitos que quiero construir'}</h3>
        <div role="group" aria-label={isEn ? 'Habit goals' : 'Metas de hábitos'} className="flex flex-wrap gap-2">
          {FOCUS_HABITS.map((h) => {
            const on = focus.has(h.key);
            return (
              <button
                key={h.key}
                type="button"
                aria-pressed={on}
                title={h.why[lang]}
                onClick={() => toggleFocus(h.key)}
                className={`min-h-11 px-4 rounded-full text-sm font-semibold inline-flex items-center gap-2 border transition-colors ${
                  on ? 'bg-rosa-soft text-vino border-rosa/50' : 'bg-transparent text-muted-foreground border-border hover:text-foreground hover:bg-secondary'
                }`}
              >
                <Icon name={on ? 'check' : h.icon} size={16} weight="bold" />
                {h.label[lang]}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
