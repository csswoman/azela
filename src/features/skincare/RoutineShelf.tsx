'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import type { useHabits } from '@/hooks/useHabits';
import {
  moveStep,
  productLabel,
  productStatus,
  ROUTINE_HABITS,
  routineCandidates,
  SKIN_ZONES,
  weekDates,
  type RoutineTime,
  type SkinProduct,
} from '@/lib/skincare/skincare';
import type { Habit } from '@/types';
import type { useSkincare } from './useSkincare';
import { routineLink, type RoutineLog, type RoutineState } from './useRoutineLog';
import { Bottle, card, chip, primaryBtn, roundBtn, Segmented, softBtn, title, toneVars, type Lang, type Notify } from './ui';

const DAY_LETTERS = { es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'], en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'] };
const TIME = {
  morning: { icon: 'wb_sunny', tone: 'durazno', es: 'mañana', en: 'morning' },
  evening: { icon: 'nightlight', tone: 'lila', es: 'noche', en: 'evening' },
} as const;

export default function RoutineShelf({ lang, time, onTime, routines, habits, skin, notify, onNewProduct }: {
  lang: Lang; time: RoutineTime; onTime: (t: RoutineTime) => void;
  routines: Record<RoutineTime, RoutineLog>; habits: ReturnType<typeof useHabits>;
  skin: ReturnType<typeof useSkincare>; notify: Notify; onNewProduct: (time?: RoutineTime) => void;
}) {
  const es = lang === 'es';
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [trackError, setTrackError] = useState(false);

  const routine = routines[time];
  const { steps, habit, doneIds, today, legacy } = routine;
  const name = TIME[time][lang];
  const done = routine.state === 'done';
  const left = done ? 0 : steps.filter((p) => !doneIds.has(p.id)).length;
  const next = done ? undefined : steps.find((p) => !doneIds.has(p.id));
  const candidates = routineCandidates(skin.products, time, today);
  const position = time === 'morning' ? 'morning_position' : 'evening_position';

  const saveLink = async (key: string, run: () => Promise<void>) => {
    setSaving(key);
    setTrackError(false);
    try { await run(); } catch { setTrackError(true); } finally { setSaving(null); }
  };
  const link = (h: Habit) => saveLink(h.id, () => habits.updateHabit(h.id, routineLink(time)));
  const track = () => saveLink('track', () => habits.addHabit({
    name: ROUTINE_HABITS[time][lang], goal: 1, unit: es ? 'veces' : 'times', ...routineLink(time),
  }));

  const removeStep = async (p: SkinProduct) => {
    const before = { routine_times: p.routine_times, [position]: p[position] };
    const ok = await skin.patchProduct(p.id, { routine_times: p.routine_times.filter((t) => t !== time), [position]: null });
    if (ok) notify(es ? `${productLabel(p)} ya no está en esta rutina` : `${productLabel(p)} left this routine`, () => skin.patchProduct(p.id, before));
  };
  /** Steps without a position sort last, so they get one first: what is added goes to the end. */
  const addStep = async (p: SkinProduct) => {
    await skin.setPositions(time, steps.flatMap((s, i) => (s[position] === i ? [] : [{ id: s.id, position: i }])));
    await skin.patchProduct(p.id, { routine_times: [...p.routine_times, time], [position]: steps.length });
  };

  const text = steps.length === 0
    ? (es ? 'Aún no tiene pasos.' : 'No steps yet.')
    : editing
      ? (es ? 'Cambia el orden, quita pasos o añade otros.' : 'Change the order, remove steps or add more.')
      : legacy
        ? (es ? 'Marcada como hecha, sin detalle por paso.' : 'Marked as done, without per-step detail.')
        : !habit
          ? `${steps.length} ${es ? (steps.length === 1 ? 'paso' : 'pasos') : (steps.length === 1 ? 'step' : 'steps')}.`
          : left === 0
            ? (es ? 'Lista por hoy.' : 'Done for today.')
            : left === steps.length
              ? (es ? `${left} ${left === 1 ? 'paso' : 'pasos'}. Toca cada frasco cuando lo apliques.` : `${left} ${left === 1 ? 'step' : 'steps'}. Tap each bottle once applied.`)
              : (es ? (left === 1 ? 'Te queda 1 paso.' : `Te quedan ${left} pasos.`) : (left === 1 ? '1 step left.' : `${left} steps left.`));

  return (
    <section className={`${card} flex flex-col gap-5`} aria-labelledby="skin-routine-title" style={toneVars(TIME[time].tone)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-[1_1_220px]">
          <h2 id="skin-routine-title" className={title}>{es ? `Tu rutina de ${name}` : `Your ${name} routine`}</h2>
          <p className="text-sm text-muted-foreground" aria-live="polite">{skin.loading ? (es ? 'Cargando…' : 'Loading…') : text}</p>
        </div>
        <Segmented label={es ? 'Momento del día' : 'Time of day'} value={time} onChange={onTime}
          options={[
            { id: 'morning', label: es ? 'Mañana' : 'Morning', icon: TIME.morning.icon },
            { id: 'evening', label: es ? 'Noche' : 'Evening', icon: TIME.evening.icon },
          ]} />
      </div>

      <div className="relative isolate flex flex-1 flex-col justify-end overflow-hidden rounded-3xl bg-[var(--c1)] min-h-[300px] pt-6">
        <span aria-hidden className="absolute -z-10 top-5 right-[7%] size-[190px] overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--c)_24%,transparent)]" style={time === 'evening' ? { maskImage: 'radial-gradient(circle at 16% 36%, transparent 94px, #000 95px)' } : undefined} />
        {skin.loading ? (
          <div className="absolute inset-0 animate-pulse bg-[var(--c1)]" />
        ) : steps.length === 0 ? (
          <div className="m-auto grid justify-items-center gap-3 px-5 pb-8 pt-4 text-center">
            <h3 className="text-lg font-semibold text-foreground">
              {skin.products.some((p) => productStatus(p, today) === 'active')
                ? (es ? `Elige qué usas por la ${name}` : `Pick what you use in the ${name}`)
                : (es ? 'Empieza con lo que ya usas' : 'Start with what you already use')}
            </h3>
            <p className="max-w-[36ch] text-sm text-muted-foreground">{es ? 'Añade tus productos y aquí los verás en orden, listos para marcar.' : 'Add your products and you will see them here in order, ready to check off.'}</p>
            {!editing && (skin.products.length > 0 ? (
              <button type="button" className={primaryBtn} onClick={() => setEditing(true)}>{es ? 'Elegir pasos' : 'Pick steps'}</button>
            ) : (
              <>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" className={primaryBtn} onClick={() => void skin.seedDefaultBasics(lang)}>{es ? 'Usar rutina básica' : 'Use the basic routine'}</button>
                  <button type="button" className={`${softBtn} !bg-card`} onClick={() => onNewProduct(time)}><Icon name="add" size={18} />{es ? 'Añadir producto' : 'Add product'}</button>
                </div>
                <p className="text-sm text-muted-foreground">{es ? 'La básica trae limpiador, hidratante y protector solar.' : 'The basic one has cleanser, moisturizer and sunscreen.'}</p>
              </>
            ))}
          </div>
        ) : (
          <div className="relative [--fh:200px] [--bh:150px] xl:[--fh:250px] xl:[--bh:188px]">
            <span aria-hidden className="absolute inset-x-0 -z-10 h-3.5 bg-[color-mix(in_srgb,var(--c)_55%,var(--card))]" style={{ top: 'calc(4px + var(--fh))' }} />
            <ol className="flex gap-1 overflow-x-auto px-2 pb-4 pt-1 scrollbar-hide [justify-content:safe_center]">
              {steps.map((p, i) => {
                const on = habit !== null && (doneIds.has(p.id) || done) && !editing;
                const zones = p.zones.map((z) => SKIN_ZONES[z][lang]).join(', ');
                const inner = (
                  <>
                    <span className="relative mb-7 flex h-[var(--fh)] w-full flex-col items-center justify-end">
                      {p === next && habit && !editing && (
                        <span className="mb-2.5 rounded-full bg-foreground px-3 py-1 text-xs font-semibold text-background whitespace-nowrap">
                          {i === 0 && left === steps.length ? (es ? 'Empieza aquí' : 'Start here') : (es ? 'Ahora' : 'Now')}
                        </span>
                      )}
                      <Bottle product={p} className={`h-[var(--bh)] transition-[transform,opacity] duration-300 motion-reduce:transition-none ${on ? 'opacity-50' : ''} ${habit && !editing ? 'group-hover:-translate-y-1 group-active:-translate-y-2' : ''}`} />
                      {on && (
                        <span className="absolute bottom-10 left-1/2 -ml-[26px] grid size-[52px] place-items-center rounded-full bg-verde text-white dark:text-[#2A1A22]">
                          <Icon name="check" size={26} weight="bold" />
                        </span>
                      )}
                    </span>
                    <span className="block text-[15px] font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">{i + 1}. {productLabel(p)}</span>
                    <span className="mt-0.5 block min-h-5 text-xs text-muted-foreground">{zones}</span>
                  </>
                );
                return (
                  <li key={p.id} className="relative flex max-w-[200px] flex-[1_0_86px] flex-col items-center text-center">
                    {editing && (
                      <button type="button" onClick={() => void removeStep(p)} aria-label={es ? `Quitar ${p.title} de la rutina` : `Remove ${p.title} from the routine`} className={`${roundBtn} absolute right-0 top-1 z-10`}>
                        <Icon name="close" size={18} />
                      </button>
                    )}
                    {habit && !editing ? (
                      <button type="button" aria-pressed={on} aria-label={`${es ? 'Paso' : 'Step'} ${i + 1}, ${productLabel(p)}`} onClick={() => routine.toggleStep(p.id)}
                        className="group w-full rounded-3xl px-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary">{inner}</button>
                    ) : <div className="w-full px-1">{inner}</div>}
                    {editing && steps.length > 1 && (
                      <div className="mt-2 flex gap-1">
                        <button type="button" disabled={i === 0} onClick={() => void skin.setPositions(time, moveStep(steps, i, -1, time))} aria-label={es ? `Poner ${p.title} antes` : `Move ${p.title} earlier`} className={roundBtn}><Icon name="chevron_left" size={18} weight="bold" /></button>
                        <button type="button" disabled={i === steps.length - 1} onClick={() => void skin.setPositions(time, moveStep(steps, i, 1, time))} aria-label={es ? `Poner ${p.title} después` : `Move ${p.title} later`} className={roundBtn}><Icon name="chevron_right" size={18} weight="bold" /></button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {editing && (
        <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Añadir a la rutina' : 'Add to the routine'}>
          {candidates.map((p) => (
            <button key={p.id} type="button" onClick={() => void addStep(p)} className={chip(false)}><Icon name="add" size={16} />{productLabel(p)}</button>
          ))}
          <button type="button" onClick={() => onNewProduct(time)} className={chip(false)}><Icon name="add" size={16} />{es ? 'Producto nuevo' : 'New product'}</button>
        </div>
      )}

      {routine.candidates.length > 1 && (
        <div className="flex flex-col gap-2 rounded-3xl bg-durazno-soft px-4 py-3.5">
          <p className="text-sm font-semibold text-durazno-ink">{es ? `Hay ${routine.candidates.length} hábitos que coinciden con la rutina de ${name}.` : `There are ${routine.candidates.length} habits matching your ${name} routine.`}</p>
          <p className="text-sm text-muted-foreground">{es ? 'Elige cuál vincular. Ambos historiales se conservan.' : 'Pick which one to link. Both histories are preserved.'}</p>
          <div className="flex flex-wrap gap-2">
            {routine.candidates.map((h) => (
              <button key={h.id} type="button" disabled={saving === h.id} onClick={() => void link(h)} className={`${softBtn} !bg-card`}>{h.name}</button>
            ))}
          </div>
        </div>
      )}
      {!habit && routine.candidates.length === 0 && !habits.loading && steps.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-secondary px-4 py-3">
          <p className="text-sm text-muted-foreground flex-[1_1_200px]">{es ? `Para marcar los pasos cada día, sigue tu rutina de ${name} como hábito.` : `To check off your steps each day, track your ${name} routine as a habit.`}</p>
          <button type="button" disabled={saving === 'track'} onClick={() => void track()} className={`${softBtn} !bg-card`}>{es ? 'Seguir como hábito' : 'Track as a habit'}</button>
        </div>
      )}
      {trackError && <p role="alert" className="text-sm font-medium text-destructive">{es ? 'No se pudo activar el seguimiento. Comprueba tu conexión.' : 'Could not enable tracking. Check your connection.'}</p>}

      {(editing || steps.length > 0) && !skin.loading && (
        <div className="flex flex-wrap gap-2">
          {editing ? (
            <button type="button" onClick={() => setEditing(false)} className={primaryBtn}>{es ? 'Listo' : 'Done'}</button>
          ) : (
            <>
              {habit && (
                <button type="button" onClick={routine.toggleAll} className={`${done ? softBtn : primaryBtn} max-sm:flex-1 max-sm:!px-3`}>
                  {done ? (es ? 'Desmarcar rutina' : 'Unmark routine') : <><Icon name="check" size={18} weight="bold" />{es ? 'Completar rutina' : 'Complete routine'}</>}
                </button>
              )}
              <button type="button" onClick={() => setEditing(true)} aria-label={es ? 'Cambiar pasos' : 'Change steps'} className={softBtn}><Icon name="edit" size={18} />{es ? 'Cambiar' : 'Change'}</button>
            </>
          )}
        </div>
      )}

      <Week lang={lang} routines={routines} time={time} />
    </section>
  );
}

const ARC = { morning: 'M20 41a19 19 0 0 1 0-38', evening: 'M22 3a19 19 0 0 1 0 38' };

/** Each day is a ring: left half for the morning routine, right half for the evening one. */
function Week({ lang, routines, time }: { lang: Lang; routines: Record<RoutineTime, RoutineLog>; time: RoutineTime }) {
  const es = lang === 'es';
  const { today, habit, state, toggleAll } = routines[time];
  const states: Record<RoutineState, string> = es
    ? { none: 'sin marcar', partial: 'a medias', done: 'hecha' }
    : { none: 'not marked', partial: 'partly done', done: 'done' };
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="text-base font-semibold text-foreground">{es ? 'Tu semana' : 'Your week'}</h3>
        <div className="flex gap-3.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-full bg-durazno" />{es ? 'Mañana' : 'Morning'}</span>
          <span className="inline-flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-full bg-lila" />{es ? 'Noche' : 'Evening'}</span>
        </div>
      </div>
      <ol className="grid grid-cols-7 gap-0.5" aria-label={es ? 'Tus rutinas esta semana' : 'Your routines this week'}>
        {weekDates(today).map((date, i) => {
          const isToday = date === today;
          const day = { morning: routines.morning.stateOn(date), evening: routines.evening.stateOn(date) };
          const label = `${new Date(`${date}T12:00:00`).toLocaleDateString(es ? 'es-ES' : 'en-US', { weekday: 'long', day: 'numeric' })}: ${es ? 'mañana' : 'morning'} ${states[day.morning]}, ${es ? 'noche' : 'evening'} ${states[day.evening]}`;
          const content = (
            <>
              <span aria-hidden className="text-xs font-semibold">{DAY_LETTERS[lang][i]}</span>
              <span className="relative grid aspect-square w-full max-w-[44px] place-items-center text-[15px] font-semibold tabular-nums text-foreground">
                <svg viewBox="0 0 42 44" aria-hidden="true" className="absolute inset-0 size-full" fill="none" strokeWidth="5" strokeLinecap="round">
                  {(['morning', 'evening'] as const).map((t) => (
                    <React.Fragment key={t}>
                      <path d={ARC[t]} className="stroke-border-separator" />
                      {day[t] !== 'none' && <path d={ARC[t]} pathLength={100} strokeDasharray={`${day[t] === 'done' ? 100 : 48} 200`} className={t === 'morning' ? 'stroke-durazno' : 'stroke-lila'} />}
                    </React.Fragment>
                  ))}
                </svg>
                {Number(date.slice(8))}
              </span>
            </>
          );
          const base = 'grid w-full justify-items-center gap-1 rounded-2xl px-0.5 py-1.5 text-muted-foreground';
          return (
            <li key={date}>
              {isToday && habit ? (
                <button type="button" onClick={toggleAll} className={`${base} bg-secondary !text-foreground cursor-pointer hover:bg-segmented transition-colors`}
                  aria-label={`${label}. ${es
                    ? `Tocar para ${state === 'done' ? 'desmarcar' : 'completar'} la rutina de ${TIME[time].es}`
                    : `Tap to ${state === 'done' ? 'unmark' : 'complete'} the ${TIME[time].en} routine`}`}>
                  {content}
                </button>
              ) : <div role="img" aria-label={label} className={`${base} ${isToday ? 'bg-secondary !text-foreground' : ''} ${date > today ? 'opacity-50' : ''}`}>{content}</div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
