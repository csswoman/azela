'use client';
import Image from 'next/image';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { linkBtn, primaryBtn } from '@/components/ui/classes';
import { boxField, DeleteButton, fmtDay, optionPill, Options, Scale5, sub, title, Toggle } from './view/shared';
import { useAppStore } from '@/stores/appStore';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  buildPrivateWellbeingVisitSummary,
  deleteWellbeingEntry,
  POST_PERIOD_EVOLUTION_LABELS,
  readWellbeingEntries,
  saveWellbeingEntry,
  WELLBEING_DIMENSION_LABELS,
  WELLBEING_DIMENSIONS,
  type EmotionalWellbeingEntry,
  type PostPeriodEvolution,
  type WellbeingDimension,
} from '@/lib/cycle/emotionalWellbeing';

const newId = () => `ew_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

/**
 * Voluntary emotional wellbeing & body confidence journal (Fase 5).
 * No facial analysis or aesthetic scores. Entries are NOT shared in visit summaries by default.
 */
export const EmotionalWellbeingCard: React.FC<{ date?: string; lang: 'es' | 'en'; className?: string }> = ({ date, lang, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const entryDate = date ?? toISODate(new Date());
  const [entries, setEntries] = useState<EmotionalWellbeingEntry[]>([]);
  const [open, setOpen] = useState(false);
  const [ratings, setRatings] = useState<Partial<Record<WellbeingDimension, number | null>>>({});
  const [evolution, setEvolution] = useState<PostPeriodEvolution | null>(null);
  const [whatHelped, setWhatHelped] = useState('');
  const [note, setNote] = useState('');
  const [includeInVisitSummary, setIncludeInVisitSummary] = useState(false);

  useEffect(() => {
    setEntries(readWellbeingEntries(userId));
  }, [userId]);

  const handleSave = () => {
    const next = saveWellbeingEntry(userId, {
      id: newId(),
      date: entryDate,
      ratings,
      postPeriodEvolution: evolution,
      whatHelped: whatHelped.trim() || undefined,
      note: note.trim() || undefined,
      includeInVisitSummary,
      createdAt: new Date().toISOString(),
    });
    setEntries(next);
    setRatings({});
    setEvolution(null);
    setWhatHelped('');
    setNote('');
    setIncludeInVisitSummary(false);
    setOpen(false);
  };

  const handleToggleShare = (entry: EmotionalWellbeingEntry) => {
    const next = saveWellbeingEntry(userId, {
      ...entry,
      includeInVisitSummary: !entry.includeInVisitSummary,
    });
    setEntries(next);
  };

  const handleDelete = (id: string) => {
    setEntries(deleteWellbeingEntry(userId, id));
  };

  const visitSummary = buildPrivateWellbeingVisitSummary(entries, lang);

  const showPhoto = !open && entries.length === 0;
  return (
    <section className={`flex min-w-0 flex-col gap-4 overflow-hidden rounded-card bg-durazno-soft p-5 sm:p-6 ${showPhoto ? '!pb-0' : ''} ${className}`} aria-labelledby="wellbeing-title">
      <div className={`flex items-end justify-between gap-3 ${showPhoto ? 'mt-auto' : ''}`}>
        <div className={`min-w-0 flex-1 self-center ${showPhoto ? 'pb-5' : ''}`}>
          <h2 id="wellbeing-title" className={title}>{es ? 'Diario emocional e imagen corporal' : 'Emotional and body image journal'}</h2>
          <p className={`${sub} mb-3 mt-1`}>{es ? 'Privado y voluntario. Sin análisis facial ni puntuaciones estéticas, y no se comparte en tu consulta salvo que lo elijas.' : 'Private and voluntary. No facial analysis or aesthetic scores, and never shared in visits unless you opt in.'}</p>
          {!open && <button type="button" onClick={() => setOpen(true)} className="min-h-11 cursor-pointer rounded-full bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-segmented">{es ? 'Escribir una nota' : 'Write a note'}</button>}
        </div>
        {showPhoto && <Image src="/cycle/woman-mug.webp" alt="" width={451} height={560} className="-mt-1.5 h-[150px] w-auto shrink-0 lg:h-[180px]" />}
      </div>

      {open && (
        <div className="flex flex-col gap-5">
          <div className="grid gap-4 min-[460px]:grid-cols-2 lg:max-xl:grid-cols-1">
            {WELLBEING_DIMENSIONS.map((d) => <Scale5 key={d} label={WELLBEING_DIMENSION_LABELS[d][lang]} value={ratings[d]} onChange={(n) => setRatings((prev) => ({ ...prev, [d]: n }))} />)}
          </div>
          <Options label={es ? 'Evolución tras la regla' : 'Change after your period'} hint={es ? 'opcional' : 'optional'}>
            {(['better', 'same', 'worse'] as PostPeriodEvolution[]).map((e) => <button key={e} type="button" aria-pressed={evolution === e} onClick={() => setEvolution(evolution === e ? null : e)} className={optionPill(evolution === e, true)}>{POST_PERIOD_EVOLUTION_LABELS[e][lang]}</button>)}
          </Options>
          <label className="text-sm font-semibold text-foreground">{es ? '¿Qué te ayudó hoy? Opcional' : 'What helped today? Optional'}<input type="text" value={whatHelped} onChange={(e) => setWhatHelped(e.target.value)} className={boxField} /></label>
          <label className="text-sm font-semibold text-foreground">{es ? 'Nota privada, opcional' : 'Private note, optional'}<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${boxField} resize-y py-3`} /></label>
          <Toggle on={includeInVisitSummary} onChange={setIncludeInVisitSummary}>{es ? 'Incluir en mi resumen privado para consulta' : 'Include in my private visit summary'}</Toggle>
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" onClick={handleSave} className={primaryBtn}>{es ? 'Guardar entrada privada' : 'Save private entry'}</button>
            <button type="button" onClick={() => setOpen(false)} className={linkBtn}>{es ? 'Cancelar' : 'Cancel'}</button>
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <>
          {visitSummary.sharedCount > 0 && <p className="flex items-center gap-2 text-sm font-semibold text-verde-ink"><Icon name="check_circle" size={18} />{es
            ? `${visitSummary.sharedCount} ${visitSummary.sharedCount === 1 ? 'entrada elegida' : 'entradas elegidas'} para tu resumen de consulta.`
            : `${visitSummary.sharedCount} ${visitSummary.sharedCount === 1 ? 'entry selected' : 'entries selected'} for your visit summary.`}</p>}
          <ul className="flex flex-col gap-2">
            {entries.slice(0, 5).map((e) => {
              const rated = WELLBEING_DIMENSIONS.filter((d) => e.ratings[d] != null).map((d) => `${WELLBEING_DIMENSION_LABELS[d][lang]} ${e.ratings[d]}/5`);
              return (
                <li key={e.id} className="rounded-[20px] bg-card py-2 pl-4 pr-1.5 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-center gap-x-1.5">
                    <span className="mr-auto text-[15px] font-semibold text-foreground">{fmtDay(e.date, lang)}</span>
                    <button type="button" aria-pressed={e.includeInVisitSummary} onClick={() => handleToggleShare(e)} className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors ${e.includeInVisitSummary ? 'bg-verde-soft text-verde-ink' : 'bg-secondary text-foreground hover:bg-segmented'}`}>
                      <Icon name={e.includeInVisitSummary ? 'check' : 'lock'} size={16} />{e.includeInVisitSummary ? (es ? 'En resumen' : 'In summary') : es ? 'Privada' : 'Private'}
                    </button>
                    <DeleteButton label={`${es ? 'Eliminar entrada' : 'Delete entry'}: ${fmtDay(e.date, lang)}`} onClick={() => handleDelete(e.id)} />
                  </div>
                  <div className="flex flex-col gap-0.5 pb-1.5 pr-2.5">
                    {rated.length > 0 && <p>{rated.join(', ')}</p>}
                    {e.postPeriodEvolution && <p>{POST_PERIOD_EVOLUTION_LABELS[e.postPeriodEvolution][lang]}</p>}
                    {e.whatHelped && <p className="text-foreground"><b className="font-semibold">{es ? 'Ayudó:' : 'Helped:'}</b> {e.whatHelped}</p>}
                    {e.note && <p>{e.note}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
};
