'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { card, field, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useAppStore } from '@/stores/appStore';
import { groupScreeningPlan, screeningInputFromOverview, screeningPlan, type ScreeningItem, type ScreeningKey, type ScreeningOverride } from '@/lib/pmos/screening';
import { readScreeningOverrides, saveScreeningOverride } from '@/lib/pmos/screeningOverrides';
import { CHECK, checkupStatusText, type LabsTarget } from './checkupText';
import { CardHead, fmtShort, type Lang } from './ui';
import { PressureDial, TestTube, TONES } from './visuals';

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
  const { hideNumbers } = useDisplayPrefs();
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
          <p className={`text-base font-semibold ${tone.ink}`}>{checkupStatusText(item, lang, hideNumbers)}</p>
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

/** Periodic check-ups by urgency, each with its action at hand. The shape is full when up to date. */
export const CheckupsCard: React.FC<{ lang: Lang; data: PMOSOverviewData; onOpenLabs: (target: LabsTarget) => void; wide?: boolean; className?: string }> = ({ lang, data, onOpenLabs, wide = false, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { hideNumbers } = useDisplayPrefs();
  const [overrides, setOverrides] = useState<Partial<Record<ScreeningKey, ScreeningOverride>>>({});
  const [openKey, setOpenKey] = useState<ScreeningKey | null>(null);
  useEffect(() => { setOverrides(readScreeningOverrides(userId)); }, [userId]);

  const plan = screeningPlan({ ...screeningInputFromOverview(data), overrides }, data.today);
  const pending = plan.filter((p) => p.status !== 'ok' && p.status !== 'soon').length;
  const groups = groupScreeningPlan(plan);
  const ordered = [...groups.due, ...groups.awaitingResult, ...groups.never, ...groups.soon, ...groups.ok];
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
      {!hideNumbers && <p className="text-foreground"><b className="text-[40px] leading-none font-semibold tracking-[-0.045em] tabular-nums">{pending}</b> <span className="ml-1 text-base text-muted-foreground">{es ? `de ${plan.length} ${pending === 1 ? 'pendiente' : 'pendientes'}` : `of ${plan.length} pending`}</span></p>}
      <ul className={`grid flex-1 content-start gap-2 ${wide ? 'sm:grid-cols-2' : ''}`}>
        {ordered.map((p) => {
          const tone = TONES[CHECK[p.key].tone];
          const upToDate = p.status === 'ok' || p.status === 'soon';
          return (
            <li key={p.key} className={`flex items-center gap-3 rounded-3xl p-3 ${tone.soft}`}>
              <Shape item={p} className="w-8 h-[57px] shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="text-sm font-semibold leading-tight text-foreground">{CHECK[p.key][lang]}
                  <span className={`block text-[13px] font-medium ${tone.ink}`}>{checkupStatusText(p, lang, hideNumbers)}{p.pendingReview && ` · ${es ? 'Por revisar' : 'To review'}`}</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {!upToDate && (
                    <button type="button" onClick={() => onOpenLabs(CHECK[p.key].target)} aria-label={`${es ? 'Registrar' : 'Log'}: ${CHECK[p.key][lang]}`} className={`${softBtn} !min-h-10 !px-3 !bg-card`}>{es ? 'Registrar' : 'Log'}</button>
                  )}
                  <button type="button" onClick={() => setOpenKey(p.key)} aria-label={`${es ? 'Acordar fecha' : 'Set date'}: ${CHECK[p.key][lang]}`} className={`${linkBtn} !min-h-10`}>{es ? 'Acordar fecha' : 'Set date'}</button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div>
        <Link href="/visit" className={linkBtn}>{es ? 'Conectar con citas y PDF' : 'Link with visit & PDF'}</Link>
      </div>
      {open && (
        <CheckupDialog key={open.key} lang={lang} item={open} override={overrides[open.key]} today={data.today}
          onClose={() => setOpenKey(null)} onLog={() => { setOpenKey(null); onOpenLabs(CHECK[open.key].target); }} onSave={(patch) => save(open.key, patch)} />
      )}
    </section>
  );
};
