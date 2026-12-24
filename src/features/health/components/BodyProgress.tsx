'use client';

import ProgressPhotos from '@/features/health/pmos/ProgressPhotos';
import { WaistCycleInsightCard } from '@/features/health/pmos/WaistCycleInsightCard';
import React, { useMemo, useState } from 'react';
import type { PMOSMetricEntry } from '@/lib/pmos/metrics';
import type { useBodyData } from '@/hooks/useBodyData';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { usePregnancies } from '@/hooks/usePregnancies';
import { cycleLengths, waistCycleInsight } from '@/lib/pmos/insights';
import { toLocalISO } from '@/lib/medications/schedule';
import { BODY_KEYS, hasBodyMeasure, measureSeries, progressSummary, weightRate, type MeasureKey } from '@/lib/body/progress';
import { weightGoalProgress } from '@/lib/body/goals';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useToast } from '@/features/skincare/ui';
import { BodyEvolutionCard } from './body/BodyEvolutionCard';
import { EnergyGoalCard } from './body/EnergyGoalCard';
import { EntriesDialog } from './body/EntriesDialog';
import { FocusHabitsCard } from './body/FocusHabitsCard';
import { GoalPathCard } from './body/GoalPathCard';
import { LogMeasuresDialog } from './body/LogMeasuresDialog';
import { MeasureFigure } from './body/MeasureFigure';
import { fmtNum } from './body/measureText';

interface BodyProgressProps {
  /** Weight, measurements and body profile: the single source shared with the rest of the app. */
  data: ReturnType<typeof useBodyData>;
  /** PMOS copy (waist over scale, shared with the PMOS kit) only for those who use the kit. */
  showPmos: boolean;
}

/** "Mi progreso": weight and measurements, goals and private body photos. Everything shown can be edited. */
export const BodyProgress: React.FC<BodyProgressProps> = ({ data, showPmos }) => {
  const { entries, loading, saving, error, profile, saveProfile, profileAvailable, weights } = data;
  const { language } = useLanguage();
  const isEn = language === 'en';
  const [measure, setMeasure] = useState<MeasureKey>('weight_kg');
  const [dialog, setDialog] = useState<{ type: 'entries' } | { type: 'log'; editing: PMOSMetricEntry | null } | null>(null);
  const { notify, toast } = useToast(isEn ? 'en' : 'es');
  const { periods } = useCycleHistory();
  const { pregnancies } = usePregnancies();

  const series = useMemo(
    () => Object.fromEntries(BODY_KEYS.map((k) => [k, k === 'weight_kg' ? weights : measureSeries(entries, k)])) as Record<MeasureKey, ReturnType<typeof measureSeries>>,
    [entries, weights]
  );
  const periodStarts = useMemo(() => periods.map((p) => p.start_date.slice(0, 10)).sort(), [periods]);
  const waistInsight = useMemo(() => {
    if (!showPmos) return null;
    return waistCycleInsight({
      today: toLocalISO(new Date()),
      periodStarts,
      pregnancies,
      waist: series.waist_cm,
      medications: [],
      medLogs: [],
      symptomTotals: [],
      fastingGlucose: [],
      dailyLogs: [],
      hideNumbers: false,
    });
  }, [showPmos, periodStarts, pregnancies, series.waist_cm]);
  const profileStart = profile.startWeightKg && profile.startDate ? { date: profile.startDate, value: profile.startWeightKg } : null;
  const weight = progressSummary(series.weight_kg, profileStart);
  const rate = weightRate(series.weight_kg);
  const bodyEntries = useMemo(() => entries.filter(hasBodyMeasure), [entries]);
  const startKg = weight?.start.value ?? profile.startWeightKg;
  const goal = profile.goalWeightKg;
  const goalProgress = goal && startKg && weight ? weightGoalProgress(startKg, weight.latest.value, goal) : null;

  const target = !goal
    ? null
    : goalProgress?.firstMilestoneKg != null && !goalProgress.firstMilestoneReached
      ? { value: goalProgress.firstMilestoneKg, label: isEn ? 'First milestone' : 'Primer hito' }
      : { value: goal, label: isEn ? 'Goal' : 'Meta' };
  const openLog = () => setDialog({ type: 'log', editing: null });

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

  return (
    <div className="flex w-full flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[50ch] flex-1 basis-64 text-base text-muted-foreground text-pretty">
          {showPmos
            ? (isEn ? 'With PMOS, your waist often tells a clearer story than the scale' : 'Con SOMP, la cintura suele contar una historia más clara que la báscula')
            : (isEn ? 'Your measurements tell part of the story the scale leaves out' : 'Tus medidas cuentan lo que la báscula no muestra')}
        </p>
        <button
          type="button"
          onClick={openLog}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-semibold text-primary-foreground hover:bg-primary-hover transition-colors cursor-pointer"
        >
          <Icon name="add" size={18} weight="bold" />
          {isEn ? 'Log measurements' : 'Registrar medidas'}
        </button>
      </div>

      {loading ? (
        <div role="status" aria-label={isEn ? 'Loading…' : 'Cargando…'} className="grid gap-3 sm:gap-4 lg:grid-cols-12">
          <div className="h-[30rem] lg:col-span-5 rounded-card bg-card animate-pulse" />
          <div className="h-[30rem] lg:col-span-7 rounded-card bg-card animate-pulse" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-12 [&>*]:min-w-0">
          <MeasureFigure
            className="md:col-span-12 lg:col-span-5"
            isEn={isEn}
            series={series}
            selected={measure}
            onSelect={setMeasure}
            weightFromHealth={data.currentWeight?.source === 'health'}
          />
          <BodyEvolutionCard
            className="md:col-span-12 lg:col-span-7"
            isEn={isEn}
            measure={measure}
            points={series[measure]}
            weightStart={profileStart}
            target={measure === 'weight_kg' ? target : null}
            pace={measure === 'weight_kg' && paceText ? { text: paceText, warn: rate?.pace === 'fast' } : null}
            entryCount={bodyEntries.length}
            onLog={openLog}
            onShowEntries={() => setDialog({ type: 'entries' })}
            showPmos={showPmos}
          />
          <GoalPathCard
            className="md:col-span-6 lg:col-span-7"
            isEn={isEn}
            goalKg={goal}
            startKg={startKg}
            startDate={weight?.start.date ?? profile.startDate}
            currentKg={weight?.latest.value ?? null}
            progress={goalProgress}
            saveProfile={saveProfile}
            profileAvailable={profileAvailable}
          />
          <EnergyGoalCard className="md:col-span-6 lg:col-span-5" isEn={isEn} value={profile.calorieGoal ?? null} saveProfile={saveProfile} />
          <div className={`md:col-span-12 lg:col-span-7 ${waistInsight ? 'lg:row-span-2' : ''}`}>
            <ProgressPhotos lang={isEn ? 'en' : 'es'} defaultArea="abdomen" showPmos={showPmos} />
          </div>
          <FocusHabitsCard className="md:col-span-12 lg:col-span-5 lg:self-start" isEn={isEn} selected={profile.focusHabits} saveProfile={saveProfile} />
          {waistInsight && (
            <div className="md:col-span-12 lg:col-span-5">
              <WaistCycleInsightCard
                insight={waistInsight}
                lang={isEn ? 'en' : 'es'}
                href="/trends"
                linkLabel={isEn ? 'View cycle patterns' : 'Ver patrones de ciclos'}
                waist={series.waist_cm.map((p) => p.value)}
                cycles={cycleLengths(periodStarts, pregnancies).slice(-6).map((c) => c.length)}
              />
            </div>
          )}
        </div>
      )}

      {dialog?.type === 'entries' && bodyEntries.length > 0 && (
        <EntriesDialog
          isEn={isEn}
          entries={bodyEntries}
          error={error}
          onEdit={(entry) => setDialog({ type: 'log', editing: entry })}
          onRemove={data.removeEntry}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'log' && (
        <LogMeasuresDialog
          key={dialog.editing?.id ?? 'new'}
          isEn={isEn}
          series={series}
          entries={entries}
          saving={saving}
          error={error}
          measure={measure}
          editing={dialog.editing}
          onSave={data.saveMeasures}
          onEdit={data.editEntry}
          onSaved={notify}
          onClose={() => setDialog(null)}
        />
      )}
      {toast}
    </div>
  );
};
