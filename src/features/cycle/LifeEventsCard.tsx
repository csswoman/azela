'use client';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { card, linkBtn, primaryBtn } from '@/components/ui/classes';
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
import { box, boxField, DeleteButton, fmtDay, IconDisc, sub, title } from './view/shared';

const newId = () => `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/** Voluntary life events (travel, illness, stress, etc.). Purely observational context. */
export const LifeEventsCard: React.FC<{ lang: 'es' | 'en'; onEventsChange?: (events: LifeEvent[]) => void; className?: string }> = ({ lang, onEventsChange, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [events, setEvents] = useState<LifeEvent[]>([]);
  const [category, setCategory] = useState<LifeEventCategory | null>(null);
  const [date, setDate] = useState(() => toISODate(new Date()));
  const [endDate, setEndDate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const loaded = readLifeEvents(userId);
    setEvents(loaded);
    onEventsChange?.(loaded);
  }, [userId, onEventsChange]);

  const update = (next: LifeEvent[]) => { setEvents(next); onEventsChange?.(next); };
  const save = () => {
    if (!date || !category) return;
    update(saveLifeEvent(userId, {
      id: newId(),
      date,
      endDate: endDate && endDate >= date ? endDate : null,
      category,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    }));
    setNote('');
    setEndDate('');
    setCategory(null);
  };

  return (
    <section className={`${card} flex min-w-0 flex-col ${className}`} aria-labelledby="cycle-events-title">
      <h2 id="cycle-events-title" className={title}>{es ? '¿Pasó algo en estas fechas?' : 'Did anything happen around these dates?'}</h2>
      <p className={`${sub} mt-1`}>{eventContextDisclaimer(lang)}</p>
      <div role="group" aria-label={es ? 'Acontecimientos' : 'Life events'} className="mt-3 grid grid-cols-3 gap-2">
        {LIFE_EVENT_CATEGORIES.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}
            className={`flex min-h-[78px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[20px] px-1 text-[13px] tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-primary sm:text-sm ${category === c ? 'bg-foreground font-semibold text-background' : 'bg-secondary font-medium text-foreground hover:bg-segmented'}`}>
            <Icon name={LIFE_EVENT_LABELS[c].icon} size={26} className={category === c ? '' : 'text-agua-ink'} />
            {LIFE_EVENT_LABELS[c][lang]}
          </button>
        ))}
      </div>

      {category && (
        <div className={`${box} mt-2 flex flex-col gap-3`}>
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            <label className="min-w-0 text-sm font-semibold text-foreground">{es ? 'Desde' : 'From'}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={boxField} /></label>
            <label className="min-w-0 text-sm font-semibold text-foreground">{es ? 'Hasta, opcional' : 'Until, optional'}<input type="date" value={endDate} min={date} onChange={(e) => setEndDate(e.target.value)} className={boxField} /></label>
          </div>
          <label className="text-sm font-semibold text-foreground">{es ? 'Nota, opcional' : 'Note, optional'}<input type="text" maxLength={180} value={note} onChange={(e) => setNote(e.target.value)} className={boxField} /></label>
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" disabled={!date} onClick={save} className={primaryBtn}>{es ? 'Guardar' : 'Save'} {LIFE_EVENT_LABELS[category][lang].toLowerCase()}</button>
            <button type="button" onClick={() => setCategory(null)} className={linkBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
          </div>
        </div>
      )}

      {events.length > 0 ? (
        <ul className="mt-2 flex flex-col gap-2">
          {events.slice(0, 8).map((e) => (
            <li key={e.id} className="flex items-center gap-3 rounded-[20px] bg-secondary py-2 pl-3 pr-1.5">
              <IconDisc tone="agua" icon={LIFE_EVENT_LABELS[e.category].icon} className="size-10" />
              <div className="min-w-0 flex-1 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
                <p className="text-[15px] font-semibold text-foreground">{LIFE_EVENT_LABELS[e.category][lang]}</p>
                <p>{fmtDay(e.date, lang)}{e.endDate && e.endDate !== e.date && ` ${es ? 'al' : 'to'} ${fmtDay(e.endDate, lang)}`}</p>
                {e.note && <p>{e.note}</p>}
              </div>
              <DeleteButton label={`${es ? 'Eliminar' : 'Delete'}: ${LIFE_EVENT_LABELS[e.category][lang]}, ${fmtDay(e.date, lang)}`} onClick={() => update(deleteLifeEvent(userId, e.id))} />
            </li>
          ))}
        </ul>
      ) : !category && <p className={`${sub} mt-3`}>{es ? 'Aún no has anotado nada. Toca uno para añadirlo.' : 'Nothing here yet. Tap one to add it.'}</p>}
    </section>
  );
};
