'use client';

import ProgressPhotos from '@/features/health/pmos/ProgressPhotos';
import { WaistCycleInsightCard } from '@/features/health/pmos/WaistCycleInsightCard';
import React, { useMemo, useState } from 'react';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import type { useBodyData } from '@/hooks/useBodyData';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { usePregnancies } from '@/hooks/usePregnancies';
import { waistCycleInsight } from '@/lib/pmos/insights';
import { toLocalISO } from '@/lib/medications/schedule';
import { BODY_KEYS, hasBodyMeasure, measureSeries, progressSummary, weightRate, type MeasureKey } from '@/lib/body/progress';
import { weightGoalProgress } from '@/lib/body/goals';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { BodyGoals } from './BodyGoals';
import { StatTile } from './body/StatTile';
import { BodyEvolutionCard } from './body/BodyEvolutionCard';
import { LogMeasuresCard } from './body/LogMeasuresCard';
import { fmtNum, fmtShortDate, signed } from './body/measureText';

interface BodyProgressProps {
  /** Weight, measurements and body profile: the single source shared with the rest of the app. */
  data: ReturnType<typeof useBodyData>;
  /** PMOS copy (waist over scale, shared with the PMOS kit) only for those who use the kit. */
  showPmos: boolean;
}

const LOG_ID = 'log-measures';

/** "Mi progreso": weight and measurements, goals and private body photos. Everything shown can be edited. */
export const BodyProgress: React.FC<BodyProgressProps> = ({ data, showPmos }) => {
  const { entries, loading, saving, error, profile, saveProfile, profileAvailable, weights } = data;
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [editing, setEditing] = useState<PMOSMetricEntry | null>(null);
  const [goalRequest, setGoalRequest] = useState<{ what: 'goal' | 'start'; n: number } | null>(null);
  const { periods } = useCycleHistory();
  const { pregnancies } = usePregnancies();

  const series = useMemo(
    () => Object.fromEntries(BODY_KEYS.map((k) => [k, k === 'weight_kg' ? weights : measureSeries(entries, k)])) as Record<MeasureKey, ReturnType<typeof measureSeries>>,
    [entries, weights]
  );
  const waistInsight = useMemo(() => {
    if (!showPmos) return null;
    return waistCycleInsight({
      today: toLocalISO(new Date()),
      periodStarts: periods.map((p) => p.start_date.slice(0, 10)).sort(),
      pregnancies,
      waist: series.waist_cm,
      medications: [],
      medLogs: [],
      symptomTotals: [],
      fastingGlucose: [],
      dailyLogs: [],
      hideNumbers: false,
    });
  }, [showPmos, periods, pregnancies, series.waist_cm]);
  const profileStart = profile.startWeightKg && profile.startDate ? { date: profile.startDate, value: profile.startWeightKg } : null;
  const weight = progressSummary(series.weight_kg, profileStart);
  const waist = progressSummary(series.waist_cm);
  const rate = weightRate(series.weight_kg);
  const bodyEntries = useMemo(() => entries.filter(hasBodyMeasure), [entries]);
  const startKg = weight?.start.value ?? profile.startWeightKg;
  const goal = profile.goalWeightKg;
  const goalProgress = goal && startKg && weight ? weightGoalProgress(startKg, weight.latest.value, goal) : null;

  const openLog = () => {
    setEditing(null);
    const section = document.getElementById(LOG_ID);
    section?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    section?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true });
  };
  /** Edits the reading a tile's number comes from, or logs one when there is none. */
  const editLatest = (key: MeasureKey) => {
    const points = series[key];
    const latest = points.length ? bodyEntries.filter((e) => e.date === points[points.length - 1].date && e[key] != null).pop() : null;
    if (latest) setEditing(latest); else openLog();
  };
  const askGoal = (what: 'goal' | 'start') => setGoalRequest((r) => ({ what, n: (r?.n ?? 0) + 1 }));
  const handleRemove = async (id: string) => {
    if (editing?.id === id) setEditing(null);
    await data.removeEntry(id);
  };

  const paceText = rate && (isEn ? {
    gain: `Gaining about ${Math.abs(rate.kgPerWeek)} kg per week over the last month.`,
    stable: 'Your weight is stable over the last month. If your measurements are decreasing, you are trading fat for muscle, which is great progress.',
    steady: `Losing about ${Math.abs(rate.kgPerWeek)} kg per week: a steady pace that preserves muscle.`,
    fast: `Losing about ${Math.abs(rate.kgPerWeek)} kg per week, more than 1% of your body weight. At this pace, muscle loss is common: make sure you hit your protein target and don’t under-eat.`,
  }[rate.pace] : {
    gain: `Subiendo unos ${fmtNum(Math.abs(rate.kgPerWeek), isEn, 2)} kg por semana en el último mes.`,
    stable: 'Tu peso está estable en el último mes. Si tus medidas bajan, estás cambiando grasa por músculo, y eso también es progreso.',
    steady: `Bajando unos ${fmtNum(Math.abs(rate.kgPerWeek), isEn, 2)} kg por semana: un ritmo que cuida tu músculo.`,
    fast: `Bajando unos ${fmtNum(Math.abs(rate.kgPerWeek), isEn, 2)} kg por semana, más de 1 % de tu peso. A ese ritmo es fácil perder músculo: revisa que llegues a tu proteína y que no comas demasiado poco.`,
  }[rate.pace]);

  const noData = isEn ? 'No entries yet' : 'Sin registros aún';

  return (
    <div className="w-full flex flex-col gap-4 sm:gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          <h1 className="text-3xl sm:text-4xl font-semibold leading-tight tracking-tight text-foreground">
            {isEn ? 'My progress' : 'Mi progreso'}
          </h1>
          <p className="text-base text-muted-foreground text-pretty">
            {showPmos
              ? (isEn ? 'With PMOS, your waist often tells a clearer story than the scale' : 'Con SOMP, la cintura suele contar una historia más clara que la báscula')
              : (isEn ? 'Your measurements tell part of the story the scale leaves out' : 'Tus medidas cuentan lo que la báscula no muestra')}
          </p>
        </div>
        <button
          type="button"
          onClick={openLog}
          className="min-h-12 px-6 rounded-full bg-vino text-card font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity"
        >
          <Icon name="add" size={18} weight="bold" />
          {isEn ? 'Log measurements' : 'Registrar medidas'}
        </button>
      </header>

      {loading ? (
        <p role="status" className="text-sm text-muted-foreground">{isEn ? 'Loading…' : 'Cargando…'}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatTile
              icon="scale"
              iconClass="text-primary"
              label={isEn ? 'Current weight' : 'Peso actual'}
              action={{ label: data.currentWeight?.source === 'manual' ? (isEn ? 'Edit latest weight' : 'Editar último peso') : (isEn ? 'Log weight' : 'Registrar peso'), icon: data.currentWeight?.source === 'manual' ? 'edit' : 'add', onClick: () => editLatest('weight_kg') }}
              value={weight ? `${fmtNum(weight.latest.value, isEn)} kg` : '—'}
              caption={data.currentWeight?.source === 'health' ? 'Health Connect' : weight
                ? (isEn
                    ? `From ${fmtNum(weight.start.value, isEn)} kg on ${fmtShortDate(weight.start.date, isEn)}`
                    : `Desde ${fmtNum(weight.start.value, isEn)} kg el ${fmtShortDate(weight.start.date, isEn)}`)
                : noData}
            />
            <StatTile
              icon="trending_down"
              iconClass="text-lila"
              label={isEn ? 'Change' : 'Cambio'}
              action={profileAvailable ? { label: isEn ? 'Edit starting weight' : 'Editar peso inicial', onClick: () => askGoal('start') } : undefined}
              value={weight && weight.days > 0 ? `${signed(weight.change, isEn)} kg` : '—'}
              valueClass={weight && weight.days > 0 && weight.change < 0 ? 'text-leaf' : 'text-foreground'}
              caption={weight && weight.days > 0
                ? (isEn
                    ? `${signed(weight.changePercent, isEn)}% over ${weight.days} days`
                    : `${signed(weight.changePercent, isEn)} % en ${weight.days} días`)
                : (isEn ? 'Requires 2 entries' : 'Necesitas 2 registros')}
            />
            <StatTile
              icon="straighten"
              iconClass="text-durazno"
              label={isEn ? 'Waist' : 'Cintura'}
              action={{ label: waist ? (isEn ? 'Edit latest waist' : 'Editar última cintura') : (isEn ? 'Log waist' : 'Registrar cintura'), icon: waist ? 'edit' : 'add', onClick: () => editLatest('waist_cm') }}
              value={waist ? `${fmtNum(waist.latest.value, isEn)} cm` : '—'}
              caption={!waist
                ? noData
                : waist.days > 0
                  ? (isEn
                      ? `${signed(waist.change, isEn)} cm since ${fmtShortDate(waist.start.date, isEn)}`
                      : `${signed(waist.change, isEn)} cm desde el ${fmtShortDate(waist.start.date, isEn)}`)
                  : (isEn ? 'First entry' : 'Primer registro')}
            />
            <StatTile
              icon="flag"
              iconClass="text-verde"
              label={isEn ? 'Goal' : 'Meta'}
              action={{ label: goal ? (isEn ? 'Edit goal' : 'Editar meta') : (isEn ? 'Set goal' : 'Definir meta'), icon: goal ? 'edit' : 'add', onClick: () => askGoal('goal') }}
              value={goal ? `${fmtNum(goal, isEn)} kg` : '—'}
              caption={!goal
                ? (isEn ? 'No goal yet' : 'Sin meta todavía')
                : goalProgress
                  ? goalProgress.reached
                    ? (isEn ? 'Goal reached' : 'Meta alcanzada')
                    : (isEn ? `${fmtNum(goalProgress.remaining, isEn)} kg to go` : `${fmtNum(goalProgress.remaining, isEn)} kg por recorrer`)
                  : (isEn ? 'Log your weight to see progress' : 'Registra tu peso para ver tu avance')}
            />
          </dl>

          {paceText && (
            <p className={`rounded-2xl px-4 py-3 text-sm text-foreground text-pretty ${rate?.pace === 'fast' ? 'bg-durazno-soft' : 'bg-verde-soft'}`}>
              <Icon name={rate?.pace === 'fast' ? 'warning' : 'info'} size={16} weight="bold" className={`inline -mt-0.5 mr-1.5 ${rate?.pace === 'fast' ? 'text-sun-ink' : 'text-leaf'}`} />
              {paceText}
            </p>
          )}

          {/* Two independent stacks so the column edges line up and no card stretches to its neighbour:
              what you look at on the left, what you edit on the right. On mobile `contents` flattens both
              into one list ordered chart → log → goals → photos. */}
          <div className="flex flex-col gap-4 sm:gap-6 lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(22rem,1fr)] lg:items-start">
            <div className="contents lg:flex lg:flex-col lg:gap-6 lg:min-w-0">
              <div className="order-1 min-w-0 flex flex-col">
                <BodyEvolutionCard
                  isEn={isEn}
                  series={series}
                  weightStart={profileStart}
                  goalWeightKg={goal}
                  entries={bodyEntries}
                  onRemove={handleRemove}
                  onEdit={setEditing}
                  editingId={editing?.id ?? null}
                  showPmos={showPmos}
                />
              </div>
              <div className="order-4 min-w-0 flex flex-col gap-4 sm:gap-6">
                {waistInsight && (
                  <WaistCycleInsightCard
                    insight={waistInsight}
                    lang={isEn ? 'en' : 'es'}
                    href="/trends"
                    linkLabel={isEn ? 'View cycle patterns' : 'Ver patrones de ciclos'}
                  />
                )}
                <ProgressPhotos lang={isEn ? 'en' : 'es'} defaultArea="abdomen" showPmos={showPmos} />
              </div>
            </div>
            <div className="contents lg:flex lg:flex-col lg:gap-6 lg:min-w-0">
              <div className="order-2 min-w-0 flex flex-col">
                <LogMeasuresCard
                  key={editing?.id ?? 'new'}
                  id={LOG_ID}
                  isEn={isEn}
                  series={series}
                  entries={entries}
                  saving={saving}
                  error={error}
                  onSave={data.saveMeasures}
                  editing={editing}
                  onEdit={data.editEntry}
                  onCancelEdit={() => setEditing(null)}
                />
              </div>
              <div className="order-3 min-w-0 flex flex-col">
                <BodyGoals
                  isEn={isEn}
                  profile={profile}
                  saveProfile={saveProfile}
                  startKg={startKg}
                  startDate={weight?.start.date ?? profile.startDate}
                  currentKg={weight?.latest.value ?? null}
                  profileAvailable={profileAvailable}
                  request={goalRequest}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
