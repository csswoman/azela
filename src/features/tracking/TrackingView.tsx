'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useCustomTrackings } from '@/hooks/useCustomTrackings';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { useSymptomDetails } from '@/features/health/pmos/useConfiguredSymptoms';
import { useCycleHistory } from '@/hooks/useCycleHistory';
import { useWorkoutLogs } from '@/hooks/useWorkoutLogs';
import { useMealAnalyses } from '@/hooks/useMealAnalyses';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { useProgressPhotos } from '@/hooks/useProgressPhotos';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { supabase } from '@/lib/supabase';
import { readDailyLogs } from '@/lib/sync/readRecords';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { PHOTO_AREAS, type PhotoArea } from '@/lib/photos/progress';
import { shiftDate } from '@/lib/pmos/treatmentComparison';
import type { CustomTracking, TrackingTemplateId } from '@/lib/tracking/types';
import { buildTrackingMap, recordedDates } from '@/lib/tracking/map';
import { computeTrackingWindow } from '@/lib/tracking/window';
import { buildTrackingSummary, type TrackingDailyLogLite, type TrackingMedicationLogLite, type TrackingSideEffectLite } from '@/lib/tracking/summary';
import { primaryBtn, useToast } from '@/features/skincare/ui';
import { NewTrackingDialog, type NewTracking } from './NewTrackingDialog';
import { TemplateLibrary } from './TemplateLibrary';
import { ActiveCard, CompletedCard, type TrackingEntry } from './TrackingCards';
import TrackingSummaryPanel from './TrackingSummaryPanel';

const ALL_PHOTO_AREAS = Object.keys(PHOTO_AREAS) as PhotoArea[];

export default function TrackingView({ userId }: { userId: string }) {
  const { language } = useLanguage();
  const lang = language === 'es' ? 'es' : 'en';
  const es = lang === 'es';
  const scroller = useRef<HTMLDivElement>(null);
  const today = useMemo(() => toISODate(new Date()), []);
  const { hideNumbers } = useDisplayPrefs();

  const { items, loaded, syncError, remoteAvailable, addTracking, completeTracking, reopenTracking, removeTracking, restoreTracking } = useCustomTrackings();
  const { entries: symptomEntries } = usePMOSSymptoms(400);
  const { details: symptomDetails } = useSymptomDetails();
  const { config: cycleConfig, periods } = useCycleHistory();
  const { logs: workoutLogs } = useWorkoutLogs();
  const { items: mealAnalyses } = useMealAnalyses();
  const { anchors } = useTreatmentAnchors(userId);
  const { photos } = useProgressPhotos(userId, ALL_PHOTO_AREAS);

  const [dailyLogs, setDailyLogs] = useState<TrackingDailyLogLite[]>([]);
  const [medicationLogs, setMedicationLogs] = useState<TrackingMedicationLogLite[]>([]);
  const [sideEffects, setSideEffects] = useState<TrackingSideEffectLite[]>([]);

  // Load daily logs, medication logs, and side effects once for the last 400 days
  useEffect(() => {
    let active = true;
    const from = shiftDate(today, -400);
    const loadExtras = async () => {
      try {
        const [dl, ml, se] = await Promise.all([
          readDailyLogs(userId, from, today, true),
          supabase.from('medication_logs').select('date,taken').eq('user_id', userId).gte('date', from).lte('date', today),
          supabase.from('medication_side_effects').select('date,effect,severity,medication_id').eq('user_id', userId).gte('date', from).lte('date', today),
        ]);
        if (!active) return;
        setDailyLogs(
          (dl.data ?? []).map((row) => ({
            date: row.date,
            energy_level: row.energy_level ?? null,
            sleep_hours: row.sleep_hours ?? null,
            mood: row.mood ?? null,
          })),
        );
        if (!ml.error && ml.data) setMedicationLogs(ml.data as TrackingMedicationLogLite[]);
        if (!se.error && se.data) setSideEffects(se.data as TrackingSideEffectLite[]);
      } catch {
        // Offline or missing optional tables: keep empty arrays gracefully
      }
    };
    void loadExtras();
    return () => {
      active = false;
    };
  }, [userId, today]);

  const [creating, setCreating] = useState<TrackingTemplateId | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const { selectedId, open, close } = useSelectedTracking();
  const { notify, toast } = useToast(lang);

  const periodStarts = useMemo(() => periods.map((p) => p.start_date), [periods]);
  const bleedingDates = useMemo(() => {
    const out: string[] = [];
    for (const p of periods) {
      if (!p.start_date) continue;
      if (!p.end_date || p.end_date <= p.start_date) {
        out.push(p.start_date);
      } else {
        let cur = p.start_date;
        let guard = 0;
        while (cur <= p.end_date && guard < 30) {
          out.push(cur);
          cur = shiftDate(cur, 1);
          guard++;
        }
      }
    }
    return out;
  }, [periods]);

  const workoutDates = useMemo(() => workoutLogs.map((w) => w.date), [workoutLogs]);
  const mealDates = useMemo(() => mealAnalyses.map((m) => m.created_at.slice(0, 10)), [mealAnalyses]);
  const photoDates = useMemo(() => photos.map((p) => p.date), [photos]);
  const avgCycleLength = cycleConfig?.cycle_length ?? 28;

  const decorated = useMemo<TrackingEntry[]>(() => {
    const records = { symptomEntries, dailyLogs, workoutDates, mealDates, photoDates, medicationLogs, sideEffects, bleedingDates };
    return items.map((item) => {
      const win = computeTrackingWindow(item, today, periodStarts, avgCycleLength);
      const recorded = recordedDates(item, records);
      return { item, win, map: buildTrackingMap(item, win, recorded, periods, avgCycleLength), loggedToday: recorded.has(today) };
    });
  }, [items, today, periodStarts, periods, avgCycleLength, symptomEntries, dailyLogs, workoutDates, mealDates, photoDates, medicationLogs, sideEffects, bleedingDates]);

  const activeList = decorated.filter((d) => !d.win.isComplete);
  const completedList = decorated.filter((d) => d.win.isComplete);

  const selectedEntry = selectedId ? decorated.find((d) => d.item.id === selectedId) ?? null : null;
  const selectedSummary = useMemo(() => {
    if (!selectedEntry) return null;
    return buildTrackingSummary({
      tracking: selectedEntry.item,
      window: selectedEntry.win,
      symptomEntries,
      symptomDetails,
      dailyLogs,
      workoutDates,
      mealDates,
      photoDates,
      medicationLogs,
      sideEffects,
      bleedingDates,
      anchors,
      lang,
      hideNumbers,
    });
  }, [
    selectedEntry,
    symptomEntries,
    symptomDetails,
    dailyLogs,
    workoutDates,
    mealDates,
    photoDates,
    medicationLogs,
    sideEffects,
    bleedingDates,
    anchors,
    lang,
    hideNumbers,
  ]);

  const create = (input: NewTracking) => {
    const created = addTracking(input);
    if (!created) return;
    setCreating(null);
    scroller.current?.scrollTo({ top: 0 });
    const over = computeTrackingWindow(created, today, periodStarts, avgCycleLength).isComplete;
    notify(
      over
        ? (es ? `El periodo de «${created.title}» ya terminó. Está en Finalizados.` : `The period of “${created.title}” is already over. It is under Completed.`)
        : (es ? `«${created.title}» ya está en curso.` : `“${created.title}” is now active.`),
      () => removeTracking(created.id),
    );
  };

  const finish = (id: string) => {
    completeTracking(id, today);
    setMenuId(null);
    open(id);
    notify(es ? 'Seguimiento finalizado. Este es tu resumen.' : 'Tracking finished. This is your summary.', () => reopenTracking(id));
  };

  const reopen = (entry: TrackingEntry) => {
    reopenTracking(entry.item.id);
    setMenuId(null);
    const over = computeTrackingWindow({ ...entry.item, status: 'active', completedAt: undefined }, today, periodStarts, avgCycleLength).isComplete;
    notify(over
      ? (es ? 'Reabierto, pero su periodo ya terminó y sigue en Finalizados.' : 'Reopened, but its period is over, so it stays under Completed.')
      : (es ? 'Seguimiento reabierto.' : 'Tracking reopened.'));
  };

  const remove = (item: CustomTracking) => {
    setMenuId(null);
    if (selectedId === item.id) close();
    removeTracking(item.id);
    notify(es ? 'Seguimiento eliminado.' : 'Tracking deleted.', () => restoreTracking(item));
  };

  const menuEntry = menuId ? decorated.find((d) => d.item.id === menuId) ?? null : null;
  const heading = 'text-xl font-semibold tracking-tight text-foreground';
  const menuRow = 'flex min-h-12 w-full items-center gap-3.5 rounded-2xl px-3 text-left text-[15px] font-medium hover:bg-muted transition-colors cursor-pointer';

  return (
    <div ref={scroller} key={selectedEntry?.item.id ?? 'list'} className="flex-1 overflow-y-auto h-full">
      <div className="max-w-page mx-auto flex flex-col gap-6 px-4 sm:px-6 lg:px-8 py-6 pb-32">
        {(syncError || !remoteAvailable) && (
          <div className="rounded-[18px] bg-durazno-soft text-durazno-ink dark:text-durazno px-4 py-2.5 text-xs flex items-center gap-2">
            <Icon name="cloud_off" size={16} />
            <span>
              {!remoteAvailable
                ? (es
                  ? 'Tus seguimientos se guardan en este dispositivo. Falta aplicar la migración de nube para sincronizarlos entre dispositivos.'
                  : 'Your trackings are saved on this device. Apply the cloud migration to sync them across devices.')
                : (es
                  ? 'Sin sincronización ahora mismo: tus cambios siguen guardados en este dispositivo.'
                  : 'Could not sync right now: your changes remain saved on this device.')}
            </span>
          </div>
        )}

        {selectedEntry && selectedSummary ? (
          <TrackingSummaryPanel
            entry={selectedEntry}
            summary={selectedSummary}
            userId={userId}
            lang={lang}
            hideNumbers={hideNumbers}
            onBack={close}
            onMenu={() => setMenuId(selectedEntry.item.id)}
            onFinish={() => finish(selectedEntry.item.id)}
            onReopen={() => reopen(selectedEntry)}
          />
        ) : (
          <>
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex flex-col gap-1 max-w-2xl">
                <h1 className="text-foreground text-2xl sm:text-[32px] font-semibold leading-tight tracking-[-0.025em]">
                  {es ? 'Seguimientos' : 'Tracking'}
                </h1>
                <p className="text-sm text-muted-foreground text-pretty">
                  {es
                    ? 'Elige algo concreto para observar durante un periodo. Al terminar, Azela reúne tus registros en un resumen para llevar a consulta.'
                    : 'Choose something specific to observe over a set period. When it ends, Azela gathers your entries into a summary to bring to your visit.'}
                </p>
              </div>
              {activeList.length > 0 && (
                <button type="button" onClick={() => setCreating('custom')} className={primaryBtn}>
                  <Icon name="add" size={18} />{es ? 'Nuevo seguimiento' : 'New tracking'}
                </button>
              )}
            </header>

            {!loaded ? (
              <p role="status" className="rounded-card bg-card p-6 text-sm text-muted-foreground">
                {es ? 'Cargando seguimientos…' : 'Loading trackings…'}
              </p>
            ) : (
              <>
                {activeList.length > 0 && (
                  <section className="flex flex-col gap-3.5">
                    <h2 className={heading}>{es ? 'En curso' : 'Active'}</h2>
                    <ul className={`grid gap-3.5 ${activeList.length === 1 ? '' : activeList.length === 2 || activeList.length === 4 ? 'md:grid-cols-2' : 'md:grid-cols-2 xl:grid-cols-3'}`}>
                      {activeList.map((entry) => (
                        <ActiveCard key={entry.item.id} entry={entry} lang={lang} hideNumbers={hideNumbers} wide={activeList.length === 1}
                          onOpen={() => open(entry.item.id)} onMenu={() => setMenuId(entry.item.id)} />
                      ))}
                    </ul>
                  </section>
                )}

                <section className="flex flex-col gap-3.5">
                  {activeList.length > 0 ? (
                    <h2 className={heading}>{es ? 'Empieza otro' : 'Start another'}</h2>
                  ) : (
                    <div className="mx-auto mb-2 flex max-w-md flex-col gap-1.5 text-center">
                      <h2 className="text-2xl font-semibold tracking-tight text-foreground">{es ? '¿Qué quieres entender mejor?' : 'What do you want to understand better?'}</h2>
                      <p className="text-sm text-muted-foreground text-pretty">
                        {es
                          ? 'No tienes seguimientos en curso. Toca uno para empezar: ya viene configurado y puedes cambiarlo todo.'
                          : 'You have no active trackings. Tap one to start: it comes set up, and you can change everything.'}
                      </p>
                    </div>
                  )}
                  <TemplateLibrary lang={lang} onPick={setCreating} />
                </section>

                {completedList.length > 0 && (
                  <section className="flex flex-col gap-3.5">
                    <h2 className={heading}>{es ? 'Finalizados' : 'Completed'}</h2>
                    <ul className="grid gap-3.5 lg:grid-cols-2">
                      {completedList.map((entry) => (
                        <CompletedCard key={entry.item.id} entry={entry} lang={lang} hideNumbers={hideNumbers}
                          onOpen={() => open(entry.item.id)} onMenu={() => setMenuId(entry.item.id)} onReopen={() => reopen(entry)} />
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </>
        )}
      </div>

      {creating && (
        <NewTrackingDialog initial={creating} lang={lang} today={today} averageCycleLength={avgCycleLength} onClose={() => setCreating(null)} onCreate={create} />
      )}
      {menuEntry && (
        <Dialog size="sm" title={menuEntry.item.title} onClose={() => setMenuId(null)} bodyClassName="flex flex-col gap-1">
          {selectedId !== menuEntry.item.id && (
            <button type="button" onClick={() => { setMenuId(null); open(menuEntry.item.id); }} className={menuRow}>
              <Icon name="show_chart" size={20} />{menuEntry.win.isComplete ? (es ? 'Ver resumen' : 'View summary') : (es ? 'Ver avance' : 'View progress')}
            </button>
          )}
          {!menuEntry.win.isComplete ? (
            <button type="button" onClick={() => finish(menuEntry.item.id)} className={menuRow}><Icon name="flag" size={20} />{es ? 'Finalizar ahora' : 'Finish now'}</button>
          ) : menuEntry.item.status === 'completed' && (
            <button type="button" onClick={() => reopen(menuEntry)} className={menuRow}><Icon name="undo" size={20} />{es ? 'Reabrir' : 'Reopen'}</button>
          )}
          <button type="button" onClick={() => remove(menuEntry.item)} className={`${menuRow} text-destructive`}><Icon name="delete" size={20} />{es ? 'Eliminar seguimiento' : 'Delete tracking'}</button>
        </Dialog>
      )}
      {toast}
    </div>
  );
}

/** The open tracking lives in the URL hash, so the browser's back button returns to the list. */
function useSelectedTracking() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const pushed = useRef(false);

  useEffect(() => {
    const follow = () => {
      const id = decodeURIComponent(window.location.hash.slice(1)) || null;
      if (!id) pushed.current = false;
      setSelectedId(id);
    };
    follow();
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);

  const open = (id: string) => {
    if (id === selectedId) return;
    pushed.current = true;
    window.location.hash = encodeURIComponent(id);
  };
  const close = () => {
    if (pushed.current) {
      window.history.back();
      return;
    }
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    setSelectedId(null);
  };
  return { selectedId, open, close };
}
