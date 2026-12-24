'use client';

import React, { useMemo, useState } from 'react';
import { groupHistory, monthGrid, type HistoryItem, type JournalLog } from '@/lib/exercise/trainingStats';
import { activityCategory } from '@/lib/exercise/activityCategory';
import { WEEKLY_MINUTES_GOAL } from '@/lib/exercise/weeklyActivity';
import { FEELINGS, SOURCE_META, feelingLabel, formatSets } from './journal/shared';
import { Glyph, TINT, TintIcon, card, historyStyle, linkBtn, onSolid, primaryBtn, roundBtn, softBtn, softPill, type Tint } from './movement/ui';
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
const SOURCE_EN: Record<HistoryItem['source'], string> = { routine: 'My routine', program: 'Program', free: 'Free', video: 'Video', quick: 'Quick log', session: 'Session' };
const INTENSITY_ICON: Record<string, string> = { Suave: 'eco', Light: 'eco', Moderada: 'bolt', Moderate: 'bolt', Intensa: 'local_fire_department', Hard: 'local_fire_department' };
/** Circle size (% of the day cell) that grows with the minutes, up to about an hour. */
const circleSize = (min: number) => Math.min(100, 50 + min * 0.8);
const categoryOf = (item: HistoryItem): Exclude<Category, 'all'> =>
  activityCategory([...(item.session ? [item.session] : []), ...item.exercises], item.title);
const intensityOf = (item: HistoryItem) => {
  const notes = [item.session?.notes, ...item.exercises.map((e) => e.notes)].filter(Boolean).join(' · ');
  return INTENSITY_WORDS.find((w) => notes.split(' · ').includes(w)) ?? null;
};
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
  const latest = useMemo(() => logs.reduce<string | null>((max, x) => (x.date <= today && (!max || x.date > max) ? x.date : max), null), [logs, today]);
  const showLatest = () => {
    if (!latest) return;
    setCategory('all');
    setYear(+latest.slice(0, 4));
    setMonth(+latest.slice(5, 7) - 1);
    setSelected(latest);
  };
  const remove = async (item: HistoryItem) => {
    setBusyId(item.id);
    await onDelete(item.ids);
    setBusyId(null);
    setConfirmId(null);
  };

  const stats: { icon: string; tint: Tint; value: number; label: string }[] = [
    { icon: 'event_available', tint: 'rosa', value: trained.length, label: isEn ? `days of ${daysInMonth}` : `días de ${daysInMonth}` },
    { icon: 'schedule', tint: 'agua', value: minutes, label: isEn ? 'minutes' : 'minutos' },
    { icon: 'fitness_center', tint: 'lila', value: strengthDays, label: isEn ? 'strength days' : 'días de fuerza' },
    { icon: 'check_circle', tint: 'verde', value: goalWeeks, label: isEn ? `weeks on goal of ${grid.length}` : `semanas con meta de ${grid.length}` },
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-4 items-start">
      <section aria-labelledby="log-month" className={`${card} flex flex-col gap-5 min-w-0`}>
        <div className="flex items-center justify-between gap-2">
          <button type="button" aria-label={isEn ? 'Previous month' : 'Mes anterior'} onClick={() => shift(-1)} className={roundBtn}><Glyph name="chevron_left" /></button>
          <h2 id="log-month" aria-live="polite" className="text-xl font-semibold tracking-tight text-foreground first-letter:uppercase">{monthLabel}</h2>
          <button type="button" aria-label={isEn ? 'Next month' : 'Mes siguiente'} onClick={() => shift(1)} className={roundBtn}><Glyph name="chevron_right" /></button>
        </div>

        <div role="group" aria-label={isEn ? 'Filter by type' : 'Filtrar por tipo'} className="flex flex-wrap gap-2">
          {filters.map((f) => (
            <button key={f.id} type="button" aria-pressed={category === f.id} onClick={() => setCategory(f.id)} className={softPill(category === f.id)}>
              <Glyph name={f.icon} className="!text-lg" />{isEn ? f.en : f.es}
            </button>
          ))}
        </div>

        <ul className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-4">
          {stats.map((st) => (
            <li key={st.icon} className="flex items-center gap-2.5">
              <TintIcon icon={st.icon} tint={st.tint} className="size-11" />
              <span className="text-sm text-muted-foreground leading-tight"><span className="block text-2xl font-semibold tracking-tight tabular-nums text-foreground leading-none">{st.value}</span>{st.label}</span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_2.75rem] sm:grid-cols-[repeat(7,minmax(0,1fr))_3.75rem] gap-1 items-center text-center">
          {letters.map((l, i) => <span key={i} className="text-xs font-semibold text-muted-foreground">{l}</span>)}
          <span className="text-xs font-semibold text-muted-foreground">Total</span>
          {grid.map((row, w) => (
            <React.Fragment key={w}>
              {row.map((c) => {
                if (!c.inMonth) return <span key={c.date} aria-hidden />;
                const items = byDate.get(c.date) ?? [];
                const min = total(c.date);
                const strength = items.some((it) => it.strength);
                const isSel = c.date === selected;
                const size = `${circleSize(min)}%`;
                return (
                  <button
                    key={c.date}
                    type="button"
                    aria-pressed={isSel}
                    aria-current={c.date === today ? 'date' : undefined}
                    aria-label={`${new Date(`${c.date}T12:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' })}${items.length ? `, ${min} min${strength ? (isEn ? ', strength' : ', fuerza') : ''}` : ''}`}
                    onClick={() => setSelected(c.date)}
                    className={`relative grid place-items-center justify-self-center w-full max-w-16 aspect-square min-h-10 rounded-full cursor-pointer ${isSel ? 'ring-2 ring-inset ring-foreground' : c.date === today ? 'bg-secondary' : ''}`}
                  >
                    {items.length > 0 && <span aria-hidden className={`absolute rounded-full ${strength ? 'bg-lila' : 'bg-rosa'}`} style={{ width: size, height: size }} />}
                    <span className={`relative text-sm font-semibold tabular-nums ${items.length ? onSolid : c.date > today ? 'text-muted-foreground' : 'text-foreground'}`}>{+c.date.slice(8)}</span>
                  </button>
                );
              })}
              <span className={`text-xs font-semibold tabular-nums ${weekMinutes[w] >= WEEKLY_MINUTES_GOAL ? 'text-verde-ink' : 'text-muted-foreground'}`}>{weekMinutes[w] ? `${weekMinutes[w]} min` : ''}</span>
            </React.Fragment>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{isEn ? `The circle grows with the minutes. Lilac days include strength. A week turns green when it reaches ${WEEKLY_MINUTES_GOAL} minutes.` : `El círculo crece con los minutos. En lila, los días con fuerza. El total de la semana se pone verde al llegar a ${WEEKLY_MINUTES_GOAL} minutos.`}</p>
      </section>

      <section aria-labelledby="log-day" className={`${card} flex flex-col gap-4 min-w-0`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="log-day" className="text-xl font-semibold tracking-tight text-foreground first-letter:uppercase">{dayDate.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
            <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums mt-0.5">
              {dayItems.length
                ? `${dayMinutes} min ${isEn ? 'in' : 'en'} ${dayItems.length} ${isEn ? (dayItems.length === 1 ? 'session' : 'sessions') : (dayItems.length === 1 ? 'sesión' : 'sesiones')}`
                : selected > today ? (isEn ? 'This day has not come yet.' : 'Este día aún no llega.') : (isEn ? 'No workouts this day.' : 'Sin entrenamientos este día.')}
            </p>
          </div>
          {selected <= today && <button type="button" onClick={() => onAdd(selected)} className={softBtn}><Glyph name="add" className="!text-lg" />{isEn ? 'Add' : 'Añadir'}</button>}
        </div>

        {loading ? (
          <div aria-hidden className="h-24 rounded-3xl bg-secondary animate-pulse" />
        ) : dayItems.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted-foreground">
            <Glyph name="bedtime" className="!text-3xl" />
            <p className="text-sm">{isEn ? 'Resting counts too.' : 'Descansar también cuenta.'}</p>
            {latest && latest !== selected && <button type="button" onClick={showLatest} className={linkBtn}>{isEn ? 'See the latest,' : 'Ver el último,'} {new Date(`${latest}T12:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long' })}</button>}
          </div>
        ) : dayItems.map((item) => {
          const feeling = FEELINGS.find((f) => f.value === item.feeling);
          const intensity = intensityOf(item);
          const cat = categoryOf(item);
          const { icon, tint } = historyStyle(item);
          const rows = item.exercises.filter((e) => e.sets || e.setDetails?.length);
          const fact = 'inline-flex items-center gap-1.5 text-sm font-semibold text-foreground tabular-nums';
          return (
            <article key={item.id} className={`rounded-card p-4 flex flex-col gap-3.5 ${TINT[tint].soft}`}>
              <header className="flex items-center gap-3">
                <span aria-hidden className={`size-12 shrink-0 rounded-full grid place-items-center ${TINT[tint].solid} ${onSolid}`}><Glyph name={icon} className="!text-2xl" /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-semibold text-foreground leading-snug [overflow-wrap:anywhere]">{item.title}</h3>
                  <p className="text-sm text-muted-foreground">{isEn ? SOURCE_EN[item.source] : SOURCE_META[item.source].label}, {(isEn ? { strength: 'Strength', cardio: 'Cardio & classes', yoga: 'Yoga or pilates' } : { strength: 'Fuerza', cardio: 'Cardio y clases', yoga: 'Yoga o pilates' })[cat].toLowerCase()}</p>
                </div>
                <button type="button" aria-label={`${isEn ? 'Edit' : 'Editar'} ${item.title}`} onClick={() => onEdit(item, selected)} className={`${roundBtn} !bg-card`}><Glyph name="edit" className="!text-lg" /></button>
                <button type="button" aria-label={`${isEn ? 'Delete' : 'Eliminar'} ${item.title}`} onClick={() => setConfirmId(item.id)} className={`${roundBtn} !bg-card`}><Glyph name="delete" className="!text-lg" /></button>
              </header>
              {confirmId === item.id && (
                <div role="alert" className="flex flex-wrap items-center gap-2 rounded-3xl bg-card p-3 pl-4 text-sm">
                  <span className="flex-1 basis-40 font-semibold">{isEn ? 'Delete this workout?' : '¿Eliminar este entrenamiento?'}</span>
                  <button type="button" onClick={() => setConfirmId(null)} className={softBtn}>{isEn ? 'Cancel' : 'Cancelar'}</button>
                  <button type="button" disabled={busyId === item.id} onClick={() => void remove(item)} className={primaryBtn}>{isEn ? 'Delete' : 'Eliminar'}</button>
                </div>
              )}
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                <li className={fact}><Glyph name="schedule" className="!text-lg" />{item.minutes} min</li>
                {intensity && <li className={fact}><Glyph name={INTENSITY_ICON[intensity]} className="!text-lg" />{intensity}</li>}
                {feeling && <li className={fact}><Glyph name={feeling.icon} className="!text-lg" />{feelingLabel(feeling.value, !isEn)}</li>}
                {item.distanceKm != null && <li className={fact}><Glyph name="route" className="!text-lg" />{item.distanceKm.toLocaleString(locale)} km</li>}
              </ul>
              {rows.length > 0 && (
                <ul className="flex flex-col gap-1.5 text-sm">
                  {rows.map((e) => (
                    <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-semibold text-foreground">{e.exercise}</span>
                      <span className="text-muted-foreground tabular-nums">{e.setDetails?.length ? formatSets(e.setDetails) : `${e.sets} ${isEn ? 'sets' : 'series'}`}</span>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
};

export default TrainingLogView;
