'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { liveQuery } from 'dexie';
import { Mood } from '@/types';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import { MoodSelector, MOOD_LABELS } from './components/MoodSelector';
import { EnergyPicker, SleepDial, StressPicker, SLEEP_QUALITY_LABELS, STRESS_LABELS, type SleepQuality } from './components/VitalsInputs';
import { WeekRings } from './components/WeekRings';
import { SummaryRing, type SummaryItem } from './components/SummaryRing';
import { DoseCapsules } from './components/DoseCapsules';
import { LogGlucoseCard } from './components/LogGlucoseCard';
import { cardTitle, Choice, focusRing, onSolid } from './components/logVisuals';
import { SymptomGrid } from './components/SymptomGrid';
import BodySignsPanel, { type BodySignsHandle } from './components/BodySignsPanel';
import { PainReliefLoggerCard } from './PainReliefCard';
import { supabase } from '@/lib/supabase';
import { useCycleInfo, computeCycleInfo } from '@/hooks/useCycleInfo';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { usePregnancies } from '@/hooks/usePregnancies';
import { useMedications, localDateString } from '@/hooks/useMedications';
import { saveDailyLogOffline, getLocalDailyLog } from '@/lib/offlineHelpers';
import { syncDailyLogQueue } from '@/hooks/useOfflineSync';
import { useLanguage } from '@/i18n/LanguageContext';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useConfiguredSymptoms, useSymptomDetails, useSymptomFocus } from '@/features/health/pmos/useConfiguredSymptoms';
import {
  getPreviousDayActiveSymptoms,
  resolveSeverityFromStatus,
  type PreviousDaySymptom,
  type SymptomChangeStatus,
} from '@/lib/pmos/symptomTracking';
import { AccountScope } from '@/components/AccountScope';
import {
  getLoggingMode,
  hasFocusArea,
  usesHormonalContraception,
  type LoggingMode,
} from '@/features/setup/onboarding';
import { useOnboardingAnswers, usePmosToolsVisible } from '@/hooks/useOnboardingAnswers';
import { useAppStore } from '@/stores/appStore';
import { persistOnboardingAnswers } from '@/stores/profileStore';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { mergeDailyCategories, energyBolts, type DailyCategory } from '@/lib/cycle/dailyLogView';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { linkBtn, softBtn } from '@/components/ui/classes';
import { db } from '@/lib/offlineDb';
import {
  scoresFromEntry,
  type Severity,
  type SymptomKey,
  type SymptomScores,
} from '@/lib/pmos/symptomCatalog';
import { daysOfStockLeft, dosesOn } from '@/lib/medications/schedule';
import MedicationForm from '@/features/medications/components/MedicationForm';
import SideEffectsLog from '@/features/medications/components/SideEffectsLog';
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

type DailyField = 'mood' | 'energyLevel' | 'sleepHours' | 'sleepQuality' | 'stress' | 'notes';
type CardSaveStatus = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

function SaveStatusPill({ status, es, withRole = true }: { status: CardSaveStatus; es: boolean; withRole?: boolean }) {
  if (status === 'idle') return null;
  const label =
    status === 'error'
      ? (es ? 'Error al guardar' : 'Could not save')
      : status === 'offline'
        ? (es ? 'Guardado sin conexión' : 'Saved offline')
        : status === 'saved'
          ? (es ? 'Guardado' : 'Saved')
          : (es ? 'Guardando…' : 'Saving…');
  const tone =
    status === 'error'
      ? 'bg-destructive/10 text-destructive'
      : status === 'offline'
        ? 'bg-durazno-soft text-durazno-ink'
        : status === 'saved'
          ? 'bg-verde-soft text-verde-ink'
          : 'bg-muted text-text-tertiary';
  const icon =
    status === 'error'
      ? 'warning'
      : status === 'offline'
        ? 'wifi_off'
        : status === 'saved'
          ? 'check_circle'
          : 'sync';
  return (
    <span
      role={withRole ? (status === 'error' ? 'alert' : 'status') : undefined}
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium shrink-0 ${tone}`}
    >
      <Icon name={icon} size={14} />
      <span>{label}</span>
    </span>
  );
}

/** Opens a card that the essential view keeps closed. */
const OpenerButton: React.FC<{ id: string; icon: string; tone: string; title: string; note: string; onClick: () => void }> = ({ id, icon, tone, title, note, onClick }) => (
  <button id={id} type="button" onClick={onClick}
    className={`flex min-h-[72px] w-full cursor-pointer items-center gap-3.5 rounded-card bg-card py-3 pl-3.5 pr-5 text-left transition-colors hover:bg-segmented ${focusRing}`}>
    <span className={`grid size-11 shrink-0 place-items-center rounded-full ${tone} ${onSolid}`}><Icon name={icon} size={22} /></span>
    <span className="min-w-0 flex-1 font-semibold leading-tight text-foreground">
      {title}
      <small className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{note}</small>
    </span>
    <Icon name="add" size={20} className="text-muted-foreground" />
  </button>
);

const DailyLog: React.FC = () => {
  const recordsRevision = useRecordsRevision();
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
  const [importedSleep, setImportedSleep] = useState<number | null>(null);
  const [sleepQuality, setSleepQuality] = useState<SleepQuality | null>(null);
  const [stress, setStress] = useState<number | null>(null);
  const [activeSymptoms, setActiveSymptoms] = useState<string[]>([]);
  const [dailyNotes, setDailyNotes] = useState<string | null>(null);
  const [changedFields, setChangedFields] = useState<DailyField[]>([]);
  const [dirtyDaily, setDirtyDaily] = useState(false);
  const dailyDraft = useRef(false);
  dailyDraft.current = dirtyDaily;

  const [configuredSymptoms, setConfiguredSymptoms] = useConfiguredSymptoms();
  const [symptomFocus, setSymptomFocus] = useSymptomFocus();
  const { detailsFor: symptomDetailsFor, updateDetail: updateSymptomDetail } = useSymptomDetails();
  const {
    entries: pmosEntries,
    entryFor: pmosEntryFor,
    saveForDate: savePmosForDate,
    loading: pmosLoading,
  } = usePMOSSymptoms();
  const [symptomScores, setSymptomScores] = useState<SymptomScores>({});
  const [dirtySymptoms, setDirtySymptoms] = useState(false);
  const symptomDraft = useRef(false);
  symptomDraft.current = dirtySymptoms;

  const [bodyDirty, setBodyDirty] = useState(false);
  const bodyDraft = useRef(false);
  bodyDraft.current = bodyDirty;
  const [signedBodyDates, setSignedBodyDates] = useState<Set<string>>(() => new Set());
  const bodyPanelRef = useRef<BodySignsHandle>(null);

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [saved, setSaved] = useState(false);
  const [pendingSync, setPendingSync] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [dailyCardStatus, setDailyCardStatus] = useState<CardSaveStatus>('idle');
  const [symptomCardStatus, setSymptomCardStatus] = useState<CardSaveStatus>('idle');

  const [weekCategories, setWeekCategories] = useState<Map<string, Set<DailyCategory>>>(() => new Map());
  const [calendarMonth, setCalendarMonth] = useState<Date | null>(null);
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const { config, periods } = useCycleHistory();
  const { pregnancies } = usePregnancies();
  const onboarding = useOnboardingAnswers();
  const pmosTools = usePmosToolsVisible();
  const signedIn = useAppStore((s) => !!s.user);
  const [showGlucose, setShowGlucose] = useState(false);
  const hormonal = usesHormonalContraception(onboarding);
  const loggingMode = getLoggingMode(onboarding);
  const isDetailedLog = loggingMode === 'detailed';
  const [showBodyInEssential, setShowBodyInEssential] = useState(false);
  const [showSymptomsInEssential, setShowSymptomsInEssential] = useState(false);
  const setLoggingMode = (next: LoggingMode) => {
    if (next === loggingMode) return;
    void persistOnboardingAnswers({ ...onboarding, loggingMode: next });
  };

  const {
    medications,
    loading: medsLoading,
    isTaken,
    setTaken,
    saveMedication,
  } = useMedications();
  const [addingMed, setAddingMed] = useState(false);
  const [showMedicationChanges, setShowMedicationChanges] = useState(false);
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
    if (tabParam === 'symptoms') setShowSymptomsInEssential(true);
    if (tabParam === 'body') setShowBodyInEssential(true);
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

  // Load daily_logs presence for the visible week (and month when open) so logged-day indicators match reality
  const refreshWeekIndicators = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return;
    const monthStart = calendarMonth && toISODate(calendarMonth);
    const monthEnd = calendarMonth && toISODate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0));
    const from = monthStart && monthStart < week[0] ? monthStart : week[0];
    const to = monthEnd && monthEnd > week[6] ? monthEnd : week[6];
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
    setWeekCategories(mergeDailyCategories([
      ...(remoteRows ?? []).map((r) => ({
        date: String(r.date).slice(0, 10),
        values: { mood: r.mood, energy: r.energy_level, sleepHours: r.sleep_hours, sleepQuality: r.sleep_quality, stress: r.stress, symptoms: r.symptoms, notes: r.notes },
      })),
      ...localRows.map((r) => ({
        date: r.date,
        values: { mood: r.mood, energy: r.energyLevel, sleepHours: r.sleepHours, sleepQuality: r.sleepQuality, stress: r.stress, symptoms: r.symptoms, notes: r.notes },
      })),
    ]));
  }, [calendarMonth, week]);

  useEffect(() => {
    void refreshWeekIndicators();
  }, [refreshWeekIndicators, recordsRevision]);

  // Load daily_logs for selectedDate
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;

    async function loadDay() {
      if (!dailyDraft.current) setSaveError(false);

      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user || !active) return;

      const subscription = liveQuery(() => getLocalDailyLog(user.id, selectedDate)).subscribe({
        next: (row) => {
          const pending = Boolean(row && (!row.synced || row.dirtyFields?.length));
          setPendingSync(pending);
          if (!pending) {
            setDailyCardStatus((prev) => (prev === 'offline' ? 'saved' : prev));
          }
        },
        error: () => setSaveError(true),
      });
      unsubscribe = () => subscription.unsubscribe();

      const { data, manualData } = await readDailyLogs(user.id, selectedDate, selectedDate);
      if (!active || dailyDraft.current || savingRef.current) return;
      const row = manualData[0];
      setSelectedMood((row?.mood as Mood) ?? null);
      setEnergyLevel(row?.energy_level ?? 5);
      setRecordedEnergy(row?.energy_level != null);
      setSleepHours(row?.sleep_hours ?? data[0]?.sleep_hours ?? 7.5);
      setRecordedSleep(row?.sleep_hours != null);
      setImportedSleep(row?.sleep_hours == null ? data[0]?.sleep_hours ?? null : null);
      setSleepQuality((row?.sleep_quality as SleepQuality) ?? null);
      setStress(row?.stress ?? null);
      setActiveSymptoms(row?.symptoms ?? []);
      setDailyNotes(row?.notes ?? null);
      setSaved(!!row);
    }

    void loadDay().catch(() => {
      if (active) setSaveError(true);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [selectedDate, recordsRevision]);

  // Load PMOS symptoms & skin for selectedDate
  useEffect(() => {
    if (pmosLoading || symptomDraft.current || savingRef.current) return;
    const entry = pmosEntryFor(selectedDate);
    setSymptomScores(scoresFromEntry(entry ?? {}));
    setDirtySymptoms(false);
  }, [selectedDate, pmosEntryFor, pmosLoading]);

  const markDailyChanged = (field: DailyField) => {
    setChangedFields((prev) => (prev.includes(field) ? prev : [...prev, field]));
    setDirtyDaily(true);
    setSaved(false);
    setDailyCardStatus('saving');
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
        if (navigator.onLine) await syncDailyLogQueue();
        const savedDaily = await getLocalDailyLog(user.id, targetDate);
        const dailySynced = savedDaily ? (savedDaily.synced && !savedDaily.dirtyFields?.length) : navigator.onLine;
        setPendingSync(!dailySynced);
        setDailyCardStatus(dailySynced ? 'saved' : 'offline');
      }

      if (needSymptoms) {
        // Skin areas and notes are edited in Skin care; omitting them keeps the saved ones.
        const ok = await savePmosForDate(targetDate, symptomScores);
        if (!ok) {
          setSaveError(true);
          setSymptomCardStatus('error');
        } else {
          setDirtySymptoms(false);
          const savedPmos = await db.pcosEntries.where('[userId+date]').equals([user.id, targetDate]).first();
          setSymptomCardStatus(savedPmos ? (savedPmos.synced ? 'saved' : 'offline') : (navigator.onLine ? 'saved' : 'offline'));
        }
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
      if (needDaily) setDailyCardStatus('error');
      if (needSymptoms) setSymptomCardStatus('error');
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

  // Warn before closing/reloading if edits have not materialized yet, and flush on hide
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dailyDraft.current || symptomDraft.current || bodyDraft.current || savingRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    const flushNow = () => {
      if ((dailyDraft.current || symptomDraft.current || bodyDraft.current) && !savingRef.current) {
        void flushSave({ includeBody: true });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [flushSave]);

  const handleSelectDate = async (nextDate: string) => {
    if (nextDate === selectedDate || nextDate > todayIso) return;
    if (dirtyDaily || dirtySymptoms || bodyDirty) {
      await flushSave({ includeBody: true, targetDate: selectedDate });
    }
    setSelectedDate(nextDate);
    setDailyCardStatus('idle');
    setSymptomCardStatus('idle');
  };

  /** Categories logged on a day; below 1 when it only has a note or another detail. */
  const dayProgress = (iso: string) => {
    if (iso === selectedDate && loggedCategories > 0) return loggedCategories;
    const entry = pmosEntryFor(iso);
    const doses = dosesOn(medications, iso);
    const count = (weekCategories.get(iso)?.size ?? 0)
      + (entry && Object.values(scoresFromEntry(entry)).some((v) => v != null && v > 0) ? 1 : 0)
      + (signedBodyDates.has(iso) ? 1 : 0)
      + (doses.some((d) => isTaken(d.med.id, d.time, iso)) ? 1 : 0);
    return count || (weekCategories.has(iso) || pmosLoggedDates.has(iso) ? 0.5 : 0);
  };

  // Cycle subtitle for selectedDate
  const historicalPeriods = periods.filter((period) => period.start_date.slice(0, 10) <= selectedDate);
  const historicalStart = config?.last_period_start && config.last_period_start.slice(0, 10) <= selectedDate ? config.last_period_start : null;
  const selectedCycle = (historicalPeriods.length || historicalStart) && cycleInfo
    ? computeCycleInfo({ id: '', user_id: '', cycle_length: 28, workout_prefs: [], dietary_prefs: [], archetype: null, created_at: '', updated_at: '', ...config, last_period_start: historicalStart }, historicalPeriods, parseLocalDate(selectedDate), pregnancies)
    : null;
  const selectedCycleDay = selectedCycle?.cycleDay ?? null;
  const subtitle = (() => {
    if (cycleLoading) return es ? 'Cargando…' : 'Loading…';
    if (selectedCycle && !selectedCycle.paused && selectedCycleDay != null && selectedCycleDay >= 1) {
      const phaseKey = selectedCycle.phase;
      const phaseWord = PHASE_LABEL[lang][phaseKey] ?? phaseKey.toLowerCase();
      const confWord = selectedCycle.confidence ? CONFIDENCE_LABEL[lang][selectedCycle.confidence] : null;
      return es
        ? `Día ${selectedCycleDay} del ciclo. Fase posible: ${phaseWord}${confWord ? `, confianza ${confWord}` : ''}`
        : `Cycle day ${selectedCycleDay}. Possible phase: ${phaseWord}${confWord ? `, ${confWord} confidence` : ''}`;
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

  // Previous day's active symptoms for conversational follow-up
  const previousDateIso = useMemo(
    () => toISODate(addDays(parseLocalDate(selectedDate), -1)),
    [selectedDate],
  );
  const previousDaySymptoms = useMemo(
    () => getPreviousDayActiveSymptoms(pmosEntryFor(previousDateIso), lang),
    [lang, pmosEntryFor, previousDateIso],
  );
  const isMenstrualDay = !hormonal && cycleInfo?.phase === 'Menstrual';
  const hasHardDayFollowUp = previousDaySymptoms.length > 0;
  const showSymptomCard =
    isDetailedLog ||
    showSymptomsInEssential ||
    isMenstrualDay ||
    hasHardDayFollowUp ||
    Boolean(onboarding.recurrentPain) ||
    hasFocusArea(onboarding, 'symptoms') ||
    hasFocusArea(onboarding, 'pmos') ||
    Object.keys(symptomScores).length > 0;
  const showBodyCard = isDetailedLog || showBodyInEssential || bodyDirty;
  const daySymptomDetails = useMemo(
    () => symptomDetailsFor(selectedDate),
    [selectedDate, symptomDetailsFor],
  );

  // Summary metrics (6 categories)
  const ratedSymptomsCount = Object.values(symptomScores).filter((v) => v != null && v > 0).length;
  const medDoses = useMemo(() => dosesOn(medications, selectedDate), [medications, selectedDate]);
  const medTakenCount = medDoses.filter((d) => isTaken(d.med.id, d.time, selectedDate)).length;

  const hasMood = selectedMood != null;
  const hasEnergy = recordedEnergy;
  const hasSleep = recordedSleep || importedSleep != null || sleepQuality != null;
  const hasStress = stress != null;
  const hasSymptoms = ratedSymptomsCount > 0;
  const hasBody = signedBodyDates.has(selectedDate);
  const hasMeds = medDoses.length > 0 && medTakenCount > 0;
  const hasUnsaved = dirtyDaily || dirtySymptoms || bodyDirty;

  const loggedCategories = [hasMood, hasEnergy, hasSleep, hasStress, hasSymptoms, hasBody, hasMeds].filter(Boolean).length;
  const formatHours = (h: number) => `${new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(h)} h`;
  const sleepValue = recordedSleep ? formatHours(sleepHours) : importedSleep != null ? formatHours(importedSleep) : sleepQuality ? SLEEP_QUALITY_LABELS[lang][sleepQuality] : null;
  const sleepDetail = [
    sleepValue,
    !recordedSleep && importedSleep != null && (es ? 'de tu registro de salud' : 'from your health record'),
    (recordedSleep || importedSleep != null) && sleepQuality && SLEEP_QUALITY_LABELS[lang][sleepQuality],
  ].filter(Boolean).join(', ');

  const syncStatus = (() => {
    if (saving) return { icon: 'sync', text: es ? 'Guardando…' : 'Saving…' };
    if (saveError) return { icon: 'warning', text: es ? 'Error al guardar' : 'Could not save' };
    if (dirtyDaily || dirtySymptoms || bodyDirty) return { icon: 'sync', text: es ? 'Cambios sin guardar' : 'Unsaved changes' };
    if (pendingSync) return { icon: 'wifi_off', text: es ? 'Guardado en este dispositivo, pendiente de sincronizar' : 'Saved on this device, pending sync' };
    if (saved) return { icon: 'cloud_done', text: es ? 'Sincronizado' : 'Synced' };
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

  /** Goes to a card, opening it first when the essential view keeps it closed. */
  const goTo = (id: string) => {
    if (id === 'log-card-symptoms') setShowSymptomsInEssential(true);
    if (id === 'log-card-body') setShowBodyInEssential(true);
    const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior, block: 'start' }), 50);
  };

  const notLogged = es ? 'sin registrar' : 'not recorded';
  const summaryItem = (id: string, icon: string, tone: SummaryItem['tone'], label: string, value: string | null, detail: string | null, target: string): SummaryItem => ({
    id, icon, tone, label, value, description: `${label}: ${detail ?? value ?? notLogged}`, onOpen: () => goTo(target),
  });
  const summaryItems: SummaryItem[] = [
    summaryItem('mood', 'mood', 'rosa', es ? 'Ánimo' : 'Mood', selectedMood ? MOOD_LABELS[lang][selectedMood] : null, null, 'log-card-feeling'),
    summaryItem('energy', 'bolt', 'durazno', es ? 'Energía' : 'Energy', hasEnergy ? `${energyBolts(energyLevel)} ${es ? 'de' : 'of'} 5` : null, null, 'log-card-energy'),
    summaryItem('sleep', 'bedtime', 'lila', es ? 'Sueño' : 'Sleep', sleepValue, sleepDetail || null, 'log-card-sleep'),
    summaryItem('stress', 'waves', 'agua', es ? 'Estrés' : 'Stress', stress != null ? STRESS_LABELS[lang][stress] : null, null, 'log-card-stress'),
    summaryItem('symptoms', 'monitor_heart', 'durazno', es ? 'Síntomas' : 'Symptoms',
      hasSymptoms ? (es ? `${ratedSymptomsCount} ${ratedSymptomsCount === 1 ? 'anotado' : 'anotados'}` : `${ratedSymptomsCount} logged`) : null, null, 'log-card-symptoms'),
    summaryItem('body', 'water_drop', 'rosa', es ? 'Cuerpo' : 'Body', hasBody ? (es ? 'Anotado' : 'Logged') : null, null, 'log-card-body'),
    summaryItem('meds', 'medication', 'verde', es ? 'Medicación' : 'Medication', hasMeds ? `${medTakenCount} ${es ? 'de' : 'of'} ${medDoses.length}` : null,
      hasMeds ? null : medDoses.length > 0 ? `0 ${es ? 'de' : 'of'} ${medDoses.length}` : (es ? 'sin programar' : 'none scheduled'), 'log-card-meds'),
  ];

  const toggleDose = async (medicationId: string, time: string, taken: boolean) => {
    setSavingDose(true);
    setDoseError(false);
    try {
      await setTaken(medicationId, time, taken, selectedDate);
    } catch {
      setDoseError(true);
    } finally {
      setSavingDose(false);
    }
  };

  const markSymptomsChanged = () => {
    setDirtySymptoms(true);
    setSaved(false);
    setSymptomCardStatus('saving');
  };

  const handleSaveMedication = async (input: Parameters<typeof saveMedication>[0]) => {
    if (input.reminders) await requestMedicationNotifications();
    await saveMedication(input);
    setAddingMed(false);
  };

  const isToday = selectedDate === todayIso;
  const surface = 'min-w-0 scroll-mt-4 rounded-card p-5 sm:p-6';
  const retry = (onClick: () => void) => (
    <button type="button" onClick={onClick} className={`-my-3 min-h-11 cursor-pointer font-semibold text-vino underline underline-offset-4 ${focusRing}`}>{es ? 'Reintentar' : 'Retry'}</button>
  );

  return (
    <div className="h-full flex-1 overflow-y-auto scrollbar-hide">
      <div className="mx-auto flex max-w-page flex-col gap-5 px-4 py-6 pb-28 sm:px-6 sm:py-8 md:pb-14 lg:px-8">
        <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <div className="flex min-w-0 flex-col gap-3">
            <div>
              <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[34px]">{es ? 'Registro diario' : 'Daily log'}</h1>
              <p className="mt-0.5 text-sm text-muted-foreground first-letter:uppercase">{subtitle}</p>
            </div>
            <Choice label={es ? 'Nivel de detalle del registro' : 'Log detail level'} className="w-full bg-border-separator sm:w-[280px]" value={loggingMode}
              options={[{ id: 'essential', label: es ? 'Esencial' : 'Essential' }, { id: 'detailed', label: es ? 'Detallado' : 'Detailed' }]} onChange={setLoggingMode} />
          </div>
          <WeekRings lang={lang} week={week} selectedDate={selectedDate} todayIso={todayIso} progress={dayProgress}
            onSelect={(iso) => void handleSelectDate(iso)} onMonthChange={setCalendarMonth} />
        </header>

        {!isDetailedLog && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 rounded-3xl bg-card px-4 py-1.5 text-sm text-muted-foreground">
            <p className="py-1.5">
              {isMenstrualDay
                ? (es ? 'Durante tu regla priorizamos sangrado y dolor.' : 'During your period we prioritize bleeding and pain.')
                : hasHardDayFollowUp
                  ? (es ? 'El día anterior registraste molestias: cuéntanos si mejoraron.' : 'You logged symptoms the day before: tell us if they improved.')
                  : medDoses.length > 0
                    ? (es ? 'Tienes tomas activas: puedes marcar tomas y efectos secundarios.' : 'You have scheduled doses: log doses and side effects.')
                    : (es ? 'Vista rápida: solo lo esencial. Puedes terminar en cualquier paso.' : 'Quick view: essentials only. You can finish at any step.')}
            </p>
            {(isMenstrualDay || hasHardDayFollowUp || medDoses.length > 0) && (
              <button type="button" onClick={() => setLoggingMode('detailed')} className={linkBtn}>{es ? 'Abrir formulario completo' : 'Open full form'}</button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:gap-4">
          <section id="log-card-feeling" aria-labelledby="log-mood-title" className={`${surface} bg-rosa-soft lg:col-span-12 xl:col-span-8`}>
            <MoodSelector lang={lang} isToday={isToday} selectedMood={selectedMood} statusSlot={<SaveStatusPill status={dailyCardStatus} es={es} />}
              onMoodSelect={(m) => {
                setSelectedMood(m);
                markDailyChanged('mood');
              }} />
          </section>

          <section aria-labelledby="log-summary-title" className={`${surface} bg-card lg:col-span-12 xl:col-span-4 xl:row-span-2`}>
            <SummaryRing lang={lang} items={summaryItems}
              title={isToday ? (es ? 'Tu registro de hoy' : 'Today’s check-in') : (es ? 'Tu registro del día' : 'Day’s check-in')}
              status={
                <p role={saveError ? 'alert' : 'status'} className={`flex flex-wrap items-center gap-x-1.5 text-[13px] font-medium ${saveError ? 'text-destructive' : 'text-inherit'}`}>
                  <Icon name={syncStatus.icon} size={16} />
                  <span>{syncStatus.text}</span>
                  {saveError ? retry(() => void flushSave({ includeBody: true })) : pendingSync && retry(() => void syncDailyLogQueue())}
                </p>
              }
              note={es
                ? 'Se guarda solo, también sin conexión. Lo que dejes vacío queda «sin registrar», no como ausente.'
                : 'Saves automatically, even offline. Anything you leave out stays “not recorded”, not absent.'} />
          </section>

          <section id="log-card-energy" aria-labelledby="log-energy-title" className={`${surface} bg-durazno-soft lg:col-span-12 xl:col-span-8`}>
            <EnergyPicker lang={lang} level={energyLevel} recorded={recordedEnergy}
              onChange={(v) => {
                setEnergyLevel(v ?? 5);
                setRecordedEnergy(v != null);
                markDailyChanged('energyLevel');
              }} />
          </section>

          <section id="log-card-sleep" aria-labelledby="log-sleep-title" className={`${surface} bg-[#6B4C99] dark:bg-lila-soft lg:col-span-6 lg:row-span-2 xl:col-span-5`}>
            <SleepDial lang={lang} hours={sleepHours} recorded={recordedSleep} imported={importedSleep != null}
              onHoursChange={(v) => {
                setSleepHours(v ?? importedSleep ?? 7.5);
                setRecordedSleep(v != null);
                markDailyChanged('sleepHours');
              }}
              quality={sleepQuality}
              onQualityChange={(q) => {
                setSleepQuality(q);
                markDailyChanged('sleepQuality');
              }} />
          </section>

          <section id="log-card-stress" aria-labelledby="log-stress-title" className={`${surface} bg-agua-soft lg:col-span-6 xl:col-span-7`}>
            <StressPicker lang={lang} stress={stress}
              onChange={(v) => {
                setStress(v);
                markDailyChanged('stress');
              }} />
          </section>

          <section className={`${surface} flex flex-col gap-2 bg-durazno-soft lg:col-span-6 xl:col-span-7`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className={`${cardTitle}`}><label htmlFor="log-daily-notes">{es ? 'Nota del día' : 'Daily note'}</label></h2>
              <SaveStatusPill status={dailyCardStatus} es={es} withRole={false} />
            </div>
            <textarea id="log-daily-notes" value={dailyNotes ?? ''}
              onChange={(e) => {
                setDailyNotes(e.target.value || null);
                markDailyChanged('notes');
              }}
              placeholder={es ? 'Contexto o preguntas para tu próxima consulta' : 'Context or questions for your next appointment'}
              className={`min-h-[128px] w-full flex-1 resize-none rounded border-0 bg-transparent bg-[repeating-linear-gradient(transparent_0_31px,color-mix(in_srgb,var(--durazno)_32%,transparent)_31px_32px)] bg-local p-0 text-[17px] leading-8 text-foreground placeholder:text-muted-foreground ${focusRing}`} />
          </section>

          {showSymptomCard && (
            <div id="log-card-symptoms" className={`${surface} bg-card lg:col-span-12`}>
              <SymptomGrid
                lang={lang}
                scores={symptomScores}
                configured={configuredSymptoms}
                onConfiguredChange={setConfiguredSymptoms}
                focus={symptomFocus}
                onFocusChange={setSymptomFocus}
                todayIso={todayIso}
                details={daySymptomDetails}
                onDetailChange={(key, patch) => updateSymptomDetail(selectedDate, key, patch)}
                previousDaySymptoms={previousDaySymptoms}
                onFollowUpStatus={(item: PreviousDaySymptom, status: SymptomChangeStatus) => {
                  const nextScore = resolveSeverityFromStatus(item.previousSeverity, status);
                  setSymptomScores((prev) => ({ ...prev, [item.key]: nextScore }));
                  updateSymptomDetail(selectedDate, item.key, {
                    status,
                    interference: status === 'resolved' ? undefined : daySymptomDetails[item.key]?.interference,
                  });
                  markSymptomsChanged();
                }}
                statusSlot={<SaveStatusPill status={symptomCardStatus} es={es} />}
                onScoreChange={(key: SymptomKey, next: Severity | null) => {
                  setSymptomScores((prev) => {
                    const updated = { ...prev };
                    if (next == null) delete updated[key];
                    else updated[key] = next;
                    return updated;
                  });
                  if (next == null) {
                    updateSymptomDetail(selectedDate, key, null);
                  } else if (next === 0) {
                    updateSymptomDetail(selectedDate, key, {
                      interference: undefined,
                      status: daySymptomDetails[key]?.status === 'resolved' ? 'resolved' : undefined,
                    });
                  } else if (daySymptomDetails[key]?.status === 'resolved') {
                    updateSymptomDetail(selectedDate, key, { status: undefined });
                  }
                  markSymptomsChanged();
                }}
              />
            </div>
          )}

          <section id="log-card-meds" aria-labelledby="log-meds-title" className={`${surface} flex flex-col gap-4 bg-card lg:col-span-12`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="log-meds-title" className={`${cardTitle} flex items-center gap-1`}>
                {es ? 'Medicación' : 'Medication'}
                <InfoTooltip label={es ? 'Información sobre medicación' : 'About medication'}>
                  <p>
                    {es
                      ? 'Esto es un recordatorio, no una indicación médica. No cambies la dosis ni el horario sin hablar con tu médico.'
                      : "This is a reminder, not medical advice. Don't change your dose or schedule without talking to your doctor."}
                  </p>
                </InfoTooltip>
              </h2>
              <button type="button" aria-haspopup="dialog" onClick={() => setAddingMed(true)} className={softBtn}><Icon name="add" size={18} />{es ? 'Añadir' : 'Add'}</button>
            </div>
            {doseError && (
              <p role="alert" className="text-sm font-medium text-destructive">{es ? 'No se pudo guardar la toma. Inténtalo de nuevo.' : 'Could not save the dose. Please try again.'}</p>
            )}
            {medsLoading ? (
              <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p>
            ) : medDoses.length === 0 ? (
              <div className="flex items-center gap-3.5 text-[15px] text-muted-foreground">
                <span aria-hidden="true" className="flex h-9 w-[76px] shrink-0 overflow-hidden rounded-full bg-secondary"><span className="w-1/2 bg-rosa/40" /></span>
                <p>{es ? 'No tienes tomas programadas para este día.' : 'No doses scheduled for this day.'}</p>
              </div>
            ) : (
              <DoseCapsules lang={lang} doses={medDoses} disabled={savingDose} isTaken={(id, time) => isTaken(id, time, selectedDate)} onToggle={(id, time, taken) => void toggleDose(id, time, taken)} />
            )}
            {stockTip && <p className="text-sm text-muted-foreground">{stockTip}</p>}
            {medications.some((medication) => medication.active !== false) && (
              <button type="button" aria-haspopup="dialog" onClick={() => setShowMedicationChanges(true)} className={`${linkBtn} mt-auto self-start text-left`}>
                {es ? 'Cambios de dosis y efectos secundarios' : 'Dose changes and side effects'}
              </button>
            )}
          </section>

          {showBodyCard && (
            <div id="log-card-body" className="min-w-0 scroll-mt-4 pt-3 lg:col-span-12">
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
          )}

          {!showSymptomCard && (
            <div className="lg:col-span-6 xl:col-span-4">
              <OpenerButton id="log-card-symptoms" icon="monitor_heart" tone="bg-durazno" title={es ? 'Registrar síntomas' : 'Log symptoms'} note={es ? 'Cómo está tu cuerpo' : 'How your body feels'} onClick={() => setShowSymptomsInEssential(true)} />
            </div>
          )}
          {!showBodyCard && (
            <div className="lg:col-span-6 xl:col-span-4">
              <OpenerButton id="log-card-body" icon="water_drop" tone="bg-rosa" title={es ? 'Cuerpo y fertilidad' : 'Body & fertility'} note={es ? 'Sangrado, temperatura y pruebas' : 'Bleeding, temperature and tests'} onClick={() => setShowBodyInEssential(true)} />
            </div>
          )}
          {pmosTools && signedIn && (showGlucose ? (
            <section id="log-card-glucose" className={`${surface} bg-card lg:col-span-12`}>
              <LogGlucoseCard date={selectedDate} lang={lang} onOpenDate={(iso) => void handleSelectDate(iso)} />
            </section>
          ) : (
            <div className="lg:col-span-6 xl:col-span-4">
              <OpenerButton id="log-card-glucose" icon="glucose" tone="bg-agua" title={es ? 'Glucosa después de comer' : 'Post-meal glucose'} note={es ? 'Una lectura de tu medidor' : 'A reading from your meter'} onClick={() => setShowGlucose(true)} />
            </div>
          ))}
          <div className={isDetailedLog ? 'min-w-0 lg:col-span-12' : 'min-w-0 lg:col-span-12 has-[>button]:lg:col-span-6 has-[>button]:xl:col-span-4'}>
            <PainReliefLoggerCard date={selectedDate} lang={lang} alwaysOpen={isDetailedLog} />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          {saveError && (
            <p role="alert" className="mr-auto flex items-center gap-2 text-sm font-medium text-destructive">
              <span>{es ? 'No se pudieron guardar los cambios.' : 'Could not save changes.'}</span>
              {retry(() => void flushSave({ includeBody: true }))}
            </p>
          )}
          <button type="button" disabled={saving || !hasUnsaved} onClick={() => void flushSave({ includeBody: true })}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors ${saving || !hasUnsaved
              ? 'cursor-default bg-card text-muted-foreground'
              : 'cursor-pointer bg-primary text-primary-foreground hover:bg-primary-hover'}`}>
            <Icon name={saving ? 'sync' : hasUnsaved ? 'save' : 'check'} size={18} />
            {saving
              ? (es ? 'Guardando…' : 'Saving…')
              : hasUnsaved
                ? (es ? 'Guardar cambios' : 'Save changes')
                : (es ? 'Todo guardado' : 'All saved')}
          </button>
        </div>
      </div>

      {addingMed && (
        <Dialog onClose={() => setAddingMed(false)} title={es ? 'Nuevo medicamento' : 'New medication'}>
          <MedicationForm lang={lang} onSave={handleSaveMedication} onCancel={() => setAddingMed(false)} />
        </Dialog>
      )}
      {showMedicationChanges && (
        <Dialog onClose={() => setShowMedicationChanges(false)} title={es ? 'Cambios de dosis y efectos secundarios' : 'Dose changes and side effects'}>
          <SideEffectsLog lang={lang} medications={medications} />
        </Dialog>
      )}
    </div>
  );
};

export default DailyLog;
