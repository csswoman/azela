'use client';

import Image from 'next/image';
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { linkBtn, primaryBtn } from '@/components/ui/classes';
import { toISODate } from '@/lib/cycle/cycleEngine';
import {
  buildReliefLibrary, isEpisodePending, PERCEIVED_RELIEF_LABELS, PERCEIVED_RELIEF_LEVELS, readPainReliefEpisodes, RELIEF_MEASURE_LABELS, RELIEF_MEASURES,
  savePainReliefEpisode, type PainReliefEpisode, type ReliefMeasure,
} from '@/lib/cycle/painRelief';
import { useAppStore } from '@/stores/appStore';
import { PainFace } from '../components/logVisuals';
import { boxField, fmtDay, fmtNum, optionPill, Options, sub, title, type Lang } from './shared';

/** Quick answers and the 0 to 10 value each one is saved with. */
const LEVELS = [
  { pain: 0, es: 'Nada', en: 'None' },
  { pain: 3, es: 'Leve', en: 'Mild' },
  { pain: 5, es: 'Moderado', en: 'Moderate' },
  { pain: 8, es: 'Fuerte', en: 'Strong' },
];
const PENDING_SHOWN = 3;

/** Notes what is being tried against today's pain, asks later if it worked, and keeps what has helped. */
export const ReliefCard: React.FC<{ lang: Lang; className?: string }> = ({ lang, className = '' }) => {
  const es = lang === 'es';
  const userId = useAppStore((s) => s.user?.id ?? null);
  const [episodes, setEpisodes] = useState<PainReliefEpisode[]>([]);
  const [pain, setPain] = useState<number | null>(null);
  const [measures, setMeasures] = useState<ReliefMeasure[]>([]);
  const [other, setOther] = useState('');
  const [saved, setSaved] = useState(false);
  useEffect(() => { setEpisodes(readPainReliefEpisodes(userId)); }, [userId]);
  const lib = useMemo(() => buildReliefLibrary(episodes), [episodes]);
  const pending = episodes.filter(isEpisodePending);
  const names = (list: ReliefMeasure[], note?: string) => {
    const words = list.map((m, i) => { const w = (m === 'other' && note?.trim()) || RELIEF_MEASURE_LABELS[m][lang]; return i ? w.toLowerCase() : w; });
    return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${es ? 'y' : 'and'} ${words.at(-1)}`;
  };

  const choose = (level: number) => { setPain(pain === level ? null : level); setSaved(false); };
  const save = () => {
    if (!pain || !measures.length) return;
    setEpisodes(savePainReliefEpisode(userId, {
      id: `pr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, date: toISODate(new Date()), initialPain: pain, measures,
      otherNote: measures.includes('other') ? other : undefined, timing: 'during', perceivedRelief: null, afterPain: null, createdAt: new Date().toISOString(),
    }));
    setPain(null); setMeasures([]); setOther(''); setSaved(true);
  };

  return (
    <section className={`flex min-w-0 flex-col rounded-card bg-rosa-soft p-5 sm:p-6 ${className}`} aria-labelledby="relief-title">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1 self-center">
          <h2 id="relief-title" className="text-2xl font-semibold leading-[1.15] tracking-[-0.025em] text-foreground text-balance">{es ? '¿Te duele algo hoy?' : 'Any pain today?'}</h2>
          <p role="status" className="mt-1.5 text-sm text-foreground text-pretty">
            {pain === 0 ? (es ? 'Qué bien. No hace falta anotar nada más.' : 'Good. There is nothing else to log.')
              : saved ? (es ? 'Guardado. Cuando pase un rato, cuéntanos abajo si te ayudó.' : 'Saved. In a while, tell us below if it helped.')
                : es ? 'Anota qué pruebas y luego si te ayudó. Así sabrás qué te sirve a ti.' : 'Note what you try and later if it helped, so you learn what works for you.'}
          </p>
        </div>
        <Image src="/cycle/woman-pillow.webp" alt="" loading="eager" width={465} height={560} className="-mt-2 h-[150px] w-auto shrink-0 lg:h-[180px]" />
      </div>

      <div role="group" aria-label={es ? 'Nivel de dolor' : 'Pain level'} className="grid grid-cols-4 gap-2">
        {LEVELS.map((l) => (
          <button key={l.pain} type="button" aria-pressed={pain === l.pain} onClick={() => choose(l.pain)}
            className={`flex min-h-[84px] min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[20px] text-[13px] tracking-[-0.01em] transition-colors focus-visible:outline-2 focus-visible:outline-primary sm:text-sm ${pain === l.pain ? 'bg-foreground font-semibold text-background' : 'bg-card font-medium text-foreground hover:bg-segmented'}`}>
            <PainFace pain={l.pain} filled={pain === l.pain} className="size-8" />{l[lang]}
          </button>
        ))}
      </div>

      {!!pain && (
        <div className="mt-4 flex flex-col gap-3">
          <Options label={es ? '¿Qué estás probando?' : 'What are you trying?'} hint={es ? 'Puedes elegir varias.' : 'You can pick several.'}>
            {RELIEF_MEASURES.map((m) => {
              const on = measures.includes(m);
              return <button key={m} type="button" aria-pressed={on} onClick={() => setMeasures(on ? measures.filter((x) => x !== m) : [...measures, m])} className={optionPill(on, true)}><Icon name={RELIEF_MEASURE_LABELS[m].icon} size={18} />{RELIEF_MEASURE_LABELS[m][lang]}</button>;
            })}
          </Options>
          {measures.includes('other') && <input type="text" value={other} maxLength={160} onChange={(e) => setOther(e.target.value)} aria-label={es ? 'Otra medida' : 'Other measure'} placeholder={es ? '¿Qué otra medida probaste?' : 'What other measure did you try?'} className={`${boxField} !mt-0`} />}
          {pain >= 7 && <p className="text-sm text-foreground text-pretty"><b className="font-semibold">{es ? 'Busca atención médica' : 'Get medical care'}</b> {es ? 'si el dolor es distinto al habitual, no cede o viene con fiebre, desmayo o sangrado muy abundante.' : 'if the pain is different from usual, does not ease, or comes with fever, fainting or very heavy bleeding.'}</p>}
          <button type="button" disabled={!measures.length} onClick={save} className={`${primaryBtn} self-start`}>{es ? `Guardar, dolor ${pain}/10` : `Save, pain ${pain}/10`}</button>
        </div>
      )}

      <div className="mt-4 flex flex-1 flex-col gap-4 rounded-[20px] bg-card p-4">
        <div>
          <h3 className={title.replace('text-xl', 'text-lg')}>{es ? 'Lo que te ha ayudado' : 'What has helped you'}</h3>
          <p className={sub}>{!lib.totalEpisodes
            ? (es ? 'Aquí aparecerá cada medida que pruebes y cuánto te alivió, también lo que anotes en «Qué me ayuda» del registro diario.' : 'Every measure you try and how much it helped will show here, including what you add under "What helps" in the daily log.')
            : es ? `${lib.totalEpisodes} ${lib.totalEpisodes === 1 ? 'episodio' : 'episodios'}: ${lib.respondedEpisodes} ${lib.respondedEpisodes === 1 ? 'evaluado' : 'evaluados'} y ${lib.pendingEpisodes} por evaluar.` : `${lib.totalEpisodes} ${lib.totalEpisodes === 1 ? 'episode' : 'episodes'}: ${lib.respondedEpisodes} evaluated and ${lib.pendingEpisodes} pending.`}</p>
        </div>
        {pending.slice(0, PENDING_SHOWN).map((e) => (
          <div key={e.id} className="rounded-[20px] bg-durazno-soft p-3">
            <p className="text-[15px] font-semibold text-foreground [overflow-wrap:anywhere]">{es ? `¿Te ayudó? ${names(e.measures, e.otherNote)}` : `Did it help? ${names(e.measures, e.otherNote)}`}</p>
            <p className="mb-2 text-[13px] text-muted-foreground">{fmtDay(e.date, lang)}, {es ? 'dolor' : 'pain'} {e.initialPain}/10</p>
            <div role="group" aria-label={es ? 'Alivio' : 'Relief'} className="flex flex-wrap gap-1.5">
              {PERCEIVED_RELIEF_LEVELS.map((r) => <button key={r} type="button" onClick={() => setEpisodes(savePainReliefEpisode(userId, { ...e, perceivedRelief: r }))} className="min-h-11 cursor-pointer rounded-full bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-segmented">{PERCEIVED_RELIEF_LABELS[r][lang]}</button>)}
            </div>
          </div>
        ))}
        {pending.length > PENDING_SHOWN && <a href="/log" className={linkBtn}>{es ? `Ver los otros ${pending.length - PENDING_SHOWN} en el registro diario` : `See the other ${pending.length - PENDING_SHOWN} in the daily log`}</a>}
        {lib.byMeasure.length > 0 && (
          <ul className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
            {lib.byMeasure.map((m) => (
              <li key={m.measure} className="flex items-center gap-3">
                <ProgressRing value={m.helpfulCount} goal={m.respondedCount} stroke="stroke-verde" track="stroke-border-separator" width={10} className="size-[52px]"><Icon name={RELIEF_MEASURE_LABELS[m.measure].icon} size={20} className="text-vino" /></ProgressRing>
                <div className="min-w-0 text-[13px] leading-snug text-muted-foreground">
                  <p className="text-[15px] font-semibold text-foreground">{RELIEF_MEASURE_LABELS[m.measure][lang]}</p>
                  <p>{m.respondedCount ? (es ? `Alivió ${m.helpfulCount} de ${m.respondedCount} veces` : `Helped ${m.helpfulCount} of ${m.respondedCount} times`) : es ? 'Sin evaluar todavía' : 'Not evaluated yet'}{m.avgPainDrop !== null && (es ? `, ${fmtNum(m.avgPainDrop, lang)} puntos menos` : `, ${fmtNum(m.avgPainDrop, lang)} points less`)}</p>
                  {(m.pendingCount > 0 || m.combinedCount > 0) && <p>{[m.pendingCount > 0 && `${m.pendingCount} ${es ? 'por evaluar' : 'pending'}`, m.combinedCount > 0 && `${m.combinedCount} ${es ? 'en combinación' : 'combined'}`].filter(Boolean).join(', ')}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
        {lib.combinations.length > 0 && (
          <div>
            <h4 className="mb-2 text-[15px] font-semibold text-foreground">{es ? 'Medidas combinadas' : 'Combined measures'}</h4>
            <ul className="flex flex-wrap gap-2">
              {lib.combinations.map((c) => (
                <li key={c.key} className="flex min-w-0 items-center gap-2.5 rounded-[20px] bg-secondary px-3 py-2">
                  <span aria-hidden="true" className="flex shrink-0 -space-x-1.5">{c.measures.map((m) => <span key={m} className="grid size-8 place-items-center rounded-full border-2 border-secondary bg-card text-vino"><Icon name={RELIEF_MEASURE_LABELS[m].icon} size={16} /></span>)}</span>
                  <span className="min-w-0 text-[13px] leading-tight text-muted-foreground"><b className="block text-sm font-semibold text-foreground">{names(c.measures)}</b>{es ? `${c.occasions} ${c.occasions === 1 ? 'vez' : 'veces'}, alivió ${c.helpfulCount} de ${c.respondedCount}` : `${c.occasions} ${c.occasions === 1 ? 'time' : 'times'}, helped ${c.helpfulCount} of ${c.respondedCount}`}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};
