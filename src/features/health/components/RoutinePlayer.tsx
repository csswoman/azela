'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { Exercise } from '@/types/exercises';
import type { WorkoutLogInput } from '@/hooks/useWorkoutLogs';
import { useLanguage } from '@/i18n/LanguageContext';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import { formatNotesWithEnergy } from '@/lib/exercise/adaptiveMovement';
import { formatNotesWithExerciseId } from '@/lib/exercise/trainingStats';
import { toISODate } from '@/lib/cycle/cycleEngine';
import { PostWorkoutFeelModal } from '@/features/planner/PostWorkoutFeelModal';
import type { ExerciseItem } from './ProgramsExplorer';
import { ExercisePicture, useReducedMotion } from './movement/ui';
import { WorkoutPlayer, type FinishConfirm, type SetState } from './WorkoutPlayer';

export interface RoutinePlay {
  title: string;
  /** Small label above the title ("Mi rutina", "Para tu fase"). */
  eyebrow: string;
  exercises: Exercise[];
  /** Saved routine id, or null for a suggested session. */
  refId: string | null;
  source: 'routine' | 'free';
}

interface Props {
  play: RoutinePlay;
  phaseKey: string | null;
  isGuest?: boolean;
  lightMode?: boolean;
  getLastSets?: (exerciseName: string, exerciseId?: string | null) => { reps: number | null; weight: number | null }[] | null;
  addLog: (input: WorkoutLogInput) => Promise<string | null>;
  initialEnergyBefore?: number | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** Runs a saved routine or suggested session in the same full-screen player used by programs. */
export const RoutinePlayer: React.FC<Props> = ({ play, phaseKey, isGuest, lightMode, getLastSets, addLog, initialEnergyBefore = null, onClose, onSaved }) => {
  const { language } = useLanguage();
  const isEn = language === 'en';
  const reduced = useReducedMotion();
  const [restOverrides, setRestOverrides] = useState<Record<number, number>>({});
  const items: ExerciseItem[] = useMemo(() => play.exercises.map((ex, i) => {
    const name = exerciseDisplayName(ex, language);
    return {
      id: ex.id, exerciseDbId: ex.id, name, nameEs: name, sets: ex.sets ?? 3, reps: ex.reps ?? '12', restSeconds: restOverrides[i] ?? ex.restSeconds ?? 60,
      formTip: ex.instructions?.[0], videoUrl: ex.videoUrl || (ex.gifUrl && !/\.(gif|webp)/.test(ex.gifUrl) ? ex.gifUrl : null),
      imageUrl: ex.gifUrl || null,
    };
  }), [play, language, restOverrides]);
  const previousSets = useMemo(() => play.exercises.map((ex) => {
    return getLastSets?.(exerciseDisplayName(ex, language).slice(0, 80), ex.id) ?? null;
  }), [play, language, getLastSets]);
  const [sets, setSets] = useState<SetState[][]>(() => play.exercises.map((ex, i) => {
    const last = previousSets[i];
    if (last?.length) return last.slice(0, 10).map((l) => ({ reps: l.reps, weight: l.weight, done: false }));
    const reps = parseInt(ex.reps ?? '', 10);
    return Array.from({ length: Math.min(Math.max(ex.sets ?? 3, 1), 10) }, () => ({ reps: Number.isFinite(reps) ? reps : 12, weight: ex.weight ?? null, done: false }));
  }));
  const [pendingFeelTotal, setPendingFeelTotal] = useState<number | null>(null);
  const [idx, setIdx] = useState(0);
  const [started] = useState(() => Date.now());
  const [clock, setClock] = useState({ start: started, pausedAt: null as number | null });
  const [elapsed, setElapsed] = useState(0);
  const [confirm, setConfirm] = useState<FinishConfirm>(null);
  const [minutes, setMinutes] = useState('');
  const [saving, setSaving] = useState(false);
  const [sessionId] = useState(() => crypto.randomUUID());
  const estimated = items.length * 5;

  useEffect(() => {
    if (clock.pausedAt) return;
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - clock.start) / 1000)), 1000);
    return () => clearInterval(id);
  }, [clock]);

  const logged = sets.filter((rows) => rows.some((r) => r.done)).length;
  const togglePause = () => setClock((c) => (c.pausedAt ? { start: c.start + (Date.now() - c.pausedAt), pausedAt: null } : { ...c, pausedAt: Date.now() }));
  const requestFinish = () => {
    setMinutes(String(Math.min(Math.max(1, Math.round(elapsed / 60)), Math.ceil(estimated * 1.5))));
    setConfirm(logged === 0 ? 'empty' : logged * 2 < items.length ? 'partial' : 'ready');
  };
  const saveSessionWithFeel = async (total: number, feeling: number, energyBefore: number | null, energyAfter: number | null) => {
    setSaving(true);
    let saved = 0;
    for (let i = 0; i < items.length; i++) {
      const done = sets[i].filter((r) => r.done).map(({ reps, weight }) => ({ reps, weight }));
      if (done.length === 0) continue;
      const weights = done.map((r) => r.weight).filter((w): w is number => w != null);
      const baseNote = `${done.map((r) => `${r.reps ?? '–'}${r.weight != null ? ` × ${r.weight} kg` : ''}`).join(' · ')} — ${play.title}`;
      const id = await addLog({
        exercise: items[i].name.slice(0, 80),
        sets: done.length,
        weightKg: weights.length ? Math.max(...weights) : null,
        durationMinutes: null,
        feeling,
        notes: formatNotesWithExerciseId(baseNote, items[i].exerciseDbId || items[i].id).slice(0, 300),
        phase: phaseKey,
        source: play.source,
        refId: play.refId,
        refName: play.title.slice(0, 120),
        sessionId,
        setDetails: done,
      });
      if (!id) { setSaving(false); return onSaved(isEn ? 'Could not save. Sign in and try again.' : 'No se pudo guardar. Inicia sesión e inténtalo de nuevo.'); }
      saved++;
    }
    const summaryNote = formatNotesWithEnergy(
      `Sesión completada: ${saved} ejercicios guardados`,
      energyBefore,
      energyAfter,
    ) ?? `Sesión completada: ${saved} ejercicios guardados`;
    await addLog({
      exercise: play.title.slice(0, 80), sets: null, weightKg: null, durationMinutes: total, feeling,
      notes: summaryNote.slice(0, 300), phase: phaseKey, source: 'session', sessionId, refId: play.refId, refName: play.title.slice(0, 120),
    });
    setSaving(false);
    setPendingFeelTotal(null);
    onSaved(isEn ? `Session saved: ${total} min.` : `Sesión guardada: ${total} min.`);
    onClose();
  };

  const commit = async () => {
    const typed = Math.round(Number(minutes.replace(',', '.')));
    const total = Number.isFinite(typed) && typed >= 1 ? Math.min(typed, 300) : 1;
    setConfirm(null);
    setPendingFeelTotal(total);
  };

  if (pendingFeelTotal != null) {
    return (
      <PostWorkoutFeelModal
        isEs={!isEn}
        workout={{
          id: play.refId ?? sessionId,
          date: toISODate(new Date()),
          kind: 'gym',
          videoId: null,
          title: play.title,
          durationMinutes: pendingFeelTotal,
          done: true,
        }}
        initialEnergyBefore={initialEnergyBefore}
        phase={phaseKey}
        onSubmitFeel={({ feeling, energyBefore, energyAfter }) => saveSessionWithFeel(pendingFeelTotal, feeling, energyBefore, energyAfter)}
        onClose={() => void saveSessionWithFeel(pendingFeelTotal, 3, null, null)}
      />
    );
  }

  return (
    <WorkoutPlayer
      programName={play.eyebrow}
      eyebrowPrefix={null}
      routineName={play.title}
      estimatedMinutes={estimated}
      exercises={items}
      sets={sets}
      previousSets={previousSets}
      onRestChange={(i, sec) => setRestOverrides((prev) => ({ ...prev, [i]: sec }))}
      currentIdx={idx}
      elapsed={elapsed}
      paused={!!clock.pausedAt}
      canLog={!isGuest}
      lightMode={lightMode}
      confirm={confirm}
      loggedCount={logged}
      finishMinutes={minutes}
      finishNote={null}
      saving={saving}
      renderMedia={(e) => {
        const ex = play.exercises.find((x) => x.id === e.id);
        const src = ex?.gifUrl;
        return (
          <div className="absolute inset-0">
            {e.videoUrl
              ? <video key={e.videoUrl} src={e.videoUrl} autoPlay loop muted playsInline className="size-full object-cover" />
              : src ? <ExercisePicture key={e.id} exercise={{ gifUrl: src }} alt={e.name} animated={!reduced} contain /> : null}
          </div>
        );
      }}
      onSetsChange={(i, rows) => setSets((prev) => prev.map((r, k) => (k === i ? rows : r)))}
      onSelect={setIdx}
      onTogglePause={togglePause}
      onClose={() => (logged === 0 ? onClose() : requestFinish())}
      onDiscard={onClose}
      onFinish={requestFinish}
      onKeepTraining={() => setConfirm(null)}
      onConfirm={confirm === 'empty' ? onClose : isGuest ? () => { onClose(); onSaved(''); } : () => void commit()}
      onFinishMinutes={setMinutes}
    />
  );
};
