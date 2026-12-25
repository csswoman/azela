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
import { field, linkBtn, primaryBtn } from '@/components/ui/classes';
import { cardTitle, Choice, focusRing, PainFace, PainSlider } from './components/logVisuals';

/** What is left of the pain at each answer, in percent of the circle. */
const PAIN_LEFT: Record<PerceivedRelief, number> = { none: 92, a_little: 70, moderate: 48, a_lot: 24, resolved: 0 };

/** Five circles that empty as the relief grows. */
const ReliefScale: React.FC<{ lang: 'es' | 'en'; label: string; value: PerceivedRelief | null; onChange: (r: PerceivedRelief) => void }> = ({ lang, label, value, onChange }) => (
  <div role="group" aria-label={label} className="grid grid-cols-5 gap-0.5">
    {PERCEIVED_RELIEF_LEVELS.map((r) => (
      <button key={r} type="button" aria-pressed={value === r} onClick={() => onChange(r)}
        className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 text-xs sm:text-[13px] leading-[1.15] tracking-[-0.02em] transition-colors ${focusRing} ${value === r ? 'bg-verde-soft font-semibold text-verde-ink' : 'font-medium text-foreground hover:bg-secondary'}`}>
        <span className="grid size-[46px] place-items-center rounded-full border-2 border-rosa/40"><span className="rounded-full bg-rosa" style={{ width: `${PAIN_LEFT[r]}%`, height: `${PAIN_LEFT[r]}%` }} /></span>
        {PERCEIVED_RELIEF_LABELS[r][lang]}
      </button>
    ))}
  </div>
);

/** Height of each moment on the pain curve, in a 92 px tall drawing. */
const TIMING_Y: Record<ReliefTiming, number> = { before: 78, onset: 50, during: 16, after: 52 };
const PAIN_CURVE = 'M0 80C8 80 8 79 12.5 78C25 75 28 60 37.5 50C48 38 54 16 62.5 16C73 16 78 44 87.5 52C93 57 96 60 100 62';

const newId = () => `pr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

interface PainReliefLoggerProps {
  date: string;
  lang: 'es' | 'en';
  /** Shows the form without asking. Otherwise a button opens it. */
  alwaysOpen?: boolean;
}

/** Episode logger ("Qué me ayuda") for DailyLog. Follow-up is strictly optional. */
export const PainReliefLoggerCard: React.FC<PainReliefLoggerProps> = ({
  date,
  lang,
  alwaysOpen = false,
}) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [episodes, setEpisodes] = useState<PainReliefEpisode[]>([]);
  const [open, setOpen] = useState(false);
  const [initialPain, setInitialPain] = useState(5);
  const [interference, setInterference] = useState<InterferenceLevel | undefined>(undefined);
  const [measures, setMeasures] = useState<ReliefMeasure[]>([]);
  const [otherNote, setOtherNote] = useState('');
  const [timing, setTiming] = useState<ReliefTiming>('during');
  const [perceivedRelief, setPerceivedRelief] = useState<PerceivedRelief | null>(null);
  const [afterPain, setAfterPain] = useState<number | null>(null);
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
  };

  const dayEpisodes = useMemo(() => episodes.filter((e) => e.date === date), [episodes, date]);
  const pendingCount = useMemo(() => episodes.filter(isEpisodePending).length, [episodes]);

  const showForm = alwaysOpen || open;
  const heading = es ? 'Qué me ayuda con el dolor' : 'What helps with pain';

  if (!showForm && dayEpisodes.length === 0) {
    return (
      <button type="button" onClick={() => setOpen(true)}
        className={`flex min-h-[72px] w-full cursor-pointer items-center gap-3.5 rounded-card bg-card py-3 pl-3.5 pr-5 text-left transition-colors hover:bg-segmented ${focusRing}`}>
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-lila text-white dark:text-[#2A1A22]"><Icon name="healing" size={22} /></span>
        <span className="min-w-0 flex-1 font-semibold leading-tight text-foreground">
          {heading}
          <small className="mt-0.5 block text-[13px] font-normal text-muted-foreground">
            {pendingCount > 0
              ? (es ? `${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'} de evaluación` : `${pendingCount} pending follow-up`)
              : (es ? 'Lo que probaste y si funcionó' : 'What you tried and if it worked')}
          </small>
        </span>
        <Icon name="add" size={20} className="text-muted-foreground" />
      </button>
    );
  }

  const h3 = 'mb-2.5 text-base font-semibold text-foreground';
  const optional = (text: string) => <span className="text-sm font-normal text-muted-foreground">{text}</span>;

  return (
    <section aria-label={heading} className="flex flex-col gap-5 rounded-card bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className={`${cardTitle}`}>{heading}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{es ? 'Anota qué probaste. Puedes contar después si funcionó.' : 'Note what you tried. You can say later if it worked.'}</p>
        </div>
        {!alwaysOpen && (
          <button type="button" onClick={() => setOpen((v) => !v)} className={`${linkBtn} -mt-2.5 shrink-0`}>{open ? (es ? 'Ocultar' : 'Hide') : (es ? 'Añadir' : 'Add')}</button>
        )}
      </div>

      {dayEpisodes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {dayEpisodes.map((ep) => {
            const pending = isEpisodePending(ep);
            const names = ep.measures.map((m) => (m === 'other' && ep.otherNote?.trim()) || RELIEF_MEASURE_LABELS[m][lang]).join(' + ');
            const impact = INTERFERENCE_OPTIONS.find((o) => o.value === ep.interference);
            return (
              <li key={ep.id} className="flex flex-col gap-2.5 rounded-3xl bg-secondary p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm text-muted-foreground">
                    <p className="text-[15px] font-semibold text-foreground">{names}</p>
                    <p>{es ? 'Inicial' : 'Initial'} {ep.initialPain}/10, {RELIEF_TIMING_LABELS[ep.timing][lang].toLowerCase()}{impact && `. ${es ? 'Impacto' : 'Impact'}: ${impact[lang].toLowerCase()}`}</p>
                    <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${pending ? 'bg-durazno-soft text-durazno-ink' : 'bg-verde-soft text-verde-ink'}`}>
                      {pending ? (es ? 'Pendiente de evaluación' : 'Pending follow-up') : ep.perceivedRelief ? PERCEIVED_RELIEF_LABELS[ep.perceivedRelief][lang] : `${ep.afterPain}/10`}
                    </span>
                  </div>
                  <button type="button" onClick={() => setEpisodes(deletePainReliefEpisode(userId, ep.id))} aria-label={`${es ? 'Eliminar episodio' : 'Delete episode'}: ${names}`}
                    className={`-mr-1.5 -mt-1.5 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-destructive ${focusRing}`}>
                    <Icon name="delete" size={18} />
                  </button>
                </div>
                {pending && <ReliefScale lang={lang} label={es ? '¿Funcionó?' : 'Did it work?'} value={null} onChange={(r) => handleUpdateFollowUp(ep, r, ep.afterPain ?? null)} />}
              </li>
            );
          })}
        </ul>
      )}

      {showForm && (
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          <div>
            <h3 className={h3}><label htmlFor="relief-initial-pain">{es ? 'Intensidad inicial' : 'Initial pain'}</label></h3>
            <div className="flex items-center gap-4">
              <PainFace pain={initialPain} className="size-20 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[34px] font-semibold leading-none tracking-[-0.04em] text-foreground tabular-nums">{initialPain}<small className="text-base font-medium tracking-normal text-muted-foreground"> {es ? 'de 10' : 'of 10'}</small></p>
                <PainSlider id="relief-initial-pain" value={initialPain} onChange={setInitialPain} className="[&::-webkit-slider-runnable-track]:!bg-border-separator [&::-moz-range-track]:bg-border-separator" />
              </div>
            </div>
          </div>

          <div>
            <h3 className={h3}>{es ? 'Impacto en actividades' : 'Impact on activities'} {optional(es ? 'opcional' : 'optional')}</h3>
            <Choice label={es ? 'Impacto en actividades' : 'Impact on activities'} value={interference} options={INTERFERENCE_OPTIONS.map((o) => ({ id: o.value, label: o[lang] }))}
              onChange={(v) => setInterference(interference === v ? undefined : v)} />
          </div>

          <div className="lg:col-span-2">
            <h3 className={h3}>{es ? '¿Qué probaste?' : 'What did you try?'} {optional(es ? 'puedes combinar varias' : 'you can combine several')}</h3>
            <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
              {RELIEF_MEASURES.map((m) => {
                const on = measures.includes(m);
                return (
                  <button key={m} type="button" aria-pressed={on} onClick={() => toggleMeasure(m)}
                    className={`flex min-h-[92px] min-w-0 cursor-pointer flex-col justify-between gap-3 rounded-[20px] p-2.5 text-left text-[13px] sm:p-3 sm:text-sm leading-[1.15] tracking-[-0.01em] transition-colors ${focusRing} ${on ? 'bg-[#A3164F] font-semibold text-white dark:bg-rosa dark:text-[#2A1A22]' : 'bg-secondary font-medium text-foreground hover:bg-segmented'}`}>
                    <Icon name={RELIEF_MEASURE_LABELS[m].icon} size={28} className={on ? '' : 'text-vino'} />
                    {RELIEF_MEASURE_LABELS[m][lang]}
                  </button>
                );
              })}
            </div>
            {measures.includes('other') && (
              <input type="text" value={otherNote} onChange={(e) => setOtherNote(e.target.value)} aria-label={es ? 'Otra medida' : 'Other measure'}
                placeholder={es ? '¿Qué otra medida probaste?' : 'What other measure did you try?'} className={`${field} mt-2`} />
            )}
          </div>

          <div>
            <h3 className={h3}>{es ? '¿En qué momento?' : 'When?'}</h3>
            <div role="group" aria-label={es ? 'Momento' : 'Timing'} className="relative grid grid-cols-4">
              <svg viewBox="0 0 100 92" preserveAspectRatio="none" aria-hidden="true" fill="none" className="pointer-events-none absolute inset-x-0 top-0 h-[92px] w-full">
                <path d={`${PAIN_CURVE}V92H0Z`} className="fill-rosa-soft" />
                <path d={PAIN_CURVE} strokeWidth="3" vectorEffect="non-scaling-stroke" className="stroke-rosa" />
              </svg>
              {RELIEF_TIMINGS.map((tm) => {
                const on = timing === tm;
                return (
                  <button key={tm} type="button" aria-pressed={on} onClick={() => setTiming(tm)}
                    className={`relative min-h-[134px] cursor-pointer content-start rounded-2xl px-1 pt-[98px] text-center text-sm leading-[1.15] ${focusRing} ${on ? 'font-semibold text-foreground' : 'font-medium text-muted-foreground hover:text-foreground'}`}>
                    <span aria-hidden="true" style={{ top: TIMING_Y[tm] }} className={`absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-rosa ${on ? 'size-7 bg-rosa outline outline-[5px] outline-rosa/25' : 'size-[18px] border-[3px] bg-card'}`} />
                    {RELIEF_TIMING_LABELS[tm][lang]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className={h3}>{es ? '¿Te alivió?' : 'Did it help?'} {optional(es ? 'opcional' : 'optional')}</h3>
            <ReliefScale lang={lang} label={es ? 'Alivio percibido' : 'Perceived relief'} value={perceivedRelief} onChange={(r) => setPerceivedRelief(perceivedRelief === r ? null : r)} />
            <p className="mt-2 text-sm text-muted-foreground">{es ? 'Si lo dejas vacío, queda pendiente de evaluación.' : 'If left blank, it stays pending follow-up.'}</p>
          </div>

          <div className="lg:col-span-2">
            {feedback && <p role="status" className="mb-2 text-sm font-semibold text-verde-ink">{feedback}</p>}
            <button type="button" disabled={measures.length === 0} onClick={handleSaveNew} className={`${primaryBtn} w-full`}>
              {measures.length ? (es ? 'Guardar episodio' : 'Save episode') : (es ? 'Elige qué probaste para guardar' : 'Pick what you tried to save')}
            </button>
          </div>
        </div>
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
