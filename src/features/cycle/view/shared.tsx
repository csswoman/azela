'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { TONES, type Tone } from '@/features/health/pmos/visuals';
import { parseLocalDate } from '@/lib/cycle/cycleEngine';

/** Small pieces shared by the three tabs of the "Ciclo" page. */

export type Lang = 'es' | 'en';
export const title = 'text-xl font-semibold leading-tight tracking-tight text-foreground text-balance';
export const sub = 'text-sm text-muted-foreground text-pretty';
export const label = 'text-[15px] font-semibold text-foreground';
/** A form or a detail inside a card. */
export const box = 'rounded-[20px] bg-secondary p-4';

const tidy = (s: string) => s.replace('.', '');
/** "3 feb", with the year when it is not the current one. */
export const fmtDay = (day: string | Date, lang: Lang) => {
  const d = typeof day === 'string' ? parseLocalDate(day) : day;
  const other = d.getFullYear() !== new Date().getFullYear();
  return tidy(new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', ...(other ? { year: 'numeric' } : {}) }).format(d));
};
export const fmtRange = (from: Date, to: Date, lang: Lang) => {
  const short = (d: Date) => tidy(new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(d));
  return from.getTime() === to.getTime() ? short(from) : `${short(from)} ${lang === 'es' ? 'al' : 'to'} ${short(to)}`;
};
export const fmtNum = (n: number, lang: Lang) => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(n);
/** "+12" or "−12", with a real minus sign. */
export const signed = (n: number, lang: Lang) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmtNum(Math.abs(n), lang)}`;
export const daysText = (n: number, lang: Lang) => (lang === 'es' ? `${n} ${n === 1 ? 'día' : 'días'}` : `${n} ${n === 1 ? 'day' : 'days'}`);

/** Tinted tile: icon, value and what it means. */
export const Tile: React.FC<{ tone: Tone; icon: string; value: React.ReactNode; children: React.ReactNode; info?: React.ReactNode; note?: React.ReactNode; className?: string }> = ({ tone, icon, value, children, info, note, className = '' }) => (
  <div className={`flex min-w-0 flex-col gap-0.5 rounded-[20px] p-3 ${TONES[tone].soft} ${className}`}>
    <span className={`mb-1 flex h-6 items-center justify-between ${TONES[tone].ink}`}><Icon name={icon} size={20} />{info}</span>
    <dd className="text-base font-semibold leading-tight tracking-tight text-foreground text-balance tabular-nums sm:text-[17px]">{value}</dd>
    <dt className="text-[13px] leading-tight text-muted-foreground text-pretty">{children}</dt>
    {note && <dd className={`mt-auto pt-1 text-[13px] font-semibold leading-tight ${TONES[tone].ink}`}>{note}</dd>}
  </div>
);

export const IconDisc: React.FC<{ tone: Tone; icon: string; onTint?: boolean; className?: string }> = ({ tone, icon, onTint, className = 'size-11' }) => (
  <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-full ${onTint ? 'bg-card' : TONES[tone].soft} ${TONES[tone].ink} ${className}`}><Icon name={icon} size={22} /></span>
);

const Knob: React.FC<{ on: boolean }> = ({ on }) => (
  <span aria-hidden="true" className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-primary' : 'bg-muted-foreground'}`}>
    <span className={`absolute left-[3px] top-[3px] size-[22px] rounded-full bg-card transition-transform motion-reduce:transition-none ${on ? 'translate-x-5' : ''}`} />
  </span>
);
/** On/off switch. With `children` the whole row is the button. */
export const Toggle: React.FC<{ on: boolean; onChange: (on: boolean) => void; label?: string; children?: React.ReactNode }> = ({ on, onChange, label: name, children }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={name} onClick={() => onChange(!on)}
    className={`flex min-h-11 shrink-0 cursor-pointer items-center justify-between gap-3 rounded-2xl text-left text-[15px] font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${children ? 'w-full' : ''}`}>
    {children}<Knob on={on} />
  </button>
);

/** Pill for one option inside a form. */
export const optionPill = (on: boolean, onTint = false) => `inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-foreground font-semibold text-background' : `font-medium text-foreground ${onTint ? 'bg-card hover:bg-segmented' : 'bg-secondary hover:bg-segmented'}`}`;

export const Options: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label: name, hint, children }) => (
  <div role="group" aria-label={name}>
    <p className="mb-2 text-sm font-semibold text-foreground">{name}{hint && <span className="font-normal text-muted-foreground"> {hint}</span>}</p>
    <div className="flex flex-wrap gap-1.5">{children}</div>
  </div>
);

/** 1 to 5. Choosing the same number again clears it. */
export const Scale5: React.FC<{ label: string; value: number | null | undefined; onChange: (n: number | null) => void }> = ({ label: name, value, onChange }) => (
  <Options label={name}>
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" aria-pressed={value === n} aria-label={`${name}: ${n}`} onClick={() => onChange(value === n ? null : n)}
        className={`size-11 cursor-pointer rounded-full text-[15px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-primary ${value === n ? 'bg-foreground text-background' : 'bg-card text-foreground hover:bg-segmented'}`}>{n}</button>
    ))}
  </Options>
);

/** Field on a tinted or gray box. */
export const boxField = 'mt-1 block w-full min-w-0 min-h-12 rounded-2xl bg-card px-4 text-base sm:text-sm font-normal text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary';

export const DeleteButton: React.FC<{ label: string; onClick: () => void }> = ({ label: name, onClick }) => (
  <button type="button" onClick={onClick} aria-label={name} className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors hover:bg-card hover:text-destructive focus-visible:outline-2 focus-visible:outline-primary"><Icon name="delete" size={18} /></button>
);
