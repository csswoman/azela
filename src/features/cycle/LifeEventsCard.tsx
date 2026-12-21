'use client';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  deleteLifeEvent,
  eventContextDisclaimer,
  LIFE_EVENT_CATEGORIES,
  LIFE_EVENT_LABELS,
  readLifeEvents,
  saveLifeEvent,
  type LifeEvent,
  type LifeEventCategory,
} from '@/lib/cycle/lifeEvents';

interface LifeEventsCardProps {
  lang: 'es' | 'en';
  showOnCalendar?: boolean;
  onToggleCalendarOverlay?: (show: boolean) => void;
  onEventsChange?: (events: LifeEvent[]) => void;
}

const newId = () => `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/** Voluntary life events card (travel, illness, stress, etc.). Purely observational context. */
export const LifeEventsCard: React.FC<LifeEventsCardProps> = ({
  lang,
  showOnCalendar = true,
  onToggleCalendarOverlay,
  onEventsChange,
}) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [openForm, setOpenForm] = useState(false);
  const [category, setCategory] = useState<LifeEventCategory>('travel');
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const loaded = readLifeEvents(userId);
    setEvents(loaded);
    onEventsChange?.(loaded);
  }, [userId, onEventsChange]);

  const handleSave = () => {
    if (!date) return;
    const next = saveLifeEvent(userId, {
      id: newId(),
      date,
      endDate: endDate && endDate >= date ? endDate : null,
      category,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setEvents(next);
    onEventsChange?.(next);
    setNote('');
    setEndDate('');
    setOpenForm(false);
  };

  const handleDelete = (id: string) => {
    const next = deleteLifeEvent(userId, id);
    setEvents(next);
    onEventsChange?.(next);
  };

  return (
    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-foreground text-base sm:text-lg font-semibold tracking-tight flex items-center gap-2">
            <Icon name="event_note" size={20} className="text-agua" />
            {es ? 'Acontecimientos' : 'Life events'}
          </h3>
          <p className="text-xs text-muted-foreground">{eventContextDisclaimer(lang)}</p>
        </div>
        <div className="flex items-center gap-2">
          {onToggleCalendarOverlay && (
            <button
              type="button"
              onClick={() => onToggleCalendarOverlay(!showOnCalendar)}
              className={`min-h-10 px-3.5 rounded-full text-xs border transition-colors cursor-pointer ${
                showOnCalendar
                  ? 'bg-agua-soft border-agua text-agua-ink font-semibold'
                  : 'bg-secondary border-transparent text-muted-foreground font-medium'
              }`}
            >
              {showOnCalendar
                ? (es ? 'Visible en ciclos' : 'Shown on cycles')
                : (es ? 'Mostrar en ciclos' : 'Show on cycles')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpenForm((v) => !v)}
            className="min-h-10 px-4 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            {openForm ? (es ? 'Cerrar' : 'Close') : (es ? 'Anotar' : 'Add event')}
          </button>
        </div>
      </div>

      {openForm && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {LIFE_EVENT_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-10 px-3 rounded-full text-xs sm:text-sm border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  category === cat
                    ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                    : 'bg-card border-transparent text-foreground font-medium'
                }`}
              >
                <Icon name={LIFE_EVENT_LABELS[cat].icon} size={16} />
                {LIFE_EVENT_LABELS[cat][lang]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              {es ? 'Fecha de inicio' : 'Start date'}
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-10 rounded-2xl bg-card border border-border px-3 text-sm text-foreground"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">
              {es ? 'Hasta (opcional)' : 'End date (optional)'}
              <input
                type="date"
                value={endDate}
                min={date}
                onChange={(e) => setEndDate(e.target.value)}
                className="min-h-10 rounded-2xl bg-card border border-border px-3 text-sm text-foreground"
              />
            </label>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={es ? 'Nota breve opcional...' : 'Optional brief note...'}
            className="min-h-10 rounded-2xl bg-card border border-border px-3.5 text-sm text-foreground outline-none focus:border-rosa"
          />

          <button
            type="button"
            onClick={handleSave}
            className="self-start min-h-10 px-5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors cursor-pointer"
          >
            {es ? 'Guardar acontecimiento' : 'Save event'}
          </button>
        </div>
      )}

      {events.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {es
            ? 'Aún no has anotado acontecimientos (viajes, estrés, descanso, enfermedad...).'
            : 'No life events logged yet (travel, stress, rest, illness...).'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {events.slice(0, 8).map((ev) => (
            <li key={ev.id} className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-3.5 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon name={LIFE_EVENT_LABELS[ev.category].icon} size={18} className="text-agua shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {LIFE_EVENT_LABELS[ev.category][lang]}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {ev.endDate ? `${ev.date} → ${ev.endDate}` : ev.date}
                    </span>
                  </p>
                  {ev.note && <p className="text-xs text-muted-foreground truncate">{ev.note}</p>}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(ev.id)}
                aria-label={es ? 'Eliminar acontecimiento' : 'Delete event'}
                className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-card transition-colors cursor-pointer shrink-0"
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
