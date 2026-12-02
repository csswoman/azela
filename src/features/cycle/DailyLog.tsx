'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { Mood } from '@/types';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import { MoodSelector, MOOD_LABELS } from './components/MoodSelector';
import { VitalsInputs, SLEEP_QUALITY_LABELS, STRESS_LABELS, type SleepQuality } from './components/VitalsInputs';
import { SymptomGrid } from './components/SymptomGrid';
import BodySignsPanel, { type BodySignsHandle } from './components/BodySignsPanel';
import { supabase } from '@/lib/supabase';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useMedications, localDateString } from '@/hooks/useMedications';
import { saveDailyLogOffline, getLocalDailyLog } from '@/lib/offlineHelpers';
import { syncDailyLogQueue } from '@/hooks/useOfflineSync';
import { useLanguage } from '@/i18n/LanguageContext';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useConfiguredSymptoms } from '@/features/health/pmos/useConfiguredSymptoms';
import { AccountScope } from '@/components/AccountScope';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { db } from '@/lib/offlineDb';
import {
  scoresFromEntry,
  type Severity,
  type SymptomKey,
  type SymptomScores,
} from '@/lib/pmos/symptomCatalog';
import { daysOfStockLeft, dosesOn, instructionLabel } from '@/lib/medications/schedule';
import MedicationForm from '@/features/medications/components/MedicationForm';
import { requestMedicationNotifications } from '@/hooks/useMedicationReminders';

const PHASE_LABEL: Record<'es' | 'en', Record<string, string>> = {
  es: {
    Menstrual: 'menstrual',
    Follicular: 'folicular',
    Ovulation: 'ovulación',
    Luteal: 'lútea',
  },
  en: {
    Menstrual: 'menstrual',
    Follicular: 'follicular',
    Ovulation: 'ovulation',
    Luteal: 'luteal',
  },
};

const CONFIDENCE_LABEL: Record<'es' | 'en', Record<'low' | 'medium' | 'high', string>> = {
  es: { low: 'baja', medium: 'media', high: 'alta' },
  en: { low: 'low', medium: 'medium', high: 'high' },
};

type DailyField = 'mood' | 'energyLevel' | 'sleepHours' | 'sleepQuality' | 'stress';

const DailyLog: React.FC = () => {
  const { language } = useLanguage();
  const lang: 'es' | 'en' = language === 'es' ? 'es' : 'en';
  const es = lang === 'es';
  const todayIso = localDateString();

  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedMood, setSelectedMood] = useState<Mood | null>(null);
  const [energyLevel, setEnergyLevel] = useState<number>(5);
  const [recordedEnergy, setRecordedEnergy] = useState(false);
  const [sleepHours, setSleepHours] = useState<number>(7.5);
  const [recordedSleep, setRecordedSleep] = useState(false);
  const [sleepQuality, setSleepQuality] = useState<SleepQuality | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  const [activeSymptoms, setActiveSymptoms] = useState<string[]>([]);
  const [dailyNotes, setDailyNotes] = useState<string | null>(null);
  const [changedFields, setChangedFields] = useState<DailyField[]>([]);
  const [dirtyDaily, setDirtyDaily] = useState(false);

  const [configuredSymptoms, setConfiguredSymptoms] = useConfiguredSymptoms();
  const {
    entries: pmosEntries,
    entryFor: pmosEntryFor,
    saveForDate: savePmosForDate,
    loading: pmosLoading,
  } = usePMOSSymptoms();
  const [symptomScores, setSymptomScores] = useState<SymptomScores>({});
  const [dirtySymptoms, setDirtySymptoms] = useState(false);

  const [bodyDirty, setBodyDirty] = useState(false);
  const [signedBodyDates, setSignedBodyDates] = useState<Set<string>>(() => new Set());
  const bodyPanelRef = useRef<BodySignsHandle>(null);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saved, setSaved] = useState(false);
  const [pendingSync, setPendingSync] = useState(false);
  const [saveError, setSaveError] = useState(false);

  const [weekLoggedDates, setWeekLoggedDates] = useState<Set<string>>(() => new Set());
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const onboarding = useOnboardingAnswers();
  const hormonal = usesHormonalContraception(onboarding);

  const {
    medications,
    loading: medsLoading,
    isTaken,
    setTaken,
    saveMedication,
  } = useMedications();
  const [addingMed, setAddingMed] = useState(false);
  const [savingDose, setSavingDose] = useState(false);
  const [doseError, setDoseError] = useState(false);

  // Handle deep links (?tab=meds|symptoms|body|today and ?date=YYYY-MM-DD)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const dateParam = params.get('date');
    if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && dateParam <= todayIso) {
      setSelectedDate(dateParam);
    }
    const tabParam = params.get('tab');
    if (tabParam === 'meds') {
      setTimeout(() => document.getElementById('log-card-meds')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    } else if (tabParam === 'symptoms') {
      setTimeout(() => document.getElementById('log-card-symptoms')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    } else if (tabParam === 'body') {
      setTimeout(() => document.getElementById('log-card-body')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  }, [todayIso]);

  // Week strip (Monday..Sunday around selectedDate)
  const monday = useMemo(
    () => addDays(parseLocalDate(selectedDate), -((parseLocalDate(selectedDate).getDay() + 6) % 7)),
    [selectedDate],
  );
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => toISODate(addDays(monday, i))), [monday]);
  const weekdayFmt = useMemo(() => new Intl.DateTimeFormat(lang, { weekday: 'short' }), [lang]);

  // Load daily_logs presence for the visible week so logged-day underlines match reality
  const refreshWeekIndicators = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return;
    const from = week[0];
    const to = week[6];
    const dates = new Set<string>();
    const [{ data: remoteRows }, localRows] = await Promise.all([
      supabase
        .from('daily_logs')
        .select('date, mood, energy_level, sleep_hours, sleep_quality, stress, symptoms, notes')
        .eq('user_id', user.id)
        .gte('date', from)
        .lte('date', to),
      db.dailyLogs
        .where('[userId+date]')
        .between([user.id, from], [user.id, to], true, true)
        .toArray(),
    ]);
    for (const r of remoteRows ?? []) {
      if (
        r.mood != null ||
        r.energy_level != null ||
        r.sleep_hours != null ||
        r.sleep_quality != null ||
        r.stress != null ||
        (Array.isArray(r.symptoms) && r.symptoms.length > 0) ||
        (r.notes && r.notes.trim().length > 0)
      ) {
        dates.add(String(r.date).slice(0, 10));
      }
    }
    for (const r of localRows) {
      if (
        r.mood != null ||
        r.energyLevel != null ||
        r.sleepHours != null ||
        r.sleepQuality != null ||
        r.stress != null ||
        (Array.isArray(r.symptoms) && r.symptoms.length > 0) ||
        (r.notes && r.notes.trim().length > 0)
      ) {
        dates.add(r.date);
      }
    }
    setWeekLoggedDates(dates);
  }, [week]);

  useEffect(() => {
    void refreshWeekIndicators();
  }, [refreshWeekIndicators]);

  // Load daily_logs for selectedDate
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function loadDay() {
      setDirtyDaily(false);
      setChangedFields([]);
      setSaveError(false);

      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user || !active) return;

      const subscription = liveQuery(() => getLocalDailyLog(user.id, selectedDate)).subscribe({
        next: (row) => setPendingSync(Boolean(row && !row.synced)),
        error: () => setSaveError(true),
      });
      unsubscribe = () => subscription.unsubscribe();

      const local = await getLocalDailyLog(user.id, selectedDate);
      if (local && !local.synced) {
        const { data: remote } = await supabase
          .from('daily_logs')
          .select('*')
          .eq('user_id', user.id)
          .eq('date', selectedDate)
          .maybeSingle();
        if (!active) return;
        const useLocal = (field: string) => !remote || !local.dirtyFields || local.dirtyFields.includes(field);
        const mood = useLocal('mood') ? local.mood : remote.mood;
        const energy = useLocal('energyLevel') ? local.energyLevel : remote.energy_level;
        const sleep = useLocal('sleepHours') ? local.sleepHours : remote.sleep_hours;
        setSelectedMood((mood as Mood) || null);
        setEnergyLevel(energy ?? 5);
        setRecordedEnergy(energy != null);
        setSleepHours(sleep ?? 7.5);
        setRecordedSleep(sleep != null);
        setSleepQuality(((useLocal('sleepQuality') ? local.sleepQuality : remote.sleep_quality) as SleepQuality | null) ?? null);
        setStress((useLocal('stress') ? local.stress : remote.stress) ?? null);
        setActiveSymptoms((useLocal('symptoms') ? local.symptoms : remote.symptoms) ?? []);
        setDailyNotes((useLocal('notes') ? local.notes : remote.notes) ?? null);
        setSaved(true);
        return;
      }

      const { data, error } = await supabase
        .from('daily_logs')
        .select('*')
        .eq('user_id', user.id)
        .eq('date', selectedDate)
        .maybeSingle();
      if (!active) return;

      if (error && local) {
        setSelectedMood((local.mood as Mood) || null);
        setEnergyLevel(local.energyLevel ?? 5);
        setRecordedEnergy(local.energyLevel != null);
        setSleepHours(local.sleepHours ?? 7.5);
        setRecordedSleep(local.sleepHours != null);
        setSleepQuality((local.sleepQuality as SleepQuality | null) ?? null);
        setStress(local.stress ?? null);
        setActiveSymptoms(local.symptoms ?? []);
        setDailyNotes(local.notes ?? null);
        setSaved(true);
      } else if (data) {
        setSelectedMood((data.mood as Mood) || null);
        setEnergyLevel(data.energy_level ?? 5);
        setRecordedEnergy(data.energy_level != null);
        setSleepHours(data.sleep_hours ?? 7.5);
        setRecordedSleep(data.sleep_hours != null);
        setSleepQuality((data.sleep_quality as SleepQuality | null) ?? null);
        setStress(data.stress ?? null);
        setActiveSymptoms(data.symptoms ?? []);
        setDailyNotes(data.notes ?? null);
        setSaved(true);
      } else {
        setSelectedMood(null);
        setEnergyLevel(5);
        setRecordedEnergy(false);
        setSleepHours(7.5);
        setRecordedSleep(false);
        setSleepQuality(null);
        setStress(null);
        setActiveSymptoms([]);
        setDailyNotes(null);
        setSaved(false);
      }
    }

    void loadDay().catch(() => {
      if (active) setSaveError(true);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [selectedDate]);

  // Load PMOS symptoms & skin for selectedDate
  useEffect(() => {
    if (pmosLoading) return;
    const entry = pmosEntryFor(selectedDate);
    setSymptomScores(scoresFromEntry(entry ?? {}));
    setDirtySymptoms(false);
  }, [selectedDate, pmosEntryFor, pmosLoading]);

  const markDailyChanged = (field: DailyField) => {
    setChangedFields((prev) => (prev.includes(field) ? prev : [...prev, field]));
    setDirtyDaily(true);
    setSaved(false);
  };

  // Unified save (for selectedDate)
  const flushSave = useCallback(async (opts?: { includeBody?: boolean; targetDate?: string }) => {
    if (savingRef.current) return;
    const targetDate = opts?.targetDate ?? selectedDate;
    const needDaily = dirtyDaily;
    const needSymptoms = dirtySymptoms;
    const needBody = opts?.includeBody ?? false;
    if (!needDaily && !needSymptoms && !needBody) return;

    savingRef.current = true;
    setSaving(true);
    setSaveError(false);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) {
        setSaveError(true);
        return;
      }

      if (needDaily) {
        await saveDailyLogOffline(
          {
            userId: user.id,
            date: targetDate,
            mood: selectedMood,
            energyLevel: recordedEnergy ? energyLevel : null,
            sleepHours: recordedSleep ? sleepHours : null,
            sleepQuality,
            stress,
            symptoms: activeSymptoms,
            notes: dailyNotes,
          },
          changedFields,
        );
        setDirtyDaily(false);
        setChangedFields([]);
        setPendingSync(true);
        if (navigator.onLine) void syncDailyLogQueue();
      }

      if (needSymptoms) {
        // Skin areas and notes are edited in Skin care; omitting them keeps the saved ones.
        const ok = await savePmosForDate(targetDate, symptomScores);
        if (!ok) setSaveError(true);
        else setDirtySymptoms(false);
      }

      if (needBody && bodyPanelRef.current) {
        const ok = await bodyPanelRef.current.saveIfDirty();
        if (!ok) setSaveError(true);
      }

      setSaved(true);
      window.dispatchEvent(new Event(TODAY_CHANGED_EVENT));
      void refreshWeekIndicators();
    } catch (err) {
      setSaveError(true);
      console.error('Error saving daily log:', err);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [
    activeSymptoms,
    changedFields,
    dailyNotes,
    dirtyDaily,
    dirtySymptoms,
    energyLevel,
    recordedEnergy,
    recordedSleep,
    refreshWeekIndicators,
    savePmosForDate,
    selectedDate,
    selectedMood,
    sleepHours,
    sleepQuality,
    stress,
    symptomScores,
  ]);

  // Gentle auto-save debounce so changes persist offline without losing edits
  useEffect(() => {
    if (!dirtyDaily && !dirtySymptoms) return;
    const timer = window.setTimeout(() => {
      void flushSave({ includeBody: false });
    }, 750);
    return () => window.clearTimeout(timer);
  }, [dirtyDaily, dirtySymptoms, flushSave]);

  const handleSelectDate = async (nextDate: string) => {
    if (nextDate === selectedDate || nextDate > todayIso) return;
    if (dirtyDaily || dirtySymptoms || bodyDirty) {
      await flushSave({ includeBody: true, targetDate: selectedDate });
    }
    setSelectedDate(nextDate);
  };

  // Cycle subtitle for selectedDate
  const diffFromToday = Math.round(
    (parseLocalDate(todayIso).getTime() - parseLocalDate(selectedDate).getTime()) / 86_400_000,
  );
  const selectedCycleDay = cycleInfo ? cycleInfo.cycleDay - diffFromToday : null;
  const subtitle = (() => {
    if (cycleLoading) return es ? 'Cargando…' : 'Loading…';
    if (cycleInfo && !cycleInfo.paused && selectedCycleDay != null && selectedCycleDay >= 1) {
      const phaseKey = cycleInfo.phase ?? 'Follicular';
      const phaseWord = PHASE_LABEL[lang][phaseKey] ?? phaseKey.toLowerCase();
      const confWord = cycleInfo.confidence ? CONFIDENCE_LABEL[lang][cycleInfo.confidence] : null;
      return es
        ? `Día ${selectedCycleDay} del ciclo · fase posible: ${phaseWord}${confWord ? `, confianza ${confWord}` : ''}`
        : `Cycle day ${selectedCycleDay} · possible phase: ${phaseWord}${confWord ? `, ${confWord} confidence` : ''}`;
    }
    return new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(
      parseLocalDate(selectedDate),
    );
  })();

  // Logged dates set for week strip underline
  const pmosLoggedDates = useMemo(() => {
    const s = new Set<string>();
    for (const e of pmosEntries) {
      const hasScores = Object.keys(scoresFromEntry(e)).length > 0;
      if (hasScores || (e.skin_areas && e.skin_areas.length > 0) || (e.skin_notes && e.skin_notes.trim())) {
        s.add(e.date);
      }
    }
    return s;
  }, [pmosEntries]);

  // Summary metrics (6 categories)
  const ratedSymptomsCount = Object.values(symptomScores).filter((v) => v != null && v > 0).length;
  const medDoses = useMemo(() => dosesOn(medications, selectedDate), [medications, selectedDate]);
  const medTakenCount = medDoses.filter((d) => isTaken(d.med.id, d.time, selectedDate)).length;

  const hasMood = selectedMood != null;
  const hasEnergy = recordedEnergy;
  const hasSleep = recordedSleep || sleepQuality != null;
  const hasStress = stress != null;
  const hasSymptoms = ratedSymptomsCount > 0;
  const hasMeds = medDoses.length > 0 && medTakenCount > 0;

  const loggedCategories = [hasMood, hasEnergy, hasSleep, hasStress, hasSymptoms, hasMeds].filter(Boolean).length;
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (loggedCategories / 6) * ringCircumference;

  const sleepDisplay = (() => {
    if (!hasSleep) return es ? 'Sin registrar' : 'Not recorded';
    const hrs = `${es ? String(sleepHours).replace('.', ',') : sleepHours} h`;
    const qual = sleepQuality ? SLEEP_QUALITY_LABELS[lang][sleepQuality] : null;
    if (recordedSleep && qual) return `${hrs} · ${qual}`;
    if (recordedSleep) return hrs;
    return qual ?? (es ? 'Sin registrar' : 'Not recorded');
  })();

  const syncStatus = (() => {
    if (saving) return { icon: 'sync', text: es ? 'Guardando…' : 'Saving…' };
    if (saveError) return { icon: 'warning', text: es ? 'Error al guardar' : 'Could not save' };
    if (dirtyDaily || dirtySymptoms || bodyDirty) return { icon: 'sync', text: es ? 'Cambios sin guardar' : 'Unsaved changes' };
    if (pendingSync) return { icon: 'wifi_off', text: es ? 'Guardado sin conexión' : 'Saved offline' };
    if (saved) return { icon: 'cloud_done', text: es ? 'Guardado y sincronizado' : 'Saved and synced' };
    return { icon: 'cloud_done', text: es ? 'Listo para registrar' : 'Ready to log' };
  })();

  // Lowest stock alert for medication footer
  const stockTip = useMemo(() => {
    let best: { name: string; days: number; alertDays: number } | null = null;
    for (const m of medications) {
      if (m.stock == null) continue;
      const takenForMed = medDoses.filter((d) => d.med.id === m.id && isTaken(m.id, d.time, selectedDate)).length;
      const days = daysOfStockLeft(m, selectedDate, takenForMed);
      if (days == null) continue;
      if (!best || days < best.days) {
        best = { name: m.name, days, alertDays: m.refill_alert_days ?? 7 };
      }
    }
    if (!best || best.days > 30) return null;
    return es
      ? `Quedan ${best.days} ${best.days === 1 ? 'día' : 'días'} de ${best.name.toLowerCase()}. Te avisamos a los ${best.alertDays}.`
      : `${best.days} ${best.days === 1 ? 'day' : 'days'} of ${best.name.toLowerCase()} left. We alert you at ${best.alertDays}.`;
  }, [es, isTaken, medDoses, medications, selectedDate]);

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const summaryRows: {
    id: string;
    icon: string;
    label: string;
    value: string;
    active: boolean;
    highlightIcon?: boolean;
    targetId: string;
  }[] = [
    {
      id: 'mood',
      icon: 'sentiment_satisfied',
      label: es ? 'Ánimo' : 'Mood',
      value: hasMood ? MOOD_LABELS[lang][selectedMood] : (es ? 'Sin registrar' : 'Not recorded'),
      active: hasMood,
      targetId: 'log-card-feeling',
    },
    {
      id: 'energy',
      icon: 'bolt',
      label: es ? 'Energía' : 'Energy',
      value: hasEnergy ? `${Math.max(1, Math.min(5, Math.ceil(energyLevel / 2)))}/5` : (es ? 'Sin registrar' : 'Not recorded'),
      active: hasEnergy,
      targetId: 'log-card-feeling',
    },
    {
      id: 'sleep',
      icon: 'bedtime',
      label: es ? 'Sueño' : 'Sleep',
      value: sleepDisplay,
      active: hasSleep,
      targetId: 'log-card-feeling',
    },
    {
      id: 'stress',
      icon: 'psychology',
      label: es ? 'Estrés' : 'Stress',
      value: hasStress ? STRESS_LABELS[lang][stress] : (es ? 'Sin registrar' : 'Not recorded'),
      active: hasStress,
      targetId: 'log-card-feeling',
    },
    {
      id: 'symptoms',
      icon: 'healing',
      label: es ? 'Síntomas' : 'Symptoms',
      value: hasSymptoms
        ? (es ? `${ratedSymptomsCount} registrados` : `${ratedSymptomsCount} logged`)
        : (es ? 'Sin registrar' : 'Not recorded'),
      active: hasSymptoms,
      highlightIcon: hasSymptoms,
      targetId: 'log-card-symptoms',
    },
    {
      id: 'meds',
      icon: 'medication',
      label: es ? 'Medicación' : 'Medication',
      value: medDoses.length > 0
        ? (es ? `${medTakenCount} de ${medDoses.length}` : `${medTakenCount} of ${medDoses.length}`)
        : (es ? 'Sin programar' : 'None scheduled'),
      active: medDoses.length > 0,
      highlightIcon: hasMeds,
      targetId: 'log-card-meds',
    },
  ];

  const handleSaveMedication = async (input: Parameters<typeof saveMedication>[0]) => {
    if (input.reminders) await requestMedicationNotifications();
    await saveMedication(input);
    setAddingMed(false);
  };

  return (
    <div className="flex-1 overflow-y-auto h-full scrollbar-hide">
      <div className="max-w-page mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col gap-6 pb-28 md:pb-14">
        {/* Page Header + Week Strip */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <h1 className="text-2xl sm:text-[32px] font-semibold text-foreground tracking-[-0.025em] leading-tight">
              {es ? 'Registro diario' : 'Daily log'}
            </h1>
            <p className="text-sm text-text-tertiary first-letter:uppercase">{subtitle}</p>
          </div>

          <div className="bg-card border border-border rounded-full p-1.5 self-start md:self-auto max-w-full overflow-x-auto scrollbar-hide">
            <div className="grid grid-cols-7 gap-0.5" role="group" aria-label={es ? 'Días de la semana' : 'Days of the week'}>
              {week.map((iso) => {
                const d = parseLocalDate(iso);
                const isSelected = iso === selectedDate;
                const isFuture = iso > todayIso;
                const hasData =
                  weekLoggedDates.has(iso) ||
                  pmosLoggedDates.has(iso) ||
                  signedBodyDates.has(iso) ||
                  (iso === selectedDate && (hasMood || hasEnergy || hasSleep || hasStress || hasSymptoms));
                const wd = weekdayFmt.format(d).replace('.', '').slice(0, 3).toLowerCase();
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isFuture}
                    aria-pressed={isSelected}
                    aria-label={new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(d)}
                    onClick={() => void handleSelectDate(iso)}
                    className={`min-w-[46px] sm:min-w-[52px] min-h-[56px] px-2.5 py-1.5 rounded-[18px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-foreground text-background'
                        : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    <span className={`text-xs leading-none ${isSelected ? 'text-background/75' : 'text-text-tertiary'}`}>
                      {wd}
                    </span>
                    <span className="text-sm font-semibold tabular-nums leading-tight">{d.getDate()}</span>
                    <span
                      className={`h-[3px] w-4 rounded-full mt-0.5 ${
                        hasData
                          ? 'bg-rosa'
                          : isSelected
                            ? 'bg-background/30'
                            : 'bg-transparent'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </header>

        {/* Main 2-column Bento Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (Main Cards) */}
          <div className="lg:col-span-8 flex flex-col gap-6 min-w-0">
            {/* Card 1: ¿Cómo te sientes hoy? */}
            <div id="log-card-feeling" className="bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-6">
              <MoodSelector
                lang={lang}
                selectedMood={selectedMood}
                onMoodSelect={(m) => {
                  setSelectedMood(m);
                  markDailyChanged('mood');
                }}
              />
              <VitalsInputs
                lang={lang}
                energyLevel={energyLevel}
                energyRecorded={recordedEnergy}
                onEnergyLevelChange={(v) => {
                  if (v == null) {
                    setEnergyLevel(5);
                    setRecordedEnergy(false);
                  } else {
                    setEnergyLevel(v);
                    setRecordedEnergy(true);
                  }
                  markDailyChanged('energyLevel');
                }}
                sleepHours={sleepHours}
                sleepRecorded={recordedSleep}
                onSleepHoursChange={(v) => {
                  setSleepHours(v);
                  setRecordedSleep(true);
                  markDailyChanged('sleepHours');
                }}
                sleepQuality={sleepQuality}
                onSleepQualityChange={(q) => {
                  setSleepQuality(q);
                  markDailyChanged('sleepQuality');
                }}
                stress={stress}
                onStressChange={(s) => {
                  setStress(s);
                  markDailyChanged('stress');
                }}
              />
            </div>

            {/* Card 2: Síntomas */}
            <div id="log-card-symptoms" className="bg-card border border-border rounded-[28px] p-5 sm:p-6">
              <SymptomGrid
                lang={lang}
                scores={symptomScores}
                configured={configuredSymptoms}
                onConfiguredChange={setConfiguredSymptoms}
                onScoreChange={(key: SymptomKey, next: Severity | null) => {
                  setSymptomScores((prev) => {
                    const updated = { ...prev };
                    if (next == null) delete updated[key];
                    else updated[key] = next;
                    return updated;
                  });
                  setDirtySymptoms(true);
                  setSaved(false);
                }}
              />
            </div>

            {/* Card 3: Cuerpo y fertilidad */}
            <div id="log-card-body" className="bg-card border border-border rounded-[28px] p-5 sm:p-6">
              <AccountScope>
                {(userId) => (
                  <BodySignsPanel
                    panelRef={bodyPanelRef}
                    userId={userId}
                    lang={lang}
                    hormonal={hormonal}
                    selectedDate={selectedDate}
                    cycleStart={
                      cycleInfo && !cycleLoading
                        ? toISODate(addDays(new Date(), -(cycleInfo.cycleDay - 1)))
                        : null
                    }
                    onSignedDatesChange={setSignedBodyDates}
                    onDirtyChange={setBodyDirty}
                  />
                )}
              </AccountScope>
            </div>

            {/* Save: daily fields and symptoms autosave; body signs save here or on date change. */}
            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void flushSave({ includeBody: true })}
                className="min-h-11 px-6 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {saving ? 'sync' : 'save'}
                </span>
                {saving ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar' : 'Save')}
              </button>
            </div>
          </div>

          {/* Right Column (Sticky Summary + Today's Medication) */}
          <aside className="lg:col-span-4 flex flex-col gap-6 lg:sticky lg:top-6 min-w-0">
            {/* Card 1: Tu registro de hoy */}
            <section className="bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-5" aria-labelledby="log-summary-title">
              <div className="flex items-center gap-3.5">
                <div className="relative size-14 shrink-0 flex items-center justify-center">
                  <svg className="size-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                    <circle
                      cx="28"
                      cy="28"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--rosa)"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-[stroke-dashoffset] duration-300"
                    />
                  </svg>
                  <span className="absolute text-sm font-semibold text-foreground tabular-nums">
                    {loggedCategories}/6
                  </span>
                </div>

                <div className="min-w-0">
                  <h2 id="log-summary-title" className="text-base font-semibold text-foreground leading-snug">
                    {selectedDate === todayIso
                      ? (es ? 'Tu registro de hoy' : 'Today’s check-in')
                      : (es ? 'Tu registro del día' : 'Day’s check-in')}
                  </h2>
                  <p className="flex items-center gap-1.5 text-xs text-text-tertiary mt-0.5" role="status">
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{syncStatus.icon}</span>
                    <span>{syncStatus.text}</span>
                    {pendingSync && (
                      <button
                        type="button"
                        onClick={() => void syncDailyLogQueue()}
                        className="ml-1 underline text-vino font-medium cursor-pointer"
                      >
                        {es ? 'Reintentar' : 'Retry'}
                      </button>
                    )}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-border">
                {summaryRows.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => scrollTo(row.targetId)}
                    className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[18px] shrink-0 ${
                          row.highlightIcon ? 'text-rosa' : 'text-text-tertiary'
                        }`}
                        aria-hidden="true"
                      >
                        {row.icon}
                      </span>
                      <span className="text-sm text-muted-foreground truncate">{row.label}</span>
                    </span>
                    <span
                      className={`text-sm tabular-nums shrink-0 ${
                        row.active ? 'font-semibold text-foreground' : 'text-text-tertiary'
                      }`}
                    >
                      {row.value}
                    </span>
                  </button>
                ))}
              </div>

              <p className="text-xs leading-relaxed text-text-tertiary">
                {es
                  ? 'Se guarda solo, también sin conexión. Lo que no registres queda "sin registrar", no como ausente.'
                  : 'Saves automatically, even offline. Anything you leave out stays "not recorded", not absent.'}
              </p>
            </section>

            {/* Card 2: Medicación de hoy */}
            <section id="log-card-meds" className="bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-4" aria-labelledby="log-meds-title">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 id="log-meds-title" className="text-lg font-semibold text-foreground tracking-[-0.015em] truncate">
                    {selectedDate === todayIso
                      ? (es ? 'Medicación de hoy' : 'Today’s medication')
                      : (es ? 'Medicación del día' : 'Day’s medication')}
                  </h2>
                  <InfoTooltip label={es ? 'Información sobre medicación' : 'About medication'}>
                    <p>
                      {es
                        ? 'Esto es un recordatorio, no una indicación médica. No cambies la dosis ni el horario sin hablar con tu médico.'
                        : "This is a reminder, not medical advice. Don't change your dose or schedule without talking to your doctor."}
                    </p>
                  </InfoTooltip>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingMed((v) => !v)}
                  className="min-h-10 px-4 rounded-full bg-muted hover:bg-segmented text-sm font-medium text-foreground inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">{addingMed ? 'close' : 'add'}</span>
                  {addingMed ? (es ? 'Cerrar' : 'Close') : (es ? 'Añadir' : 'Add')}
                </button>
              </div>

              {doseError && (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {es ? 'No se pudo guardar la toma. Inténtalo de nuevo.' : 'Could not save the dose. Please try again.'}
                </p>
              )}

              {addingMed && (
                <div className="rounded-2xl bg-muted p-3 border border-border">
                  <MedicationForm
                    lang={lang}
                    onSave={handleSaveMedication}
                    onCancel={() => setAddingMed(false)}
                  />
                </div>
              )}

              {medsLoading ? (
                <p className="text-sm text-text-tertiary">{es ? 'Cargando…' : 'Loading…'}</p>
              ) : medDoses.length === 0 ? (
                <div className="rounded-2xl bg-muted px-4 py-4 text-sm text-muted-foreground flex flex-col gap-1">
                  <p>{es ? 'No tienes tomas programadas para este día.' : 'No doses scheduled for this day.'}</p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2.5">
                  {medDoses.map(({ med, time }) => {
                    const taken = isTaken(med.id, time, selectedDate);
                    const instruction = instructionLabel(med.time_instructions?.[time], lang);
                    const detail = [med.dose, instruction].filter(Boolean).join(' · ');
                    return (
                      <li
                        key={`${med.id}-${time}`}
                        className={`rounded-full px-4 py-3 flex items-center gap-3.5 transition-colors ${
                          taken ? 'bg-verde-soft' : 'bg-muted'
                        }`}
                      >
                        <span className="text-sm font-medium tabular-nums text-muted-foreground w-11 shrink-0 pl-0.5">
                          {time}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-foreground leading-snug truncate">{med.name}</p>
                          {detail && <p className="text-xs text-muted-foreground truncate">{detail}</p>}
                        </div>
                        <button
                          type="button"
                          disabled={savingDose}
                          aria-pressed={taken}
                          aria-label={`${taken ? (es ? 'Desmarcar' : 'Unmark') : (es ? 'Marcar' : 'Mark')} ${med.name} ${time}`}
                          onClick={async () => {
                            setSavingDose(true);
                            setDoseError(false);
                            try {
                              await setTaken(med.id, time, !taken, selectedDate);
                            } catch {
                              setDoseError(true);
                            } finally {
                              setSavingDose(false);
                            }
                          }}
                          className="size-10 -mr-1.5 shrink-0 flex items-center justify-center rounded-full cursor-pointer disabled:opacity-50"
                        >
                          <span
                            className={`size-7 rounded-full flex items-center justify-center transition-colors border-[1.75px] ${
                              taken
                                ? 'border-verde-ink text-verde-ink bg-transparent'
                                : 'border-foreground bg-transparent hover:border-primary'
                            }`}
                          >
                            {taken && (
                              <span className="material-symbols-outlined text-[16px] font-bold" aria-hidden="true">check</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {stockTip && <p className="text-xs text-text-tertiary">{stockTip}</p>}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default DailyLog;
