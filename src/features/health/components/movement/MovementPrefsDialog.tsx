'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { EQUIPMENT_OPTIONS, type MovementPrefs, type TrainingLocation } from '@/lib/exercise/movementPrefs';
import { Glyph, primaryBtn, softBtn, softPill } from './ui';

interface Props {
  isEs: boolean;
  prefs: MovementPrefs;
  onChange: (patch: Partial<MovementPrefs>) => void;
  onClose: () => void;
}

const Group: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div role="group" aria-label={label}>
    <p className="text-[15px] font-semibold text-foreground mb-2">{label}</p>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);

export const MovementPrefsDialog: React.FC<Props> = ({ isEs, prefs, onChange, onClose }) => {
  const [draft, setDraft] = useState('');
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const letters = isEs ? ['L', 'M', 'X', 'J', 'V', 'S', 'D'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const days = isEs ? ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'] : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const places: [TrainingLocation, string][] = [['home', isEs ? 'Casa' : 'Home'], ['gym', isEs ? 'Gimnasio' : 'Gym'], ['both', isEs ? 'Ambos' : 'Both']];
  const addWord = (e: React.FormEvent) => {
    e.preventDefault();
    const v = draft.trim();
    if (v && !prefs.excludedKeywords.includes(v)) onChange({ excludedKeywords: [...prefs.excludedKeywords, v] });
    setDraft('');
  };
  return (
    <Dialog title={isEs ? 'Preferencias de movimiento' : 'Movement preferences'} onClose={onClose} bodyClassName="flex flex-col gap-5" footer={<button type="button" onClick={onClose} className={`${primaryBtn} w-full`}>{isEs ? 'Listo' : 'Done'}</button>}>
      <Group label={isEs ? 'Dónde entrenas' : 'Where you train'}>
        {places.map(([id, label]) => <button key={id} type="button" aria-pressed={prefs.location === id} onClick={() => onChange({ location: id })} className={softPill(prefs.location === id)}>{label}</button>)}
      </Group>
      <Group label={isEs ? 'Duración habitual' : 'Usual duration'}>
        {[15, 20, 30, 45, 60].map((m) => <button key={m} type="button" aria-pressed={prefs.preferredMinutes === m} onClick={() => onChange({ preferredMinutes: m })} className={softPill(prefs.preferredMinutes === m)}>{m} min</button>)}
      </Group>
      <Group label={isEs ? 'Equipo que tienes' : 'Equipment you have'}>
        {EQUIPMENT_OPTIONS.map((eq) => {
          const on = prefs.equipment.includes(eq.id);
          return <button key={eq.id} type="button" aria-pressed={on} onClick={() => onChange({ equipment: toggle(prefs.equipment, eq.id) })} className={softPill(on)}>{isEs ? eq.es : eq.en}</button>;
        })}
      </Group>
      <Group label={isEs ? 'Días de descanso' : 'Rest days'}>
        {letters.map((letter, i) => {
          const on = prefs.restDays.includes(i);
          return <button key={i} type="button" aria-pressed={on} aria-label={days[i]} onClick={() => onChange({ restDays: toggle(prefs.restDays, i).sort((a, b) => a - b) })} className={`size-11 rounded-full text-sm font-semibold cursor-pointer ${on ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`}>{letter}</button>;
        })}
      </Group>
      <Group label={isEs ? 'Ejercicios que prefieres evitar' : 'Exercises you prefer to avoid'}>
        {prefs.excludedKeywords.map((kw) => (
          <button key={kw} type="button" aria-label={`${isEs ? 'Quitar' : 'Remove'} ${kw}`} onClick={() => onChange({ excludedKeywords: prefs.excludedKeywords.filter((k) => k !== kw) })} className="inline-flex items-center gap-1 min-h-11 pl-4 pr-3 rounded-full bg-rosa-soft text-vino text-sm font-semibold cursor-pointer">{kw}<Glyph name="close" className="!text-base" /></button>
        ))}
        <form onSubmit={addWord} className="flex gap-2 w-full">
          <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={isEs ? 'Por ejemplo, salto o burpee' : 'For example, jump or burpee'} aria-label={isEs ? 'Palabra a evitar' : 'Word to avoid'} className="flex-1 min-w-0 min-h-11 rounded-full bg-secondary px-4 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary" />
          <button type="submit" className={softBtn}>{isEs ? 'Añadir' : 'Add'}</button>
        </form>
      </Group>
    </Dialog>
  );
};
