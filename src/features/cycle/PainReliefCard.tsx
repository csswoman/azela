'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  buildReliefLibrary,
  deletePainReliefEpisode,
  isEpisodePending,
  PERCEIVED_RELIEF_LABELS,
  PERCEIVED_RELIEF_LEVELS,
  readPainReliefEpisodes,
  RELIEF_MEASURE_LABELS,
  RELIEF_MEASURES,
  RELIEF_TIMING_LABELS,
  RELIEF_TIMINGS,
  savePainReliefEpisode,
  type PainReliefEpisode,
  type PerceivedRelief,
  type ReliefMeasure,
  type ReliefTiming,
} from '@/lib/cycle/painRelief';
import { INTERFERENCE_OPTIONS, type InterferenceLevel } from '@/lib/pmos/symptomTracking';
import { useAppStore } from '@/stores/appStore';
import { Icon } from '@/components/ui/Icon';

const chip = (active: boolean) =>
  `min-h-10 px-3.5 rounded-full text-xs sm:text-sm border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
    active
      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
      : 'bg-secondary border-transparent text-foreground font-medium hover:bg-segmented'
  }`;

const newId = () => `pr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

interface PainReliefLoggerProps {
  date: string;
  lang: 'es' | 'en';
  defaultOpen?: boolean;
}

/** Compact episode logger ("Qué me ayuda") for DailyLog. Follow-up is strictly optional. */
export const PainReliefLoggerCard: React.FC<PainReliefLoggerProps> = ({
  date,
  lang,
  defaultOpen = false,
}) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [episodes, setEpisodes] = useState<PainReliefEpisode[]>([]);
  const [open, setOpen] = useState(defaultOpen);
  const [initialPain, setInitialPain] = useState(5);
  const [interference, setInterference] = useState<InterferenceLevel | undefined>(undefined);
  const [measures, setMeasures] = useState<ReliefMeasure[]>([]);
  const [otherNote, setOtherNote] = useState('');
  const [timing, setTiming] = useState<ReliefTiming>('during');
  const [perceivedRelief, setPerceivedRelief] = useState<PerceivedRelief | null>(null);
  const [afterPain, setAfterPain] = useState<number | null>(null);
  const [followUpId, setFollowUpId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setEpisodes(readPainReliefEpisodes(userId));
  }, [userId]);

  const toggleMeasure = (m: ReliefMeasure) => {
    setMeasures((prev) => (prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m]));
  };

  const resetForm = () => {
    setInitialPain(5);
    setInterference(undefined);
    setMeasures([]);
    setOtherNote('');
    setTiming('during');
    setPerceivedRelief(null);
    setAfterPain(null);
  };

  const handleSaveNew = () => {
    if (measures.length === 0) return;
    const ep: PainReliefEpisode = {
      id: newId(),
      date,
      initialPain,
      interference,
      measures,
      otherNote: measures.includes('other') ? otherNote : undefined,
      timing,
      perceivedRelief,
      afterPain,
      createdAt: new Date().toISOString(),
    };
    const next = savePainReliefEpisode(userId, ep);
    setEpisodes(next);
    resetForm();
    setFeedback(
      isEpisodePending(ep)
        ? (es ? 'Guardado como pendiente de evaluación.' : 'Saved as pending follow-up.')
        : (es ? 'Episodio y respuesta guardados.' : 'Episode and response saved.'),
    );
    window.setTimeout(() => setFeedback(null), 3000);
  };

  const handleUpdateFollowUp = (ep: PainReliefEpisode, relief: PerceivedRelief, nextPain: number | null) => {
    const next = savePainReliefEpisode(userId, {
      ...ep,
      perceivedRelief: relief,
      afterPain: nextPain,
    });
    setEpisodes(next);
    setFollowUpId(null);
  };

  const dayEpisodes = useMemo(() => episodes.filter((e) => e.date === date), [episodes, date]);
  const pendingCount = useMemo(() => episodes.filter(isEpisodePending).length, [episodes]);

  if (!open && dayEpisodes.length === 0) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full min-h-11 px-5 rounded-[28px] bg-card border border-border text-sm font-medium text-foreground hover:bg-segmented inline-flex items-center justify-between transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <Icon name="healing" size={18} className="text-primary" />
          {es ? 'Qué me ayuda con el dolor' : 'What helps with pain'}
          {pendingCount > 0 && (
            <span className="rounded-full bg-durazno-soft px-2 py-0.5 text-[11px] font-semibold text-durazno-ink">
              {pendingCount} {es ? 'pend.' : 'pending'}
            </span>
          )}
        </span>
        <Icon name="expand_more" size={18} className="text-text-tertiary" />
      </button>
    );
  }

  return (
    <section
      aria-label={es ? 'Qué me ayuda' : 'What helps'}
      className="bg-card border border-border rounded-[28px] p-5 sm:p-6 flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Icon name="healing" size={20} className="text-primary" />
          <div>
            <h3 className="text-base font-semibold text-foreground leading-tight">
              {es ? 'Qué me ayuda' : 'What helps'}
            </h3>
            <p className="text-xs text-muted-foreground">
              {es ? 'El seguimiento posterior es opcional.' : 'Follow-up response is optional.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-xs font-semibold text-muted-foreground hover:text-foreground min-h-9 px-2 cursor-pointer"
        >
          {open ? (es ? 'Ocultar' : 'Hide') : (es ? 'Añadir' : 'Add')}
        </button>
      </div>

      {open && (
        <div className="flex flex-col gap-3.5 pt-1">
          <div>
            <div className="flex items-center justify-between text-sm mb-1">
              <label htmlFor="relief-initial-pain" className="font-semibold text-foreground">
                {es ? 'Intensidad inicial' : 'Initial pain'}
              </label>
              <span className="font-bold tabular-nums text-foreground">{initialPain}/10</span>
            </div>
            <input
              id="relief-initial-pain"
              type="range"
              min={0}
              max={10}
              value={initialPain}
              onChange={(e) => setInitialPain(Number(e.target.value))}
              className="w-full h-9 accent-primary cursor-pointer"
            />
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground mb-1.5">
              {es ? 'Impacto en actividades (opcional)' : 'Impact on activities (optional)'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {INTERFERENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={interference === opt.value}
                  onClick={() => setInterference(interference === opt.value ? undefined : opt.value)}
                  className={chip(interference === opt.value)}
                >
                  {opt[lang]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground mb-1.5">
              {es ? 'Medidas elegidas (puedes combinar varias)' : 'Measures tried (you can combine several)'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {RELIEF_MEASURES.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={measures.includes(m)}
                  onClick={() => toggleMeasure(m)}
                  className={chip(measures.includes(m))}
                >
                  <Icon name={RELIEF_MEASURE_LABELS[m].icon} size={15} />
                  {RELIEF_MEASURE_LABELS[m][lang]}
                </button>
              ))}
            </div>
            {measures.includes('other') && (
              <input
                type="text"
                value={otherNote}
                onChange={(e) => setOtherNote(e.target.value)}
                placeholder={es ? '¿Qué otra medida probaste?' : 'What other measure did you try?'}
                className="mt-2 w-full min-h-10 rounded-xl border border-border bg-secondary px-3 text-sm text-foreground placeholder:text-muted-foreground"
              />
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground mb-1.5">
              {es ? 'Momento' : 'Timing'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {RELIEF_TIMINGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={timing === t}
                  onClick={() => setTiming(t)}
                  className={chip(timing === t)}
                >
                  {RELIEF_TIMING_LABELS[t][lang]}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-secondary/70 p-3.5 flex flex-col gap-2">
            <p className="text-xs font-semibold text-foreground">
              {es ? 'Alivio percibido posterior (opcional)' : 'Perceived relief afterwards (optional)'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PERCEIVED_RELIEF_LEVELS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={perceivedRelief === r}
                  onClick={() => setPerceivedRelief(perceivedRelief === r ? null : r)}
                  className={chip(perceivedRelief === r)}
                >
                  {PERCEIVED_RELIEF_LABELS[r][lang]}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {es
                ? 'Si lo dejas vacío, el episodio quedará marcado como pendiente de evaluación.'
                : 'If left blank, the episode will stay marked as pending follow-up.'}
            </p>
          </div>

          {feedback && (
            <p role="status" className="text-xs font-semibold text-verde-ink">
              {feedback}
            </p>
          )}

          <button
            type="button"
            disabled={measures.length === 0}
            onClick={handleSaveNew}
            className="min-h-11 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors disabled:opacity-40 cursor-pointer"
          >
            {es ? 'Guardar episodio' : 'Save episode'}
          </button>
        </div>
      )}

      {dayEpisodes.length > 0 && (
        <ul className="flex flex-col gap-2 pt-1">
          {dayEpisodes.map((ep) => {
            const pending = isEpisodePending(ep);
            return (
              <li key={ep.id} className="rounded-2xl bg-secondary px-3.5 py-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {ep.measures.map((m) => RELIEF_MEASURE_LABELS[m][lang]).join(' + ')}
                      {ep.measures.length >= 2 && (
                        <span className="ml-2 text-[11px] font-medium text-vino">
                          ({es ? 'combinadas' : 'combined'})
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {es ? `Inicial ${ep.initialPain}/10` : `Initial ${ep.initialPain}/10`} · {RELIEF_TIMING_LABELS[ep.timing][lang]}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {pending ? (
                      <span className="rounded-full bg-durazno-soft px-2.5 py-0.5 text-[11px] font-semibold text-durazno-ink">
                        {es ? 'Pendiente de evaluación' : 'Pending follow-up'}
                      </span>
                    ) : (
                      <span className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-verde-ink">
                        {ep.perceivedRelief ? PERCEIVED_RELIEF_LABELS[ep.perceivedRelief][lang] : `${ep.afterPain}/10`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setEpisodes(deletePainReliefEpisode(userId, ep.id))}
                      aria-label={es ? 'Eliminar episodio' : 'Delete episode'}
                      className="size-8 rounded-full text-muted-foreground hover:text-destructive flex items-center justify-center cursor-pointer"
                    >
                      <Icon name="delete" size={16} />
                    </button>
                  </div>
                </div>
                {pending && (
                  followUpId === ep.id ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {PERCEIVED_RELIEF_LEVELS.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => handleUpdateFollowUp(ep, r, afterPain)}
                          className={chip(false)}
                        >
                          {PERCEIVED_RELIEF_LABELS[r][lang]}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFollowUpId(ep.id)}
                      className="self-start text-xs font-semibold text-vino hover:underline cursor-pointer"
                    >
                      {es ? 'Añadir respuesta posterior' : 'Add follow-up response'}
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

/** Personal Relief Library showing occasions, evaluated vs pending responses, and combined measures. */
export const ReliefLibraryCard: React.FC<{ lang: 'es' | 'en' }> = ({ lang }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [episodes, setEpisodes] = useState<PainReliefEpisode[]>([]);

  useEffect(() => {
    setEpisodes(readPainReliefEpisodes(userId));
  }, [userId]);

  const lib = useMemo(() => buildReliefLibrary(episodes), [episodes]);

  return (
    <section
      aria-label={es ? 'Biblioteca personal de alivio' : 'Personal relief library'}
      className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="size-9 rounded-full bg-secondary text-primary flex items-center justify-center shrink-0">
            <Icon name="local_pharmacy" size={19} />
          </span>
          <div>
            <h2 className="text-foreground font-semibold text-lg leading-tight">
              {es ? 'Biblioteca personal de alivio' : 'Personal relief library'}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {es
                ? 'Ocasiones registradas, respuestas posteriores y medidas combinadas.'
                : 'Logged occasions, follow-up responses, and combined measures.'}
            </p>
          </div>
        </div>
      </div>

      {lib.totalEpisodes === 0 ? (
        <p className="rounded-2xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
          {es
            ? 'Aún no has registrado episodios de dolor con medidas de alivio. Puedes añadirlos desde tu registro diario en «Qué me ayuda».'
            : 'No pain relief episodes logged yet. You can add them from your daily log under "What helps".'}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-secondary p-3">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Episodios' : 'Episodes'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums">{lib.totalEpisodes}</p>
            </div>
            <div className="rounded-2xl bg-secondary p-3">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Evaluados' : 'Evaluated'}</p>
              <p className="text-lg font-semibold text-foreground tabular-nums">{lib.respondedEpisodes}</p>
            </div>
            <div className="rounded-2xl bg-secondary p-3">
              <p className="text-[11px] font-medium text-muted-foreground">{es ? 'Pendientes' : 'Pending'}</p>
              <p className="text-lg font-semibold text-durazno-ink tabular-nums">{lib.pendingEpisodes}</p>
            </div>
          </div>

          <ul className="flex flex-col gap-2">
            {lib.byMeasure.map((item) => (
              <li key={item.measure} className="rounded-2xl bg-secondary/70 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Icon name={RELIEF_MEASURE_LABELS[item.measure].icon} size={17} className="text-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground truncate">
                      {RELIEF_MEASURE_LABELS[item.measure][lang]}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {es
                        ? `${item.respondedCount} evaluadas · ${item.pendingCount} pendientes`
                        : `${item.respondedCount} evaluated · ${item.pendingCount} pending`}
                      {item.combinedCount > 0 && (
                        <span> · {es ? `${item.combinedCount} en combinación` : `${item.combinedCount} combined`}</span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold text-foreground tabular-nums">
                    {item.helpfulCount}/{item.respondedCount}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {es ? 'con alivio' : 'helpful'}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          {lib.combinations.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {es ? 'Medidas combinadas' : 'Combined measures'}
              </h3>
              <ul className="flex flex-col gap-1.5">
                {lib.combinations.map((c) => (
                  <li key={c.key} className="rounded-2xl border border-border bg-secondary/40 px-3.5 py-2 text-xs text-foreground flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {c.measures.map((m) => RELIEF_MEASURE_LABELS[m][lang]).join(' + ')}
                    </span>
                    <span className="text-muted-foreground tabular-nums shrink-0">
                      {es
                        ? `${c.occasions} ${c.occasions === 1 ? 'vez' : 'veces'} · ${c.helpfulCount}/${c.respondedCount} con alivio`
                        : `${c.occasions}× · ${c.helpfulCount}/${c.respondedCount} helpful`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
};
