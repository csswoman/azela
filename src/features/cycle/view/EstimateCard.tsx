'use client';

import React from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { card, primaryBtn } from '@/components/ui/classes';
import { useLanguage } from '@/i18n/LanguageContext';
import { daysBetween, formatCycleSequence, type ConfidenceExplanation, type CycleEstimate, type CycleProjection } from '@/lib/cycle/cycleEngine';
import { CycleDial } from './CycleDial';
import { daysText, fmtRange, sub, Tile, Toggle, type Lang } from './shared';

interface Props {
  estimate: CycleEstimate;
  info: ConfidenceExplanation;
  next: CycleProjection | undefined;
  /** First day of the latest period and today's day of that cycle. */
  start: string | null;
  day: number | null;
  today: Date;
  hidden: boolean;
  onHide: (hidden: boolean) => void;
  hormonal: boolean;
  wantsPregnancy: boolean;
  /** PMOS profile without a temperature shift in this cycle. */
  ovulationUnconfirmed: boolean;
  canStartToday: boolean;
  saving: boolean;
  onStartToday: () => void;
}

const infoCls = '-mr-2.5 !my-0 !size-11';

/** Where the cycle is today and the dates that may come next. */
export const EstimateCard: React.FC<Props> = ({ estimate, info, next, start, day, today, hidden, onHide, hormonal, wantsPregnancy, ovulationUnconfirmed, canStartToday, saving, onStartToday }) => {
  const { language, t } = useLanguage();
  const lang: Lang = language === 'es' ? 'es' : 'en';
  const es = lang === 'es';
  const early = next ? daysBetween(today, next.periodEarliest) : null;
  const late = next ? daysBetween(today, next.periodLatest) : null;
  const pill = early === null || late === null ? null
    : late < 0 ? (es ? `${daysText(-late, lang)} de retraso` : `${daysText(-late, lang)} late`)
      : early <= 0 ? (early === late ? (es ? 'hoy' : 'today') : es ? 'podría empezar ya' : 'could start any day')
        : early === late ? (es ? `en ${daysText(early, lang)}` : `in ${daysText(early, lang)}`)
          : es ? `en ${early} a ${late} días` : `in ${early} to ${late} days`;
  const toFertile = next ? daysBetween(today, next.fertileStart) : 0;
  const fertilePill = !next ? null
    : toFertile > 0 ? (es ? `en ${daysText(toFertile, lang)}` : `in ${daysText(toFertile, lang)}`)
      : daysBetween(today, next.fertileEnd) >= 0 ? (es ? 'hoy estás dentro' : 'you are in it today')
        : es ? 'ya pasó' : 'already over';
  const headline = day === null ? (es ? 'Marca tu última regla' : 'Mark your last period')
    : day === 1 ? (es ? 'Tu regla empezó hoy' : 'Your period started today')
      : early !== null && late !== null && early <= 0 && late >= 0 ? (es ? 'Tu regla podría empezar ya' : 'Your period could start any day')
        : es ? `Vas en el día ${day}` : `You are on day ${day}`;
  const confidence = { high: es ? 'alta' : 'high', medium: es ? 'media' : 'medium', low: es ? 'baja' : 'low' }[estimate.confidence];
  const { min, max, cycleCount, reasons } = info;
  const reason = reasons.includes('high_variability') && min !== null && max !== null
    ? (es ? `Tus últimos ciclos duraron entre ${min} y ${max} días.` : `Your last cycles took between ${min} and ${max} days.`)
    : reasons.includes('few_cycles')
      ? (es ? `Hay ${cycleCount} ${cycleCount === 1 ? 'ciclo completo' : 'ciclos completos'}; con 3 el rango será más estable.` : `There ${cycleCount === 1 ? 'is 1 completed cycle' : `are ${cycleCount} completed cycles`}; with 3 the range gets steadier.`)
      : info.lowInfo ? (es ? 'Úsala solo como referencia general.' : 'Use it only as a general reference.') : null;

  return (
    <section className={`${card} flex h-full flex-col`} aria-labelledby="cycle-today-title">
      <h2 id="cycle-today-title" className="text-2xl font-semibold leading-[1.15] tracking-[-0.025em] text-foreground text-balance">{headline}</h2>
      {day === null ? (
        <p className={`${sub} mt-1`}>{es ? 'Elige los días de sangrado en el calendario. Con 2 o más reglas calcularemos tu regularidad, duración media y fases.' : 'Pick the bleeding days on the calendar. With 2 or more periods we can work out regularity, average length and phases.'}</p>
      ) : hidden ? (
        <p className={`${sub} mt-1`}>{es ? 'Ocultamos las fechas estimadas de próxima regla, ovulación y ventana fértil. Tu historial de periodos, síntomas y energía sigue intacto.' : 'Estimated next period, ovulation and fertile window dates are hidden. Your period history, symptoms and energy logs stay intact.'}</p>
      ) : next && (
        <div className={`${sub} mt-1`}>
          {es ? `Confianza ${confidence}.` : `Confidence: ${confidence}.`} {reason}
          <InfoTooltip label={es ? 'Cómo se calculan las fechas' : 'How the dates are calculated'} className="!-my-3 !size-11">
            <p>{es
              ? `Se calculan con la duración habitual de tus ciclos registrados (${estimate.cycleLength} días) y cuánto varían entre sí.`
              : `Based on the usual length of your logged cycles (${estimate.cycleLength} days) and how much they vary.`}</p>
            {estimate.lengths.length >= 2 && (
              <p>{es ? `Tus últimos ${estimate.lengths.length} ciclos: ` : `Your last ${estimate.lengths.length} cycles: `}<b className="font-semibold tabular-nums">{formatCycleSequence(estimate.lengths, t.daysUnit)}</b></p>
            )}
            <p>{es
              ? 'La confianza sube cuantos más ciclos registras y más parecidos son entre sí. Con ciclos variables, el rango de fechas se amplía.'
              : 'Confidence grows the more cycles you log and the more similar they are. With variable cycles the date range widens.'}</p>
            {estimate.irregular && <p>{t.forecastIrregularNote}</p>}
            {info.lowInfo && <p>{es ? 'Puedes seguir registrando tus síntomas aunque todavía no podamos estimar con suficiente confianza tu próxima menstruación.' : 'You can keep logging your symptoms even when we cannot estimate your next period with enough confidence yet.'}</p>}
            <p className="text-[13px] text-muted-foreground">{t.forecastDisclaimer}</p>
          </InfoTooltip>
        </div>
      )}

      {!hidden && next && day !== null && start && (
        <div className="my-auto pb-1 pt-5"><CycleDial day={day} start={start} estimate={estimate} plain={hormonal} lang={lang} /></div>
      )}

      {day === null && <span aria-hidden="true" className="my-auto hidden size-48 place-items-center self-center rounded-full border-[18px] border-rosa-soft text-rosa lg:grid"><Icon name="water_drop" weight="fill" size={56} /></span>}

      {canStartToday && (
        <button type="button" onClick={onStartToday} disabled={saving} className={`${primaryBtn} mt-4 !min-h-12 w-full !text-[15px]`}>
          <Icon name={saving ? 'progress_activity' : 'water_drop'} size={20} className={saving ? 'animate-spin' : ''} />
          {es ? 'Me llegó hoy' : 'It started today'}
        </button>
      )}

      {!hidden && next && (
        <dl className="mt-3 grid grid-cols-3 gap-2">
          <Tile tone="verde" icon="eco" value={fmtRange(next.fertileStart, next.fertileEnd, lang)} note={fertilePill}
            info={(
              <InfoTooltip label={es ? 'Sobre la ventana fértil' : 'About the fertile window'} className={infoCls}>
                <p>{es ? 'Los 5 días antes de la ovulación, el propio día y el siguiente. Es cuando hay más probabilidad de embarazo.' : 'The 5 days before ovulation, the day itself and the next one, when pregnancy is most likely.'}</p>
                {wantsPregnancy && <p>{t.forecastFertilityTip}</p>}
                {ovulationUnconfirmed && <p>{es
                  ? 'Con SOMP, la ovulación puede ser irregular o no producirse en todos los ciclos. Esta ventana es una estimación; un cambio de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma.'
                  : 'With PMOS, ovulation can be irregular or skip some cycles. This window is an estimate; a basal temperature shift is compatible with possible ovulation, but does not confirm it on its own.'}</p>}
              </InfoTooltip>
            )}>{t.fertileWindowLabel}</Tile>
          <Tile tone="lila" icon="egg" value={`~${fmtRange(next.ovulation, next.ovulation, lang)}`} note={estimate.irregular ? (es ? 'puede no ocurrir' : 'may not happen') : es ? 'día pico estimado' : 'estimated peak day'}
            info={(
              <InfoTooltip label={es ? 'Sobre la ovulación' : 'About ovulation'} className={infoCls}>
                <p>{es
                  ? 'Día pico estimado: suele ocurrir unos 14 días antes de la siguiente regla. Un cambio sostenido de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma.'
                  : 'Estimated peak day: usually about 14 days before the next period. A sustained basal temperature shift is compatible with possible ovulation, but does not confirm it on its own.'}</p>
                {estimate.irregular && <p>{es ? 'Con ciclos largos o variables, algunos ciclos pueden no tener ovulación.' : 'With long or variable cycles, some cycles may have no ovulation.'}</p>}
              </InfoTooltip>
            )}>{t.ovulationLabel}</Tile>
          <Tile tone="rosa" icon="water_drop" value={fmtRange(next.periodEarliest, next.periodLatest, lang)} note={pill}
            info={(
              <InfoTooltip label={es ? 'Sobre la próxima regla' : 'About the next period'} className={infoCls}>
                <p>{es
                  ? 'Rango de días en que es más probable que empiece tu próxima regla. Cuanto más variables son tus ciclos, más amplio es.'
                  : 'The days your next period is most likely to start. The more your cycles vary, the wider it gets.'}</p>
              </InfoTooltip>
            )}>{es ? 'Próxima regla' : 'Next period'}</Tile>
        </dl>
      )}
      {!hidden && next && hormonal && (
        <p className="mt-3 flex items-start gap-2 text-sm text-durazno-ink"><Icon name="info" size={18} className="mt-0.5" />{t.forecastHormonalNote}</p>
      )}
      {day !== null && <div className="mt-auto pt-3"><Toggle on={!hidden} onChange={(on) => onHide(!on)}>{es ? 'Mostrar estimaciones' : 'Show estimates'}</Toggle></div>}
    </section>
  );
};
