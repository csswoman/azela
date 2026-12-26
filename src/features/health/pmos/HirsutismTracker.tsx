'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { Icon } from '@/components/ui/Icon';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, primaryBtn } from '@/components/ui/classes';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { supabase } from '@/lib/supabase';
import { toLocalISO } from '@/lib/medications/schedule';
import { FG_AREAS, FG_THRESHOLD, fgAreaWord, fgTotal, fgTotalWord, type FGArea } from '@/lib/pmos/wellbeing';
import { BodySilhouette } from '../components/body/BodySilhouette';
import { CardHead, capitalize, fmtShort, lastMonths, monthName, type Lang } from './ui';
import { PointChart } from './visuals';

interface Row { id: string; date: string; scores: Partial<Record<FGArea, number>>; total: number }
type Side = 'front' | 'back';

/** Where each zone sits on the figure, and the side and height of its button. In zone order. */
const SPOTS: { key: FGArea; side: Side; x: number; y: number; label: 'left' | 'right'; top: number }[] = [
  { key: 'upper_lip', side: 'front', x: 170, y: 51, label: 'left', top: 44 },
  { key: 'chin', side: 'front', x: 170, y: 66, label: 'right', top: 60 },
  { key: 'chest', side: 'front', x: 170, y: 154, label: 'left', top: 146 },
  { key: 'upper_abdomen', side: 'front', x: 170, y: 192, label: 'right', top: 244 },
  { key: 'lower_abdomen', side: 'front', x: 170, y: 236, label: 'left', top: 246 },
  { key: 'upper_arm', side: 'front', x: 233, y: 166, label: 'right', top: 156 },
  { key: 'thigh', side: 'front', x: 199, y: 318, label: 'right', top: 338 },
  { key: 'upper_back', side: 'back', x: 170, y: 144, label: 'left', top: 144 },
  { key: 'lower_back', side: 'back', x: 170, y: 218, label: 'right', top: 222 },
];
const BOX = { w: 340, h: 380 };
const SKIN = 'color-mix(in oklab, var(--rosa) 38%, var(--card))';
/** Hairs drawn on the sample of each score. */
const HAIRS = [0, 4, 9, 16, 26];
const hairPath = (n: number) => Array.from({ length: n }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / n) * 17, a = i * 2.4;
  return `M${(30 + r * Math.cos(a)).toFixed(1)} ${(35 + r * Math.sin(a)).toFixed(1)}q1-5 4-9`;
}).join('');

/** Shorter names for the figure. */
const SHORT: Partial<Record<FGArea, { es: string; en: string }>> = { upper_arm: { es: 'Brazos', en: 'Arms' } };

const T = {
  es: {
    title: 'Vello corporal', helpLabel: 'Ayuda sobre la escala de vello', sub: 'Escala Ferriman-Gallwey, una vez al mes. Puntúa el vello grueso y oscuro antes de depilarte.',
    help: `Puntúa cada zona de 0 (nada) a 4 (mucho), como estaría sin depilar. Un total de ${FG_THRESHOLD} o más suele considerarse hirsutismo (el punto de corte varía según el origen étnico). Los tratamientos tardan unos 6 meses en notarse.`,
    side: 'Lado del cuerpo', front: 'Frente', back: 'Espalda', none: 'Nada', lots: 'Mucho', auto: 'Al elegir, pasa sola a la siguiente zona.', last: 'Es la última zona. Ya puedes guardar.',
    of: (m: string) => `de 36 en ${m}`, chart: 'Tu puntaje de los últimos meses', compare: 'Compárate contigo misma, no es un diagnóstico.', next: 'El próximo mes verás tu línea aquí.',
    save: 'Guardar evaluación', update: 'Actualizar evaluación', saving: 'Guardando…', saved: 'Evaluación guardada.', score: 'puntaje', of4: (n: number) => `${n} de 4`,
    above: `Un total de ${FG_THRESHOLD} o más suele considerarse hirsutismo. Lo importante es tu tendencia.`,
    helpPlain: 'Elige en cada zona el dibujo que más se parezca, como estaría sin depilar. Los tratamientos tardan unos meses en notarse.',
    inMonth: (m: string) => `en ${m}`, chartPlain: 'Tu evolución de los últimos meses',
    abovePlain: 'Tu evaluación está en el nivel que suele considerarse hirsutismo. Lo importante es tu tendencia.',
    error: 'No se pudo guardar. Revisa tu conexión.',
    alreadySaved: (m: string, d: string) => `Ya guardaste tu evaluación de ${m} el ${d}. Si guardas de nuevo, se actualiza esa misma.`,
    prefilled: (d: string) => `Empieza con tus puntajes del ${d}. Cambia solo las zonas que notes distintas.`,
  },
  en: {
    title: 'Body hair', helpLabel: 'About the hair scale', sub: 'Ferriman-Gallwey scale, once a month. Score coarse dark hair before removing it.',
    help: `Score each area from 0 (none) to 4 (a lot), as it would be without hair removal. A total of ${FG_THRESHOLD} or more is usually considered hirsutism (the cut-off varies by ethnicity). Treatments take about 6 months to show.`,
    side: 'Side of the body', front: 'Front', back: 'Back', none: 'None', lots: 'A lot', auto: 'Choosing a score moves on to the next area.', last: 'This is the last area. You can save now.',
    of: (m: string) => `of 36 in ${m}`, chart: 'Your score over the last months', compare: 'Compare with yourself; it is not a diagnosis.', next: 'Next month you will see your line here.',
    save: 'Save assessment', update: 'Update assessment', saving: 'Saving…', saved: 'Assessment saved.', score: 'score', of4: (n: number) => `${n} of 4`,
    above: `A total of ${FG_THRESHOLD} or more is usually considered hirsutism. What matters is your trend.`,
    helpPlain: 'For each area choose the drawing that looks most like yours, as it would be without hair removal. Treatments take a few months to show.',
    inMonth: (m: string) => `in ${m}`, chartPlain: 'Your last months',
    abovePlain: 'Your assessment is at the level usually considered hirsutism. What matters is your trend.',
    error: 'Could not save. Check your connection.',
    alreadySaved: (m: string, d: string) => `You already saved your ${m} assessment on ${d}. Saving again updates that one.`,
    prefilled: (d: string) => `Starts with your scores from ${d}. Only change the areas you notice are different.`,
  },
};

/** Monthly modified Ferriman-Gallwey self-assessment on a body map, prefilled with the last one. */
export const HirsutismTracker: React.FC<{ lang: Lang; className?: string }> = ({ lang, className = '' }) => {
  const t = T[lang];
  const { hideNumbers } = useDisplayPrefs();
  const areaText = (v: number) => (hideNumbers ? fgAreaWord(v, lang) : t.of4(v));
  const today = toLocalISO(new Date());
  const thisMonth = today.slice(0, 7);
  const [rows, setRows] = useState<Row[]>([]);
  const [scores, setScores] = useState<Partial<Record<FGArea, number>>>({});
  const [zone, setZone] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return;
    const { data, error: err } = await supabase.from('hirsutism_scores').select('*').eq('user_id', session.user.id).order('date', { ascending: true });
    if (err) return;
    const list = ((data as Row[]) ?? []).map((r) => ({ ...r, date: String(r.date).slice(0, 10) }));
    setRows(list);
    setScores((prev) => (Object.keys(prev).length ? prev : list.at(-1)?.scores ?? {}));
  }, []);
  useEffect(() => { load(); }, [load]);

  const total = fgTotal(scores);
  const current = [...rows].reverse().find((r) => r.date.startsWith(thisMonth)) ?? null;
  const months = lastMonths(today, 4);
  const byMonth = months.map((m) => {
    if (m === thisMonth) return { m, value: total, current: true };
    const row = [...rows].reverse().find((r) => r.date.startsWith(m));
    return { m, value: row ? row.total : null, current: false };
  });

  const save = async () => {
    setSaving(true); setStatus('idle');
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) { setSaving(false); return; }
    // One assessment per month: a second save in the same month updates it.
    const { error: err } = current
      ? await supabase.from('hirsutism_scores').update({ date: today, scores, total }).eq('id', current.id)
      : await supabase.from('hirsutism_scores').insert({ user_id: session.user.id, date: today, scores, total });
    setSaving(false);
    setStatus(err ? 'error' : 'saved');
    if (!err) {
      await load();
      window.dispatchEvent(new Event('cyclesync:records-refreshed'));
    }
  };

  const spot = SPOTS[zone];
  const side = spot.side;
  const spots = SPOTS.map((s, i) => ({ ...s, i, value: scores[s.key] ?? 0 })).filter((s) => s.side === side);
  const name = (key: FGArea) => FG_AREAS.find((a) => a.key === key)![lang];
  const pick = (value: number) => {
    setScores({ ...scores, [spot.key]: value });
    setStatus('idle');
    if (zone < SPOTS.length - 1) setZone(zone + 1);
  };
  const known = byMonth.flatMap((b, i) => (b.value == null ? [] : [{ ...b, value: b.value, x: 0.05 + (i / (byMonth.length - 1)) * 0.9 }]));

  return (
    <section aria-labelledby="pmos-hair" className={`${card} flex flex-col gap-4 ${className}`}>
      <CardHead id="pmos-hair" title={<>{t.title}<InfoTooltip label={t.helpLabel}>{hideNumbers ? t.helpPlain : t.help}</InfoTooltip></>} note={t.sub} />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <SegmentedControl<Side> label={t.side} value={side} onChange={(v) => setZone(SPOTS.findIndex((s) => s.side === v))} options={[{ id: 'front', label: t.front }, { id: 'back', label: t.back }]} />
          <div className="relative m-auto w-full max-w-[380px]" style={{ aspectRatio: `${BOX.w} / ${BOX.h}` }}>
            <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} aria-hidden="true" className="absolute inset-0 size-full">
              <g transform="translate(-6 60) scale(.8)"><BodySilhouette fill={SKIN} /></g>
              <ellipse cx="170" cy="40" rx="24" ry="31" fill={SKIN} />
              {side === 'back' && <path d="M170 104V236" className="stroke-card" strokeWidth="2.5" strokeLinecap="round" opacity=".6" />}
              {spots.map((s) => <path key={s.key} d={`M${s.label === 'left' ? 88 : 252} ${s.top}L${s.x} ${s.y}`} className="stroke-foreground" strokeWidth="1.2" opacity=".45" />)}
              {spots.map((s) => <circle key={s.key} cx={s.x} cy={s.y} r={(s.y < 80 ? 5 : 6) + s.value * 1.5} className={`stroke-foreground ${s.value ? 'fill-rosa' : 'fill-card'}`} strokeWidth={s.i === zone ? 3.5 : 1.5} />)}
            </svg>
            {spots.map((s) => {
              const on = s.i === zone;
              return (
                <button key={s.key} type="button" aria-pressed={on} aria-label={`${name(s.key)}: ${areaText(s.value)}`} onClick={() => setZone(s.i)} style={{ top: `${(s.top / BOX.h) * 100}%` }}
                  className={`absolute flex min-h-11 w-[25%] -translate-y-4 flex-col gap-0.5 rounded-xl text-[13px] font-semibold leading-tight text-foreground cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${s.label === 'left' ? 'left-0 items-start text-left' : 'right-0 items-end text-right'}`}>
                  <span className={`grid h-8 ${hideNumbers ? 'px-2.5' : 'w-8'} place-items-center rounded-full text-sm tabular-nums ${s.value ? 'bg-rosa text-white dark:text-[#2A1A22]' : 'bg-secondary'} ${on ? 'outline outline-2 outline-offset-2 outline-foreground' : ''}`}>{hideNumbers ? fgAreaWord(s.value, lang) : s.value}</span>
                  {SHORT[s.key]?.[lang] ?? name(s.key)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="rounded-3xl bg-rosa-soft p-4">
            <h3 aria-live="polite" className="text-base font-semibold text-foreground">{name(spot.key)}</h3>
            <div role="group" aria-label={`${name(spot.key)}: ${t.score}`} className="mt-3 grid grid-cols-5 gap-1.5">
              {HAIRS.map((n, v) => {
                const on = (scores[spot.key] ?? 0) === v;
                return (
                  <button key={v} type="button" aria-pressed={on} aria-label={areaText(v)} onClick={() => pick(v)}
                    className={`flex flex-col items-center gap-1 rounded-[18px] p-1 pb-1.5 text-base font-semibold tabular-nums transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-foreground text-background' : 'text-foreground hover:bg-card'}`}>
                    <svg viewBox="0 0 60 60" aria-hidden="true" fill="none" className="w-full max-w-14"><circle cx="30" cy="30" r="28" fill={SKIN} /><path d={hairPath(n)} stroke="light-dark(#2A1A22, #F6EEF3)" strokeWidth="1.8" strokeLinecap="round" /></svg>
                    {!hideNumbers && v}
                  </button>
                );
              })}
            </div>
            <p aria-hidden="true" className="mt-1.5 flex justify-between text-[13px] text-muted-foreground"><span>{t.none}</span><span>{t.lots}</span></p>
            <p className="mt-2 text-sm text-muted-foreground">{zone === SPOTS.length - 1 ? t.last : t.auto}</p>
          </div>
          <div>
            <p className="text-foreground"><b className={`font-semibold tabular-nums ${hideNumbers ? 'text-2xl tracking-tight' : 'text-[44px] leading-none tracking-[-0.05em]'}`}>{hideNumbers ? fgTotalWord(total, lang) : total}</b> <span className="ml-1 text-muted-foreground">{(hideNumbers ? t.inMonth : t.of)(monthName(today, lang))}</span></p>
            <PointChart label={hideNumbers ? t.chartPlain : t.chart} min={0} max={Math.max(12, ...known.map((k) => k.value)) + 2} height={100} ticks={hideNumbers ? [] : [0]}
              series={[{ id: 'score', tone: 'rosa', filled: true, points: known.map((k) => ({ x: k.x, y: k.value, text: hideNumbers ? '' : String(k.value), show: true, open: k.current, label: `${monthName(k.m, lang)}: ${hideNumbers ? fgTotalWord(k.value, lang) : k.value}` })) }]}
              xLabels={byMonth.map((b, i) => ({ x: 0.05 + (i / (byMonth.length - 1)) * 0.9, text: capitalize(monthName(b.m, lang, 'short')) }))} />
            <p className="mt-2 text-sm text-muted-foreground text-pretty">{known.length < 2 && `${t.next} `}{total >= FG_THRESHOLD && `${hideNumbers ? t.abovePlain : t.above} `}{t.compare}</p>
          </div>
          <div className="mt-auto flex flex-col gap-2">
            <button type="button" onClick={save} disabled={saving} className={`${primaryBtn} w-full`}>{saving ? t.saving : current ? t.update : t.save}</button>
            {status === 'saved' && <p role="status" className="flex items-center gap-1.5 text-sm text-verde-ink"><Icon name="check_circle" size={18} />{t.saved}</p>}
            {status === 'error' && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
            {status !== 'saved' && (current
              ? <p className="text-sm text-muted-foreground text-pretty">{t.alreadySaved(monthName(today, lang), fmtShort(current.date, lang, false))}</p>
              : rows.length > 0 && <p className="text-sm text-muted-foreground text-pretty">{t.prefilled(fmtShort(rows.at(-1)!.date, lang))}</p>)}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HirsutismTracker;
