'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import type { BodyProfile } from '@/hooks/useBodyProfile';
import type { WeightGoalProgress } from '@/lib/body/goals';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { parseNum, todayLocal } from '@/features/health/pmos/shared';
import { fmtNum } from './measureText';

interface Props {
  isEn: boolean;
  goalKg: number | null;
  startKg: number | null;
  startDate: string | null;
  currentKg: number | null;
  progress: WeightGoalProgress | null;
  saveProfile: (patch: Partial<BodyProfile>) => Promise<boolean>;
  /** The profile can be saved (signed in and loaded). */
  profileAvailable: boolean;
  className?: string;
}

const link = 'min-h-11 text-sm font-semibold text-vino underline underline-offset-4 cursor-pointer';

/** From the starting weight to the goal, as a path with its first milestone. */
export const GoalPathCard: React.FC<Props> = ({ isEn, goalKg, startKg, startDate, currentKg, progress, saveProfile, profileAvailable, className = '' }) => {
  const id = useId();
  const [editing, setEditing] = useState<'goal' | 'start' | null>(null);
  const kg = (n: number) => `${fmtNum(n, isEn)} kg`;
  const milestone = progress?.firstMilestoneKg ?? null;

  const title = !goalKg
    ? isEn ? 'Choose a goal that works for you' : 'Elige una meta que te sirva a ti'
    : !progress
      ? isEn ? `Your goal: ${kg(goalKg)}` : `Tu meta: ${kg(goalKg)}`
      : progress.reached
        ? isEn ? 'You reached your goal' : 'Llegaste a tu meta'
        : milestone != null && !progress.firstMilestoneReached
          ? isEn ? `You are ${kg(Math.round((currentKg! - milestone) * 10) / 10)} from your first milestone` : `Estás a ${kg(Math.round((currentKg! - milestone) * 10) / 10)} de tu primer hito`
          : isEn ? `${kg(progress.remaining)} to go` : `Te quedan ${kg(progress.remaining)} por recorrer`;
  const text = !goalKg
    ? startKg
      ? isEn
        ? `Losing 5% (${kg(Math.round(startKg * 0.95))} for you) can already improve cycles and insulin. You can start there.`
        : `Bajar un 5 % (${kg(Math.round(startKg * 0.95))} en tu caso) ya puede mejorar los ciclos y la insulina. Puedes empezar por ahí.`
      : isEn ? 'Log your weight and set the goal you want to reach.' : 'Registra tu peso y define la meta a la que quieres llegar.'
    : !progress
      ? currentKg == null ? (isEn ? 'Log your weight to see your progress.' : 'Registra tu peso para ver tu avance.') : ''
      : milestone != null
        ? progress.firstMilestoneReached
          ? isEn ? `You passed ${kg(milestone)}, 5% less. That is when cycles and insulin start to improve.` : `Pasaste los ${kg(milestone)}, un 5 % menos. Ahí es cuando los ciclos y la insulina empiezan a mejorar.`
          : isEn ? `Losing 5% (${kg(milestone)}) can already improve your cycles and insulin. Then ${kg(progress.remaining)} in all to your goal.` : `Bajar un 5 % (${kg(milestone)}) ya puede mejorar tus ciclos y tu insulina. Hasta tu meta quedan ${kg(progress.remaining)} en total.`
        : isEn ? 'Each entry helps you see it more clearly.' : 'Cada registro te ayuda a verlo con claridad.';

  return (
    <section aria-labelledby={id} className={`rounded-card bg-card p-5 sm:p-6 min-w-0 flex flex-col gap-4 ${className}`}>
      <div>
        <h2 id={id} className="text-xl font-semibold leading-tight tracking-tight text-foreground text-balance tabular-nums">{title}</h2>
        {text && <p className="mt-1.5 text-sm text-muted-foreground text-pretty tabular-nums">{text}</p>}
      </div>
      {progress && startKg && goalKg && currentKg != null ? (
        <Path isEn={isEn} start={startKg} goal={goalKg} current={currentKg} progress={progress} />
      ) : !goalKg ? (
        <>
          <svg viewBox={`0 0 ${W} 180`} aria-hidden="true" className="my-auto block h-auto w-full max-h-40">
            <path d={ROAD} fill="none" stroke="var(--rosa)" strokeWidth="7" strokeLinecap="round" strokeDasharray="1 18" />
          </svg>
          <button type="button" onClick={() => setEditing('goal')} className="self-start inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover transition-colors cursor-pointer">
            <Icon name="flag" size={18} />{isEn ? 'Set a goal' : 'Definir meta'}
          </button>
        </>
      ) : null}
      {(goalKg || profileAvailable) && (
        <div className="mt-auto flex flex-wrap gap-x-5">
          {goalKg && <button type="button" onClick={() => setEditing('goal')} className={link}>{isEn ? 'Change my goal' : 'Cambiar mi meta'}</button>}
          {profileAvailable && (
            <button type="button" onClick={() => setEditing('start')} className={link}>
              {startKg ? (isEn ? 'Change starting weight' : 'Cambiar peso inicial') : (isEn ? 'Set a starting weight' : 'Indicar peso inicial')}
            </button>
          )}
        </div>
      )}
      {editing && <WeightDialog key={editing} what={editing} isEn={isEn} goalKg={goalKg} startKg={startKg} startDate={startDate} saveProfile={saveProfile} onClose={() => setEditing(null)} />}
    </section>
  );
};

const ROAD = 'M20 152C90 152 92 64 168 66S262 158 344 140 432 32 540 30';
const W = 560;

const Path: React.FC<{ isEn: boolean; start: number; goal: number; current: number; progress: WeightGoalProgress }> = ({ isEn, start, goal, current, progress }) => {
  const road = useRef<SVGPathElement>(null);
  const [geo, setGeo] = useState<{ width: number; at: (share: number) => { x: number; y: number } } | null>(null);
  useEffect(() => {
    const path = road.current;
    const svg = path?.ownerSVGElement;
    if (!path || !svg) return;
    const length = path.getTotalLength();
    const at = (share: number) => path.getPointAtLength(length * share);
    const measure = () => setGeo({ width: svg.clientWidth || W, at });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    return () => ro.disconnect();
  }, []);

  const share = progress.percent / 100;
  const milestone = progress.firstMilestoneKg;
  const kg = (n: number) => `${fmtNum(n, isEn)} kg`;
  // Text keeps its size on small screens although the drawing shrinks.
  const scale = geo ? Math.max(1, W / geo.width) : 1;
  const label = (x: number, y: number, name: string, value: string, anchor: 'start' | 'end' = 'start') => (
    <text x={x} y={y} textAnchor={anchor} style={{ fontSize: 14 * scale }} className="fill-muted-foreground tabular-nums">
      {name}<tspan x={x} dy="1.2em" className="fill-foreground font-semibold">{value}</tspan>
    </text>
  );
  const now = geo?.at(share);
  // Going down the hill the free space is under it, on the left; near the goal, also on the left.
  const nowOnLeft = (share > 0.33 && share < 0.62) || share > 0.85;
  const end = geo?.at(1);
  const first = geo && milestone != null ? geo.at((start - milestone) / (start - goal)) : null;

  return (
    <svg
      viewBox={`0 0 ${W} ${Math.round(168 + 34 * scale)}`}
      role="img"
      aria-label={isEn
        ? `Path from ${kg(start)} to ${kg(goal)}. Now ${kg(current)}, ${progress.percent}% of the way.`
        : `Camino de ${kg(start)} a ${kg(goal)}. Ahora ${kg(current)}, ${progress.percent} % del recorrido.`}
      className="block h-auto w-full overflow-visible"
    >
      <path ref={road} d={ROAD} fill="none" stroke="var(--border-separator)" strokeWidth="16" strokeLinecap="round" />
      {share > 0 && <path d={ROAD} fill="none" stroke="var(--rosa)" strokeWidth="16" strokeLinecap="round" pathLength={100} strokeDasharray={`${progress.percent} 200`} />}
      {end && (
        <>
          <circle cx={end.x} cy={end.y} r="20" fill="var(--verde)" />
          <Icon name="flag" size={22} x={end.x - 11} y={end.y - 11} weight="bold" className="text-white dark:text-[#2A1A22]" />
          {label(556, end.y + 26 + 14 * scale, isEn ? 'Goal' : 'Meta', kg(goal), 'end')}
        </>
      )}
      {first && milestone != null && (
        <>
          <circle cx={first.x} cy={first.y} r="9" fill="var(--card)" stroke="var(--verde)" strokeWidth="5" />
          {label(first.x + 18, first.y - 14 * scale - 18, isEn ? 'First milestone' : 'Primer hito', kg(milestone))}
        </>
      )}
      {now && (
        <>
          {label(now.x + (nowOnLeft ? -24 : 22), now.y + 18 * scale + 6, isEn ? 'Now' : 'Ahora', kg(current), nowOnLeft ? 'end' : 'start')}
          {share > 0.4 && label(4, 152 + 14 * scale + 14, isEn ? 'Start' : 'Inicio', kg(start))}
          <circle cx={now.x} cy={now.y} r="15" fill="var(--foreground)" />
          <circle cx={now.x} cy={now.y} r="6" fill="var(--card)" />
        </>
      )}
    </svg>
  );
};

const field = 'mt-1.5 block w-full min-h-12 rounded-2xl bg-secondary px-4 text-base text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-primary';

const WeightDialog: React.FC<{
  what: 'goal' | 'start'; isEn: boolean; goalKg: number | null; startKg: number | null; startDate: string | null;
  saveProfile: Props['saveProfile']; onClose: () => void;
}> = ({ what, isEn, goalKg, startKg, startDate, saveProfile, onClose }) => {
  const isGoal = what === 'goal';
  const [draft, setDraft] = useState(String((isGoal ? goalKg : startKg) ?? ''));
  const [date, setDate] = useState(startDate ?? todayLocal());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const save = async (patch: Partial<BodyProfile>, failed: string) => {
    setError(null);
    setBusy(true);
    const ok = await saveProfile(patch);
    setBusy(false);
    if (ok) onClose();
    else setError(failed);
  };
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const value = parseNum(draft);
    if (value == null || value < 30 || value > 250 || (!isGoal && !date)) {
      setError(isGoal
        ? isEn ? 'Enter a weight between 30 and 250 kg.' : 'Escribe un peso entre 30 y 250 kg.'
        : isEn ? 'Enter a weight between 30 and 250 kg and a date.' : 'Escribe un peso entre 30 y 250 kg y una fecha.');
      return;
    }
    if (isGoal) void save({ goalWeightKg: value }, isEn ? 'Could not save your goal. Check your session and try again.' : 'No se pudo guardar tu meta. Revisa tu sesión e inténtalo de nuevo.');
    else void save({ startWeightKg: value, startDate: date }, isEn ? 'Could not save your starting weight.' : 'No se pudo guardar tu peso inicial.');
  };

  return (
    <Dialog title={isGoal ? (isEn ? 'Your weight goal' : 'Tu meta de peso') : isEn ? 'Your starting weight' : 'Tu peso inicial'} size="sm" initialFocusRef={input} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="text-sm font-semibold text-foreground">
          {isGoal ? (isEn ? 'Goal weight (kg)' : 'Peso meta (kg)') : isEn ? 'Starting weight (kg)' : 'Peso inicial (kg)'}
          <input ref={input} inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={isGoal && startKg ? String(Math.round(startKg * 0.95)) : ''} className={field} />
        </label>
        {!isGoal && (
          <label className="text-sm font-semibold text-foreground">
            {isEn ? 'Date' : 'Fecha'}
            <input type="date" max={todayLocal()} value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <button type="submit" disabled={busy} className="min-h-12 rounded-full bg-primary font-semibold text-primary-foreground hover:bg-primary-hover transition-colors cursor-pointer disabled:opacity-50">
          {isGoal ? (isEn ? 'Save goal' : 'Guardar meta') : isEn ? 'Save start' : 'Guardar inicio'}
        </button>
        {isGoal && goalKg && (
          <button type="button" disabled={busy} onClick={() => void save({ goalWeightKg: null }, isEn ? 'Could not remove your goal.' : 'No se pudo quitar tu meta.')} className="min-h-11 self-center text-sm font-semibold text-destructive hover:underline underline-offset-4 cursor-pointer">
            {isEn ? 'Remove goal' : 'Quitar meta'}
          </button>
        )}
      </form>
    </Dialog>
  );
};
