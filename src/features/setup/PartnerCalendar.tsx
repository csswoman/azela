'use client';

import React, { useState } from 'react';
import { toISODate } from '@/lib/planner/week';

interface Entry { kind: string; start_date: string; end_date: string | null }

export default function PartnerCalendar({ entries, es }: { entries: Entry[]; es: boolean }) {
  const [month, setMonth] = useState(() => { const today = new Date(); return new Date(today.getFullYear(), today.getMonth(), 1); });
  const format = new Intl.DateTimeFormat(es ? 'es' : 'en', { month: 'long', year: 'numeric' });
  const weekday = new Intl.DateTimeFormat(es ? 'es' : 'en', { weekday: 'short' });
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const offset = (month.getDay() + 6) % 7;
  return <section className="space-y-3" aria-label={es ? 'Calendario compartido' : 'Shared calendar'}>
    <div className="flex items-center justify-between gap-2">
      <button type="button" className="min-h-11 px-3" aria-label={es ? 'Mes anterior' : 'Previous month'} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button>
      <h3 className="font-semibold capitalize" aria-live="polite">{format.format(month)}</h3>
      <button type="button" className="min-h-11 px-3" aria-label={es ? 'Mes siguiente' : 'Next month'} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button>
    </div>
    <table className="w-full table-fixed text-center text-sm">
      <thead><tr>{Array.from({ length: 7 }, (_, i) => <th scope="col" key={i} className="font-medium text-muted-foreground">{weekday.format(new Date(2024, 0, i + 1))}</th>)}</tr></thead>
      <tbody>{Array.from({ length: Math.ceil((days + offset) / 7) }, (_, week) => <tr key={week}>{Array.from({ length: 7 }, (_, day) => {
        const n = week * 7 + day - offset + 1;
        if (n < 1 || n > days) return <td key={day} />;
        const iso = toISODate(new Date(month.getFullYear(), month.getMonth(), n));
        const period = entries.some((entry) => entry.kind === 'period' && entry.start_date <= iso && (entry.end_date ?? entry.start_date) >= iso);
        const intimate = entries.some((entry) => entry.kind === 'intimacy' && entry.start_date === iso);
        const label = [iso, period && (es ? 'periodo' : 'period'), intimate && (es ? 'fecha íntima' : 'intimate date')].filter(Boolean).join(', ');
        return <td key={day} className="p-1"><span role="img" aria-label={label} title={label} className={`mx-auto flex min-h-10 max-w-10 items-center justify-center rounded-lg ${period ? 'bg-petal/30 font-semibold' : ''} ${intimate ? 'ring-2 ring-primary' : ''}`}>{n}</span></td>;
      })}</tr>)}</tbody>
    </table>
    <p className="text-xs text-muted-foreground">{es ? 'Fondo: periodo registrado. Contorno: fecha íntima compartida.' : 'Filled: recorded period. Outline: shared intimate date.'}</p>
  </section>;
}
