'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { card, primaryBtn } from '@/components/ui/classes';
import { useAppStore } from '@/stores/appStore';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { usePeriodForecast } from '@/hooks/usePeriodForecast';
import { cycleHealthFlags } from '@/lib/cycle/cycleAnalysis';
import { daysBetweenISO, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { ovulationHistory, periodGap, progesteroneOf, type CycleOvulation, type OvulationStatus } from '@/lib/pmos/cycleStatus';
import { forecastWindow } from '@/lib/pmos/forecastWindow';
import type { PeriodForecast } from '@/lib/pmos/periodForecast';
import {
  longCycleCorrectionNote, longCycleDoctorQuestion, readLongCycleConfirmations, saveLongCycleConfirmation, type LongCycleConfirmation,
} from '@/lib/pmos/longCycleCheckIn';
import { useDoctorQuestion } from './useDoctorQuestion';
import { fmtShort, type Lang } from './ui';
import { PointChart } from './visuals';

const OVULATION: Record<OvulationStatus, { es: string; en: string }> = {
  confirmed: { es: 'compatible', en: 'compatible' },
  possible: { es: 'posible (LH)', en: 'possible (LH)' },
  not_detected: { es: 'no detectada', en: 'not detected' },
  in_progress: { es: 'en curso', en: 'in progress' },
  no_data: { es: 'sin datos', en: 'no data' },
};

function ovulationText(c: CycleOvulation, lang: Lang): string {
  const es = lang === 'es';
  const status = c.status !== 'confirmed' ? OVULATION[c.status][lang]
    : c.confirmedBy === 'progesterone' ? (es ? 'respaldada (progesterona)' : 'supported (progesterone)') : (es ? 'compatible (temp. basal)' : 'compatible (BBT)');
  return `${es ? 'Ovulación' : 'Ovulation'}: ${status}${c.ovulationDate ? `, ${fmtShort(c.ovulationDate, lang, false)}` : ''}.`;
}

/** Estimated dates of the next period, one dot per day. */
const NextPeriod: React.FC<{ lang: Lang; forecast: PeriodForecast; today: string }> = ({ lang, forecast, today }) => {
  const es = lang === 'es';
  const { days, position, daysUntil } = forecastWindow(forecast.earliest, forecast.latest, parseLocalDate(today));
  const from = fmtShort(toISODate(forecast.earliest), lang, false), to = fmtShort(toISODate(forecast.latest), lang, false);
  const where = position === 'before' ? (es ? `El rango empieza en ${daysUntil} ${daysUntil === 1 ? 'día' : 'días'}.` : `The range starts in ${daysUntil} ${daysUntil === 1 ? 'day' : 'days'}.`)
    : position === 'inside' ? (es ? `Puede llegar cualquier día hasta el ${to}.` : `It may arrive any day until ${to}.`)
      : (es ? `Han pasado ${forecast.overdueDays} ${forecast.overdueDays === 1 ? 'día' : 'días'} desde el final del rango.` : `${forecast.overdueDays} ${forecast.overdueDays === 1 ? 'day' : 'days'} past the end of the range.`);
  const why = forecast.irregular ? (es ? 'El rango es amplio porque tus ciclos varían.' : 'The range is wide because your cycles vary.')
    : forecast.confidence === 'low' ? (es ? 'Confianza baja: hay pocas reglas registradas.' : 'Low confidence: few periods logged.')
      : (es ? 'Basado en tus ciclos recientes.' : 'Based on your recent cycles.');
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm text-muted-foreground">
        <span className="whitespace-nowrap">{es ? 'Próxima regla' : 'Next period'}
          <InfoTooltip label={es ? 'Cómo se estima la próxima regla' : 'How the next period is estimated'}>
            {es ? 'Con SOMP los ciclos de 28 días casi nunca aplican, así que estimamos un rango con tus propios ciclos. Con al menos 3 reglas registradas el rango se basa en ti.'
              : 'With PMOS the 28-day assumption rarely holds, so we estimate a range from your own cycles. With at least 3 logged periods the range is based on you.'}
          </InfoTooltip>
        </span>
        <b className="text-xl font-semibold tracking-tight text-vino whitespace-nowrap">{from} {es ? 'a' : 'to'} {to}</b>
      </p>
      <div role="img" aria-label={`${es ? 'Rango estimado' : 'Estimated range'}: ${from} ${es ? 'a' : 'to'} ${to}. ${where}`} className="flex items-center justify-between h-9">
        {days.map((d) => d.state === 'today'
          ? <span key={`t${d.iso}`} className="size-[30px] shrink-0 rounded-full bg-primary text-primary-foreground grid place-items-center text-[13px] font-semibold tabular-nums">{Number(d.iso.slice(8))}</span>
          : <span key={d.iso} className={`w-[7px] min-w-0 shrink aspect-square rounded-full ${d.state === 'past' ? 'bg-border-separator' : 'bg-rosa-light'}`} />)}
      </div>
      <p className="text-sm text-muted-foreground text-pretty">{where} {why}</p>
    </div>
  );
};

/** Days since the last period, the next one, and how long each cycle has been. */
export const CycleCard: React.FC<{ lang: Lang; data: PMOSOverviewData; paused: boolean; className?: string }> = ({ lang, data, paused, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { hidePredictions } = useDisplayPrefs();
  const { forecast, loading } = usePeriodForecast();
  const { state: questions, ask } = useDoctorQuestion();
  const [confirmations, setConfirmations] = useState<LongCycleConfirmation[]>([]);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { setConfirmations(readLongCycleConfirmations(userId)); }, [userId]);

  const gap = periodGap(data.periodStarts, data.today, data.pregnancies, { gapsExpected: data.gapsExpected });
  const cycles = useMemo(() => ovulationHistory(data.periodStarts, data.signs, data.today, 6, progesteroneOf(data.labs)).reverse(), [data]);
  const flags = useMemo(() => cycleHealthFlags(data.periodRuns, parseLocalDate(data.today), data.signs, data.pregnancies), [data]);

  if (paused) {
    return (
      <section className={`${card} flex items-center gap-4 ${className}`}>
        <span className="size-14 shrink-0 rounded-full grid place-items-center bg-verde-soft text-verde-ink"><Icon name="pause" size={26} /></span>
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Tu ciclo está en pausa' : 'Your cycle is paused'}</h2>
          <p className="mt-1 text-sm text-muted-foreground text-pretty">{es ? 'Durante el embarazo no contamos días ni estimamos la próxima regla.' : 'During pregnancy we do not count days or estimate the next period.'}</p>
        </div>
      </section>
    );
  }
  if (!gap) {
    return (
      <section className={`${card} flex flex-col items-start justify-center gap-3 ${className}`}>
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Tus ciclos' : 'Your cycles'}</h2>
        <p className="text-sm text-muted-foreground text-pretty">{es ? 'Registra el inicio de tu última regla para contar los días, estimar la próxima y comparar tus ciclos.' : 'Log the start of your last period to count the days, estimate the next one and compare your cycles.'}</p>
        <Link href="/period-history" className={primaryBtn}><Icon name="edit_calendar" size={18} />{es ? 'Registrar mi última regla' : 'Log my last period'}</Link>
      </section>
    );
  }

  const longest = forecast?.cycleLengths.length ? Math.max(...forecast.cycleLengths) : null;
  const status = gap.expected ? { cls: 'text-muted-foreground', text: es ? 'Sin retraso: es esperable con tu situación' : 'Not late: expected in your situation' }
    : gap.level === 'alert' ? { cls: 'text-destructive', text: es ? 'Más de 90 días: pide una consulta' : 'Over 90 days: book a visit' }
      : gap.level === 'very_long' ? { cls: 'text-durazno-ink', text: es ? 'Más de 60 días sin regla' : 'Over 60 days without a period' }
        : longest != null && gap.days <= longest ? { cls: 'text-verde-ink', text: es ? 'Dentro de tu rango habitual' : 'Within your usual range' }
          : gap.level === 'long' ? { cls: 'text-durazno-ink', text: es ? 'Ciclo de más de 35 días' : 'Cycle longer than 35 days' }
            : { cls: 'text-verde-ink', text: es ? 'Dentro de lo esperado' : 'Within a typical cycle' };

  const expectedNote = !gap.expected ? null : data.hormonal
    ? (es ? 'Con anticonceptivo hormonal es normal que el sangrado cambie o desaparezca, así que no se marca como retraso ni se sigue la ovulación. El sangrado de la semana de descanso no es una regla natural.'
      : 'On hormonal contraception bleeding often changes or stops, so this is not flagged as late and ovulation is not tracked. The break-week bleed is not a natural period.')
    : (es ? 'Por lo que nos contaste en tu perfil, pasar meses sin regla puede ser esperable, así que no se marca como retraso.'
      : 'From what you told us in your profile, months without a period can be expected, so this is not flagged as late.');

  const lengths = cycles.map((c) => c.length ?? daysBetweenISO(c.start, data.today));
  const top = Math.ceil((Math.max(45, ...lengths) + 4) / 10) * 10;
  const bottom = Math.max(0, Math.floor((Math.min(21, ...lengths) - 4) / 10) * 10);
  const at = (i: number) => (cycles.length > 1 ? 0.04 + (i / (cycles.length - 1)) * 0.92 : 0.5);
  const selected = picked != null && picked < cycles.length ? picked : cycles.length - 1;
  const cycle = cycles[selected];
  const finished = cycles.filter((c) => c.end && c.status !== 'no_data').length;
  const confirmed = cycles.filter((c) => c.end && c.status === 'confirmed').length;
  const showCycles = !data.hormonal && cycles.length > 0;

  const late = !gap.expected && gap.level !== 'ok';
  const lateTitle = gap.level === 'alert' ? (es ? 'Más de 90 días sin regla. ¿Qué ha pasado?' : 'More than 90 days without a period. What happened?')
    : gap.level === 'very_long' ? (es ? 'Más de 60 días sin regla. ¿Qué ha pasado?' : 'More than 60 days without a period. What happened?')
      : (es ? 'Tu ciclo ya pasó de 35 días. ¿Qué ha pasado?' : 'Your cycle is past 35 days. What happened?');
  const lateText = gap.level === 'alert'
    ? (es ? 'Con SOMP, pasar mucho tiempo sin sangrar puede engrosar el endometrio. Pide una consulta: tu médica puede indicarte cómo provocar una regla o proteger el endometrio.'
      : 'With PMOS, long gaps without bleeding can thicken the uterine lining. Book an appointment: your doctor can induce a bleed or protect the lining.')
    : gap.level === 'very_long' ? (es ? 'Considera una prueba de embarazo si aplica y anota cualquier manchado.' : 'Consider a pregnancy test if it applies and log any spotting.')
      : (es ? 'Es común con SOMP. Si buscas embarazo o no es tu patrón habitual, coméntalo.' : 'Common with PMOS. Mention it if you are trying to conceive or it is unusual for you.');
  const confirmation = confirmations.find((c) => c.cycleStart === gap.lastStart) ?? null;
  const confirmedToday = confirmation?.date === data.today;
  const question = questions.gap;
  const tile = 'flex flex-col items-center justify-center gap-1.5 min-h-[86px] rounded-[20px] px-1.5 py-2 text-center text-[13.5px] font-semibold leading-tight transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary col-span-2 [&:nth-child(n+4)]:col-span-3 sm:col-span-1 sm:[&:nth-child(n+4)]:col-span-1';
  const idle = 'bg-card text-foreground hover:bg-rosa-soft';
  const doneCls = 'bg-verde-soft text-verde-ink';

  return (
    <section aria-label={es ? 'Tu ciclo' : 'Your cycle'} className={`${card} flex flex-col gap-5 ${className}`}>
      <div className={`grid gap-6 ${showCycles ? 'md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:gap-8 md:items-center' : ''}`}>
        <div className="flex flex-col gap-5">
          <p className="flex items-end gap-4">
            <b className="text-[84px] md:text-[68px] 2xl:text-[84px] leading-[0.8] font-semibold tracking-[-0.06em] tabular-nums text-foreground">{gap.days}</b>
            <span className="text-base font-semibold leading-tight text-foreground">
              {gap.since === 'pregnancy_end' ? (es ? 'días desde el final del embarazo' : 'days since the pregnancy ended')
                : gap.days === 1 ? (es ? 'día desde tu última regla' : 'day since your last period') : (es ? 'días desde tu última regla' : 'days since your last period')}
              <span className={`block text-sm ${status.cls}`}>{status.text}</span>
            </span>
          </p>
          {loading ? <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p>
            : forecast ? <NextPeriod lang={lang} forecast={forecast} today={data.today} />
              : !hidePredictions && <p className="text-sm text-muted-foreground">{es ? 'Registra el inicio de tu regla para estimar la próxima.' : 'Log your period start to estimate the next one.'}</p>}
          {expectedNote && <p className="rounded-2xl bg-secondary p-4 text-sm text-muted-foreground text-pretty">{expectedNote}</p>}
        </div>

        {showCycles && (
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{es ? 'Tus ciclos' : 'Your cycles'}
                <InfoTooltip label={es ? 'Cómo se sabe si ovulaste' : 'How ovulation is recognised'}>
                  <p>{es ? 'Un cambio sostenido de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma.' : 'A sustained basal temperature shift is compatible with possible ovulation, but does not confirm it on its own.'}</p>
                  <p>{es ? 'Una progesterona de 3 ng/mL o más en la segunda mitad del ciclo aporta respaldo de laboratorio.' : 'A progesterone of 3 ng/mL or more in the second half of the cycle provides lab support.'}</p>
                  <p>{es ? 'Un LH positivo solo no basta en SOMP.' : 'A positive LH alone is not enough with PMOS.'}</p>
                </InfoTooltip>
              </h2>
              <span className="text-sm text-muted-foreground">{es ? 'días' : 'days'}</span>
            </div>
            <PointChart
              label={es ? 'Duración de tus últimos ciclos, en días' : 'Length of your last cycles, in days'}
              min={bottom} max={top} height={180}
              band={{ from: 21, to: 35, text: es ? '21 a 35 días' : '21 to 35 days' }}
              ticks={[...new Set([bottom || 0, Math.round((bottom + top) / 20) * 10, top])]}
              selected={selected} onSelect={setPicked}
              series={[{ id: 'cycles', tone: 'rosa', points: cycles.map((c, i) => ({
                x: at(i), y: lengths[i], text: String(lengths[i]), show: true, open: !c.end,
                label: es ? `Ciclo del ${fmtShort(c.start, lang)}: ${lengths[i]} días${c.end ? '' : ', en curso'}` : `Cycle from ${fmtShort(c.start, lang)}: ${lengths[i]} days${c.end ? '' : ', in progress'}`,
              })) }]}
              xLabels={cycles.map((c, i) => ({ x: at(i), text: fmtShort(c.start, lang, false) }))}
            />
            <p aria-live="polite" className="mt-3 text-sm leading-snug text-foreground">
              <b className="font-semibold">
                {cycle.end
                  ? `${fmtShort(cycle.start, lang)}, ${lengths[selected]} ${es ? 'días' : 'days'}${lengths[selected] > 35 ? (es ? ', más largo de 35' : ', longer than 35') : lengths[selected] < 21 ? (es ? ', más corto de 21' : ', shorter than 21') : ''}.`
                  : (es ? `Desde el ${fmtShort(cycle.start, lang)}, en curso.` : `Since ${fmtShort(cycle.start, lang)}, in progress.`)}
              </b>{' '}
              {ovulationText(cycle, lang)}{' '}
              {cycle.lhUnreliable && (es ? 'LH positiva varios días: no cuenta. ' : 'LH positive on many days: not counted. ')}
              {!cycle.end && <Link href="/log?tab=body" className="font-semibold text-vino underline underline-offset-4 decoration-1">{es ? 'Registra temperatura y LH' : 'Log temperature and LH'}</Link>}
            </p>
            {finished > 0 && <p className="mt-1 text-sm text-muted-foreground">{es ? `${confirmed} de ${finished} ciclos con señales compatibles de ovulación.` : `${confirmed} of ${finished} cycles with ovulation-compatible signals.`}</p>}
          </div>
        )}
      </div>

      {late && (
        <div className={`rounded-3xl p-4 ${gap.level === 'alert' ? 'bg-destructive/10' : 'bg-durazno-soft'}`}>
          <h3 className={`text-base font-semibold ${gap.level === 'alert' ? 'text-destructive' : 'text-durazno-ink'}`}>{lateTitle}</h3>
          <p className="mt-1 text-sm text-foreground text-pretty">{lateText}</p>
          <div className="mt-3 grid grid-cols-6 sm:grid-cols-5 gap-2">
            <button type="button" disabled={confirmedToday} className={`${tile} ${confirmedToday ? doneCls : idle}`}
              onClick={() => setConfirmations(saveLongCycleConfirmation(userId, { date: data.today, kind: 'not_yet', cycleStart: gap.lastStart, daysWithoutPeriod: gap.days }))}>
              <Icon name={confirmedToday ? 'check' : 'schedule'} size={22} className={confirmedToday ? '' : 'text-durazno-ink'} />{es ? 'Todavía no ha llegado' : 'Not here yet'}
            </button>
            <button type="button" onClick={() => setForgotOpen(true)} className={`${tile} ${idle}`}><Icon name="edit_calendar" size={22} className="text-durazno-ink" />{es ? 'Olvidé registrarla' : 'I forgot to log it'}</button>
            <Link href="/log?tab=symptoms" className={`${tile} ${idle}`}><Icon name="water_drop" size={22} className="text-durazno-ink" />{es ? 'Registrar manchado' : 'Log spotting'}</Link>
            <Link href="/log?tab=symptoms" className={`${tile} ${idle}`}><Icon name="fact_check" size={22} className="text-durazno-ink" />{es ? 'Revisar síntomas' : 'Review symptoms'}</Link>
            <button type="button" disabled={question === 'saved' || question === 'saving'} onClick={() => void ask('gap', longCycleDoctorQuestion(gap.days, gap.lastStart, lang))} className={`${tile} ${question === 'saved' ? doneCls : idle}`}>
              <Icon name={question === 'saved' ? 'check' : 'help_outline'} size={22} className={question === 'saved' ? '' : 'text-durazno-ink'} />
              {question === 'saved' ? (es ? 'Pregunta guardada' : 'Question saved') : question === 'saving' ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Pregunta para consulta' : 'Question for visit')}
            </button>
          </div>
          {question === 'error' && <p role="alert" className="mt-2 text-sm text-destructive">{es ? 'No se pudo guardar la pregunta. Revisa tu conexión.' : 'Could not save the question. Check your connection.'}</p>}
          {confirmation && (
            <p role="status" className="mt-2.5 text-sm text-foreground">
              {es ? `Confirmado el ${fmtShort(confirmation.date, lang)}, día ${confirmation.daysWithoutPeriod}. No se creó ninguna menstruación.` : `Confirmed on ${fmtShort(confirmation.date, lang)}, day ${confirmation.daysWithoutPeriod}. No period entry was created.`}
            </p>
          )}
        </div>
      )}

      {(flags.includes('heavyBleeding') || flags.includes('heavyAfterGap')) && (
        <div className="flex gap-3 rounded-3xl bg-rosa-soft p-4">
          <Icon name="water_drop" size={22} className="shrink-0 text-vino" />
          <div className="flex flex-col gap-1 text-sm text-foreground text-pretty">
            <h3 className="font-semibold">{es ? 'Sangrado abundante' : 'Heavy bleeding'}</h3>
            {flags.includes('heavyBleeding') && <p>{es ? 'En una de tus últimas reglas anotaste 2 o más días de sangrado muy abundante (o abundante con coágulos). Conviene comentarlo y revisar tu hierro.' : 'In one of your recent periods you logged 2 or more days of very heavy bleeding (or heavy with clots). Worth mentioning, and worth checking your iron.'}</p>}
            {flags.includes('heavyAfterGap') && <p>{es ? 'Tuviste una regla abundante después de 90 días o más sin sangrado. Conviene comentarlo en consulta.' : 'You had a heavy period after 90 days or more without bleeding. Worth mentioning at your appointment.'}</p>}
          </div>
        </div>
      )}

      {forgotOpen && (
        <Dialog title={es ? 'Olvidé registrarla' : 'I forgot to log it'} onClose={() => setForgotOpen(false)} size="sm"
          footer={<Link href="/period-history" className={`${primaryBtn} w-full`}>{es ? 'Abrir mi historial de reglas' : 'Open my period history'}</Link>}>
          <p className="text-sm leading-relaxed text-foreground">{longCycleCorrectionNote(lang)}</p>
        </Dialog>
      )}
    </section>
  );
};
