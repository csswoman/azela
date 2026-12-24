'use client';

import React, { useMemo, useState } from 'react';
import type { Exercise } from '@/types/exercises';
import { BODY_ZONES, targetsOfZone, type BodyZone } from '@/lib/exercise/bodyParts';
import { formatEquipmentLocalized, listEquipment, queryExercises } from '@/services/exercisesService';
import { exerciseDisplayName } from '@/data/exerciseNamesEs';
import { formatTargetLocalized } from '../RoutinesComponents';
import { BodyZonePicker, ExercisePicture, Glyph, card, linkBtn, onSolid, pill, primaryBtn, softBtn } from './ui';

const PAGE = 12;
const SUGGESTED = 6;

interface Props {
  isEs: boolean;
  /** True until the catalog is ready. */
  loading: boolean;
  phaseNames: Record<string, string>;
  phase: string | null;
  onPhase: (p: string | null) => void;
  /** Label of the "no phase chosen" option ("Mi fase", "Según mi energía"…). */
  ownLabel: string;
  /** Shown when the cycle phase is not known. */
  notice?: string;
  suggested: Exercise[];
  suggestedTitle: string;
  /** Why these exercises fit today. */
  why?: string;
  inRoutineIds: Set<string>;
  onInfo: (ex: Exercise) => void;
  onAssign: (ex: Exercise) => void;
  onAssignAll: () => void;
}

/** Suggested exercises first; picking a body part or searching opens the whole catalog. */
export const ExercisesExplorer: React.FC<Props> = (p) => {
  const { isEs } = p;
  const lang = isEs ? 'es' : 'en';
  const [zone, setZone] = useState<BodyZone | null>(null);
  const [text, setText] = useState('');
  const [equipment, setEquipment] = useState('');
  const [shown, setShown] = useState(PAGE);
  const browsing = !!zone || !!text.trim() || !!equipment;

  const { items, total } = useMemo(
    () => (browsing && !p.loading ? queryExercises({ targets: zone ? targetsOfZone(zone) : undefined, equipment: equipment || undefined, text, limit: shown, lang }) : { items: [], total: 0 }),
    [browsing, p.loading, zone, equipment, text, shown, lang],
  );
  const list = browsing ? items : p.suggested.slice(0, shown === PAGE ? SUGGESTED : undefined);
  const count = browsing ? total : p.suggested.length;
  const clear = () => { setZone(null); setText(''); setEquipment(''); setShown(PAGE); };
  const zoneName = zone && BODY_ZONES.find((z) => z.id === zone)![lang];

  return (
    <section aria-label={isEs ? 'Ejercicios' : 'Exercises'} className="flex flex-col gap-4">
      <div role="group" aria-label={isEs ? 'Fase' : 'Phase'} className="flex gap-2 overflow-x-auto scrollbar-hide max-sm:-mx-4 max-sm:px-4 [&>*]:shrink-0">
        {[null, ...Object.keys(p.phaseNames)].map((k) => {
          const on = !browsing && p.phase === k;
          return <button key={k ?? 'own'} type="button" aria-pressed={on} onClick={() => { clear(); p.onPhase(k); }} className={pill(on)}>{k ? p.phaseNames[k] : p.ownLabel}</button>;
        })}
      </div>
      {p.notice && !browsing && <p className="text-sm text-muted-foreground max-w-prose">{p.notice}</p>}

      <div className="grid lg:grid-cols-[20.5rem_minmax(0,1fr)] gap-4 items-start">
        <div className={`${card} lg:sticky lg:top-4`}>
          <h2 className="text-xl font-semibold tracking-tight text-foreground mb-4">{isEs ? '¿Qué quieres trabajar?' : 'What do you want to work?'}</h2>
          <BodyZonePicker value={zone} isEs={isEs} onChange={(z) => { setZone(z); setShown(PAGE); }} />
        </div>

        <div className={`${card} min-w-0`}>
          <div className="flex flex-wrap gap-2 mb-5">
            <label className="relative flex-1 basis-52">
              <Glyph name="search" className="!text-xl absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
              <input type="search" value={text} onChange={(e) => { setText(e.target.value); setShown(PAGE); }} placeholder={isEs ? 'Buscar ejercicio' : 'Search exercise'} aria-label={isEs ? 'Buscar ejercicio' : 'Search exercise'} className="w-full min-h-11 rounded-full bg-secondary pl-11 pr-4 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-primary" />
            </label>
            <select aria-label={isEs ? 'Equipo' : 'Equipment'} value={equipment} onChange={(e) => { setEquipment(e.target.value); setShown(PAGE); }} className="min-h-11 max-w-full rounded-full bg-secondary pl-4 pr-3 text-sm font-semibold cursor-pointer max-sm:flex-1">
              <option value="">{isEs ? 'Cualquier equipo' : 'Any equipment'}</option>
              {(p.loading ? [] : listEquipment()).map((eq) => <option key={eq} value={eq}>{formatEquipmentLocalized(eq, lang)}</option>)}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex-1 basis-56">
              <h2 className="text-xl font-semibold tracking-tight text-foreground">{browsing ? (zoneName ?? (isEs ? 'Resultados' : 'Results')) : p.suggestedTitle}</h2>
              <p aria-live="polite" className="text-sm text-muted-foreground mt-0.5 max-w-prose">{browsing ? `${total} ${total === 1 ? (isEs ? 'ejercicio' : 'exercise') : (isEs ? 'ejercicios' : 'exercises')}` : p.why}</p>
            </div>
            {browsing
              ? <button type="button" onClick={clear} className={softBtn}>{isEs ? 'Volver a sugeridos' : 'Back to suggested'}</button>
              : p.suggested.length > 0 && !p.loading && <button type="button" onClick={p.onAssignAll} className={primaryBtn}><Glyph name="event_upcoming" className="!text-lg" />{isEs ? `Asignar los ${p.suggested.length} a un día` : `Assign all ${p.suggested.length} to a day`}</button>}
          </div>

          {p.loading ? (
            <div aria-hidden className="grid grid-cols-2 xl:grid-cols-3 gap-4">{Array.from({ length: 6 }, (_, i) => <div key={i} className="aspect-square rounded-card bg-secondary animate-pulse" />)}</div>
          ) : list.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{browsing ? (isEs ? 'Nada coincide. Prueba con cualquier equipo u otra palabra.' : 'Nothing matches. Try any equipment or another word.') : (isEs ? 'No hay ejercicios específicos cargados para esta fase.' : 'No specific exercises loaded for this phase.')}</p>
          ) : (
            <ul className="grid grid-cols-2 xl:grid-cols-3 gap-x-4 gap-y-5">
              {list.map((ex) => {
                const name = exerciseDisplayName(ex, lang);
                const added = p.inRoutineIds.has(ex.id);
                const assign = isEs ? 'Asignar a un día' : 'Assign to a day';
                return (
                  <li key={ex.id} className="relative min-w-0">
                    <button type="button" onClick={() => p.onInfo(ex)} className="block w-full text-left cursor-pointer">
                      <span className="block aspect-square rounded-card"><ExercisePicture exercise={ex} /></span>
                      <span className="block mt-2.5 text-[15px] font-semibold text-foreground leading-snug">{name}</span>
                      <span className="block mt-0.5 text-sm text-muted-foreground">{formatTargetLocalized(ex.target, lang)}, {formatEquipmentLocalized(ex.equipment, lang).toLowerCase()}</span>
                    </button>
                    <button type="button" onClick={() => p.onAssign(ex)} aria-label={`${assign}: ${name}${added ? (isEs ? ' (ya está en una rutina)' : ' (already in a routine)') : ''}`} title={assign} className={`absolute top-2 right-2 size-11 rounded-full grid place-items-center cursor-pointer ${added ? `bg-verde ${onSolid}` : 'bg-white text-[#4A1B30]'}`}>
                      <Glyph name={added ? 'check' : 'event_upcoming'} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {!p.loading && list.length < count && (
            <div className="grid place-items-center mt-5">
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className={softBtn}>{isEs ? 'Ver más ejercicios' : 'Show more exercises'}</button>
            </div>
          )}
          {!browsing && shown > PAGE && p.suggested.length > SUGGESTED && (
            <div className="grid place-items-center mt-3"><button type="button" onClick={() => setShown(PAGE)} className={linkBtn}>{isEs ? 'Ver menos' : 'Show less'}</button></div>
          )}
        </div>
      </div>
    </section>
  );
};
