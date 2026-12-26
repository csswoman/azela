'use client';
import React from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useAppointments } from '@/hooks/useAppointments';
import { useAppStore } from '@/stores/appStore';
import { daysUntil, lastPastAppointment, nextAppointment, showAppointmentBanner } from '@/lib/pmos/appointments';
import { readContinuityState } from '@/lib/pmos/visitContinuity';
import { showFeedbackPrompt } from '@/lib/pmos/visitFeedback';
import { toLocalISO } from '@/lib/medications/schedule';
/** Shows from 3 days before the next appointment, and asks about the last one during the week after it. Renders nothing without data or table. */
export const AppointmentBanner: React.FC = () => {
  const { language } = useLanguage();
  const es = language === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { items, available } = useAppointments();
  const today = toLocalISO(new Date());
  const next = available ? nextAppointment(items, today) : null;
  if (!next || !showAppointmentBanner(next.date, today)) {
    const past = available ? lastPastAppointment(items, today) : null;
    if (!past || !userId || !showFeedbackPrompt(past.date, today, readContinuityState(userId).feedbackByVisit[past.id])) return null;
    return (
      <Link href="/visit#after" className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 hover:border-primary/60">
        <Icon name="event" size={22} className="text-primary shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="font-bold text-foreground">{es ? '¿Cómo fue tu consulta?' : 'How was your visit?'}</p>
          <p className="text-sm text-muted-foreground">{es ? 'Cuéntalo en un minuto y anota lo que te indicaron.' : 'Tell us in a minute and write down what you were told.'}</p>
        </div>
        <Icon name="chevron_right" size={20} className="text-muted-foreground shrink-0" />
      </Link>
    );
  }
  const n = daysUntil(next.date, today);
  const when = n === 0 ? (es ? 'hoy' : 'today') : n === 1 ? (es ? 'mañana' : 'tomorrow') : es ? `en ${n} días` : `in ${n} days`;
  return (
    <Link href="/visit" className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 hover:border-primary/60">
      <Icon name="event" size={22} className="text-primary shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="font-bold text-foreground">{es ? `Tu cita es ${when}` : `Your appointment is ${when}`}{next.time ? ` · ${next.time}` : ''}</p>
        <p className="text-sm text-muted-foreground">{es ? 'Revisa qué llevar: análisis pendientes y tus preguntas.' : 'Check what to bring: pending tests and your questions.'}</p>
      </div>
      <Icon name="chevron_right" size={20} className="text-muted-foreground shrink-0" />
    </Link>
  );
};
export default AppointmentBanner;
