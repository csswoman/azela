'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { toneVars, type Lang, type Tone } from '@/features/skincare/ui';
import { parseLocalDate } from '@/lib/medications/schedule';
import { trackingHrefForTask, type FollowUpActionType, type VisitFollowUpTask } from '@/lib/pmos/visitContinuity';
import type { ObservationKind, VisitObservation } from '@/lib/pmos/visitObservations';
import { observationText } from '@/lib/pmos/visitObservations';
import { symptomName } from '@/features/cycle/patterns/format';

export { card, dashed, field, primaryBtn, softBtn, title, toneVars, useToast, type Lang, type Notify, type Tone } from '@/features/skincare/ui';

/** Button that sits on a tinted card. */
export const cardBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full bg-card text-foreground text-sm font-semibold whitespace-nowrap hover:bg-segmented transition-colors cursor-pointer disabled:opacity-50';
export const iconBtn = 'size-11 shrink-0 rounded-full grid place-items-center text-muted-foreground hover:text-foreground hover:bg-card transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default';
export const textLink = 'inline-flex items-center min-h-11 text-sm font-semibold text-vino underline underline-offset-4 decoration-1 cursor-pointer';
/** Card tinted with the tone set through `toneVars`. */
export const tinted = 'rounded-card bg-[var(--c1)] p-5 sm:p-6 min-w-0 flex flex-col gap-4';
export const plain = 'rounded-card bg-card p-5 sm:p-6 min-w-0 flex flex-col gap-4';
export const sub = 'text-sm text-muted-foreground text-pretty';

export const TOPIC_LOOK: Record<string, { icon: string; tone: Tone }> = {
  irregular_cycle: { icon: 'sync', tone: 'rosa' }, acne: { icon: 'grain', tone: 'durazno' }, hair_loss: { icon: 'hair', tone: 'lila' },
  hirsutism: { icon: 'body_hair', tone: 'lila' }, glucose: { icon: 'glucose', tone: 'agua' }, fatigue: { icon: 'bolt', tone: 'durazno' },
  pain: { icon: 'healing', tone: 'rosa' }, weight: { icon: 'scale', tone: 'verde' }, mood_sleep: { icon: 'bedtime', tone: 'lila' },
  medication: { icon: 'medication', tone: 'agua' }, labs: { icon: 'science', tone: 'agua' }, fertility: { icon: 'plant', tone: 'verde' },
};
export const KIND_LOOK: Record<ObservationKind, { icon: string; tone: Tone }> = {
  medication_adjustment: { icon: 'medication', tone: 'lila' }, study_request: { icon: 'science', tone: 'agua' },
  general_indication: { icon: 'chat', tone: 'rosa' }, referral: { icon: 'arrow_forward', tone: 'durazno' },
};
/** Saved from Patterns, before anyone gave it a kind. */
export const NO_KIND_LOOK = { icon: 'trending_up', tone: 'verde' as Tone };
export const ACTION_LOOK: Record<FollowUpActionType, { icon: string; tone: Tone }> = {
  reminder: { icon: 'notifications', tone: 'durazno' }, medication: { icon: 'medication', tone: 'lila' }, tracking: { icon: 'visibility', tone: 'verde' },
  appointment: { icon: 'calendar_month', tone: 'rosa' }, link_lab: { icon: 'link', tone: 'agua' },
};

const locale = (lang: Lang) => (lang === 'es' ? 'es-MX' : 'en-US');
const fmt = (iso: string, lang: Lang, opts: Intl.DateTimeFormatOptions) => parseLocalDate(iso.slice(0, 10)).toLocaleDateString(locale(lang), opts).replace('.', '');
export const shortDay = (iso: string, lang: Lang, today: string) => fmt(iso, lang, { day: 'numeric', month: 'short', ...(iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
export const longDay = (iso: string, lang: Lang) => { const s = fmt(iso, lang, { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
export const weekday = (iso: string, lang: Lang) => fmt(iso, lang, { weekday: 'short' });
export const dayNumber = (iso: string) => Number(iso.slice(8, 10));

/** Calendar page with the day of an appointment. */
export function DateLeaf({ iso, lang, small }: { iso: string; lang: Lang; small?: boolean }) {
  return (
    <span className={`shrink-0 overflow-hidden rounded-[20px] bg-card pb-2 text-center text-sm leading-tight text-muted-foreground ${small ? 'w-[76px]' : 'w-[92px]'}`}>
      <span className="mb-1 block bg-[var(--c)] py-1 font-semibold text-white dark:text-[#2A1A22]">{fmt(iso, lang, { month: 'short' })}</span>
      <span className={`block font-semibold leading-none tracking-tight text-foreground ${small ? 'text-3xl' : 'text-4xl'}`}>{dayNumber(iso)}</span>
      <span className="mt-1 block">{weekday(iso, lang)}</span>
    </span>
  );
}

export function Bubble({ icon, className = 'size-11', size = 20 }: { icon: string; className?: string; size?: number }) {
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full bg-[var(--c1)] text-[var(--ct)] ${className}`}><Icon name={icon} size={size} /></span>;
}

export interface IconOption { id: string; label: string; icon: string; tone: Tone }
/** Round icons with their name below. `selected` holds one or several ids. */
export function IconPicker({ label, options, selected, onPick, className, disabled }: {
  label: string; options: IconOption[]; selected: string[]; onPick: (id: string) => void; className: string; disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className={`grid gap-x-1 gap-y-3 ${className}`}>
      {options.map((o) => {
        const on = selected.includes(o.id);
        return (
          <button key={o.id} type="button" aria-pressed={on} disabled={disabled} onClick={() => onPick(o.id)} style={toneVars(o.tone)}
            className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl py-1 text-center text-[13px] leading-tight cursor-pointer ${on ? 'font-semibold text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            <span aria-hidden="true" className={`grid size-[52px] place-items-center rounded-full transition-colors ${on ? 'bg-[var(--c)] text-white dark:text-[#2A1A22] ring-2 ring-[var(--c)] ring-offset-2 ring-offset-card' : 'bg-[var(--c1)] text-[var(--ct)]'}`}>
              <Icon name={o.icon} size={23} />
            </span>
            <span className="max-w-full text-pretty">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function CheckButton({ done, label, onClick }: { done: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={done} aria-label={label} onClick={onClick} className="-ml-2 -my-1 grid size-11 shrink-0 place-items-center rounded-full cursor-pointer">
      <span className={`grid size-7 place-items-center rounded-full ${done ? 'bg-verde text-white dark:text-[#2A1A22]' : 'border-2 border-muted-foreground'}`}>{done && <Icon name="check" size={16} weight="bold" />}</span>
    </button>
  );
}

/** Suggested question that is added with one tap. */
export function SuggestionCard({ text, icon, tone, note, onCard, onAdd }: { text: string; icon: string; tone: Tone; note?: string; onCard?: boolean; onAdd: () => void }) {
  return (
    <button type="button" onClick={onAdd} style={toneVars(tone)}
      className={`flex w-[82%] shrink-0 snap-start items-start gap-2.5 rounded-3xl p-3 text-left text-[15px] leading-snug text-foreground cursor-pointer sm:w-auto ${onCard ? 'bg-card' : 'bg-[var(--c1)]'}`}>
      <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-full text-[var(--ct)] ${onCard ? 'bg-[var(--c1)]' : 'bg-card'}`}><Icon name={icon} size={18} /></span>
      <span className="min-w-0 flex-1">{note && <span className="block text-[13px] font-semibold text-[var(--ct)]">{note}</span>}{text}</span>
      <Icon name="add" size={20} className="self-center text-[var(--ct)]" />
    </button>
  );
}
/** One row that scrolls sideways on phones, two columns from `sm` up. */
export const suggestionRow = '-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-2 overflow-x-auto px-5 py-0.5 scrollbar-hide sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0';

/** What an observation says, with the figures from Patterns when they may be shown. */
export function observationLines(o: VisitObservation, lang: Lang, hideNumbers: boolean): { main: string; detail: string } {
  const snapshot = o.symptom_key ? (hideNumbers ? symptomName(o.symptom_key, lang) : observationText(o, lang)) : '';
  const note = o.question.trim();
  return note ? { main: note, detail: snapshot } : { main: snapshot, detail: '' };
}

export const taskHref = (task: VisitFollowUpTask): string | null =>
  task.actionType === 'medication' ? '/medications' : task.actionType === 'tracking' ? trackingHrefForTask(task.title) : task.actionType === 'reminder' ? '/pmos?tab=labs' : null;
