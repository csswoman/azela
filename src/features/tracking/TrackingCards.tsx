'use client';

import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { primaryBtn, roundBtn, shortDate, softBtn, toneVars, type Lang } from '@/features/skincare/ui';
import type { TrackingMap } from '@/lib/tracking/map';
import type { CustomTracking } from '@/lib/tracking/types';
import type { TrackingWindow } from '@/lib/tracking/window';
import { CHANGE_KIND, TemplateIcon, noteTag, roundOnTint, templateLook } from './look';
import { ProgressMap } from './ProgressMap';

export interface TrackingEntry { item: CustomTracking; win: TrackingWindow; map: TrackingMap; loggedToday: boolean }

export function TrackingTags({ item, lang, className = noteTag }: { item: CustomTracking; lang: Lang; className?: string }) {
  if (!item.reducedLog && !item.changeKind) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {item.reducedLog && <span className={className}>{lang === 'es' ? 'Registro reducido' : 'Reduced log'}</span>}
      {item.changeKind && <span className={className}>{CHANGE_KIND[item.changeKind][lang]}</span>}
    </span>
  );
}

export function remainingLabel({ item, win }: Pick<TrackingEntry, 'item' | 'win'>, lang: Lang, hideNumbers: boolean): string {
  const es = lang === 'es';
  if (item.durationUnit === 'cycles') {
    if (win.cyclesStarted === 0) return es ? 'Empieza con tu próxima regla' : 'Starts with your next period';
    if (hideNumbers) return es ? 'Por ciclos, en curso' : 'By cycles, in progress';
    return es ? `Ciclo ${win.cyclesStarted} de ${item.durationValue}` : `Cycle ${win.cyclesStarted} of ${item.durationValue}`;
  }
  if (hideNumbers) return es ? 'En curso' : 'In progress';
  const n = win.remainingDays;
  return es ? `${n === 1 ? 'Queda' : 'Quedan'} ${n} ${n === 1 ? 'día' : 'días'}` : `${n} ${n === 1 ? 'day' : 'days'} left`;
}

interface CardProps { entry: TrackingEntry; lang: Lang; hideNumbers: boolean; onOpen: () => void; onMenu: () => void }

export function ActiveCard({ entry, lang, hideNumbers, wide, onOpen, onMenu }: CardProps & { wide: boolean }) {
  const { item, map, loggedToday } = entry;
  const es = lang === 'es';
  const look = templateLook(item.templateId);
  return (
    <li style={toneVars(look.tone)} className={`min-w-0 rounded-card bg-[var(--c1)] p-5 flex flex-col gap-4 ${wide ? 'md:grid md:grid-cols-2 md:gap-x-8 md:p-7' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h3 className="text-xl font-semibold leading-tight tracking-tight text-foreground [overflow-wrap:anywhere]">{item.title}</h3>
          <p className="text-sm font-medium text-[var(--ct)]">{remainingLabel(entry, lang, hideNumbers)}</p>
          <TrackingTags item={item} lang={lang} />
        </div>
        <TemplateIcon name={look.icon} />
      </div>
      <div className={`flex min-h-28 flex-1 items-center ${wide ? 'md:col-start-2 md:row-span-3 md:row-start-1' : ''}`}>
        <ProgressMap map={map} lang={lang} hideNumbers={hideNumbers} className={wide ? 'max-h-32 md:max-h-48' : 'max-h-32'} />
      </div>
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Icon name={loggedToday ? 'check_circle' : 'circle'} size={19} className="text-[var(--ct)]" />
        {loggedToday ? (es ? 'Hoy ya registraste' : 'Logged today') : (es ? 'Hoy sin registrar' : 'Not logged today')}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onOpen} className={`${primaryBtn} flex-1`}>{es ? 'Ver avance' : 'View progress'}</button>
        <Link href="/log" aria-label={es ? 'Registrar hoy' : 'Log today'} title={es ? 'Registrar hoy' : 'Log today'} className={roundOnTint}><Icon name="edit" size={20} /></Link>
        <button type="button" onClick={onMenu} aria-label={es ? `Más opciones de ${item.title}` : `More options for ${item.title}`} className={roundOnTint}><Icon name="more_horiz" size={22} weight="bold" /></button>
      </div>
    </li>
  );
}

export function CompletedCard({ entry, lang, hideNumbers, onOpen, onMenu, onReopen }: CardProps & { onReopen: () => void }) {
  const { item, win } = entry;
  const es = lang === 'es';
  const look = templateLook(item.templateId);
  return (
    <li style={toneVars(look.tone)} className="min-w-0 rounded-card bg-card p-4 flex flex-col justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-full bg-[var(--c1)] text-[var(--ct)]"><Icon name={look.icon} size={26} /></span>
        <div className="flex min-w-0 flex-col gap-1">
          <h3 className="text-base font-semibold leading-tight text-foreground [overflow-wrap:anywhere]">{item.title}</h3>
          {!hideNumbers && <p className="text-sm text-muted-foreground">{`${shortDate(win.startDate, lang)} ${es ? 'al' : 'to'} ${shortDate(win.endDate, lang)}`}</p>}
          <TrackingTags item={item} lang={lang} className="inline-flex rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground whitespace-nowrap" />
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onOpen} className={`${softBtn} flex-1 !px-3`}>{es ? 'Ver resumen' : 'View summary'}</button>
        {item.status === 'completed' && <button type="button" onClick={onReopen} className={`${softBtn} flex-1 !px-3`}><Icon name="undo" size={18} />{es ? 'Reabrir' : 'Reopen'}</button>}
        <button type="button" onClick={onMenu} aria-label={es ? `Más opciones de ${item.title}` : `More options for ${item.title}`} className={`${roundBtn} !bg-secondary`}><Icon name="more_horiz" size={22} weight="bold" /></button>
      </div>
    </li>
  );
}
