'use client';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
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
export const EmotionalWellbeingCard: React.FC<{ date?: string; lang: 'es' | 'en' }> = ({ date, lang }) => {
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

  const setRating = (dim: WellbeingDimension, value: number) => {
    setRatings((prev) => ({ ...prev, [dim]: prev[dim] === value ? null : value }));
  };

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

  return (
    <section className="bg-card rounded-card p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="text-foreground text-base sm:text-lg font-semibold tracking-tight flex items-center gap-2">
            <Icon name="favorite" size={20} className="text-rosa" />
            {es ? 'Bienestar emocional e imagen corporal' : 'Emotional wellbeing & body confidence'}
          </h3>
          <p className="text-xs text-muted-foreground">
            {es
              ? 'Diario privado y voluntario. No incluye análisis facial ni puntuaciones estéticas, y no se comparte en consulta salvo que lo elijas.'
              : 'Private, voluntary journal. No facial analysis or aesthetic scores, and never shared in visits unless you opt in.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-10 px-4 rounded-full bg-secondary hover:bg-segmented text-xs sm:text-sm font-semibold text-foreground transition-colors cursor-pointer"
        >
          {open ? (es ? 'Cerrar' : 'Close') : (es ? 'Añadir nota' : 'Add entry')}
        </button>
      </div>

      {open && (
        <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {WELLBEING_DIMENSIONS.map((dim) => (
              <div key={dim} className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold text-foreground">{WELLBEING_DIMENSION_LABELS[dim][lang]}</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRating(dim, n)}
                      className={`min-h-9 min-w-9 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        ratings[dim] === n
                          ? 'bg-rosa-soft border-rosa text-vino'
                          : 'bg-card border-transparent text-muted-foreground'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              {es ? 'Evolución tras la regla (opcional)' : 'Change after period (optional)'}
            </span>
            <div className="flex flex-wrap gap-2">
              {(['better', 'same', 'worse'] as PostPeriodEvolution[]).map((evo) => (
                <button
                  key={evo}
                  type="button"
                  onClick={() => setEvolution(evolution === evo ? null : evo)}
                  className={`min-h-9 px-3 rounded-full text-xs border transition-colors cursor-pointer ${
                    evolution === evo
                      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
                      : 'bg-card border-transparent text-foreground font-medium'
                  }`}
                >
                  {POST_PERIOD_EVOLUTION_LABELS[evo][lang]}
                </button>
              ))}
            </div>
          </div>

          <input
            type="text"
            value={whatHelped}
            onChange={(e) => setWhatHelped(e.target.value)}
            placeholder={es ? '¿Qué te ayudó hoy? (opcional)' : 'What helped today? (optional)'}
            className="min-h-10 rounded-2xl bg-card border border-border px-3.5 text-sm text-foreground"
          />
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder={es ? 'Nota privada opcional...' : 'Optional private note...'}
            className="rounded-2xl bg-card border border-border px-3.5 py-2.5 text-sm text-foreground resize-none"
          />

          <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={includeInVisitSummary}
              onChange={(e) => setIncludeInVisitSummary(e.target.checked)}
              className="w-4 h-4 accent-rosa"
            />
            {es
              ? 'Incluir esta entrada en mi resumen privado para consulta (desactivado por defecto)'
              : 'Include this entry in my private visit summary (off by default)'}
          </label>

          <button
            type="button"
            onClick={handleSave}
            className="self-start min-h-10 px-5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold cursor-pointer"
          >
            {es ? 'Guardar entrada privada' : 'Save private entry'}
          </button>
        </div>
      )}

      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {es ? 'Sin entradas registradas. Todo es opcional y privado.' : 'No entries logged. Everything is optional and private.'}
        </p>
      ) : (
        <>
          {visitSummary.sharedCount > 0 && (
            <p className="text-xs font-medium text-verde-ink bg-verde-soft rounded-2xl px-3.5 py-2">
              {es
                ? `${visitSummary.sharedCount} ${visitSummary.sharedCount === 1 ? 'entrada elegida' : 'entradas elegidas'} para tu resumen de consulta.`
                : `${visitSummary.sharedCount} ${visitSummary.sharedCount === 1 ? 'entry selected' : 'entries selected'} for your visit summary.`}
            </p>
          )}
          <ul className="flex flex-col gap-2">
            {entries.slice(0, 5).map((entry) => (
              <li key={entry.id} className="rounded-2xl bg-secondary p-3.5 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">{entry.date}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleShare(entry)}
                      className={`min-h-8 px-2.5 rounded-full text-xs border transition-colors cursor-pointer ${
                        entry.includeInVisitSummary
                          ? 'bg-verde-soft border-verde text-verde-ink font-semibold'
                          : 'bg-card border-border text-muted-foreground'
                      }`}
                    >
                      {entry.includeInVisitSummary
                        ? (es ? 'En resumen' : 'In summary')
                        : (es ? 'Privada' : 'Private')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(entry.id)}
                      aria-label={es ? 'Eliminar entrada' : 'Delete entry'}
                      className="min-h-8 min-w-8 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-card cursor-pointer"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </div>
                </div>
                {entry.postPeriodEvolution && (
                  <p className="text-xs text-muted-foreground">{POST_PERIOD_EVOLUTION_LABELS[entry.postPeriodEvolution][lang]}</p>
                )}
                {entry.whatHelped && (
                  <p className="text-xs text-foreground">
                    <strong>{es ? 'Ayudó:' : 'Helped:'}</strong> {entry.whatHelped}
                  </p>
                )}
                {entry.note && <p className="text-xs text-muted-foreground">{entry.note}</p>}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
