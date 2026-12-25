'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useAppStore } from '@/stores/appStore';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  deletePerimenopauseEntry,
  readPerimenopauseEntries,
  savePerimenopauseEntry,
  summarizePerimenopause,
  type PerimenopauseEntry,
} from '@/lib/cycle/perimenopause';
import { card, linkBtn, primaryBtn } from '@/components/ui/classes';
import { box, boxField, DeleteButton, fmtDay, fmtNum, IconDisc, optionPill, Options, Scale5, sub, Tile, title, Toggle } from './view/shared';
import { readPhase7Extensions, savePhase7Extensions } from '@/lib/phase7/extensions';

const newId = () => `pm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Optional perimenopause observation view (Phase 7 · P3).
 * Shows cycle variability, hot flashes, sleep and emotional wellbeing.
 * Includes explicit option to hide predictions and keeps content marked for professional review.
 */
export const PerimenopauseCard: React.FC<{
  cycleLengthsDays: number[];
  date?: string;
  lang: 'es' | 'en';
}> = ({ cycleLengthsDays, date, lang }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { hidePredictions, update: updateDisplayPrefs } = useDisplayPrefs();
  const entryDate = date ?? toISODate(new Date());

  const [enabled, setEnabled] = useState(false);
  const [entries, setEntries] = useState<PerimenopauseEntry[]>([]);
  const [formOpen, setFormOpen] = useState(false);

  const [hotFlashes, setHotFlashes] = useState('');
  const [nightSweats, setNightSweats] = useState<boolean | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number | null>(null);
  const [emotionalWellbeing, setEmotionalWellbeing] = useState<number | null>(null);
  const [note, setNote] = useState('');

  useEffect(() => {
    setEnabled(readPhase7Extensions(userId).perimenopause);
    setEntries(readPerimenopauseEntries(userId));
  }, [userId]);

  const summary = useMemo(
    () => summarizePerimenopause({ entries, cycleLengthsDays }),
    [entries, cycleLengthsDays],
  );

  const toggleExtension = () => {
    const next = savePhase7Extensions(userId, { perimenopause: !enabled });
    setEnabled(next.perimenopause);
    if (!next.perimenopause) setFormOpen(false);
  };

  const handleSave = () => {
    const parsedFlashes = hotFlashes.trim() === '' ? null : Number(hotFlashes);
    const next = savePerimenopauseEntry(userId, {
      id: newId(),
      date: entryDate,
      hotFlashes:
        parsedFlashes != null && Number.isFinite(parsedFlashes) && parsedFlashes >= 0
          ? Math.round(parsedFlashes)
          : null,
      nightSweats,
      sleepQuality,
      emotionalWellbeing,
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setEntries(next);
    setHotFlashes('');
    setNightSweats(null);
    setSleepQuality(null);
    setEmotionalWellbeing(null);
    setNote('');
    setFormOpen(false);
  };

  const handleDelete = (id: string) => {
    setEntries(deletePerimenopauseEntry(userId, id));
  };

  const none = es ? 'Sin datos' : 'No data';
  const outOf5 = (avg: number | null) => (avg === null ? none : `${fmtNum(avg, lang)} ${es ? 'de' : 'of'} 5`);
  const count = hotFlashes === '' ? null : Number(hotFlashes);
  const days = (n: number) => (es ? (n === 1 ? 'día' : 'días') : n === 1 ? 'day' : 'days');

  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby="perimenopause-title">
      <div className="flex items-center gap-3.5">
        <IconDisc tone="durazno" icon="thermometer_hot" className="size-[52px]" />
        <div className="min-w-0 flex-1">
          <h2 id="perimenopause-title" className={title}>{es ? 'Vista de perimenopausia' : 'Perimenopause view'}</h2>
          <p className={sub}>
            {enabled
              ? (es ? 'Observa tu variabilidad, sofocos, sueño y bienestar emocional.' : 'Observe variability, hot flashes, sleep and emotional wellbeing.')
              : entries.length > 0
                ? (es ? `Desactivada. Tu historial (${entries.length}) se conserva intacto.` : `Off. Your history (${entries.length}) is preserved.`)
                : es ? 'Opcional y en fase de diseño. Añade sofocos, sueño y bienestar emocional.' : 'Optional and in beta. Adds hot flashes, sleep and emotional wellbeing.'}
          </p>
        </div>
        <Toggle on={enabled} onChange={toggleExtension} label={es ? 'Vista de perimenopausia' : 'Perimenopause view'} />
      </div>

      {enabled && (
        <>
          <p className="flex items-center gap-2.5 rounded-[20px] bg-durazno-soft px-4 py-3 text-sm text-durazno-ink">
            <Icon name="info" size={20} />
            {es ? 'Contenido pendiente de revisión profesional. No diagnostica ni clasifica etapas.' : 'Content pending professional review. It does not diagnose or classify stages.'}
          </p>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Tile tone="verde" icon="swap_horiz" value={summary.variability.spreadDays != null ? `${summary.variability.minDays} ${es ? 'a' : 'to'} ${summary.variability.maxDays} ${es ? 'días' : 'days'}` : none}>{es ? 'Variabilidad' : 'Variability'}</Tile>
            <Tile tone="durazno" icon="thermometer_hot" value={summary.hotFlashes.daysEvaluated > 0 ? `${summary.hotFlashes.daysWithEpisodes} ${es ? 'de' : 'of'} ${summary.hotFlashes.daysEvaluated} ${days(summary.hotFlashes.daysEvaluated)}` : none}>{es ? 'Con sofocos' : 'With hot flashes'}</Tile>
            <Tile tone="lila" icon="bedtime" value={outOf5(summary.sleepQuality.avg)}>{es ? 'Calidad del sueño' : 'Sleep quality'}{summary.sleepQuality.avg !== null && `, ${summary.sleepQuality.n} ${days(summary.sleepQuality.n)}`}</Tile>
            <Tile tone="rosa" icon="favorite" value={outOf5(summary.emotionalWellbeing.avg)}>{es ? 'Bienestar emocional' : 'Emotional wellbeing'}{summary.emotionalWellbeing.avg !== null && `, ${summary.emotionalWellbeing.n} ${days(summary.emotionalWellbeing.n)}`}</Tile>
          </dl>
          <Toggle on={!hidePredictions} onChange={(on) => void updateDisplayPrefs({ hidePredictions: !on })}>{es ? 'Mostrar estimaciones del ciclo' : 'Show cycle estimates'}</Toggle>

          {!formOpen ? (
            <button type="button" onClick={() => setFormOpen(true)} className={`${primaryBtn} self-start`}><Icon name="add" size={18} />{es ? 'Añadir registro' : 'Add entry'}</button>
          ) : (
            <div className={`${box} flex flex-col gap-5`}>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <div role="group" aria-label={es ? 'Sofocos hoy' : 'Hot flashes today'}>
                  <p className="mb-2 text-sm font-semibold text-foreground">{es ? 'Sofocos hoy' : 'Hot flashes today'}</p>
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label={es ? 'Quitar un sofoco' : 'One less'} disabled={count === null} onClick={() => setHotFlashes(count ? String(count - 1) : '')} className="grid size-11 cursor-pointer place-items-center rounded-full bg-card text-foreground hover:bg-segmented disabled:opacity-40"><Icon name="remove" size={18} /></button>
                    <output className="min-w-11 text-center text-xl font-semibold text-foreground tabular-nums">{count ?? '–'}</output>
                    <button type="button" aria-label={count === null ? (es ? 'Anotar cero sofocos' : 'Log zero hot flashes') : es ? 'Sumar un sofoco' : 'One more'} disabled={count === 50} onClick={() => setHotFlashes(count === null ? '0' : String(count + 1))} className="grid size-11 cursor-pointer place-items-center rounded-full bg-card text-foreground hover:bg-segmented disabled:opacity-40"><Icon name="add" size={18} /></button>
                  </div>
                </div>
                <Options label={es ? 'Sudores nocturnos' : 'Night sweats'}>
                  {([[true, es ? 'Sí' : 'Yes'], [false, 'No']] as const).map(([v, text]) => <button key={text} type="button" aria-pressed={nightSweats === v} onClick={() => setNightSweats(nightSweats === v ? null : v)} className={optionPill(nightSweats === v, true)}>{text}</button>)}
                </Options>
                <Scale5 label={es ? 'Calidad del sueño' : 'Sleep quality'} value={sleepQuality} onChange={setSleepQuality} />
                <Scale5 label={es ? 'Bienestar emocional' : 'Emotional wellbeing'} value={emotionalWellbeing} onChange={setEmotionalWellbeing} />
              </div>
              <label className="text-sm font-semibold text-foreground">{es ? 'Nota breve, opcional' : 'Short note, optional'}<input type="text" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} className={boxField} /></label>
              <div className="flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={handleSave} className={primaryBtn}>{es ? 'Guardar' : 'Save'}</button>
                <button type="button" onClick={() => setFormOpen(false)} className={linkBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
              </div>
            </div>
          )}

          {entries.length > 0 && (
            <ul className="grid gap-2 md:grid-cols-2">
              {entries.slice(0, 5).map((e) => {
                const facts = [
                  e.hotFlashes != null ? `${e.hotFlashes} ${es ? (e.hotFlashes === 1 ? 'sofoco' : 'sofocos') : e.hotFlashes === 1 ? 'hot flash' : 'hot flashes'}` : (es ? 'Sofocos sin anotar' : 'Hot flashes not logged'),
                  ...(e.nightSweats != null ? [e.nightSweats ? (es ? 'con sudores' : 'night sweats') : es ? 'sin sudores' : 'no night sweats'] : []),
                  ...(e.sleepQuality != null ? [`${es ? 'sueño' : 'sleep'} ${e.sleepQuality}/5`] : []),
                  ...(e.emotionalWellbeing != null ? [`${es ? 'bienestar' : 'wellbeing'} ${e.emotionalWellbeing}/5`] : []),
                ];
                return (
                  <li key={e.id} className="flex items-center gap-3 rounded-[20px] bg-secondary py-2.5 pl-4 pr-1.5">
                    <div className="min-w-0 flex-1 text-sm text-muted-foreground [overflow-wrap:anywhere]"><p className="font-semibold text-foreground">{fmtDay(e.date, lang)}</p><p>{facts.join(', ')}</p>{e.note && <p>{e.note}</p>}</div>
                    <DeleteButton label={`${es ? 'Eliminar registro' : 'Delete entry'}: ${fmtDay(e.date, lang)}`} onClick={() => handleDelete(e.id)} />
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
};
