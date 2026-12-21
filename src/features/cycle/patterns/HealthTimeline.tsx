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
  href?: string;
  hrefLabel?: string;
  compare?: boolean;
}

function anchorBadgeClass(kind: string): string {
  if (kind === 'dose' || kind === 'medication') return 'bg-lila-soft text-lila';
  if (kind === 'care') return 'bg-verde-soft text-verde-ink';
  return 'bg-rosa-soft text-primary';
}

export function HealthTimeline({ userId, lang, from, to, hideWhenEmpty = false }: {
  userId: string;
  lang: 'es' | 'en';
  from: string;
  to: string;
  hideWhenEmpty?: boolean;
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
      iconClass: anchorBadgeClass(anchor.kind),
      href: anchor.kind === 'care' ? '/skincare' : '/log?tab=meds',
      hrefLabel: anchor.kind === 'care' ? (es ? 'Ver en Skincare' : 'View in Skincare') : (es ? 'Ver en Medicación' : 'View in Meds'),
      title: anchor.kind === 'dose' ? (es ? 'Cambio de dosis' : 'Dose change')
        : anchor.kind === 'medication' ? (es ? 'Inicio de medicación' : 'Medication started')
          : (es ? 'Inicio de producto o rutina' : 'Product or routine started'),
      compare: true,
    })),
    ...appointments.items.map((appointment) => ({
      id: `visit:${appointment.id}`, date: appointment.date, detail: appointment.specialty,
      icon: 'event', iconClass: 'bg-rosa-soft text-primary', href: '/visit', hrefLabel: es ? 'Mi consulta' : 'My visit', title: es ? 'Consulta' : 'Visit',
    })),
    ...Array.from(labDays, (date) => ({
      id: `labs:${date}`, date, icon: 'science', iconClass: 'bg-durazno-soft text-durazno-ink', href: '/pmos?tab=labs', hrefLabel: es ? 'Ver análisis' : 'View labs', title: es ? 'Análisis registrados' : 'Lab results recorded',
    })),
  ];
  const inRange = events.filter((event) => event.date >= from && event.date <= to)
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  const visible = expanded ? inRange : inRange.slice(0, 6);
  const loading = treatment.loading || appointments.loading || labs.loading;
  const partial = treatment.error || !appointments.available || !!labs.error;
  if (hideWhenEmpty && !loading && inRange.length === 0 && !partial) return null;
  const format = new Intl.DateTimeFormat(es ? 'es' : 'en', { dateStyle: 'medium', timeZone: 'UTC' });

  return (
    <section className="rounded-[28px] bg-card p-5 sm:p-7 flex flex-col gap-5" aria-labelledby="health-timeline-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="health-timeline-title" className="text-foreground text-xl font-semibold tracking-tight">{es ? 'Historial de cambios' : 'History of changes'}</h2>
          <p className="text-sm text-muted-foreground text-pretty">
            {es ? 'Medicación, rutinas, consultas y análisis registrados en este periodo' : 'Medications, routines, visits and labs recorded in this period'}
          </p>
        </div>
        {!loading && inRange.length > 0 && (
          <span className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-muted-foreground tabular-nums">
            {es ? `${inRange.length} ${inRange.length === 1 ? 'cambio' : 'cambios'}` : `${inRange.length} ${inRange.length === 1 ? 'change' : 'changes'}`}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs" aria-label={es ? 'Dónde se registra esta información' : 'Where this data is logged'}>
        <span className="text-muted-foreground font-medium">{es ? 'Registrar o editar:' : 'Log or edit:'}</span>
        <Link href="/log?tab=symptoms" className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5 font-semibold text-foreground hover:bg-rosa-soft hover:text-primary transition-colors">
          <Icon name="monitoring" size={14} />
          {es ? 'Síntomas' : 'Symptoms'}
        </Link>
        <Link href="/log?tab=meds" className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5 font-semibold text-foreground hover:bg-rosa-soft hover:text-primary transition-colors">
          <Icon name="medication" size={14} />
          {es ? 'Medicación' : 'Meds'}
        </Link>
        <Link href="/skincare" className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5 font-semibold text-foreground hover:bg-rosa-soft hover:text-primary transition-colors">
          <Icon name="spa" size={14} />
          Skincare
        </Link>
        <Link href="/pmos?tab=labs" className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1.5 font-semibold text-foreground hover:bg-rosa-soft hover:text-primary transition-colors">
          <Icon name="science" size={14} />
          {es ? 'Análisis' : 'Labs'}
        </Link>
      </div>
      {loading ? (
        <div className="flex flex-col gap-2.5" aria-busy="true" aria-label={es ? 'Cargando historial…' : 'Loading history…'}>
          {[0, 1, 2].map((i) => <div key={i} className="h-16 rounded-2xl bg-secondary animate-pulse" />)}
        </div>
      ) : (
        <>
          {partial && <p role="status" className="rounded-2xl bg-durazno-soft text-durazno-ink px-4 py-3 text-sm">
            {es ? 'Algunos registros no están disponibles. Vuelve a abrir la página con conexión.' : 'Some records are unavailable. Reopen this page when you are online.'}
          </p>}
          {inRange.length === 0 && !partial ? (
            <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2 text-sm text-muted-foreground text-pretty">
              <p>
                {events.length > 0
                  ? (es ? 'No hay cambios registrados en este periodo. Prueba con un rango más amplio para ver cambios anteriores.' : 'No changes recorded in this period. Try a wider range to see earlier changes.')
                  : (es ? 'Aún no hay cambios registrados en este periodo. Cuando añadas medicación, productos de skincare, análisis o consultas aparecerán aquí.' : 'No changes recorded in this period yet. Medications, skincare products, labs or visits you add will appear here.')}
              </p>
            </div>
          ) : (
            <ol className="flex flex-col gap-2.5">
              {visible.map((event) => (
                <li key={event.id} className="rounded-2xl bg-secondary p-3.5 sm:p-4 flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span aria-hidden="true" className={`size-10 shrink-0 rounded-full inline-flex items-center justify-center ${event.iconClass}`}>
                        <Icon name={event.icon} size={20} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-sm sm:text-base font-semibold text-foreground">
                          {event.title}{event.detail && <span className="font-normal text-muted-foreground"> · {event.detail}</span>}
                        </p>
                        <time dateTime={event.date} className="text-xs sm:text-sm text-muted-foreground">{format.format(new Date(`${event.date}T12:00:00Z`))}</time>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
                      {event.href && event.hrefLabel && (
                        <Link
                          href={event.href}
                          className="inline-flex min-h-10 px-3.5 items-center gap-1 rounded-full bg-card border border-border text-xs sm:text-sm font-semibold text-primary hover:border-primary/40 transition-colors"
                        >
                          {event.hrefLabel}
                          <Icon name="arrow_forward" size={14} />
                        </Link>
                      )}
                      {event.compare && (
                        <button
                          type="button"
                          aria-expanded={selected === event.id}
                          className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors ${
                            selected === event.id
                              ? 'bg-rosa-soft border-[1.5px] border-rosa text-vino'
                              : 'bg-card border-border text-foreground hover:border-primary/40'
                          }`}
                          onClick={() => setSelected((current) => current === event.id ? null : event.id)}
                        >
                          <Icon name={selected === event.id ? 'close' : 'compare_arrows'} size={16} />
                          {selected === event.id ? (es ? 'Cerrar comparación' : 'Close comparison') : (es ? 'Ver antes y después' : 'Compare before and after')}
                        </button>
                      )}
                    </div>
                  </div>
                  {selected === event.id && (
                    <div className="pt-3 border-t border-border/80">
                      <TreatmentComparisonPanel lang={lang} data={treatment} initialAnchor={event.id} />
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
          {inRange.length > 6 && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="self-start inline-flex min-h-10 px-4 items-center rounded-full bg-secondary text-sm font-semibold text-primary hover:underline"
            >
              {expanded ? (es ? 'Ver menos' : 'Show fewer') : (es ? 'Ver todos los cambios' : 'Show all changes')}
            </button>
          )}
        </>
      )}
    </section>
  );
}
