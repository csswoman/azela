'use client';
import React from 'react';
import { Icon } from '@/components/ui/Icon';

/** Visual building blocks shared by the PMOS kit tabs. */

export type Lang = 'es' | 'en';

export interface PanelDisclosure {
  open: boolean;
  onToggle: () => void;
  /** Short status shown in the header when collapsed. */
  summary?: React.ReactNode;
}

/** White card with an icon bubble, title, optional subtitle and a right-aligned action. */
export const Panel: React.FC<{
  icon?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  disclosure?: PanelDisclosure;
  className?: string;
  bubbleClassName?: string;
  titleId?: string;
  children?: React.ReactNode;
}> = ({ icon, title, subtitle, action, disclosure, className = '', bubbleClassName = 'bg-rosa-soft text-rosa', titleId, children }) => {
  const autoId = React.useId();
  const bodyId = `${autoId}-body`;
  const isOpen = disclosure ? disclosure.open : true;

  return (
    <section aria-labelledby={titleId} className={`bg-card rounded-card p-5 sm:p-7 flex flex-col gap-5 min-w-0 ${className}`}>
      <div className="flex items-start gap-4">
        {icon && (
          <span className={`size-12 shrink-0 rounded-full flex items-center justify-center ${bubbleClassName}`} aria-hidden="true">
            <Icon name={icon} size={22} />
          </span>
        )}
        <div className="flex-1 min-w-0 flex flex-col gap-0.5 self-center">
          {disclosure ? (
            <h2 id={titleId} className="text-foreground text-xl font-semibold tracking-tight text-balance">
              <button
                type="button"
                aria-expanded={disclosure.open}
                aria-controls={bodyId}
                onClick={disclosure.onToggle}
                className="w-full min-h-11 flex items-center justify-between gap-3 text-left rounded-2xl -my-1.5 py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span>{title}</span>
                  {!disclosure.open && disclosure.summary && (
                    <span className="text-xs font-semibold rounded-full bg-secondary text-muted-foreground px-2.5 py-0.5">
                      {disclosure.summary}
                    </span>
                  )}
                </span>
                <Icon
                  name="expand_more"
                  size={22}
                  className={`shrink-0 text-muted-foreground motion-safe:transition-transform ${disclosure.open ? 'rotate-180' : ''}`}
                />
              </button>
            </h2>
          ) : (
            <h2 id={titleId} className="text-foreground text-xl font-semibold tracking-tight text-balance">{title}</h2>
          )}
          {subtitle && isOpen && <p className="text-sm text-muted-foreground text-pretty">{subtitle}</p>}
        </div>
        {action && isOpen && <div className="shrink-0 self-center">{action}</div>}
      </div>
      {disclosure ? (
        <div id={bodyId} hidden={!isOpen} className={isOpen ? 'flex flex-col gap-5' : undefined}>
          {children}
        </div>
      ) : (
        children
      )}
    </section>
  );
};

/** Soft rounded pill used for neutral badges and small actions. */
export const pillClass = 'inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold transition-colors';

/** Primary filled button. */
export const primaryBtn = 'inline-flex items-center justify-center gap-2 min-h-11 px-6 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** White button that sits on a soft tile. */
export const whiteBtn = 'inline-flex items-center justify-center gap-1.5 min-h-10 px-4 rounded-full bg-card text-vino text-sm font-semibold hover:bg-rosa-soft transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** Text link with arrow. */
export const LinkArrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <>{children} <span aria-hidden="true">→</span></>
);

/**
 * Typical range band with a marker for the latest value. With no range the band is hidden;
 * with no value only the band shows.
 */
export const RangeBar: React.FC<{ value?: number | null; low?: number | null; high?: number | null; tone?: 'ok' | 'off' }> = ({ value, low, high, tone = 'ok' }) => {
  const lo = low ?? 0;
  const hi = high ?? (low != null ? low * 2 : null);
  const top = Math.max(hi != null ? hi * 1.35 : 0, value != null ? value * 1.1 : 0, 1);
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / top) * 100))}%`;
  return (
    <div className="relative h-2.5 rounded-full bg-card" aria-hidden="true">
      {hi != null && (
        <div className="absolute inset-y-0 rounded-full bg-verde-soft-alt" style={{ left: pct(lo), right: `calc(100% - ${pct(high ?? top)})` }} />
      )}
      {value != null && (
        <div className={`absolute -top-1 h-[18px] w-1.5 -translate-x-1/2 rounded-full ${tone === 'off' ? 'bg-primary' : 'bg-vino'}`} style={{ left: pct(value) }} />
      )}
    </div>
  );
};

/** Accessible on/off switch. */
export const Switch: React.FC<{ checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }> = ({ checked, onChange, label, disabled }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
    className="relative inline-flex min-h-10 min-w-14 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60">
    <span className={`inline-flex h-8 w-14 items-center rounded-full transition-colors ${checked ? 'bg-verde' : 'bg-rosa-soft'}`}>
      <span className={`inline-block size-6 rounded-full bg-card transition-transform ${checked ? 'translate-x-7' : 'translate-x-1'}`} />
    </span>
  </button>
);

/** Thin progress bar. */
export const Progress: React.FC<{ value: number; max: number; className?: string; label?: string }> = ({ value, max, className = 'bg-primary', label }) => (
  <div className="h-2 rounded-full bg-secondary overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} aria-label={label}>
    <div className={`h-full rounded-full ${className}`} style={{ width: `${Math.min(100, (value / Math.max(max, 1)) * 100)}%` }} />
  </div>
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
