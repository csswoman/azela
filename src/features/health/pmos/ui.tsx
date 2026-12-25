'use client';
import React from 'react';

/** Visual building blocks shared by the PMOS kit tabs. */

export type Lang = 'es' | 'en';

export interface PanelDisclosure {
  open: boolean;
  onToggle: () => void;
  /** Short status shown in the header when collapsed. */
  summary?: React.ReactNode;
}

/** Accessible on/off switch. */
export const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
    className="relative inline-flex min-h-10 min-w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">
    <span className={`inline-flex h-8 w-14 items-center rounded-full transition-colors ${checked ? 'bg-verde' : 'bg-rosa-soft'}`}>
      <span className={`inline-block size-6 rounded-full bg-card transition-transform ${checked ? 'translate-x-7' : 'translate-x-1'}`} />
    </span>
  </button>
);

export const fmtShort = (iso: string, lang: Lang, year = true) => {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).replace('.', '');
};

export const monthName = (iso: string, lang: Lang, style: 'long' | 'short' = 'long') => {
  const [y, m] = iso.slice(0, 7).split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(lang === 'es' ? 'es-MX' : 'en-US', { month: style }).replace('.', '');
};

/** The last `n` months as YYYY-MM, oldest first, ending with the month of `today`. */
export const lastMonths = (today: string, n: number): string[] => {
  const [y, m] = today.split('-').map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
};

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Section title with an optional note under it and a control on the right. */
export const CardHead: React.FC<{ title: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; id?: string }> = ({ title, note, action, id }) => (
  <div className="flex items-start justify-between gap-3">
    <div className="min-w-0">
      <h2 id={id} className="text-xl font-semibold tracking-tight text-foreground text-balance">{title}</h2>
      {note && <p className="mt-1 text-sm text-muted-foreground text-pretty">{note}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
