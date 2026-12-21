'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import type { PMOSOverviewData } from '@/hooks/usePMOSOverview';
import type { InsightTone } from '@/lib/pmos/insights';
import { insightsFromOverview } from '@/lib/pmos/overviewInsights';
import { ovulationHistory, periodGap, progesteroneOf, type OvulationStatus } from '@/lib/pmos/cycleStatus';
import { cycleHealthFlags } from '@/lib/cycle/cycleAnalysis';
import { groupScreeningPlan, screeningInputFromOverview, screeningPlan, type ScreeningItem, type ScreeningKey } from '@/lib/pmos/screening';
import type { LabMarker } from '@/lib/pmos/metrics';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { daysBetweenISO as daysBetween, parseLocalDate } from '@/lib/cycle/cycleEngine';
import { groupMealGlucose, hasEnoughMealData, hasEnoughTrendData, SPIKE_THRESHOLD_MG_DL, summarizeMealGlucoseTrends } from '@/lib/pmos/mealGlucose';
import { MealGlucoseTrendsList } from '@/features/health/components/PostMealGlucoseTrends';
import { LinkArrow, Panel, Progress, fmtShort, whiteBtn, type Lang, type PanelDisclosure } from './ui';

/** Where "Registrar" sends you: a lab marker, or the blood pressure form. */
export type LabsTarget = LabMarker | 'bp';

/* ---------------- Is my treatment working? ---------------- */

const TONE: Record<InsightTone, { box: string; icon: string }> = {
  positive: { box: 'bg-verde-soft', icon: 'text-verde-ink' },
  neutral: { box: 'bg-secondary', icon: 'text-vino' },
  attention: { box: 'bg-durazno-soft', icon: 'text-durazno-ink' },
};

/** Minimum data before the first links can show (matches the thresholds in lib/pmos/insights). */
const NEED = { cycles: 3, glucose: 4, days: 21 };

export const InsightsCard: React.FC<{ lang: Lang; data: PMOSOverviewData; disclosure?: PanelDisclosure }> = ({ lang, data, disclosure }) => {
  const es = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const insights = useMemo(() => insightsFromOverview(data, hideNumbers), [data, hideNumbers]);
  const cycles = Math.max(0, new Set(data.periodStarts).size - 1);
  const logged = new Set(data.dailyLogs.map((d) => d.date)).size;
  const rows = [
    { icon: 'calendar_month', label: es ? 'Ciclos registrados' : 'Logged cycles', value: cycles, max: NEED.cycles },
    { icon: 'glucose', label: es ? 'Glucosa en ayunas' : 'Fasting glucose', value: data.fastingGlucose.length, max: NEED.glucose },
    { icon: 'edit_note', label: es ? 'Días con registro diario' : 'Days with a daily log', value: logged, max: NEED.days },
  ];

  const insightSummary = insights.length > 0
    ? (es ? `${insights.length} ${insights.length === 1 ? 'observación' : 'observaciones'}` : `${insights.length} ${insights.length === 1 ? 'observation' : 'observations'}`)
    : (es ? 'Faltan datos' : 'Needs data');

  return (
    <Panel icon="trending_up" title={es ? '¿Funciona mi tratamiento?' : 'Is my treatment working?'}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? insightSummary } : undefined}
      subtitle={es ? 'Cruza lo que ya registras: tratamiento, ciclos, glucosa, síntomas, sueño y actividad.' : 'Links what you already log: treatment, cycles, glucose, symptoms, sleep and activity.'}>
      {insights.length === 0 ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm font-semibold text-foreground">{es ? 'Para empezar a ver relaciones te falta:' : 'To start seeing links you need:'}</p>
          <ul className="flex flex-col gap-4">
            {rows.map((r) => {
              const done = r.value >= r.max;
              return (
                <li key={r.label} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5">
                  <Icon name={done ? 'check_circle' : r.icon} size={22} className={`row-span-2 ${done ? 'text-verde' : 'text-muted-foreground'}`} />
                  <span className="text-sm text-foreground">{r.label}</span>
                  <span className="row-span-2 text-sm font-semibold text-foreground tabular-nums">{Math.min(r.value, r.max)} {es ? 'de' : 'of'} {r.max}</span>
                  <Progress value={r.value} max={r.max} className={done ? 'bg-verde' : 'bg-primary'} label={r.label} />
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {insights.map((i) => (
            <li key={i.id} className={`flex gap-3 rounded-2xl p-4 ${TONE[i.tone].box}`}>
              <Icon name={i.icon} size={20} className={`mt-0.5 shrink-0 ${TONE[i.tone].icon}`} />
              <p className="text-sm text-foreground leading-relaxed">{i[lang]}</p>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground text-pretty">
        {es
          ? 'Serán observaciones de tus propios datos y no prueban causa y efecto. Llévalas a tu consulta para decidir juntas.'
          : 'These are observations from your own data and do not prove cause and effect. Bring them to your appointment to decide together.'}
      </p>
    </Panel>
  );
};

/* ---------------- Cycle status and ovulation ---------------- */

const OV_STYLE: Record<OvulationStatus, { cls: string; es: string; en: string }> = {
  confirmed: { cls: 'bg-verde-soft text-verde-ink', es: 'Compatible', en: 'Compatible' },
  possible: { cls: 'bg-durazno-soft text-durazno-ink', es: 'Posible (LH)', en: 'Possible (LH)' },
  not_detected: { cls: 'bg-durazno-soft text-durazno-ink', es: 'No detectada', en: 'Not detected' },
  in_progress: { cls: 'bg-secondary text-muted-foreground', es: 'En curso', en: 'In progress' },
  no_data: { cls: 'bg-secondary text-muted-foreground', es: 'Sin datos', en: 'No data' },
};

export const CycleStatusCard: React.FC<{ lang: Lang; data: PMOSOverviewData; disclosure?: PanelDisclosure }> = ({ lang, data, disclosure }) => {
  const es = lang === 'es';
  const gap = periodGap(data.periodStarts, data.today, data.pregnancies, { gapsExpected: data.gapsExpected });
  const history = useMemo(() => ovulationHistory(data.periodStarts, data.signs, data.today, 6, progesteroneOf(data.labs)), [data]);
  const bleedingFlags = useMemo(
    () => cycleHealthFlags(data.periodRuns, parseLocalDate(data.today), data.signs, data.pregnancies).filter((f) => f === 'heavyBleeding' || f === 'heavyAfterGap'),
    [data],
  );
  const confirmed = history.filter((h) => h.end && h.status === 'confirmed').length;
  const finished = history.filter((h) => h.end && h.status !== 'no_data').length;
  const lengths = history.map((h) => h.length ?? daysBetween(h.start, data.today));
  const scale = Math.max(45, ...lengths);

  const warning = !gap || gap.expected || gap.level === 'ok' ? null : {
    long: es ? 'Tu ciclo ya es más largo de 35 días. Es común con SOMP; si buscas embarazo o no es tu patrón habitual, coméntalo.' : 'Your cycle is now longer than 35 days. Common with PMOS; mention it if you are trying to conceive or it is unusual for you.',
    very_long: es ? 'Más de 60 días sin regla. Considera una prueba de embarazo si aplica y anota cualquier manchado.' : 'More than 60 days without a period. Consider a pregnancy test if it applies and log any spotting.',
    alert: es
      ? 'Más de 90 días sin regla. Con SOMP, pasar mucho tiempo sin sangrar puede engrosar el endometrio. Pide una consulta: tu médica puede indicarte cómo provocar una regla o proteger el endometrio.'
      : 'More than 90 days without a period. With PMOS, long gaps without bleeding can thicken the uterine lining. Book an appointment: your doctor can induce a bleed or protect the lining.',
  }[gap.level];
  const expectedNote = gap?.expected ? (data.hormonal
    ? (es ? 'Con anticonceptivo hormonal es normal que el sangrado cambie o desaparezca, así que no se marca como retraso. El sangrado de la semana de descanso no es una regla natural.'
        : 'On hormonal contraception bleeding often changes or stops, so this is not flagged as late. The break-week bleed is not a natural period.')
    : (es ? 'Por lo que nos contaste en tu perfil, pasar meses sin regla puede ser esperable, así que no se marca como retraso.'
        : 'From what you told us in your profile, months without a period can be expected, so this is not flagged as late.')) : null;

  const subtitle = data.hormonal
    ? (es ? 'Con anticonceptivo hormonal no se sigue la ovulación' : 'Ovulation is not tracked on hormonal contraception')
    : finished > 0
      ? (es ? `${confirmed} de ${finished} ciclos con señales compatibles de ovulación` : `${confirmed} of ${finished} cycles with ovulation-compatible signals`)
      : (es ? 'Señales compatibles por cada ciclo' : 'Compatible signals per cycle');

  const cycleSummary = gap ? (es ? `${gap.days} días` : `${gap.days} days`) : undefined;

  return (
    <Panel icon="calendar_month" title={es ? 'Tu ciclo y ovulación' : 'Your cycle and ovulation'} subtitle={subtitle}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? cycleSummary } : undefined}>
      {!gap && <p className="text-sm text-muted-foreground">{es ? 'Registra el inicio de tu regla para ver tus ciclos.' : 'Log your period start to see your cycles.'}</p>}
      {warning && (
        <p className={`text-sm text-foreground rounded-2xl p-4 ${gap?.level === 'alert' ? 'bg-destructive/10' : 'bg-durazno-soft'}`}>{warning}</p>
      )}
      {expectedNote && <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{expectedNote}</p>}
      {bleedingFlags.length > 0 && (
        <div className="rounded-2xl bg-durazno-soft p-4 flex flex-col gap-1.5">
          <h3 className="text-sm font-semibold text-foreground">{es ? 'Sangrado abundante' : 'Heavy bleeding'}</h3>
          {bleedingFlags.includes('heavyBleeding') && (
            <p className="text-sm text-foreground/90">{es
              ? 'En una de tus últimas reglas anotaste 2 o más días de sangrado muy abundante (o abundante con coágulos). Conviene comentarlo y revisar tu hierro.'
              : 'In one of your recent periods you logged 2 or more days of very heavy bleeding (or heavy with clots). Worth mentioning, and worth checking your iron.'}</p>
          )}
          {bleedingFlags.includes('heavyAfterGap') && (
            <p className="text-sm text-foreground/90">{es
              ? 'Tuviste una regla abundante después de 90 días o más sin sangrado. Conviene comentarlo en consulta.'
              : 'You had a heavy period after 90 days or more without bleeding. Worth mentioning at your appointment.'}</p>
          )}
        </div>
      )}
      {!data.hormonal && history.length > 0 && (
        <>
          <ul className="flex flex-col divide-y divide-border">
            {history.map((h, i) => {
              const len = lengths[i];
              const current = !h.end;
              const bar = current ? 'bg-primary' : len > 35 || len < 21 ? 'bg-durazno' : 'bg-verde';
              return (
                <li key={h.start} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4.5rem_auto] sm:grid-cols-[7.5rem_minmax(0,1fr)_5rem_auto] items-center gap-3 py-3">
                  <span className="text-sm sm:text-base font-semibold text-foreground">{fmtShort(h.start, lang)}</span>
                  <span className="h-2 rounded-full bg-secondary overflow-hidden" aria-hidden="true">
                    <span className={`block h-full rounded-full ${bar}`} style={{ width: `${Math.min(100, (len / scale) * 100)}%` }} />
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums leading-tight">
                    {current ? <>{len} d ·<br />{es ? 'actual' : 'current'}</> : `${len} ${es ? 'días' : 'days'}`}
                  </span>
                  <span className="flex flex-col items-end gap-0.5">
                    <span className={`text-sm font-semibold rounded-full px-3 py-1.5 whitespace-nowrap ${OV_STYLE[h.status].cls}`}>
                      {h.status === 'confirmed'
                        ? (h.confirmedBy === 'progesterone'
                          ? (es ? 'Respaldada (progesterona)' : 'Supported (progesterone)')
                          : (es ? 'Compatible (temp. basal)' : 'Compatible (BBT)'))
                        : OV_STYLE[h.status][lang]}
                      {h.ovulationDate ? ` · ${fmtShort(h.ovulationDate, lang, false)}` : ''}
                    </span>
                    {h.lhUnreliable && <span className="text-xs text-muted-foreground">{es ? 'LH positiva varios días: no cuenta' : 'LH positive many days: not counted'}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex items-start gap-3 rounded-2xl bg-secondary p-4">
            <Icon name="info" size={20} className="mt-0.5 shrink-0 text-muted-foreground" />
            <p className="text-sm text-muted-foreground text-pretty">
              {es
                ? 'Un cambio sostenido de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma. Una progesterona de 3 ng/mL o más en la segunda mitad del ciclo aporta respaldo de laboratorio. Un LH positivo solo no basta en SOMP. '
                : 'A sustained basal temperature shift is compatible with possible ovulation, but does not confirm it on its own. A progesterone of 3 ng/mL or more in the second half of the cycle provides lab support. A positive LH alone is not enough with PMOS. '}
              <Link href="/log?tab=body" className="font-semibold text-vino hover:underline"><LinkArrow>{es ? 'Registra temperatura y LH' : 'Log temperature and LH'}</LinkArrow></Link>
            </p>
          </div>
        </>
      )}
    </Panel>
  );
};

/* ---------------- Recommended check-ups ---------------- */

const SCREEN_TEXT: Record<ScreeningKey, { es: string; en: string; whyEs: string; whyEn: string; target: LabsTarget }> = {
  glucose: { es: 'Glucosa o HbA1c', en: 'Glucose or HbA1c', target: 'hba1c',
    whyEs: 'Cada 1 a 3 años según tu riesgo.', whyEn: 'Every 1 to 3 years depending on risk.' },
  lipids: { es: 'Perfil lipídico', en: 'Lipid profile', target: 'total_cholesterol',
    whyEs: 'Al diagnóstico y luego según tu riesgo cardiovascular.', whyEn: 'At diagnosis and then according to cardiovascular risk.' },
  blood_pressure: { es: 'Presión arterial', en: 'Blood pressure', target: 'bp',
    whyEs: 'Al menos una vez al año.', whyEn: 'At least once a year.' },
  vitamin_b12: { es: 'Vitamina B12', en: 'Vitamin B12', target: 'vitamin_b12',
    whyEs: 'Porque tomas metformina, que puede bajarla con el tiempo.', whyEn: 'Because you take metformin, which can lower it over time.' },
};

export const ScreeningCard: React.FC<{ lang: Lang; data: PMOSOverviewData; onOpenLabs: (target?: LabsTarget) => void; disclosure?: PanelDisclosure }> = ({ lang, data, onOpenLabs, disclosure }) => {
  const es = lang === 'es';
  const plan = screeningPlan(screeningInputFromOverview(data), data.today);
  const groups = groupScreeningPlan(plan);
  const glucoseWhy = (p: (typeof plan)[number]) => {
    if (p.key !== 'glucose') return null;
    if (p.preferOgtt) return es
      ? 'Cada año, idealmente con curva de tolerancia: tu registro muestra factores de riesgo. Solo cuentan resultados de laboratorio.'
      : 'Every year, ideally a glucose tolerance test: your log shows risk factors. Only lab results count.';
    if (p.riskFactors?.length === 0) return es
      ? 'Cada 3 años: no vemos factores de riesgo en tu registro. Solo cuentan resultados de laboratorio.'
      : 'Every 3 years: no risk factors in your log. Only lab results count.';
    return es
      ? 'Cada año hasta que registres tu altura y peso (con ellos puede espaciarse). Solo cuentan resultados de laboratorio.'
      : 'Every year until you log your height and weight (then it may be spaced out). Only lab results count.';
  };

  const overdueText = (days: number) => {
    if (days <= 0) return es ? 'Vence hoy' : 'Due today';
    return es
      ? `Vencida hace ${days} ${days === 1 ? 'día' : 'días'}`
      : `Overdue by ${days} ${days === 1 ? 'day' : 'days'}`;
  };
  const soonText = (days: number) => {
    if (days <= 0) return es ? 'Vence hoy' : 'Due today';
    if (days === 1) return es ? 'Próximo mañana' : 'Due tomorrow';
    return es ? `Próximo en ${days} días` : `Due in ${days} days`;
  };

  const countsParts = [
    groups.due.length > 0 && (es ? `${groups.due.length} ${groups.due.length === 1 ? 'vencido' : 'vencidos'}` : `${groups.due.length} overdue`),
    groups.never.length > 0 && (es ? `${groups.never.length} sin registro` : `${groups.never.length} not logged`),
    groups.soon.length > 0 && (es ? `${groups.soon.length} ${groups.soon.length === 1 ? 'próximo' : 'próximos'}` : `${groups.soon.length} upcoming`),
    groups.ok.length > 0 && (es ? `${groups.ok.length} al día` : `${groups.ok.length} up to date`),
  ].filter(Boolean).join(' · ');

  const summaryBadge = groups.due.length > 0
    ? (es ? `${groups.due.length} ${groups.due.length === 1 ? 'vencido' : 'vencidos'}` : `${groups.due.length} overdue`)
    : groups.soon.length > 0
      ? (es ? `${groups.soon.length} ${groups.soon.length === 1 ? 'próximo' : 'próximos'}` : `${groups.soon.length} upcoming`)
      : groups.never.length > 0
        ? (es ? `${groups.never.length} sin registro` : `${groups.never.length} not logged`)
        : (es ? 'Al día' : 'Up to date');

  const renderItem = (p: ScreeningItem) => {
    const txt = SCREEN_TEXT[p.key];
    return (
      <li key={p.key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-secondary p-4">
        <div className="min-w-0 flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-base font-semibold text-foreground">{txt[lang]}</p>
            {p.status === 'due' && (
              <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-durazno-soft text-durazno-ink">
                {overdueText(p.overdueDays ?? 0)}
              </span>
            )}
            {p.status === 'never' && (
              <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-card text-muted-foreground">
                {es ? 'Sin registro' : 'Not logged'}
              </span>
            )}
            {p.status === 'soon' && (
              <span className="text-xs font-semibold rounded-full px-2.5 py-0.5 bg-rosa-soft text-vino">
                {soonText(p.daysUntilDue ?? 0)}
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground text-pretty">{glucoseWhy(p) ?? (es ? txt.whyEs : txt.whyEn)}</p>
          {p.last && (p.status === 'due' || p.status === 'soon') && (
            <p className="text-xs text-muted-foreground">
              {es ? `Último: ${fmtShort(p.last, lang)}${p.due ? ` · sugerido para ${fmtShort(p.due, lang)}` : ''}`
                : `Last: ${fmtShort(p.last, lang)}${p.due ? ` · suggested for ${fmtShort(p.due, lang)}` : ''}`}
            </p>
          )}
        </div>
        {p.status === 'ok' ? (
          <span className="self-start sm:self-center shrink-0 text-sm font-semibold rounded-full px-3 py-1.5 bg-verde-soft text-verde-ink">
            {es ? 'Al día · próximo ' : 'Up to date · next '}{fmtShort(p.due!, lang)}
          </span>
        ) : (
          <button type="button" onClick={() => onOpenLabs(txt.target)} className={`${whiteBtn} self-start sm:self-center shrink-0 min-h-11 px-5`}>
            <Icon name="check" size={16} /> {es ? 'Marcar como realizada' : 'Mark as done'}
          </button>
        )}
      </li>
    );
  };

  const actionNeeded = [...groups.due, ...groups.never];

  return (
    <Panel icon="science" title={es ? 'Controles pendientes' : 'Pending check-ups'}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? summaryBadge } : undefined}
      subtitle={es ? 'Según la guía internacional de SOMP de 2023. Tu médica decide la frecuencia.' : 'Based on the 2023 international PMOS guideline. Your doctor sets the frequency.'}>
      {countsParts && (
        <p className="text-sm font-semibold text-foreground">{countsParts}</p>
      )}
      {actionNeeded.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Por revisar ahora' : 'Action needed'}
          </h3>
          <ul className="flex flex-col gap-3">{actionNeeded.map(renderItem)}</ul>
        </div>
      )}
      {groups.soon.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Próximos en 30 días' : 'Coming up in 30 days'}
          </h3>
          <ul className="flex flex-col gap-3">{groups.soon.map(renderItem)}</ul>
        </div>
      )}
      {groups.ok.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {es ? 'Al día' : 'Up to date'}
          </h3>
          <ul className="flex flex-col gap-3">{groups.ok.map(renderItem)}</ul>
        </div>
      )}
    </Panel>
  );
};

/* ---------------- Meals that raise glucose the most ---------------- */
export const MealGlucoseCard: React.FC<{ lang: Lang; data: PMOSOverviewData; disclosure?: PanelDisclosure }> = ({ lang, data, disclosure }) => {
  const groups = useMemo(() => groupMealGlucose(data.mealReadings ?? []), [data]);
  const trends = useMemo(() => summarizeMealGlucoseTrends(data.mealReadings ?? [], data.today), [data.mealReadings, data.today]);
  const showGroups = hasEnoughMealData(groups);
  const showTrends = hasEnoughTrendData(trends);
  if (!showGroups && !showTrends) return null;
  const es = lang === 'es';
  const summary = showTrends && trends.overall
    ? (es ? `${Math.round(trends.overall.currentAvg)} mg/dL esta sem.` : `${Math.round(trends.overall.currentAvg)} mg/dL this wk`)
    : (es ? `${groups.length} ${groups.length === 1 ? 'comida' : 'comidas'}` : `${groups.length} ${groups.length === 1 ? 'meal' : 'meals'}`);
  return (
    <Panel icon="restaurant" title={es ? 'Comidas que más te suben' : 'Meals that raise your glucose most'}
      disclosure={disclosure ? { ...disclosure, summary: disclosure.summary ?? summary } : undefined}
      subtitle={es ? 'Promedio y evolución semanal de tus lecturas de glucosa después de comer.' : 'Average and weekly trend of your post-meal glucose readings.'}>
      {showTrends && <MealGlucoseTrendsList lang={lang} trends={trends} />}
      {showGroups && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {groups.map((g) => (
            <li key={g.key} className="rounded-2xl bg-secondary p-4 flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-base font-semibold text-foreground">{g.label}</span>
                <span className="text-base font-semibold text-foreground tabular-nums">{Math.round(g.averageMgDl)} <span className="text-sm font-normal text-muted-foreground">mg/dL</span></span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>{es ? `${g.count} lecturas` : `${g.count} readings`}</span>
                {g.aboveThreshold && (
                  <span className="font-semibold rounded-full px-3 py-1 bg-durazno-soft text-durazno-ink">
                    {es ? `A las 2 h, más de ${SPIKE_THRESHOLD_MG_DL} mg/dL` : `2 h average above ${SPIKE_THRESHOLD_MG_DL} mg/dL`}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-muted-foreground">
        {es
          ? 'Es una observación de tus propios datos, no un diagnóstico. Manda el rango de referencia de tu laboratorio.'
          : "This is an observation from your own data, not a diagnosis. Your laboratory's reference range prevails."}
      </p>
    </Panel>
  );
};
