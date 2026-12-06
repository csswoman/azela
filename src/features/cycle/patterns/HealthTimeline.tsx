'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { useAppointments } from '@/hooks/useAppointments';
import { useLabResults } from '@/hooks/useLabResults';
import { TreatmentComparisonPanel } from '@/features/health/pmos/TreatmentComparison';

interface TimelineEvent {
  id: string;
  date: string;
  title: string;
  detail?: string | null;
  icon: string;
  iconClass: string;
  compare?: boolean;
}

function anchorIconClass(kind: string): string {
  if (kind === 'dose' || kind === 'medication') return 'text-lila';
  if (kind === 'care') return 'text-verde-ink';
  return 'text-vino';
}

export function HealthTimeline({ userId, lang, from, to }: {
  userId: string;
  lang: 'es' | 'en';
  from: string;
  to: string;
}) {
  const es = lang === 'es';
  const treatment = useTreatmentAnchors(userId);
  const appointments = useAppointments();
  const labs = useLabResults();
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const labDays = new Set(labs.results.map((row) => row.date.slice(0, 10)));
  const events: TimelineEvent[] = [
    ...treatment.anchors.map((anchor) => ({
      id: anchor.id, date: anchor.date, detail: anchor.label,
      icon: anchor.kind === 'care' ? 'spa' : 'medication',
      iconClass: anchorIconClass(anchor.kind),
      title: anchor.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change')
        : anchor.kind === 'medication' ? (es ? 'Inicio de medicación' : 'Medication started')
          : (es ? 'Inicio de producto o rutina' : 'Product or routine started'),
      compare: true,
    })),
    ...appointments.items.map((appointment) => ({
      id: `visit:${appointment.id}`, date: appointment.date, detail: appointment.specialty,
      icon: 'event', iconClass: 'text-vino', title: es ? 'Consulta' : 'Visit',
    })),
    ...Array.from(labDays, (date) => ({
      id: `labs:${date}`, date, title: es ? 'Análisis registrados' : 'Lab results recorded', icon: 'science', iconClass: 'text-vino',
    })),
  ];
  const inRange = events.filter((event) => event.date >= from && event.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const visible = expanded ? inRange : inRange.slice(0, 6);
  const loading = treatment.loading || appointments.loading || labs.loading;
  const partial = treatment.error || !appointments.available || !!labs.error;
  const format = new Intl.DateTimeFormat(es ? 'es-PE' : 'en-US', { dateStyle: 'medium', timeZone: 'UTC' });

  return (
    <section className="rounded-card bg-card p-5 sm:p-7" aria-labelledby="health-timeline-title">
      <h2 id="health-timeline-title" className="text-xl font-semibold tracking-tight">{es ? 'Historial de cambios' : 'History of changes'}</h2>
      {loading ? (
        <p role="status" className="mt-3 text-sm text-muted-foreground">{es ? 'Cargando historial…' : 'Loading history…'}</p>
      ) : (
        <>
          {partial && <p role="status" className="mt-2 text-sm text-muted-foreground">
            {es ? 'Algunos registros no están disponibles. Vuelve a abrir la página con conexión.' : 'Some records are unavailable. Reopen this page when you are online.'}
          </p>}
          {inRange.length === 0 && !partial ? (
            <p className="mt-2 text-sm text-muted-foreground">{es ? 'No hay cambios registrados en este periodo.' : 'No changes recorded in this period.'}</p>
          ) : (
            <ol className="mt-2 divide-y divide-border">
              {visible.map((event) => (
                <li key={event.id} className="py-3">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                    <Icon name={event.icon} size={20} className={`shrink-0 ${event.iconClass}`} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm font-semibold">{event.title}{event.detail && ` · ${event.detail}`}</p>
                      <time dateTime={event.date} className="text-sm text-muted-foreground">{format.format(new Date(`${event.date}T12:00:00Z`))}</time>
                    </div>
                    {event.compare ? (
                      <button type="button" aria-expanded={selected === event.id}
                        className="col-start-2 min-h-10 justify-self-start text-left text-sm font-semibold text-vino hover:underline sm:col-start-auto"
                        onClick={() => setSelected((current) => current === event.id ? null : event.id)}>
                        {selected === event.id ? (es ? 'Cerrar comparación' : 'Close comparison') : (es ? 'Ver antes y después' : 'Compare before and after')}
                      </button>
                    ) : event.icon === 'event' && (
                      <Link href="/visit" className="col-start-2 inline-flex min-h-10 items-center text-sm font-semibold text-vino hover:underline sm:col-start-auto">
                        {es ? 'Mi consulta' : 'My visit'}
                      </Link>
                    )}
                  </div>
                  {selected === event.id && (
                    <div className="mt-2 rounded-2xl border border-border">
                      <TreatmentComparisonPanel lang={lang} data={treatment} initialAnchor={event.id} />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {inRange.length > 6 && (
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
              className="min-h-10 text-sm font-semibold text-vino hover:underline">
              {expanded ? (es ? 'Ver menos' : 'Show fewer') : (es ? 'Ver todos los cambios' : 'Show all changes')}
            </button>
          )}
        </>
      )}
    </section>
  );
}
