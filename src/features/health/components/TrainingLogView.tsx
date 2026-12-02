'use client';

import React, { useMemo, useState } from 'react';
import { groupHistory, monthGrid, type HistoryItem, type JournalLog } from '@/lib/exercise/trainingStats';
import { activityCategory } from '@/lib/exercise/activityCategory';
import { WEEKLY_MINUTES_GOAL } from '@/lib/exercise/weeklyActivity';
import { FEELINGS, SOURCE_META, formatSets } from './journal/shared';
import { useLanguage } from '@/i18n/LanguageContext';

type Category = 'all' | 'strength' | 'cardio' | 'yoga';

interface Props {
  logs: JournalLog[];
  today: string;
  loading: boolean;
  onAdd: (date: string) => void;
  onEdit: (item: HistoryItem, date: string) => void;
  onDelete: (ids: string[]) => Promise<boolean>;
}

const INTENSITY_WORDS = ['Suave', 'Moderada', 'Intensa', 'Light', 'Moderate', 'Hard'];
const categoryOf = (item: HistoryItem): Exclude<Category, 'all'> =>
  activityCategory([...(item.session ? [item.session] : []), ...item.exercises], item.title);
const intensityOf = (item: HistoryItem) => {
  const notes = [item.session?.notes, ...item.exercises.map((e) => e.notes)].filter(Boolean).join(' · ');
  return INTENSITY_WORDS.find((w) => notes.split(' · ').includes(w)) ?? null;
};
const shade = (min: number) => (min >= 60 ? 'bg-rosa text-white' : min >= 30 ? 'bg-rosa/30 text-foreground' : 'bg-rosa-soft text-foreground');

/** Month calendar of trained minutes with the selected day's sessions beside it. */
const TrainingLogView: React.FC<Props> = ({ logs, today, loading, onAdd, onEdit, onDelete }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const locale = isEn ? 'en' : 'es';
  const [year, setYear] = useState(+today.slice(0, 4));
  const [month, setMonth] = useState(+today.slice(5, 7) - 1);
  const [selected, setSelected] = useState(today);
  const [category, setCategory] = useState<Category>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Items per day after the category filter.
  const byDate = useMemo(() => {
    const m = new Map<string, HistoryItem[]>();
    for (const d of groupHistory(logs)) {
      const items = d.items.filter((it) => category === 'all' || categoryOf(it) === category);
      if (items.length) m.set(d.date, items);
    }
    return m;
  }, [logs, category]);
  const total = (date: string) => (byDate.get(date) ?? []).reduce((s, it) => s + it.minutes, 0);

  const grid = useMemo(() => monthGrid(year, month), [year, month]);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthDates = grid.flat().filter((c) => c.inMonth).map((c) => c.date);
  const trained = monthDates.filter((d) => byDate.has(d));
  const minutes = monthDates.reduce((s, d) => s + total(d), 0);
  const strengthDays = monthDates.filter((d) => (byDate.get(d) ?? []).some((it) => it.strength)).length;
  const weekMinutes = grid.map((row) => row.reduce((s, c) => s + total(c.date), 0));
  const goalWeeks = weekMinutes.filter((m) => m >= WEEKLY_MINUTES_GOAL).length;

  const shift = (n: number) => {
    const d = new Date(year, month + n, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };
  const monthLabel = new Date(year, month, 1).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
  const dayDate = new Date(`${selected}T12:00`);
  const dayItems = byDate.get(selected) ?? [];
  const dayMinutes = total(selected);
  const letters = isEn ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  const filters: { id: Category; es: string; en: string; icon: string }[] = [
    { id: 'all', es: 'Todo', en: 'All', icon: 'apps' },
    { id: 'strength', es: 'Fuerza', en: 'Strength', icon: 'fitness_center' },
    { id: 'cardio', es: 'Cardio y clases', en: 'Cardio & classes', icon: 'directions_run' },
    { id: 'yoga', es: 'Yoga o pilates', en: 'Yoga or pilates', icon: 'self_improvement' },
  ];
  const nav = 'size-10 rounded-full bg-secondary flex items-center justify-center cursor-pointer hover:bg-segmented';
  const remove = async (item: HistoryItem) => {
    setBusyId(item.id);
    await onDelete(item.ids);
    setBusyId(null);
    setConfirmId(null);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-4 sm:gap-6 items-start">
      <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <button type="button" aria-label={isEn ? 'Previous month' : 'Mes anterior'} onClick={() => shift(-1)} className={nav}><span aria-hidden className="material-symbols-outlined">chevron_left</span></button>
          <h2 className="text-lg font-semibold capitalize">{monthLabel}</h2>
          <button type="button" aria-label={isEn ? 'Next month' : 'Mes siguiente'} onClick={() => shift(1)} className={nav}><span aria-hidden className="material-symbols-outlined">chevron_right</span></button>
        </div>

        <div role="group" aria-label={isEn ? 'Filter by type' : 'Filtrar por tipo'} className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button key={f.id} type="button" aria-pressed={category === f.id} onClick={() => setCategory(f.id)} className={`inline-flex items-center gap-1.5 min-h-9 px-4 rounded-full text-sm font-semibold cursor-pointer ${category === f.id ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`}>
              <span aria-hidden className="material-symbols-outlined text-base">{f.icon}</span>{isEn ? f.en : f.es}
            </button>
          ))}
        </div>

        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {([
            [isEn ? 'Days trained' : 'Días entrenados', trained.length, `${isEn ? 'of' : 'de'} ${daysInMonth}`],
            [isEn ? 'Minutes' : 'Minutos', minutes, 'min'],
            [isEn ? 'Strength days' : 'Días de fuerza', strengthDays, isEn ? 'days' : 'días'],
            [isEn ? 'Weeks on goal' : 'Semanas con meta', goalWeeks, `${isEn ? 'of' : 'de'} ${grid.length}`],
          ] as const).map(([label, value, unit]) => (
            <div key={label} className="rounded-2xl bg-secondary p-3">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums leading-tight">{value} <span className="text-xs font-medium text-muted-foreground">{unit}</span></dd>
            </div>
          ))}
        </dl>

        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_4.5rem] gap-1.5 sm:gap-2">
          {letters.map((l, i) => <span key={i} className="text-xs text-center font-semibold text-muted-foreground">{l}</span>)}
          <span className="text-xs text-center font-semibold text-muted-foreground">{isEn ? 'Week' : 'Semana'}</span>
          {grid.map((row, w) => (
            <React.Fragment key={w}>
              {row.map((c) => {
                if (!c.inMonth) return <span key={c.date} aria-hidden />;
                const min = total(c.date);
                const strength = (byDate.get(c.date) ?? []).some((it) => it.strength);
                const isSel = c.date === selected;
                return (
                  <button
                    key={c.date}
                    type="button"
                    aria-pressed={isSel}
                    aria-label={`${+c.date.slice(8)}${min ? `, ${min} min` : ''}`}
                    onClick={() => setSelected(c.date)}
                    className={`aspect-square min-h-12 rounded-2xl border flex flex-col items-center justify-center leading-tight cursor-pointer transition-colors ${min ? shade(min) : 'bg-card'} ${isSel ? 'border-foreground border-2' : c.date === today ? 'border-dashed border-rosa' : 'border-border'}`}
                  >
                    <span className="text-sm font-semibold tabular-nums">{+c.date.slice(8)}</span>
                    {strength && <span aria-hidden className="material-symbols-outlined text-sm">fitness_center</span>}
                    {min > 0 && <span className="text-[11px] tabular-nums max-sm:hidden">{min} min</span>}
                  </button>
                );
              })}
              <div className="flex flex-col justify-center gap-1 px-1">
                <span className={`text-[11px] font-semibold tabular-nums text-center ${weekMinutes[w] >= WEEKLY_MINUTES_GOAL ? 'text-verde-ink' : 'text-muted-foreground'}`}>{weekMinutes[w]} min</span>
                <span className="h-1.5 rounded-full bg-secondary overflow-hidden"><span className={`block h-full rounded-full ${weekMinutes[w] >= WEEKLY_MINUTES_GOAL ? 'bg-verde' : 'bg-rosa'}`} style={{ width: `${Math.min(100, (weekMinutes[w] / WEEKLY_MINUTES_GOAL) * 100)}%` }} /></span>
              </div>
            </React.Fragment>
          ))}
        </div>

        <div className="border-t border-border-separator pt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {([['bg-rosa-soft', isEn ? 'Under 30 min' : 'Menos de 30 min'], ['bg-rosa/30', isEn ? '30 to 59 min' : '30 a 59 min'], ['bg-rosa', isEn ? '60 min or more' : '60 min o más']] as const).map(([c, l]) => (
            <span key={l} className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-3 rounded ${c}`} />{l}</span>
          ))}
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="material-symbols-outlined text-sm">fitness_center</span>{isEn ? 'Strength' : 'Fuerza'}</span>
          <span className="w-full">{isEn ? `The Week column adds your minutes toward ${WEEKLY_MINUTES_GOAL}` : `La columna Semana suma tus minutos hacia ${WEEKLY_MINUTES_GOAL}`}</span>
        </div>
      </section>

      <aside className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-wider uppercase text-muted-foreground">{dayDate.toLocaleDateString(locale, { weekday: 'long' })}</p>
            <h2 className="text-2xl font-semibold tracking-tight">{dayDate.toLocaleDateString(locale, { day: 'numeric', month: 'long' })}</h2>
            <p className="text-xs text-muted-foreground tabular-nums">{dayMinutes} min · {dayItems.length} {isEn ? (dayItems.length === 1 ? 'session' : 'sessions') : (dayItems.length === 1 ? 'sesión' : 'sesiones')}</p>
          </div>
          {selected <= today && (
            <button type="button" onClick={() => onAdd(selected)} className="inline-flex items-center gap-1 min-h-10 px-4 rounded-full bg-rosa-soft text-vino text-sm font-semibold cursor-pointer hover:bg-rosa/30">
              <span aria-hidden className="material-symbols-outlined text-lg">add</span>{isEn ? 'Add' : 'Añadir'}
            </button>
          )}
        </div>

        {loading ? (
          <div className="h-24 rounded-2xl bg-secondary animate-pulse" />
        ) : dayItems.length === 0 ? (
          <p className="text-sm text-muted-foreground">{isEn ? 'No workouts this day.' : 'Sin entrenamientos este día.'}</p>
        ) : dayItems.map((item) => {
          const feeling = FEELINGS.find((f) => f.value === item.feeling);
          const intensity = intensityOf(item);
          const cat = categoryOf(item);
          const rows = item.exercises.filter((e) => e.sets || e.setDetails?.length);
          return (
            <article key={item.id} className="rounded-3xl bg-rosa-soft p-4 flex flex-col gap-3">
              <header className="flex items-center gap-3">
                <span aria-hidden className="size-11 rounded-xl bg-rosa text-white flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined">{cat === 'strength' ? 'fitness_center' : cat === 'yoga' ? 'self_improvement' : 'directions_run'}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold truncate">{item.title}</span>
                  <span className="block text-xs text-muted-foreground">{SOURCE_META[item.source].label} · {isEn ? { strength: 'Strength', cardio: 'Cardio', yoga: 'Yoga or pilates' }[cat] : { strength: 'Fuerza', cardio: 'Cardio y clases', yoga: 'Yoga o pilates' }[cat]}</span>
                </span>
                <button type="button" aria-label={`${isEn ? 'Edit' : 'Editar'} ${item.title}`} onClick={() => onEdit(item, selected)} className="size-9 rounded-full bg-card flex items-center justify-center cursor-pointer"><span aria-hidden className="material-symbols-outlined text-lg">edit</span></button>
                <button type="button" aria-label={`${isEn ? 'Delete' : 'Eliminar'} ${item.title}`} onClick={() => setConfirmId(item.id)} className="size-9 rounded-full bg-card flex items-center justify-center cursor-pointer"><span aria-hidden className="material-symbols-outlined text-lg">delete</span></button>
              </header>
              {confirmId === item.id && (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-2xl bg-card p-3 text-sm">
                  <span className="flex-1 min-w-40">{isEn ? 'Delete this workout?' : '¿Eliminar este entrenamiento?'}</span>
                  <button type="button" onClick={() => setConfirmId(null)} className="min-h-9 px-4 rounded-full bg-secondary font-semibold cursor-pointer">{isEn ? 'Cancel' : 'Cancelar'}</button>
                  <button type="button" disabled={busyId === item.id} onClick={() => void remove(item)} className="min-h-9 px-4 rounded-full bg-primary text-primary-foreground font-semibold disabled:opacity-60 cursor-pointer">{isEn ? 'Delete' : 'Eliminar'}</button>
                </div>
              )}
              <dl className="grid grid-cols-3 gap-2">
                <div className="rounded-2xl bg-card p-2.5"><dt className="text-[11px] text-muted-foreground">{isEn ? 'Duration' : 'Duración'}</dt><dd className="text-sm font-semibold tabular-nums">{item.minutes} min</dd></div>
                <div className="rounded-2xl bg-card p-2.5"><dt className="text-[11px] text-muted-foreground">{isEn ? 'Intensity' : 'Intensidad'}</dt><dd className="text-sm font-semibold">{intensity ?? '—'}</dd></div>
                <div className="rounded-2xl bg-card p-2.5"><dt className="text-[11px] text-muted-foreground">{isEn ? 'You felt' : 'Te sentiste'}</dt><dd className="text-sm font-semibold inline-flex items-center gap-1">{feeling ? <><span aria-hidden className="material-symbols-outlined text-base">{feeling.icon}</span>{feeling.label}</> : '—'}</dd></div>
              </dl>
              {rows.map((e) => (
                <div key={e.id} className="rounded-2xl bg-card px-3 py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold truncate">{e.exercise}</span>
                  <span className="text-muted-foreground tabular-nums shrink-0">{e.setDetails?.length ? formatSets(e.setDetails) : `${e.sets} ${isEn ? 'sets' : 'series'}`}</span>
                </div>
              ))}
            </article>
          );
        })}
      </aside>
    </div>
  );
};

export default TrainingLogView;
