'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { softBtn } from '@/components/ui/classes';
import { PROGRAMS } from '@/lib/planner/programs';
import { matchesQuery } from '@/lib/planner/weekBoard';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import type { WorkoutEntry } from '@/services/plannerService';
import type { Routine, VideoCategory, VideoIntensity, VideoPhase, WorkoutVideo } from '@/types/exercises';
import type { DayInfo } from './board/dayInfo';
import { PickCard, PickFooter, pickerChip, pickerRow, pickerSearch } from './board/DayChips';
import { OptionRow, SlotPhoto } from './board/look';
import type { WorkoutChoice } from './usePlanner';

type Category = VideoCategory | 'all' | 'routines' | 'programs';
type Duration = 'all' | 'short' | 'mid' | 'long' | 'xl';

const FITS: Record<Duration, (min: number) => boolean> = {
  all: () => true, short: (m) => m <= 10, mid: (m) => m > 10 && m <= 20, long: (m) => m > 20 && m <= 30, xl: (m) => m > 30,
};
const DURATIONS: { id: Duration; es: string; en: string }[] = [
  { id: 'all', es: 'Cualquier duración', en: 'Any duration' },
  { id: 'short', es: 'Hasta 10 min', en: 'Up to 10 min' },
  { id: 'mid', es: '10 a 20 min', en: '10 to 20 min' },
  { id: 'long', es: '20 a 30 min', en: '20 to 30 min' },
  { id: 'xl', es: 'Más de 30 min', en: 'Over 30 min' },
];
const CATEGORIES: { id: Category; icon: string; es: string; en: string }[] = [
  { id: 'all', icon: 'dashboard', es: 'Todos', en: 'All' },
  { id: 'programs', icon: 'calendar', es: 'Programas', en: 'Programs' },
  { id: 'routines', icon: 'checklist', es: 'Mis rutinas', en: 'My routines' },
  { id: 'dance', icon: 'music_note', es: 'Baile', en: 'Dance' },
  { id: 'yoga', icon: 'self_improvement', es: 'Yoga', en: 'Yoga' },
  { id: 'pilates', icon: 'person_simple', es: 'Pilates', en: 'Pilates' },
  { id: 'gym', icon: 'fitness_center', es: 'Fuerza', en: 'Strength' },
];
export const INTENSITY: Record<VideoIntensity, { es: string; en: string }> = {
  low: { es: 'suave', en: 'light' }, medium: { es: 'moderada', en: 'moderate' }, high: { es: 'intensa', en: 'intense' },
};
const PAGE = 24;

interface Props {
  isEs: boolean;
  date: string;
  days: DayInfo[];
  /** Workout each day already has. */
  taken: Record<string, string | undefined>;
  current?: WorkoutEntry;
  videos: WorkoutVideo[];
  routines: Routine[];
  phase: VideoPhase;
  /** Turns the value picked into an entry: 'rest', 'gym', 'routine:<id>', 'program:<id>' or a video id. */
  choiceOf: (value: string) => WorkoutChoice | null;
  onAdd: (choice: WorkoutChoice, dates: string[]) => void;
  onClose: () => void;
}

/** Choose one workout and add it to one or more days. */
const WorkoutPicker: React.FC<Props> = ({ isEs, date, days, taken, current, videos, routines, phase, choiceOf, onAdd, onClose }) => {
  const t = (es: string, en: string) => (isEs ? es : en);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const [duration, setDuration] = useState<Duration>('all');
  const [visible, setVisible] = useState(PAGE);
  const [value, setValue] = useState<string | null>(null);
  const [dates, setDates] = useState(() => new Set([date]));
  const [openProgram, setOpenProgram] = useState<string | null>(null);
  const searching = !!query.trim();
  const choice = value ? choiceOf(value) : null;
  const pick = (v: string) => setValue(value === v ? null : v);

  useEffect(() => setVisible(PAGE), [query, category, duration]);

  const videoResults = useMemo(() => videos
    .filter((v) => (category === 'all' || v.category === category) && FITS[duration](v.durationMinutes))
    .filter((v) => !searching || matchesQuery(`${v.title} ${v.channelName}`, query))
    .sort((a, b) => Number(b.phases.includes(phase)) - Number(a.phases.includes(phase))), [videos, query, searching, category, duration, phase]);
  const routineResults = routines.filter((r) => !searching || matchesQuery(`${r.name} ${r.description ?? ''}`, query));
  const programs = useMemo(() => PROGRAMS
    .map((p) => ({ ...p, name: isEs ? p.name : p.nameEn ?? p.name, routines: p.routines.map((r) => ({ ...r, label: isEs ? r.label : r.labelEn ?? r.label })) }))
    .map((p) => ({
      ...p,
      routines: p.routines.filter((r) => (duration === 'all' || (r.minutes != null && FITS[duration](r.minutes))) && (!searching || matchesQuery(`${p.name} ${r.label}`, query))),
    }))
    .filter((p) => p.routines.length > 0), [isEs, query, searching, duration]);

  const isAll = category === 'all';
  const showFixed = isAll && !searching && duration === 'all';
  // Saved routines have no duration, so they step aside when she filters by it.
  const showRoutines = category === 'routines' || (isAll && duration === 'all' && routineResults.length > 0);
  const showVideos = category !== 'routines' && category !== 'programs';
  const exercises = (n: number) => t(`${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}`, `${n} ${n === 1 ? 'exercise' : 'exercises'}`);
  const grid = 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3';
  const heading = 'mb-2.5 font-semibold text-foreground';

  return (
    <Dialog
      title={t('Elegir entrenamiento', 'Choose workout')}
      description={current ? t(`Ahora: ${current.title}`, `Now: ${current.title}`) : undefined}
      onClose={onClose} size="xl" tall
      footer={<PickFooter isEs={isEs} days={days} taken={taken} selected={dates} onChange={setDates} chosen={choice?.title ?? ''} missing={t('Elige un entreno', 'Choose a workout')}
        onConfirm={() => { if (choice) onAdd(choice, days.map((d) => d.iso).filter((d) => dates.has(d))); }} />}
      toolbar={
        <>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block flex-1">
              <span className="sr-only">{t('Buscar entrenamiento', 'Search workout')}</span>
              <Icon name="search" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('Nombre o canal', 'Name or channel')} className={pickerSearch} />
            </label>
            {category !== 'routines' && (
              <select aria-label={t('Duración', 'Duration')} value={duration} onChange={(e) => setDuration(e.target.value as Duration)}
                className="min-h-12 rounded-full bg-secondary px-4 text-base sm:text-sm text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-primary">
                {DURATIONS.map((d) => <option key={d.id} value={d.id}>{d[isEs ? 'es' : 'en']}</option>)}
              </select>
            )}
          </div>
          <div role="group" aria-label={t('Tipo', 'Type')} className={pickerRow}>
            {CATEGORIES.map((c) => (
              <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className={pickerChip(category === c.id)}>
                <Icon name={c.icon} size={17} />{c[isEs ? 'es' : 'en']}
              </button>
            ))}
          </div>
        </>
      }
    >
      {showFixed && (
        <div className="grid gap-2 sm:grid-cols-2">
          <OptionRow icon="bedtime" soft="bg-agua-soft" ink="text-agua-ink" title={t('Día de descanso', 'Rest day')} detail={t('Deja el día libre', 'Keep the day free')} selected={value === 'rest'} onClick={() => pick('rest')} />
          <OptionRow icon="fitness_center" soft="bg-lila-soft" ink="text-lila-ink" title={t('Gimnasio o fuerza', 'Gym or strength')} detail={t('45 min, sin video', '45 min, no video')} selected={value === 'gym'} onClick={() => pick('gym')} />
        </div>
      )}

      {showRoutines && (
        <section aria-label={t('Mis rutinas', 'My routines')}>
          <h3 className={heading}>{t('Mis rutinas', 'My routines')}</h3>
          {routineResults.length > 0 ? (
            <div className={grid}>
              {routineResults.map((r) => (
                <OptionRow key={r.id} icon="fitness_center" soft="bg-rosa-soft" ink="text-vino" title={r.name} detail={exercises(r.exercises?.length ?? 0)}
                  selected={value === `routine:${r.id}`} onClick={() => pick(`routine:${r.id}`)} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-pretty">
              {routines.length === 0
                ? t('Aún no tienes rutinas guardadas. Créalas en Movimiento.', 'You have no saved routines yet. Create them in Movement.')
                : t('Ninguna rutina coincide con la búsqueda.', 'No routines match your search.')}
            </p>
          )}
        </section>
      )}

      {category === 'programs' && (programs.length === 0
        ? <p className="py-8 text-center text-sm text-muted-foreground">{t('Ningún programa coincide.', 'No programs match.')}</p>
        : (['home', 'gym'] as const).map((place) => {
          const list = programs.filter((p) => p.category === place);
          return list.length > 0 && (
            <section key={place}>
              <h3 className={heading}>{place === 'home' ? t('En casa', 'At home') : t('Gimnasio', 'Gym')}</h3>
              <ul className="flex flex-col gap-2">
                {list.map((p) => {
                  const open = openProgram === p.id || searching;
                  return (
                    <li key={p.id} className="rounded-[26px] bg-secondary">
                      <button type="button" aria-expanded={open} onClick={() => setOpenProgram(openProgram === p.id ? null : p.id)}
                        className="flex min-h-16 w-full items-center gap-3.5 rounded-[26px] p-2.5 pr-4 text-left cursor-pointer">
                        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-lila-soft text-lila-ink"><Icon name="calendar" size={22} /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold leading-snug text-foreground">{p.name}</span>
                          <span className="block text-sm text-muted-foreground first-letter:uppercase">
                            {p.difficulty}, {t(`${p.durationWeeks} semanas`, `${p.durationWeeks} weeks`)}, {t(`${p.routines.length} ${p.routines.length === 1 ? 'rutina' : 'rutinas'}`, `${p.routines.length} ${p.routines.length === 1 ? 'routine' : 'routines'}`)}
                          </span>
                        </span>
                        <Icon name={open ? 'expand_less' : 'expand_more'} size={18} className="text-muted-foreground" />
                      </button>
                      {open && (
                        <ul className="grid gap-2 px-2.5 pb-2.5 sm:grid-cols-2 lg:grid-cols-3">
                          {p.routines.map((r) => {
                            const on = value === `program:${r.id}`;
                            return (
                              <li key={r.id}>
                                <button type="button" aria-pressed={on} onClick={() => pick(`program:${r.id}`)}
                                  className={`w-full min-h-14 rounded-[20px] px-4 py-2 text-left transition-colors cursor-pointer ${on ? 'bg-rosa-soft ring-2 ring-inset ring-rosa' : 'bg-card hover:bg-rosa-soft'}`}>
                                  <span className="block text-sm font-semibold leading-snug text-foreground">{r.label}</span>
                                  <span className="block text-[13px] text-muted-foreground tabular-nums">{r.minutes ? `${r.minutes} min, ` : ''}{exercises(r.exerciseCount)}</span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        }))}

      {showVideos && (
        <section aria-label="Videos">
          <p aria-live="polite" className="mb-3 text-sm text-muted-foreground tabular-nums">{videoResults.length} {videoResults.length === 1 ? 'video' : 'videos'}</p>
          {videoResults.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground text-pretty">{t('Ningún video coincide. Prueba otra duración o quita el filtro de tipo.', 'No videos match. Try another duration or clear the type filter.')}</p>}
          <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
            {videoResults.slice(0, visible).map((v) => (
              <li key={v.id}>
                <PickCard title={v.title} selected={value === v.id} onClick={() => pick(v.id)}
                  detail={`${v.durationMinutes} min, ${INTENSITY[v.intensity][isEs ? 'es' : 'en']}. ${v.channelName}`}
                  photo={<SlotPhoto src={youtubeThumbnailUrl(v.videoId)} slot="workout" iconSize={36} className="aspect-video w-full rounded-3xl" />} />
              </li>
            ))}
          </ul>
          {videoResults.length > visible && <div className="mt-5 text-center"><button type="button" onClick={() => setVisible((n) => n + PAGE)} className={softBtn}>{t('Ver más', 'Show more')}</button></div>}
        </section>
      )}
    </Dialog>
  );
};

export default WorkoutPicker;
