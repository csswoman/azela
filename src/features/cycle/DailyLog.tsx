'use client';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { liveQuery } from 'dexie';
import { Mood } from '@/types';
import { TODAY_CHANGED_EVENT } from '@/hooks/useTodayCheckin';
import { MoodSelector, MOOD_LABELS } from './components/MoodSelector';
import { VitalsInputs, SLEEP_QUALITY_LABELS, STRESS_LABELS, type SleepQuality } from './components/VitalsInputs';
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
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { persistOnboardingAnswers } from '@/stores/profileStore';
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
      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">{icon}</span>
      <span>{label}</span>
    </span>
  );
}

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
  const [notesOpen, setNotesOpen] = useState(false);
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

  const [weekLoggedDates, setWeekLoggedDates] = useState<Set<string>>(() => new Set());
  const [monthOpen, setMonthOpen] = useState(false);
  const monthPopoverRef = useRef<HTMLDivElement>(null);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => {
    const d = parseLocalDate(todayIso);
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  useEffect(() => {
    if (!monthOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMonthOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (monthPopoverRef.current && !monthPopoverRef.current.contains(e.target as Node)) {
        setMonthOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [monthOpen]);
  const { cycleInfo, loading: cycleLoading } = useCycleInfo();
  const { config, periods } = useCycleHistory();
  const { pregnancies } = usePregnancies();
  const onboarding = useOnboardingAnswers();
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

  // Month grid metadata for the expandable full-month calendar
  const monthStartIso = useMemo(
    () => toISODate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1)),
    [calendarMonth],
  );
  const monthEndIso = useMemo(
    () => toISODate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0)),
    [calendarMonth],
  );
  const monthLabel = useMemo(() => {
    const raw = new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(calendarMonth);
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [calendarMonth, lang]);
  const monthCells = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const weekStart = es ? 1 : 0;
    const leading = (first.getDay() - weekStart + 7) % 7;
    const daysInMonth = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 0).getDate();
    return [
      ...Array.from({ length: leading }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) =>
        toISODate(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), i + 1)),
      ),
    ];
  }, [calendarMonth, es]);
  const monthWeekdays = useMemo(() => {
    const weekStart = es ? 1 : 0;
    const fmt = new Intl.DateTimeFormat(lang, { weekday: 'narrow' });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2023, 0, 1 + weekStart + i)));
  }, [es, lang]);

  // Load daily_logs presence for the visible week (and month when open) so logged-day indicators match reality
  const refreshWeekIndicators = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) return;
    const from = monthOpen && monthStartIso < week[0] ? monthStartIso : week[0];
    const to = monthOpen && monthEndIso > week[6] ? monthEndIso : week[6];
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
  }, [monthEndIso, monthOpen, monthStartIso, week]);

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
    const parsed = parseLocalDate(nextDate);
    setCalendarMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    setSelectedDate(nextDate);
    setDailyCardStatus('idle');
    setSymptomCardStatus('idle');
    setMonthOpen(false);
  };

  const shiftWeek = (deltaWeeks: number) => {
    const candidate = toISODate(addDays(parseLocalDate(selectedDate), deltaWeeks * 7));
    const target = candidate > todayIso ? todayIso : candidate;
    void handleSelectDate(target);
  };

  const dayHasData = (iso: string) =>
    weekLoggedDates.has(iso) ||
    pmosLoggedDates.has(iso) ||
    signedBodyDates.has(iso) ||
    (iso === selectedDate && (hasMood || hasEnergy || hasSleep || hasStress || hasSymptoms));

  const selectedMonthLabel = useMemo(() => {
    const raw = new Intl.DateTimeFormat(lang, { month: 'short', year: 'numeric' })
      .format(parseLocalDate(selectedDate))
      .replace('.', '');
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [lang, selectedDate]);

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
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (loggedCategories / 7) * ringCircumference;

  const sleepDisplay = (() => {
    if (!hasSleep) return es ? 'Sin registrar' : 'Not recorded';
    const hrs = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(sleepHours) + ' h';
    const qual = sleepQuality ? SLEEP_QUALITY_LABELS[lang][sleepQuality] : null;
    if (recordedSleep && qual) return `${hrs} · ${qual}`;
    if (recordedSleep) return hrs;
    if (importedSleep != null) {
      const hours = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(importedSleep);
      return hours + (es ? ' h · Registro de salud' : ' h · Health record') + (qual ? ' · ' + qual : '');
    }
    return qual ?? (es ? 'Sin registrar' : 'Not recorded');
  })();

  const syncStatus = (() => {
    if (saving) return { icon: 'sync', text: es ? 'Guardando…' : 'Saving…' };
    if (saveError) return { icon: 'warning', text: es ? 'Error al guardar' : 'Could not save' };
    if (dirtyDaily || dirtySymptoms || bodyDirty) return { icon: 'sync', text: es ? 'Cambios sin guardar' : 'Unsaved changes' };
    if (pendingSync) return { icon: 'wifi_off', text: es ? 'Guardado en este dispositivo · pendiente de sincronizar' : 'Saved on this device · pending sync' };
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
      id: 'body',
      icon: 'monitor_heart',
      label: es ? 'Cuerpo y fertilidad' : 'Body & fertility',
      value: hasBody ? (es ? 'Registrado' : 'Logged') : (es ? 'Sin registrar' : 'Not recorded'),
      active: hasBody,
      highlightIcon: hasBody,
      targetId: 'log-card-body',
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
        {/* Page Header + Adaptive Date Strip & Month/History Controls */}
        <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-col gap-1 min-w-0">
            <h1 className="text-2xl sm:text-[32px] font-semibold text-foreground tracking-[-0.025em] leading-tight">
              {es ? 'Registro diario' : 'Daily log'}
            </h1>
            <p className="text-sm text-text-tertiary first-letter:uppercase">{subtitle}</p>
          </div>

          <div ref={monthPopoverRef} className="relative w-full lg:w-fit lg:min-w-[440px] lg:max-w-[500px] shrink-0">
            <div className="bg-card border border-border rounded-[28px] p-2.5 flex flex-col gap-1.5">
            {/* Compact week controls + month & history triggers */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1 min-w-0">
                <button
                  type="button"
                  onClick={() => shiftWeek(-1)}
                  aria-label={es ? 'Semana anterior' : 'Previous week'}
                  className="size-9 rounded-full hover:bg-muted flex items-center justify-center text-foreground transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
                </button>
                <button
                  type="button"
                  aria-expanded={monthOpen}
                  onClick={() => {
                    const parsed = parseLocalDate(selectedDate);
                    setCalendarMonth(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
                    setMonthOpen((v) => !v);
                  }}
                  className={`min-h-9 px-3 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer truncate ${
                    monthOpen
                      ? 'bg-rosa-soft text-vino border border-rosa'
                      : 'hover:bg-muted text-foreground'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">calendar_month</span>
                  <span className="truncate">{selectedMonthLabel}</span>
                  <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                    {monthOpen ? 'expand_less' : 'expand_more'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={week[6] >= todayIso}
                  onClick={() => shiftWeek(1)}
                  aria-label={es ? 'Semana siguiente' : 'Next week'}
                  className="size-9 rounded-full hover:bg-muted flex items-center justify-center text-foreground transition-colors cursor-pointer shrink-0 disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {selectedDate !== todayIso && (
                  <button
                    type="button"
                    onClick={() => void handleSelectDate(todayIso)}
                    className="min-h-8 px-3 rounded-full bg-rosa-soft text-vino text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    {es ? 'Hoy' : 'Today'}
                  </button>
                )}
                <Link
                  href="/period-history"
                  className="min-h-8 px-3 rounded-full bg-muted hover:bg-segmented text-xs font-medium text-foreground inline-flex items-center gap-1 transition-colors"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">history</span>
                  <span>{es ? 'Historial' : 'History'}</span>
                </Link>
              </div>
            </div>

            {/* 7-day strip: full width on mobile/tablet, compact 7-col on desktop */}
            <div className="grid grid-cols-7 gap-1" role="group" aria-label={es ? 'Días de la semana' : 'Days of the week'}>
              {week.map((iso) => {
                const d = parseLocalDate(iso);
                const isSelected = iso === selectedDate;
                const isToday = iso === todayIso;
                const isFuture = iso > todayIso;
                const hasData = dayHasData(iso);
                const wd = weekdayFmt.format(d).replace('.', '').slice(0, 3).toLowerCase();
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isFuture}
                    aria-pressed={isSelected}
                    aria-label={new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(d)}
                    onClick={() => void handleSelectDate(iso)}
                    className={`min-w-0 lg:min-w-[50px] min-h-[52px] px-1 sm:px-2 py-1 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-foreground text-background'
                        : isToday
                          ? 'bg-muted text-foreground ring-1 ring-inset ring-border-separator'
                          : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    <span className={`text-[11px] sm:text-xs leading-none ${isSelected ? 'text-background/75' : 'text-text-tertiary'}`}>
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

            {/* Floating Full Month Calendar Popover (does not push page content down) */}
            {monthOpen && (
              <section
                aria-label={es ? 'Calendario mensual de registros' : 'Monthly log calendar'}
                className="absolute left-0 right-0 lg:left-auto lg:w-[440px] top-full mt-2 z-40 bg-card border border-border-separator rounded-[28px] p-4 sm:p-5 flex flex-col gap-4"
              >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
                  aria-label={es ? 'Mes anterior' : 'Previous month'}
                  className="size-10 rounded-full border border-border-separator bg-card hover:bg-muted flex items-center justify-center text-foreground transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
                </button>
                <h2 className="text-base sm:text-lg font-semibold text-foreground min-w-[150px] text-center">
                  {monthLabel}
                </h2>
                <button
                  type="button"
                  disabled={monthEndIso >= todayIso}
                  onClick={() => setCalendarMonth((m) => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
                  aria-label={es ? 'Mes siguiente' : 'Next month'}
                  className="size-10 rounded-full border border-border-separator bg-card hover:bg-muted flex items-center justify-center text-foreground transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                {selectedDate !== todayIso && (
                  <button
                    type="button"
                    onClick={() => void handleSelectDate(todayIso)}
                    className="min-h-10 px-4 rounded-full bg-rosa-soft border border-rosa text-vino text-sm font-semibold cursor-pointer"
                  >
                    {es ? 'Ir a hoy' : 'Go to today'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMonthOpen(false)}
                  className="min-h-10 px-4 rounded-full bg-muted hover:bg-segmented text-sm font-medium text-foreground cursor-pointer"
                >
                  {es ? 'Cerrar' : 'Close'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center">
              {monthWeekdays.map((wd, i) => (
                <div key={i} className="py-1 text-xs font-semibold text-text-tertiary uppercase">
                  {wd}
                </div>
              ))}
              {monthCells.map((iso, idx) => {
                if (!iso) return <div key={`empty-${idx}`} aria-hidden="true" />;
                const d = parseLocalDate(iso);
                const isSelected = iso === selectedDate;
                const isToday = iso === todayIso;
                const isFuture = iso > todayIso;
                const hasData = dayHasData(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isFuture}
                    aria-pressed={isSelected}
                    aria-label={new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' }).format(d)}
                    onClick={() => void handleSelectDate(iso)}
                    className={`min-h-11 rounded-full flex flex-col items-center justify-center gap-0.5 text-sm font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                      isSelected
                        ? 'bg-foreground text-background'
                        : isToday
                          ? 'bg-muted text-foreground ring-1 ring-inset ring-border-separator'
                          : 'text-foreground hover:bg-muted'
                    }`}
                  >
                    <span>{d.getDate()}</span>
                    <span
                      className={`h-[3px] w-4 rounded-full ${
                        hasData ? 'bg-rosa' : isSelected ? 'bg-background/30' : 'bg-transparent'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 text-xs text-text-tertiary">
              <span className="inline-flex items-center gap-2">
                <span className="h-[3px] w-4 rounded-full bg-rosa inline-block" aria-hidden="true" />
                {es ? 'Días con registro' : 'Days with logged entries'}
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/period-history" className="font-semibold text-vino hover:underline inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">calendar_today</span>
                  {es ? 'Ver historial de ciclos' : 'View cycle history'}
                </Link>
                <Link href="/trends" className="font-semibold text-vino hover:underline inline-flex items-center gap-1">
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">monitoring</span>
                  {es ? 'Ver tendencias completas' : 'View full trends'}
                </Link>
              </div>
            </div>
              </section>
            )}
          </div>
        </header>

        {/* Main 2-column Bento Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (Main Cards) */}
          <div className="order-2 lg:order-none lg:col-span-8 flex flex-col gap-6 min-w-0">
            {/* Essential vs Detailed toggle */}
            <div className="flex flex-col gap-2 px-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-text-tertiary">
                  {es
                    ? (isDetailedLog ? 'Mostrando todos los paneles' : 'Vista rápida: solo lo esencial. Puedes terminar en cualquier paso.')
                    : (isDetailedLog ? 'Showing all panels' : 'Quick view: essentials only. You can finish at any step.')}
                </p>
                <div
                  role="group"
                  aria-label={es ? 'Nivel de detalle del registro' : 'Log detail level'}
                  className="inline-flex items-center p-1 rounded-full bg-segmented"
                >
                  {(['essential', 'detailed'] as const).map((mode) => {
                    const active = loggingMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setLoggingMode(mode)}
                        className={`min-h-8 px-3.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#2A1A22] text-white dark:bg-[#F5EEF4] dark:text-[#2A1A22]'
                            : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {mode === 'essential'
                          ? (es ? 'Esencial' : 'Essential')
                          : (es ? 'Detallado' : 'Detailed')}
                      </button>
                    );
                  })}
                </div>
              </div>
              {!isDetailedLog && (isMenstrualDay || hasHardDayFollowUp || medDoses.length > 0) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted/70 border border-border px-3.5 py-2 text-xs text-foreground">
                  <span className="min-w-0">
                    {isMenstrualDay
                      ? (es ? 'Durante tu regla priorizamos sangrado y dolor.' : 'During your period we prioritize bleeding and pain.')
                      : hasHardDayFollowUp
                        ? (es ? 'Ayer registraste molestias: cuéntanos si mejoraron hoy.' : 'You logged symptoms yesterday: check in on how they feel today.')
                        : (es ? 'Tienes tomas activas hoy: puedes marcar tomas y efectos secundarios.' : 'You have scheduled doses today: log doses and side effects.')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setLoggingMode('detailed')}
                    className="font-semibold text-vino hover:underline cursor-pointer shrink-0"
                  >
                    {es ? 'Abrir formulario completo' : 'Open full form'}
                  </button>
                </div>
              )}
            </div>

            {/* Card 1: ¿Cómo te sientes hoy? */}
            <div id="log-card-feeling" className="bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-6">
              <MoodSelector
                lang={lang}
                selectedMood={selectedMood}
                statusSlot={<SaveStatusPill status={dailyCardStatus} es={es} />}
                onMoodSelect={(m) => {
                  setSelectedMood(m);
                  markDailyChanged('mood');
                }}
              />
              <div className="border-t border-border pt-5">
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
                    if (v == null) {
                      setSleepHours(7.5);
                      setRecordedSleep(false);
                    } else {
                      setSleepHours(v);
                      setRecordedSleep(true);
                    }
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

              {/* Optional daily notes for consultation prep */}
              <div className="border-t border-border pt-4">
                {!notesOpen && !(dailyNotes && dailyNotes.trim().length > 0) ? (
                  <button
                    type="button"
                    onClick={() => setNotesOpen(true)}
                    className="min-h-10 px-4 rounded-full bg-muted hover:bg-segmented text-sm font-medium text-foreground inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">edit_note</span>
                    {es ? 'Añadir nota del día' : 'Add daily note'}
                  </button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="log-daily-notes" className="text-sm font-semibold text-foreground">
                        {es ? 'Notas del día' : 'Daily notes'}
                      </label>
                      <div className="flex items-center gap-2">
                        <SaveStatusPill status={dailyCardStatus} es={es} withRole={false} />
                        {(!dailyNotes || dailyNotes.trim().length === 0) && (
                          <button
                            type="button"
                            onClick={() => setNotesOpen(false)}
                            className="text-xs font-medium text-text-tertiary hover:text-foreground cursor-pointer"
                          >
                            {es ? 'Ocultar' : 'Hide'}
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      id="log-daily-notes"
                      rows={2}
                      value={dailyNotes ?? ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        setDailyNotes(val.length > 0 ? val : null);
                        markDailyChanged('notes');
                      }}
                      placeholder={
                        es
                          ? 'Contexto opcional o preguntas para tu próxima consulta…'
                          : 'Optional context or questions for your next appointment…'
                      }
                      className="w-full rounded-2xl bg-muted border border-border px-3.5 py-2.5 text-sm text-foreground placeholder:text-text-tertiary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring resize-y"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Card 2: Síntomas */}
            {showSymptomCard ? (
            <div id="log-card-symptoms" className="bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-3">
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
                  setDirtySymptoms(true);
                  setSaved(false);
                  setSymptomCardStatus('saving');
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
                  setDirtySymptoms(true);
                  setSaved(false);
                  setSymptomCardStatus('saving');
                }}
              />
              {symptomCardStatus !== 'idle' && (
                <div className="flex items-center justify-end pt-1">
                  <SaveStatusPill status={symptomCardStatus} es={es} withRole={false} />
                </div>
              )}
            </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowSymptomsInEssential(true)}
                className="w-full min-h-11 px-5 rounded-[28px] bg-card border border-border text-sm font-medium text-foreground hover:bg-segmented inline-flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">vital_signs</span>
                  {es ? 'Registrar síntomas hoy' : 'Log symptoms today'}
                </span>
                <span className="material-symbols-outlined text-[18px] text-text-tertiary" aria-hidden="true">expand_more</span>
              </button>
            )}

            {/* Card 3: Cuerpo y fertilidad */}
            {showBodyCard ? (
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
            ) : (
              <button
                type="button"
                onClick={() => setShowBodyInEssential(true)}
                className="w-full min-h-11 px-5 rounded-[28px] bg-card border border-border text-sm font-medium text-foreground hover:bg-segmented inline-flex items-center justify-between transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">thermostat</span>
                  {es ? 'Señales corporales y fertilidad' : 'Body signs & fertility'}
                </span>
                <span className="material-symbols-outlined text-[18px] text-text-tertiary" aria-hidden="true">expand_more</span>
              </button>
            )}

            <PainReliefLoggerCard
              date={selectedDate}
              lang={lang}
              defaultOpen={isMenstrualDay && isDetailedLog}
            />

            {/* Save: daily fields and symptoms autosave; body signs save here or on date change. */}
            <div className="flex flex-wrap items-center justify-end gap-3">
              {saveError && (
                <p role="alert" className="text-xs font-medium text-destructive mr-auto flex items-center gap-2">
                  <span>{es ? 'No se pudieron guardar los cambios.' : 'Could not save changes.'}</span>
                  <button
                    type="button"
                    onClick={() => void flushSave({ includeBody: true })}
                    className="underline font-semibold cursor-pointer"
                  >
                    {es ? 'Reintentar' : 'Retry'}
                  </button>
                </p>
              )}
              <button
                type="button"
                disabled={saving || !hasUnsaved}
                onClick={() => void flushSave({ includeBody: true })}
                className={`min-h-11 px-6 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                  saving || !hasUnsaved
                    ? 'bg-muted text-muted-foreground cursor-default'
                    : 'bg-primary hover:bg-primary-hover text-primary-foreground cursor-pointer'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {saving ? 'sync' : hasUnsaved ? 'save' : 'check'}
                </span>
                {saving
                  ? (es ? 'Guardando…' : 'Saving…')
                  : hasUnsaved
                    ? (es ? 'Guardar cambios' : 'Save changes')
                    : (es ? 'Todo guardado' : 'All saved')}
              </button>
            </div>
          </div>

          {/* Right Column (Sticky Summary + Today's Medication). On mobile, Meds moves first via grid order. */}
          <aside className="contents lg:col-span-4 lg:flex lg:flex-col lg:gap-6 lg:sticky lg:top-6 min-w-0">
            {/* Card 1: Tu registro de hoy */}
            <section className="order-3 lg:order-none bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-5" aria-labelledby="log-summary-title">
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
                    {loggedCategories}/7
                  </span>
                </div>

                <div className="min-w-0">
                  <h2 id="log-summary-title" className="text-base font-semibold text-foreground leading-snug">
                    {selectedDate === todayIso
                      ? (es ? 'Tu registro de hoy' : 'Today’s check-in')
                      : (es ? 'Tu registro del día' : 'Day’s check-in')}
                  </h2>
                  <p className="flex items-center gap-1.5 text-xs text-text-tertiary mt-0.5" role={saveError ? 'alert' : 'status'}>
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">{syncStatus.icon}</span>
                    <span>{syncStatus.text}</span>
                    {saveError && (
                      <button
                        type="button"
                        onClick={() => void flushSave({ includeBody: true })}
                        className="ml-1 underline text-destructive font-medium cursor-pointer"
                      >
                        {es ? 'Reintentar' : 'Retry'}
                      </button>
                    )}
                    {!saveError && pendingSync && (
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
            <section id="log-card-meds" className="order-1 lg:order-none bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-4" aria-labelledby="log-meds-title">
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
              {medications.some((medication) => medication.active !== false) && (
                <div className="border-t border-border pt-2">
                  <button type="button" aria-expanded={showMedicationChanges}
                    onClick={() => setShowMedicationChanges((open) => !open)}
                    className="inline-flex min-h-10 items-center gap-2 text-left text-sm font-semibold text-vino hover:underline">
                    {es ? 'Cambios de dosis y efectos secundarios' : 'Dose changes and side effects'}
                  </button>
                  {showMedicationChanges && <SideEffectsLog lang={lang} medications={medications} />}
                </div>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default DailyLog;
