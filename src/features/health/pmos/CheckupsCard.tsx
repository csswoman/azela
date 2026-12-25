'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { card, field, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useAppStore } from '@/stores/appStore';
import type { LabMarker } from '@/lib/pmos/metrics';
import { screeningInputFromOverview, screeningPlan, type ScreeningItem, type ScreeningKey, type ScreeningOverride } from '@/lib/pmos/screening';
import { readScreeningOverrides, saveScreeningOverride } from '@/lib/pmos/screeningOverrides';
import { CardHead, fmtShort, type Lang } from './ui';
import { PressureDial, TestTube, TONES, type Tone } from './visuals';

/** Where a shortcut to the labs tab lands: a lab marker, or the form for home measurements. */
export type LabsTarget = LabMarker | 'home';

const CHECK: Record<ScreeningKey, { es: string; en: string; whyEs: string; whyEn: string; target: LabsTarget; tone: Tone }> = {
  glucose: { es: 'Glucosa o HbA1c', en: 'Glucose or HbA1c', target: 'hba1c', tone: 'durazno',
    whyEs: 'Cada 1 a 3 años según tu riesgo.', whyEn: 'Every 1 to 3 years depending on risk.' },
  lipids: { es: 'Perfil lipídico', en: 'Lipid profile', target: 'total_cholesterol', tone: 'verde',
    whyEs: 'Al diagnóstico y luego según tu riesgo cardiovascular.', whyEn: 'At diagnosis and then according to cardiovascular risk.' },
  blood_pressure: { es: 'Presión arterial', en: 'Blood pressure', target: 'home', tone: 'agua',
    whyEs: 'Al menos una vez al año.', whyEn: 'At least once a year.' },
  vitamin_b12: { es: 'Vitamina B12', en: 'Vitamin B12', target: 'vitamin_b12', tone: 'lila',
    whyEs: 'Porque tomas metformina, que puede bajarla con el tiempo.', whyEn: 'Because you take metformin, which can lower it over time.' },
};

function why(item: ScreeningItem, lang: Lang): string {
  const es = lang === 'es';
  if (item.key !== 'glucose') return es ? CHECK[item.key].whyEs : CHECK[item.key].whyEn;
  if (item.preferOgtt) return es
    ? 'Cada año, idealmente con curva de tolerancia: tu registro muestra factores de riesgo. Solo cuentan resultados de laboratorio.'
    : 'Every year, ideally a glucose tolerance test: your log shows risk factors. Only lab results count.';
  if (item.riskFactors?.length === 0) return es
    ? 'Cada 3 años: no vemos factores de riesgo en tu registro. Solo cuentan resultados de laboratorio.'
    : 'Every 3 years: no risk factors in your log. Only lab results count.';
  return es
    ? 'Cada año hasta que registres tu altura y peso (con ellos puede espaciarse). Solo cuentan resultados de laboratorio.'
    : 'Every year until you log your height and weight (then it may be spaced out). Only lab results count.';
}

function statusText(item: ScreeningItem, lang: Lang): string {
  const es = lang === 'es';
  const days = (n: number) => `${n} ${es ? (n === 1 ? 'día' : 'días') : (n === 1 ? 'day' : 'days')}`;
  // A future date agreed for a check that was never done is a plan, not "up to date".
  if (item.status === 'ok' && !item.last && item.agreedDateUsed && item.due) return `${es ? 'Acordado' : 'Agreed'}: ${fmtShort(item.due, lang, false)}`;
  switch (item.status) {
    case 'never': return es ? 'Sin registro' : 'Not logged';
    case 'awaiting_result': return es ? 'Sin resultado aún' : 'Awaiting result';
    case 'due': return (item.overdueDays ?? 0) <= 0 ? (es ? 'Vence hoy' : 'Due today') : (es ? `Venció hace ${days(item.overdueDays!)}` : `Overdue by ${days(item.overdueDays!)}`);
    case 'soon': return (item.daysUntilDue ?? 0) <= 0 ? (es ? 'Vence hoy' : 'Due today') : (es ? `En ${days(item.daysUntilDue!)}` : `In ${days(item.daysUntilDue!)}`);
    default: return es ? 'Al día' : 'Up to date';
  }
}

const Shape: React.FC<{ item: ScreeningItem; className?: string }> = ({ item, className }) => {
  const full = item.last != null && (item.status === 'ok' || item.status === 'soon');
  const Drawing = item.key === 'blood_pressure' ? PressureDial : TestTube;
  return <Drawing tone={CHECK[item.key].tone} full={full} className={className} />;
};

const CheckupDialog: React.FC<{
  lang: Lang; item: ScreeningItem; override?: ScreeningOverride; today: string;
  onClose: () => void; onLog: () => void; onSave: (patch: Pick<ScreeningOverride, 'agreedDueDate' | 'externalCompletedDate' | 'pendingReview'>) => void;
}> = ({ lang, item, override, today, onClose, onLog, onSave }) => {
  const es = lang === 'es';
  const tone = TONES[CHECK[item.key].tone];
  const [agreed, setAgreed] = useState(override?.agreedDueDate ?? '');
  const [external, setExternal] = useState(override?.externalCompletedDate ?? '');
  const [pending, setPending] = useState(!!override?.pendingReview);
  const label = 'flex flex-col gap-1.5 text-sm font-semibold text-foreground';
  return (
    <Dialog title={CHECK[item.key][lang]} onClose={onClose}
      footer={(
        <div className="flex gap-2">
          <button type="button" className={`${primaryBtn} flex-1`} onClick={() => onSave({ agreedDueDate: agreed || null, externalCompletedDate: external || null, pendingReview: pending })}>{es ? 'Guardar cambio' : 'Save change'}</button>
          <button type="button" className={softBtn} onClick={onClose}>{es ? 'Cancelar' : 'Cancel'}</button>
        </div>
      )}>
      <div className={`flex items-center gap-4 rounded-3xl p-4 ${tone.soft}`}>
        <Shape item={item} className="w-11 h-[78px] shrink-0" />
        <div className="text-sm text-foreground text-pretty">
          <p className={`text-base font-semibold ${tone.ink}`}>{statusText(item, lang)}</p>
          <p>{why(item, lang)}</p>
          {item.last && <p className="mt-1">{es ? 'Último' : 'Last'}: {fmtShort(item.last, lang)}</p>}
          {item.externalCompletedDate && <p className="mt-1">{es ? 'Examen externo' : 'External exam'}: {fmtShort(item.externalCompletedDate, lang)}</p>}
          {item.due && <p className="mt-1">{item.agreedDateUsed ? (es ? 'Fecha acordada' : 'Agreed date') : (es ? 'Próximo sugerido' : 'Next suggested')}: {fmtShort(item.due, lang)}</p>}
          {item.pendingReview && <p className="mt-1 font-semibold">{es ? 'Pendiente de revisión profesional' : 'Pending clinician review'}</p>}
        </div>
      </div>
      <button type="button" onClick={onLog} className={softBtn}><Icon name="check" size={18} />{item.status === 'awaiting_result' ? (es ? 'Añadir resultado' : 'Add result') : (es ? 'Marcar como realizada' : 'Mark as done')}</button>
      <div className="grid gap-4 sm:grid-cols-2 sm:items-end">
        <label className={label}>{es ? 'Próxima fecha acordada con tu médica' : 'Next date agreed with your clinician'}
          <input type="date" value={agreed} onChange={(e) => setAgreed(e.target.value)} className={field} />
        </label>
        <label className={label}>{es ? 'Examen externo realizado, sin resultado aún' : 'External exam done, no result yet'}
          <input type="date" value={external} max={today} onChange={(e) => setExternal(e.target.value)} className={field} />
        </label>
      </div>
      <label className="flex items-center gap-3 min-h-11 text-sm text-foreground cursor-pointer">
        <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} className="size-5 shrink-0 accent-primary" />
        {es ? 'Marcar como pendiente de revisión profesional' : 'Flag as pending clinician review'}
      </label>
      {(item.history?.length ?? 0) > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-foreground">{es ? 'Historial de cambios' : 'Change history'}</h3>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm text-muted-foreground">
            {item.history!.slice(0, 4).map((h, i) => <li key={`${h.date}-${i}`}>{fmtShort(h.date, lang)}: {h.summary}</li>)}
          </ul>
        </div>
      )}
    </Dialog>
  );
};

/** Periodic check-ups, one shape each: full when up to date. */
export const CheckupsCard: React.FC<{ lang: Lang; data: PMOSOverviewData; onOpenLabs: (target: LabsTarget) => void; wide?: boolean; className?: string }> = ({ lang, data, onOpenLabs, wide = false, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [overrides, setOverrides] = useState<Partial<Record<ScreeningKey, ScreeningOverride>>>({});
  const [openKey, setOpenKey] = useState<ScreeningKey | null>(null);
  useEffect(() => { setOverrides(readScreeningOverrides(userId)); }, [userId]);

  const plan = screeningPlan({ ...screeningInputFromOverview(data), overrides }, data.today);
  const pending = plan.filter((p) => p.status !== 'ok' && p.status !== 'soon').length;
  const open = plan.find((p) => p.key === openKey);

  const save = (key: ScreeningKey, patch: Pick<ScreeningOverride, 'agreedDueDate' | 'externalCompletedDate' | 'pendingReview'>) => {
    const summary = [
      patch.agreedDueDate && (es ? `Fecha acordada: ${patch.agreedDueDate}` : `Agreed date: ${patch.agreedDueDate}`),
      patch.externalCompletedDate && (es ? `Examen externo: ${patch.externalCompletedDate}` : `External exam: ${patch.externalCompletedDate}`),
      patch.pendingReview && (es ? 'Revisión pendiente' : 'Pending review'),
    ].filter(Boolean).join(' · ') || (es ? 'Vuelta a guía estándar' : 'Reset to guideline');
    setOverrides(saveScreeningOverride(userId, key, { ...patch, source: patch.agreedDueDate ? 'clinician' : 'guideline' }, { date: data.today, field: 'schedule', summary }));
    setOpenKey(null);
  };

  return (
    <section aria-labelledby="pmos-checkups" className={`${card} flex flex-col gap-3 ${className}`}>
      <CardHead id="pmos-checkups" title={<>{es ? 'Tus controles' : 'Your check-ups'}
        <InfoTooltip label={es ? 'Ayuda sobre los controles' : 'About check-ups'}>{es ? 'Prioriza las fechas acordadas con tu médica; sin fecha acordada, usa la guía internacional de SOMP de 2023.' : 'Prioritizes dates agreed with your clinician; otherwise uses the 2023 international PMOS guideline.'}</InfoTooltip></>} />
      <p className="text-foreground"><b className="text-[40px] leading-none font-semibold tracking-[-0.045em] tabular-nums">{pending}</b> <span className="ml-1 text-base text-muted-foreground">{es ? `de ${plan.length} ${pending === 1 ? 'pendiente' : 'pendientes'}` : `of ${plan.length} pending`}</span></p>
      <ul className={`grid flex-1 gap-2 ${plan.length > 3 ? `grid-cols-2 sm:grid-cols-4 ${wide ? '' : 'xl:grid-cols-2'}` : 'grid-cols-3'}`}>
        {plan.map((p) => {
          const tone = TONES[CHECK[p.key].tone];
          return (
            <li key={p.key} className="flex">
              <button type="button" onClick={() => setOpenKey(p.key)} className={`w-full flex flex-col items-center justify-center gap-1.5 rounded-3xl px-1.5 py-3.5 text-center text-sm font-semibold leading-tight text-foreground cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${tone.soft}`}>
                <Shape item={p} className={plan.length > 3 ? 'w-[44px] h-[78px]' : undefined} />
                {CHECK[p.key][lang]}
                <span className={`text-[13px] font-medium ${tone.ink}`}>{statusText(p, lang)}</span>
                {p.pendingReview && <span className="text-[13px] font-medium text-muted-foreground">{es ? 'Por revisar' : 'To review'}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <div>
        <p className="text-sm text-muted-foreground text-pretty">{es ? 'Toca uno para marcarlo como hecho o acordar una fecha.' : 'Tap one to mark it as done or agree on a date.'}</p>
        <Link href="/visit" className={linkBtn}>{es ? 'Conectar con citas y PDF' : 'Link with visit & PDF'}</Link>
      </div>
      {open && (
        <CheckupDialog key={open.key} lang={lang} item={open} override={overrides[open.key]} today={data.today}
          onClose={() => setOpenKey(null)} onLog={() => { setOpenKey(null); onOpenLabs(CHECK[open.key].target); }} onSave={(patch) => save(open.key, patch)} />
      )}
    </section>
  );
};
