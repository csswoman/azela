'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { useDialogBehavior } from '@/components/ui/useDialogBehavior';
import { useLanguage } from '@/i18n/LanguageContext';
import { programExerciseDisplayName } from '@/data/exerciseNamesEs';
import type { ExerciseItem } from './ProgramsExplorer';
import { Glyph, ProgressRing, onSolid, stage } from './movement/ui';
import { stillOf } from '@/lib/exercise/bodyParts';

export interface SetState { reps: number | null; weight: number | null; done: boolean }
export type FinishConfirm = null | 'empty' | 'partial' | 'ready';

interface Props {
  programName: string;
  eyebrowPrefix?: string | null;
  routineName: string;
  estimatedMinutes: number;
  exercises: ExerciseItem[];
  /** Sets of every exercise, same order as `exercises`. */
  sets: SetState[][];
  /** Optional previous session sets per exercise, shown as reference without marking done. */
  previousSets?: ({ reps: number | null; weight: number | null }[] | null)[];
  /** Optional callback to adjust rest seconds for an exercise. */
  onRestChange?: (idx: number, seconds: number) => void;
  currentIdx: number;
  elapsed: number;
  paused: boolean;
  canLog: boolean;
  lightMode?: boolean;
  confirm: FinishConfirm;
  loggedCount: number;
  finishMinutes: string;
  finishNote: string | null;
  saving: boolean;
  renderMedia: (exercise: ExerciseItem) => React.ReactNode;
  onSetsChange: (idx: number, rows: SetState[]) => void;
  onSelect: (idx: number) => void;
  onTogglePause: () => void;
  onClose: () => void;
  onDiscard?: () => void;
  onFinish: () => void;
  onKeepTraining: () => void;
  onConfirm: () => void;
  onFinishMinutes: (v: string) => void;
}

const fmtClock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
const STEP_WEIGHT = 2.5;

const Stepper: React.FC<{ value: number | null; label: string; step: number; min?: number; onChange: (v: number | null) => void }> = ({ value, label, step, onChange }) => (
  <div className="flex items-center justify-between rounded-full bg-card p-1 min-w-0">
    <button type="button" aria-label={`${label} −`} onClick={() => onChange(value == null || value - step <= 0 ? null : value - step)} className="size-8 sm:size-10 shrink-0 rounded-full bg-secondary flex items-center justify-center cursor-pointer">
      <span aria-hidden className="material-symbols-outlined text-base">remove</span>
    </button>
    <span className="flex-1 text-center text-[15px] font-semibold tabular-nums whitespace-nowrap">{value ?? '—'}</span>
    <button type="button" aria-label={`${label} +`} onClick={() => onChange((value ?? 0) + step)} className="size-8 sm:size-10 shrink-0 rounded-full bg-secondary flex items-center justify-center cursor-pointer">
      <span aria-hidden className="material-symbols-outlined text-base">add</span>
    </button>
  </div>
);

const Thumb: React.FC<{ ex: ExerciseItem }> = ({ ex }) => {
  const src = ex.videoUrl || ex.fallbackVideoUrl || ex.imageUrl;
  const [failed, setFailed] = React.useState(false);
  const still = stillOf(src) ?? src;
  const isImage = !!still && /\.(gif|webp|jpg)(\?|$)/.test(still);
  return (
    <span className={`grid place-items-center size-full overflow-hidden rounded-[inherit] text-[#4A1B30] ${stage}`}>
      {!still || failed ? <Glyph name="fitness_center" className="!text-2xl" /> : isImage
        ? <img src={still} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="block size-full object-cover mix-blend-multiply" />
        : <video src={`${still}#t=0.1`} muted playsInline preload="metadata" aria-hidden onError={() => setFailed(true)} className="block size-full object-cover" />}
    </span>
  );
};

/** Full-screen workout in progress: exercise tabs, media and per-set logging. */
export const WorkoutPlayer: React.FC<Props> = (p) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const ex = p.exercises[p.currentIdx];
  const rows = p.sets[p.currentIdx] ?? [];
  const name = (e: ExerciseItem) => programExerciseDisplayName(e, language);
  const totalSets = p.sets.reduce((n, r) => n + r.length, 0);
  const doneSets = p.sets.reduce((n, r) => n + r.filter((s) => s.done).length, 0);
  const remaining = Math.max(0, Math.round(p.estimatedMinutes - p.elapsed / 60));
  const next = p.exercises[p.currentIdx + 1];
  const last = p.currentIdx === p.exercises.length - 1;
  const currentSet = rows.findIndex((s) => !s.done);
  const [restLeft, setRestLeft] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (restLeft == null || restLeft <= 0 || p.paused) return;
    const id = setTimeout(() => setRestLeft((r) => (r && r > 1 ? r - 1 : null)), 1000);
    return () => clearTimeout(id);
  }, [restLeft, p.paused]);
  const update = (i: number, patch: Partial<SetState>) => {
    if (patch.done && ex?.restSeconds && ex.restSeconds > 0) setRestLeft(ex.restSeconds);
    p.onSetsChange(p.currentIdx, rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  };
  const circle = 'size-11 rounded-full bg-card text-foreground flex items-center justify-center shrink-0 cursor-pointer hover:bg-secondary';
  const eyebrow = p.eyebrowPrefix === null ? p.programName : `${p.eyebrowPrefix ?? (isEn ? 'Program' : 'Programa')}: ${p.programName}`;

  const panelRef = React.useRef<HTMLDivElement>(null);
  useDialogBehavior(panelRef, p.onClose);

  return (
    <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`${p.programName}: ${p.routineName}`} className="fixed inset-0 z-50 bg-background overflow-y-auto outline-none">
      <div className="sticky top-0 z-10 bg-background">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5">
          <button type="button" onClick={p.onClose} aria-label={isEn ? 'Back to catalog (session stays in progress)' : 'Volver al catálogo (la sesión sigue en curso)'} className={circle}>
            <span aria-hidden className="material-symbols-outlined text-xl">close</span>
          </button>
          <div className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full">
            <p className="text-sm font-semibold text-verde-ink truncate">{eyebrow}</p>
            <h2 className="text-base sm:text-lg font-semibold text-foreground leading-snug sm:truncate">{p.routineName}</h2>
          </div>
          <span role="progressbar" aria-valuemin={0} aria-valuemax={totalSets} aria-valuenow={doneSets} aria-label={isEn ? 'Sets completed' : 'Series completadas'} className="max-sm:ml-auto">
            <ProgressRing value={doneSets} goal={Math.max(1, totalSets)} width={11} className="size-12"><span className="text-xs font-semibold tabular-nums">{doneSets}/{totalSets}</span></ProgressRing>
          </span>
          <div className="text-right leading-tight">
            {/* Decorative: a live region ticking every second would flood screen readers. */}
            <p aria-hidden className="text-xl sm:text-3xl font-semibold tabular-nums tracking-tight">{fmtClock(p.elapsed)}</p>
            <p className="text-xs text-muted-foreground max-sm:hidden">{isEn ? `About ${remaining} min left` : `Quedan unos ${remaining} min`}</p>
          </div>
          <button type="button" onClick={p.onTogglePause} aria-pressed={p.paused} aria-label={p.paused ? (isEn ? 'Resume' : 'Reanudar') : (isEn ? 'Pause' : 'Pausar')} className={circle}>
            <span aria-hidden className="material-symbols-outlined text-xl">{p.paused ? 'play_arrow' : 'pause'}</span>
          </button>
          <button type="button" onClick={p.onFinish} className="min-h-10 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover cursor-pointer">
            {p.canLog ? (isEn ? 'Finish' : 'Terminar') : (isEn ? 'Exit' : 'Salir')}
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-col gap-4 pb-16">
        <ol className="flex gap-3 overflow-x-auto scrollbar-hide -mx-1.5 p-1.5" aria-label={isEn ? 'Routine progress' : 'Progreso de la rutina'}>
          {p.exercises.map((e, i) => {
            const current = i === p.currentIdx;
            const rowsOf = p.sets[i] ?? [];
            const nDone = rowsOf.filter((s) => s.done).length;
            const all = rowsOf.length > 0 && nDone === rowsOf.length;
            return (
              <li key={e.id || i} className="shrink-0 w-20 sm:w-24">
                <button type="button" onClick={() => p.onSelect(i)} aria-current={current ? 'step' : undefined} aria-label={`${name(e)}, ${nDone} ${isEn ? 'of' : 'de'} ${rowsOf.length} ${isEn ? 'sets' : 'series'}`} className="block w-full text-center cursor-pointer">
                  <span className={`relative block aspect-square rounded-3xl ${current ? 'ring-[3px] ring-rosa ring-offset-[3px] ring-offset-background' : ''}`}>
                    <Thumb ex={e} />
                    {all && <span aria-hidden className="absolute inset-0 rounded-[inherit] grid place-items-center bg-[#4F6B3A]/65 text-white"><Glyph name="check" className="!text-3xl" /></span>}
                  </span>
                  <span aria-hidden className="mt-2.5 flex justify-center gap-1">
                    {rowsOf.map((s, k) => <span key={k} className={`size-2 rounded-full ${s.done ? 'bg-rosa' : 'bg-rosa/25'}`} />)}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        {ex && (
          <div className="bg-card rounded-[32px] overflow-hidden grid md:grid-cols-[1.05fr_1fr]">
            <div className={`relative min-h-72 md:min-h-[26rem] ${stage}`}>
              {p.renderMedia(ex)}
              <span className="absolute top-3 left-3 rounded-full bg-white text-[#4A1B30] px-3.5 py-1.5 text-sm font-semibold">
                {isEn ? `Exercise ${p.currentIdx + 1} of ${p.exercises.length}` : `Ejercicio ${p.currentIdx + 1} de ${p.exercises.length}`}
              </span>
            </div>
            <div className="p-5 sm:p-6 flex flex-col gap-3">
              <h3 className="text-2xl font-semibold tracking-tight">{name(ex)}</h3>
              <p className="text-sm font-semibold text-vino tabular-nums">{ex.sets} {ex.sets === 1 ? (isEn ? 'set' : 'serie') : (isEn ? 'sets' : 'series')} × {ex.reps}, {isEn ? 'rest' : 'descanso'} {ex.restSeconds} s</p>
              {ex.notes && <p className="text-sm text-muted-foreground">{ex.notes}</p>}
              {ex.formTip && <p className="text-sm text-muted-foreground"><strong className="text-verde-ink">{isEn ? 'Technique:' : 'Técnica:'}</strong> {ex.formTip}</p>}

              <div className="mt-1 flex flex-col gap-2">
                <div className={`grid ${p.lightMode ? 'grid-cols-[2.75rem_minmax(0,1fr)_2.75rem]' : 'grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem]'} gap-1.5 px-2 text-xs text-muted-foreground`}>
                  <span className="text-center">{isEn ? 'Set' : 'Serie'}</span>
                  <span className="text-center">{isEn ? 'Today reps' : 'Hoy reps'}</span>
                  {!p.lightMode && <span className="text-center">{isEn ? 'Weight (kg)' : 'Peso (kg)'}</span>}
                  <span />
                </div>
                {rows.map((s, i) => {
                  const prevRow = p.previousSets?.[p.currentIdx]?.[i] ?? null;
                  const prevLabel = prevRow
                    ? `${prevRow.reps ?? '–'}${!p.lightMode && prevRow.weight != null ? ` × ${prevRow.weight}` : ''}`
                    : null;
                  return (
                  <div key={i} className={`rounded-3xl p-2 ${s.done ? 'bg-verde-soft' : i === currentSet ? 'bg-rosa-soft' : 'bg-secondary'}`}>
                  <div className={`grid ${p.lightMode ? 'grid-cols-[2.75rem_minmax(0,1fr)_2.75rem]' : 'grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem]'} gap-1.5 items-center`}>
                    <span className="text-[15px] font-semibold tabular-nums text-center">{i + 1}</span>
                    <Stepper value={s.reps} label={isEn ? `Reps, set ${i + 1}` : `Repeticiones, serie ${i + 1}`} step={1} onChange={(v) => update(i, { reps: v })} />
                    {!p.lightMode && <Stepper value={s.weight} label={isEn ? `Weight, set ${i + 1}` : `Peso, serie ${i + 1}`} step={STEP_WEIGHT} onChange={(v) => update(i, { weight: v })} />}
                    <button type="button" aria-pressed={s.done} aria-label={isEn ? `Mark set ${i + 1} done` : `Marcar serie ${i + 1} como hecha`} onClick={() => update(i, { done: !s.done })} className={`size-11 rounded-full flex items-center justify-center cursor-pointer ${s.done ? `bg-verde ${onSolid}` : 'bg-card text-foreground'}`}>
                      <span aria-hidden className="material-symbols-outlined text-xl">check</span>
                    </button>
                  </div>
                  {prevLabel && <p className="px-3 pt-1 text-xs text-muted-foreground tabular-nums">{isEn ? 'Last time:' : 'La vez anterior:'} {prevLabel}</p>}
                  </div>
                  );
                })}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button type="button" disabled={rows.length >= 10} onClick={() => p.onSetsChange(p.currentIdx, [...rows, { reps: rows.at(-1)?.reps ?? null, weight: rows.at(-1)?.weight ?? null, done: false }])} className="inline-flex items-center gap-1 min-h-11 px-2 text-sm font-semibold text-vino hover:underline disabled:opacity-40 cursor-pointer">
                    <span aria-hidden className="material-symbols-outlined text-lg">add</span>{isEn ? 'Add set' : 'Añadir serie'}
                  </button>
                  {p.onRestChange && (
                    <div className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 min-h-10 text-xs font-semibold text-foreground tabular-nums" role="group" aria-label={isEn ? 'Rest timer setting' : 'Descanso entre series'}>
                      <button type="button" aria-label={isEn ? 'Less rest' : 'Menos descanso'} onClick={() => p.onRestChange!(p.currentIdx, Math.max(15, (ex.restSeconds ?? 60) - 15))} className="size-8 rounded-full bg-card flex items-center justify-center cursor-pointer">−</button>
                      <span className="px-1">{ex.restSeconds ?? 60} s</span>
                      <button type="button" aria-label={isEn ? 'More rest' : 'Más descanso'} onClick={() => p.onRestChange!(p.currentIdx, Math.min(300, (ex.restSeconds ?? 60) + 15))} className="size-8 rounded-full bg-card flex items-center justify-center cursor-pointer">+</button>
                    </div>
                  )}
                </div>
              </div>

              {restLeft != null && restLeft > 0 && (
                <div className="flex items-center gap-3.5 rounded-card bg-agua-soft p-2.5 pr-4">
                  <ProgressRing value={restLeft} goal={Math.max(restLeft, ex.restSeconds || 1)} stroke="stroke-agua" width={10} className="size-16"><span className="text-base font-semibold tabular-nums">{restLeft}</span></ProgressRing>
                  <p role="status" className="flex-1 text-sm text-foreground"><span className="block font-semibold">{isEn ? 'Rest' : 'Descansa'}</span>{isEn ? 'Breathe and loosen up.' : 'Respira y suelta.'}</p>
                  <button type="button" onClick={() => setRestLeft(null)} className="min-h-11 px-3 text-sm font-semibold text-vino hover:underline cursor-pointer">{isEn ? 'Skip' : 'Saltar'}</button>
                </div>
              )}

              <div className="mt-auto pt-3 flex items-center justify-between gap-3">
                <button type="button" disabled={p.currentIdx === 0} onClick={() => p.onSelect(p.currentIdx - 1)} className="inline-flex items-center gap-1.5 min-h-11 px-5 rounded-full bg-secondary text-sm font-semibold disabled:opacity-40 cursor-pointer">
                  <span aria-hidden className="material-symbols-outlined text-lg">arrow_back</span>{isEn ? 'Previous' : 'Anterior'}
                </button>
                {next && <span className="text-xs text-muted-foreground truncate max-sm:hidden">{isEn ? 'Next:' : 'Después:'} {name(next)}</span>}
                <button type="button" onClick={() => (last ? p.onFinish() : p.onSelect(p.currentIdx + 1))} className="inline-flex items-center gap-1.5 min-h-11 px-5 rounded-full bg-foreground text-background text-sm font-semibold cursor-pointer">
                  {last ? (isEn ? 'Finish' : 'Terminar') : (isEn ? 'Next' : 'Siguiente')}
                  <span aria-hidden className="material-symbols-outlined text-lg">{last ? 'flag' : 'arrow_forward'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {p.confirm && (
        <Dialog
          role="alertdialog"
          title={p.confirm === 'empty' ? (isEn ? 'Exit workout?' : '¿Salir del entrenamiento?') : (isEn ? 'Finish workout' : 'Terminar entrenamiento')}
          onClose={p.onKeepTraining}
          size="sm"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              {p.confirm !== 'empty' && p.onDiscard && (
                <button type="button" onClick={p.onDiscard} className="min-h-11 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer mr-auto">
                  {isEn ? 'Exit without saving' : 'Salir sin guardar'}
                </button>
              )}
              <button type="button" onClick={p.onKeepTraining} className="min-h-11 px-5 rounded-full bg-secondary text-sm font-semibold cursor-pointer">{isEn ? 'Keep training' : 'Seguir entrenando'}</button>
              <button type="button" onClick={p.onConfirm} disabled={p.saving} className="min-h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-60 cursor-pointer">
                {p.confirm === 'empty' ? (isEn ? 'Exit without saving' : 'Salir sin registrar') : p.saving ? (isEn ? 'Saving…' : 'Guardando…') : (isEn ? 'Save session' : 'Guardar sesión')}
              </button>
            </div>
          }
        >
          <p className="text-sm text-foreground text-pretty">
            {p.confirm === 'empty'
              ? (isEn ? 'You haven’t completed any set. If you exit now, this session won’t count toward your streak or minutes.' : 'No has completado ninguna serie. Si sales ahora, la sesión no suma a tu racha ni a tus minutos.')
              : p.confirm === 'partial'
                ? (isEn ? `You completed sets in ${p.loggedCount} of ${p.exercises.length} exercises. The session will be recorded with those.` : `Completaste series en ${p.loggedCount} de ${p.exercises.length} ejercicios. Se registrará la sesión con esos.`)
                : (isEn ? 'Confirm how long the session lasted before saving.' : 'Confirma cuánto duró la sesión antes de guardarla.')}
          </p>
          {p.confirm !== 'empty' && (
            <div className="flex flex-col gap-1.5">
              <label className="flex items-center gap-3 text-sm font-semibold">
                {isEn ? 'Minutes' : 'Minutos'}
                <input inputMode="numeric" value={p.finishMinutes} onChange={(e) => p.onFinishMinutes(e.target.value)} className="w-24 min-h-11 rounded-full border border-border bg-secondary px-4 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-primary" />
              </label>
              {p.finishNote && <p className="text-xs text-muted-foreground">{p.finishNote}</p>}
            </div>
          )}
        </Dialog>
      )}
    </div>
  );
};
