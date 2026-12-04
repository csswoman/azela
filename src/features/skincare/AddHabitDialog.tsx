'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/ui/Icon';
import { useCycleInfo } from '@/hooks/useCycleInfo';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { usesHormonalContraception } from '@/features/setup/onboarding';
import { pendingPhaseHabits, toPhaseKey } from '@/lib/cycle/phaseSuggestions';
import { phaseIsUnreliable } from '@/lib/today/dailyPlan';

type Lang = 'es' | 'en';

const PHASE_NAMES = {
  es: { menstrual: 'menstrual', follicular: 'folicular', ovulation: 'ovulatoria', luteal: 'lútea' },
  en: { menstrual: 'menstrual', follicular: 'follicular', ovulation: 'ovulatory', luteal: 'luteal' },
} as const;

/** Add a custom habit, or one suggested for the current cycle phase. */
export default function AddHabitDialog({ lang, existingNames, onAdd, onClose }: {
  lang: Lang;
  existingNames: string[];
  onAdd: (name: string, goal: number, unit: string) => Promise<void>;
  onClose: () => void;
}) {
  const es = lang === 'es';
  const defaultUnit = es ? 'veces' : 'times';
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('1');
  const [unit, setUnit] = useState(defaultUnit);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const { cycleInfo } = useCycleInfo();
  const answers = useOnboardingAnswers();
  const phaseKey = cycleInfo && !cycleInfo.paused && !phaseIsUnreliable({ ...cycleInfo, hormonal: usesHormonalContraception(answers) })
    ? toPhaseKey(cycleInfo.phase) : null;
  const suggestions = phaseKey ? pendingPhaseHabits(phaseKey, existingNames) : [];

  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    nameRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const add = async (key: string, n: string, g: number, u: string, close: boolean) => {
    setSaving(key);
    setError(false);
    try {
      await onAdd(n, g, u);
      if (close) onClose();
    } catch {
      setError(true);
    } finally {
      setSaving(null);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void add('custom', name.trim(), Math.max(1, Number(goal) || 1), unit.trim() || defaultUnit, true);
  };

  const input = 'w-full px-4 min-h-11 bg-background border border-border rounded-xl text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary';

  const dialog = (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="add-habit-title"
        className="bg-card border border-border rounded-t-[28px] sm:rounded-[28px] p-5 sm:p-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-w-lg w-full sm:mx-4 max-h-[90dvh] overflow-y-auto scrollbar-hide flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="add-habit-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">{es ? 'Añadir hábito' : 'Add habit'}</h2>
          <button type="button" onClick={onClose} aria-label={es ? 'Cerrar' : 'Close'}
            className="size-11 shrink-0 rounded-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted">
            <Icon name="close" size={20} />
          </button>
        </div>

        {error && <p role="alert" className="rounded-2xl bg-rosa-soft px-4 py-3 text-sm text-vino">{es ? 'No se pudo añadir el hábito. Comprueba tu conexión e inténtalo de nuevo.' : 'Could not add the habit. Check your connection and try again.'}</p>}

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div>
            <label htmlFor="habit-name" className="block text-sm font-medium text-foreground mb-1">{es ? 'Nombre' : 'Name'}</label>
            <input id="habit-name" ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} className={input}
              placeholder={es ? 'ej., Leer 30 minutos' : 'e.g., Read for 30 minutes'} maxLength={80} />
          </div>
          <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-4">
            <div>
              <label htmlFor="habit-goal" className="block text-sm font-medium text-foreground mb-1">{es ? 'Meta diaria' : 'Daily goal'}</label>
              <input id="habit-goal" value={goal} onChange={(e) => setGoal(e.target.value)} type="number" min="1" inputMode="numeric" className={input} />
            </div>
            <div>
              <label htmlFor="habit-unit" className="block text-sm font-medium text-foreground mb-1">{es ? 'Unidad' : 'Unit'}</label>
              <input id="habit-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className={input}
                placeholder={es ? 'ej., minutos, páginas, veces' : 'e.g., minutes, pages'} />
            </div>
          </div>
          <button type="submit" disabled={!name.trim() || saving !== null}
            className="cta-bloom min-h-11 rounded-full font-bold text-sm disabled:opacity-50">
            {saving === 'custom' ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Añadir hábito' : 'Add habit')}
          </button>
        </form>

        {phaseKey && suggestions.length > 0 && (
          <section data-phase={phaseKey} className="flex flex-col gap-3 border-t border-border pt-5" aria-labelledby="phase-habits-title">
            <div>
              <h3 id="phase-habits-title" className="text-base font-semibold text-foreground flex items-center gap-2">
                <Icon name="auto_awesome" size={18} className="text-phase" />
                {es ? `Sugeridos para tu fase ${PHASE_NAMES.es[phaseKey]}` : `Suggested for your ${PHASE_NAMES.en[phaseKey]} phase`}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{es ? 'Encajan con lo que tu cuerpo vive estos días.' : 'They fit what your body is going through these days.'}</p>
            </div>
            <ul className="flex flex-col gap-2">
              {suggestions.map((s) => (
                <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-phase-soft/60 px-4 py-3">
                  <Icon name={s.icon} size={20} className="text-phase shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground">{s.name[lang]}</p>
                    <p className="text-sm text-muted-foreground">{s.why[lang]}</p>
                  </div>
                  <button type="button" disabled={saving !== null} onClick={() => void add(s.id, s.name[lang], s.goal, s.unit[lang], false)}
                    aria-label={`${es ? 'Añadir' : 'Add'} ${s.name[lang]}`}
                    className="size-11 shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-60">
                    <Icon name="add" size={20} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog;
}
