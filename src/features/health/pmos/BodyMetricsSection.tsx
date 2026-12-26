'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePMOSMetrics, type MetricPatch } from '@/hooks/usePMOSMetrics';
import {
  bloodPressureCategory, homaIr, waistHipRatio, WHR_RISK_THRESHOLD, type GlucoseContext, type PMOSMetricEntry,
} from '@/lib/pmos/metrics';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { MEAL_SLOTS, type MealSlot } from '@/lib/planner/week';
import { buildMealColumns, type MealSelection } from '@/lib/pmos/mealGlucoseEntry';
import { normalizeMealLabel } from '@/lib/pmos/mealGlucose';
import { useMealAnalyses, type SavedMealAnalysis } from '@/hooks/useMealAnalyses';
import { mealTitle, parseMealAnalysis, shortFoodName } from '@/lib/nutrition/mealAnalysis';
import { loadDay, type MealEntry } from '@/services/plannerService';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { card, field as fieldCls, linkBtn, primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import { arcPoint } from '@/lib/pmos/gauge';
import { parseNum, todayLocal } from './shared';
import { CardHead, fmtShort, type Lang } from './ui';
import { dateScale, PointChart, TONES, valueScale, type Tone } from './visuals';

const T = {
  es: {
    title: 'Medido en casa', sub: 'Lo que mides en casa o en la farmacia', date: 'Fecha', glucose: 'Glucosa (mg/dL)', taken: 'Momento de la glucosa',
    ctx: { fasting: 'En ayunas', post_meal: 'Después de comer', random: 'Otro momento' } as Record<GlucoseContext, string>,
    insulin: 'Insulina en ayunas (µIU/mL)', sys: 'Sistólica (la alta)', dia: 'Diastólica (la baja)', waist: 'Cintura (cm)', hip: 'Cadera (cm)',
    save: 'Guardar medidas', addNew: 'Añadir medidas', gGlucose: 'Glucosa e insulina', gBp: 'Presión arterial', gBody: 'Cintura y cadera',
    undo: 'Deshacer', removed: 'Registro eliminado.', saving: 'Guardando…', errNone: 'Escribe al menos un valor.', errBp: 'Escribe las dos cifras de la presión (ej.: 118 / 76).',
    loading: 'Cargando…', noData: 'Sin datos',
    cFasting: 'Glucosa en ayunas (medidor)', cBp: 'Presión arterial', cWaist: 'Cintura', cWhr: 'Cintura / cadera', cHoma: 'HOMA-IR (calculado)', cWeight: 'Peso',
    weightMoved: 'Está en Mi progreso, con tus otras medidas',
    homaNeeds: 'Necesita glucosa e insulina', homaHigh: 'Más de 2.5 sugiere resistencia a la insulina', homaOk: 'Por debajo de 2.5', insulinIs: (v: number) => `Insulina ${v} µIU/mL`,
    glucoseHigh: 'Por encima del rango típico', glucoseOk: 'Dentro del rango típico', glucoseLow: 'Por debajo del rango típico',
    whrHigh: `Por encima de ${WHR_RISK_THRESHOLD}, el umbral de la OMS`, whrOk: `Umbral de la OMS: ${WHR_RISK_THRESHOLD}`,
    bpCat: { normal: 'Dentro del rango típico', elevated: 'Elevada', stage1: 'Alta (etapa 1)', stage2: 'Alta (etapa 2)' },
    bpNote: 'Con SOMP se recomienda medir la presión al menos una vez al año. Si sale alta en varias mediciones, coméntalo con tu médica.',
    entries: 'Ver registros', entriesTitle: 'Tus registros', del: 'Eliminar', typicalMax: 'Límite habitual', systolic: 'Se muestra la sistólica, la cifra alta.',
    meal: 'Comida', mealNone: 'Sin indicar', mealFree: 'Otra comida (escribir)', mealText: 'Nombre de la comida', mealSlot: 'Tipo de comida',
    analyzedPrefix: 'Analizada', viewAnalysis: 'Ver análisis en Nutrición', dayAnalysis: 'Análisis del día',
    slots: { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Snack', dinner: 'Cena' } as Record<MealSlot, string>,
    interval: 'Tiempo después de comer', oneHour: '1 h', twoHours: '2 h',
    errSlot: 'Elige el tipo de comida (desayuno, almuerzo, snack o cena).',
  },
  en: {
    title: 'Measured at home', sub: 'What you measure at home or at the pharmacy', date: 'Date', glucose: 'Glucose (mg/dL)', taken: 'Glucose taken',
    ctx: { fasting: 'Fasting', post_meal: 'After a meal', random: 'Random' } as Record<GlucoseContext, string>,
    insulin: 'Fasting insulin (µIU/mL)', sys: 'Systolic (top)', dia: 'Diastolic (bottom)', waist: 'Waist (cm)', hip: 'Hip (cm)',
    save: 'Save measurements', addNew: 'Add measurements', gGlucose: 'Glucose and insulin', gBp: 'Blood pressure', gBody: 'Waist and hip',
    undo: 'Undo', removed: 'Entry deleted.', saving: 'Saving…', errNone: 'Enter at least one value.', errBp: 'Enter both blood pressure numbers (e.g. 118 / 76).',
    loading: 'Loading…', noData: 'No data',
    cFasting: 'Fasting glucose (meter)', cBp: 'Blood pressure', cWaist: 'Waist', cWhr: 'Waist / hip', cHoma: 'HOMA-IR (calculated)', cWeight: 'Weight',
    weightMoved: 'In My progress, with your other measurements',
    homaNeeds: 'Needs glucose and insulin', homaHigh: 'Above 2.5 suggests insulin resistance', homaOk: 'Below 2.5', insulinIs: (v: number) => `Insulin ${v} µIU/mL`,
    glucoseHigh: 'Above the typical range', glucoseOk: 'Within the typical range', glucoseLow: 'Below the typical range',
    whrHigh: `Above ${WHR_RISK_THRESHOLD}, the WHO threshold`, whrOk: `WHO threshold: ${WHR_RISK_THRESHOLD}`,
    bpCat: { normal: 'Within the typical range', elevated: 'Elevated', stage1: 'High (stage 1)', stage2: 'High (stage 2)' },
    bpNote: 'With PMOS, checking blood pressure at least once a year is recommended. If several readings are high, talk to your doctor.',
    entries: 'See entries', entriesTitle: 'Your entries', del: 'Delete', typicalMax: 'Usual limit', systolic: 'Shows systolic, the top number.',
    meal: 'Meal', mealNone: 'Not specified', mealFree: 'Other meal (type it)', mealText: 'Meal name', mealSlot: 'Meal type',
    analyzedPrefix: 'Analyzed', viewAnalysis: 'View analysis in Nutrition', dayAnalysis: 'Day’s meal analysis',
    slots: { breakfast: 'Breakfast', lunch: 'Lunch', snack: 'Snack', dinner: 'Dinner' } as Record<MealSlot, string>,
    interval: 'Time after eating', oneHour: '1 h', twoHours: '2 h',
    errSlot: 'Choose the meal type (breakfast, lunch, snack or dinner).',
  },
};

/** Columns this section owns; body measurements on the same row belong to My progress. */
const OWN: (keyof PMOSMetricEntry)[] = ['glucose_mg_dl', 'glucose_context', 'insulin_uiu_ml', 'systolic', 'diastolic', 'meal_slot', 'meal_label', 'minutes_after_meal'];
const BODY: (keyof PMOSMetricEntry)[] = ['weight_kg', 'waist_cm', 'hip_cm', 'abdomen_cm', 'chest_cm', 'arm_cm', 'thigh_cm'];

interface LinePoint { date: string; value: number }

function series(entries: PMOSMetricEntry[], pick: (e: PMOSMetricEntry) => number | null | undefined): LinePoint[] {
  return entries.flatMap((e) => {
    const value = pick(e);
    return value == null ? [] : [{ date: e.date, value: Number(value) }];
  });
}

function localDateFromIso(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function inferMealSlot(iso: string): MealSlot {
  const h = new Date(iso).getHours();
  if (h < 11) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 18) return 'snack';
  return 'dinner';
}

function analysisLabel(item: SavedMealAnalysis, hideNumbers: boolean, isEs: boolean): string {
  const r = item.result ?? (item.raw ? parseMealAnalysis(item.raw) : null);
  if (r) {
    const title = mealTitle(r);
    if (title) return title;
    if (r.foods.length) return r.foods.map((f) => shortFoodName(f.name)).join(' · ');
  }
  if (hideNumbers) return isEs ? 'Análisis guardado' : 'Saved analysis';
  return (r?.summary || item.raw || (isEs ? 'Análisis de comida' : 'Meal analysis')).slice(0, 60);
}

const SHAPE = { viewBox: '0 0 84 76', 'aria-hidden': true, fill: 'none', className: 'h-[76px] w-[84px]' } as const;
const DROP = 'M42 4s22 24 22 42a22 22 0 0 1-44 0C20 28 42 4 42 4z';
/** Fills with the reading, from 50 to 150 mg/dL. */
const GlucoseShape: React.FC<{ value?: number }> = ({ value }) => {
  const id = React.useId();
  const level = value == null ? 6 : Math.min(1, Math.max(0.08, (value - 50) / 100)) * 50;
  return (
    <svg {...SHAPE}>
      <clipPath id={id}><path d={DROP} /></clipPath>
      <path d={DROP} className="fill-card" />
      <rect x="16" y={68 - level} width="52" height="60" clipPath={`url(#${id})`} className="fill-rosa" opacity={value == null ? 0.4 : 1} />
    </svg>
  );
};
/** Dial from 80 to 170 mmHg. */
const PressureShape: React.FC<{ value?: number }> = ({ value }) => {
  const at = value == null ? 0.1 : Math.min(1, Math.max(0, (value - 80) / 90));
  const end = arcPoint(at, 32, 42, 56), tip = arcPoint(at, 20, 42, 56);
  return (
    <svg {...SHAPE} strokeLinecap="round">
      <path d="M10 56a32 32 0 0 1 64 0" className="stroke-card" strokeWidth="12" />
      {value != null && <path d={`M10 56A32 32 0 0 1 ${end.x} ${end.y}`} className="stroke-agua" strokeWidth="12" />}
      <path d={`M42 56L${tip.x} ${tip.y}`} className="stroke-agua-ink" strokeWidth="4" /><circle cx="42" cy="56" r="6" className="fill-agua-ink" />
    </svg>
  );
};
const WaistShape = () => (
  <svg {...SHAPE}><circle cx="34" cy="38" r="28" className="fill-card stroke-durazno" strokeWidth="6" /><circle cx="34" cy="38" r="9" className="fill-durazno" /><path d="M34 66h46" className="stroke-durazno" strokeWidth="13" /><path d="M46 61v5M54 61v8M62 61v5M70 61v8" className="stroke-card" strokeWidth="2" /></svg>
);
const RatioShape = () => (
  <svg {...SHAPE} strokeLinecap="round"><path d="M24 4c0 16 8 18 8 28S14 48 14 72h56c0-24-18-30-18-40s8-12 8-28z" className="fill-card" /><path d="M32 32h20" className="stroke-durazno-ink" strokeWidth="4" /><path d="M17 58h50" className="stroke-durazno" strokeWidth="4" /></svg>
);
/** Glucose and insulin overlap once there is a reading of both. */
const HomaShape: React.FC<{ full: boolean }> = ({ full }) => (
  <svg {...SHAPE}><circle cx="30" cy="38" r="24" className="fill-lila" opacity={full ? 0.8 : 0.35} /><circle cx="54" cy="38" r="24" className={full ? 'fill-durazno' : 'fill-card'} opacity=".75" /></svg>
);
const WeightShape = () => (
  <svg {...SHAPE} strokeLinecap="round"><rect x="12" y="10" width="60" height="58" rx="16" className="fill-card" /><path d="M26 34a18 18 0 0 1 32 0z" className="fill-verde" /><path d="M42 34l6-9" className="stroke-card" strokeWidth="3" /></svg>
);

type TileKey = 'fasting' | 'bp' | 'waist' | 'whr' | 'homa';
type Undo = { kind: 'deleted'; row: PMOSMetricEntry } | { kind: 'patched'; id: string; patch: MetricPatch };

const BodyMetricsSection: React.FC<{ lang?: Lang; /** Changes to a new object each time the form should open. */ openForm?: object | null }> = ({ lang = 'es', openForm }) => {
  const t = T[lang];
  const isEs = lang === 'es';
  const { hideNumbers } = useDisplayPrefs();
  const { entries, loading, saving, error, mealColumns, add, update, remove } = usePMOSMetrics();
  const { items: savedAnalyses, available: analysesAvailable } = useMealAnalyses();
  const [date, setDate] = useState(todayLocal());
  const [glucose, setGlucose] = useState('');
  const [context, setContext] = useState<GlucoseContext>('fasting');
  const [insulin, setInsulin] = useState('');
  const [sys, setSys] = useState('');
  const [dia, setDia] = useState('');
  const [waist, setWaist] = useState('');
  const [hip, setHip] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(!!openForm);
  const [entriesOpen, setEntriesOpen] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const [mealChoice, setMealChoice] = useState(''); // '' none, 'free', or a planner meal id
  const [freeText, setFreeText] = useState('');
  const [freeSlot, setFreeSlot] = useState<MealSlot | ''>('');
  const [interval, setIntervalChoice] = useState<1 | 2 | null>(null);
  const [plannerMeals, setPlannerMeals] = useState<MealEntry[]>([]);
  const [selected, setSelected] = useState<TileKey | null>(null);

  useEffect(() => {
    if (openForm) setFormOpen(true);
  }, [openForm]);

  const analysesByDate = useMemo(() => {
    const map = new Map<string, SavedMealAnalysis[]>();
    if (!analysesAvailable) return map;
    for (const item of savedAnalyses) {
      const day = localDateFromIso(item.created_at);
      const bucket = map.get(day);
      if (bucket) bucket.push(item);
      else map.set(day, [item]);
    }
    return map;
  }, [analysesAvailable, savedAnalyses]);
  const dayAnalyses = useMemo(() => analysesByDate.get(date) ?? [], [analysesByDate, date]);
  const selectedAnalysis = mealChoice.startsWith('analysis:')
    ? dayAnalyses.find((a) => `analysis:${a.id}` === mealChoice) ?? null
    : null;

  const showMeal = mealColumns && context === 'post_meal';
  useEffect(() => {
    if (!showMeal) return;
    let live = true;
    loadDay(date).then((d) => { if (live) setPlannerMeals(d.meals); }).catch(() => { if (live) setPlannerMeals([]); });
    return () => { live = false; };
  }, [showMeal, date]);

  const glucoseSeries = useMemo(() => series(entries.filter((e) => e.glucose_context === 'fasting'), (e) => e.glucose_mg_dl), [entries]);
  const insulinSeries = useMemo(() => series(entries, (e) => e.insulin_uiu_ml), [entries]);
  const bpEntries = useMemo(() => entries.filter((e) => e.systolic != null && e.diastolic != null), [entries]);
  const bpSeries = useMemo(() => series(bpEntries, (e) => e.systolic), [bpEntries]);
  const waistSeries = useMemo(() => series(entries, (e) => e.waist_cm), [entries]);
  const whrSeries = useMemo(() => series(entries, (e) => waistHipRatio(e.waist_cm, e.hip_cm)), [entries]);
  // HOMA-IR is only meaningful when fasting glucose and insulin come from the same day.
  const homaSeries = useMemo(() => {
    const byDate = new Map<string, { g?: number; i?: number }>();
    for (const e of entries) {
      const cur = byDate.get(e.date) ?? {};
      if (e.glucose_context === 'fasting' && e.glucose_mg_dl != null) cur.g = Number(e.glucose_mg_dl);
      if (e.insulin_uiu_ml != null) cur.i = Number(e.insulin_uiu_ml);
      byDate.set(e.date, cur);
    }
    return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([d, v]) => { const h = homaIr(v.g, v.i); return h == null ? [] : [{ date: d, value: h }]; });
  }, [entries]);

  const lastG = glucoseSeries.at(-1)?.value;
  const lastBp = bpEntries.at(-1);
  const lastWaist = waistSeries.at(-1)?.value;
  const lastWhr = whrSeries.at(-1)?.value;
  const lastHoma = homaSeries.at(-1)?.value;
  const lastInsulin = insulinSeries.at(-1)?.value;
  const r2 = (n: number) => String(Number(n.toFixed(2)));

  const bpCat = lastBp ? bloodPressureCategory(Number(lastBp.systolic), Number(lastBp.diastolic)) : null;
  const tiles: { key: TileKey; tone: Tone; shape: React.ReactNode; title: string; value: string | null; unit: string; note: string; warn?: boolean; points: LinePoint[]; refHigh?: number; chartNote?: string }[] = [
    { key: 'fasting', tone: 'rosa', shape: <GlucoseShape value={lastG} />, title: t.cFasting, value: lastG != null ? r2(lastG) : null, unit: 'mg/dL', points: glucoseSeries, refHigh: 99,
      note: lastG == null ? t.noData : lastG > 99 ? t.glucoseHigh : lastG < 70 ? t.glucoseLow : t.glucoseOk, warn: lastG != null && (lastG > 99 || lastG < 70) },
    { key: 'bp', tone: 'agua', shape: <PressureShape value={lastBp ? Number(lastBp.systolic) : undefined} />, title: t.cBp, value: lastBp ? `${lastBp.systolic}/${lastBp.diastolic}` : null, unit: 'mmHg', points: bpSeries, refHigh: 130, chartNote: `${t.systolic} ${t.bpNote}`,
      note: bpCat ? t.bpCat[bpCat] : t.noData, warn: bpCat != null && bpCat !== 'normal' },
    ...(hideNumbers ? [] : [
      { key: 'waist' as const, tone: 'durazno' as const, shape: <WaistShape />, title: t.cWaist, value: lastWaist != null ? r2(lastWaist) : null, unit: 'cm', points: waistSeries,
        note: lastWaist != null ? fmtShort(waistSeries.at(-1)!.date, lang) : t.noData },
      { key: 'whr' as const, tone: 'durazno' as const, shape: <RatioShape />, title: t.cWhr, value: lastWhr != null ? r2(lastWhr) : null, unit: '', points: whrSeries, refHigh: WHR_RISK_THRESHOLD,
        note: lastWhr == null ? t.noData : lastWhr > WHR_RISK_THRESHOLD ? t.whrHigh : t.whrOk, warn: lastWhr != null && lastWhr > WHR_RISK_THRESHOLD },
    ]),
    { key: 'homa', tone: 'lila', shape: <HomaShape full={lastHoma != null} />, title: t.cHoma, value: lastHoma != null ? r2(lastHoma) : null, unit: '', points: homaSeries, refHigh: 2.5,
      note: lastHoma == null ? (lastInsulin != null && !hideNumbers ? t.insulinIs(lastInsulin) : t.homaNeeds)
        : hideNumbers ? (lastHoma > 2.5 ? t.glucoseHigh : t.glucoseOk) : lastHoma > 2.5 ? t.homaHigh : t.homaOk, warn: lastHoma != null && lastHoma > 2.5 },
  ];
  const active = tiles.find((x) => x.key === selected && x.points.length > 0);

  const listed = useMemo(() => entries.filter((e) => OWN.some((k) => e[k] != null) || (!hideNumbers && (e.waist_cm != null || e.hip_cm != null))), [entries, hideNumbers]);

  const handleRemove = async (e: PMOSMetricEntry) => {
    // A row can also hold weight or other body measurements from My progress: keep those.
    const keepsBody = BODY.some((k) => e[k] != null && !(k === 'waist_cm' || k === 'hip_cm'));
    if (keepsBody) {
      const patch: MetricPatch = Object.fromEntries([...OWN, 'waist_cm', 'hip_cm'].map((k) => [k, null]));
      const restore: MetricPatch = Object.fromEntries([...OWN, 'waist_cm', 'hip_cm'].map((k) => [k, e[k as keyof PMOSMetricEntry] ?? null]));
      if (await update(e.id, patch)) setUndo({ kind: 'patched', id: e.id, patch: restore });
      return;
    }
    await remove(e.id);
    setUndo({ kind: 'deleted', row: e });
  };
  const handleUndo = async () => {
    if (!undo) return;
    if (undo.kind === 'patched') await update(undo.id, undo.patch);
    else {
      const { id: _id, user_id: _u, ...rest } = undo.row as PMOSMetricEntry & { created_at?: string };
      delete (rest as { created_at?: string }).created_at;
      await add(rest as Parameters<typeof add>[0]);
    }
    setUndo(null);
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const g = parseNum(glucose);
    const i = parseNum(insulin);
    const s = parseNum(sys);
    const d = parseNum(dia);
    const wa = parseNum(waist);
    const h = parseNum(hip);
    if ((s == null) !== (d == null)) { setFormError(t.errBp); return; }
    if (g == null && i == null && s == null && wa == null && h == null) { setFormError(t.errNone); return; }
    let mealCols = {};
    if (mealColumns) {
      const planner = plannerMeals.find((m) => m.id === mealChoice);
      const selection: MealSelection | null = planner
        ? { kind: 'planner', slot: planner.slot, title: planner.title }
        : selectedAnalysis
          ? { kind: 'free', text: analysisLabel(selectedAnalysis, hideNumbers, isEs), slot: freeSlot || null }
          : mealChoice === 'free' ? { kind: 'free', text: freeText, slot: freeSlot || null } : null;
      const built = buildMealColumns({ context, selection, interval });
      if (!built.ok) { setFormError(t.errSlot); return; }
      // A glucose-less submit must not carry meal data.
      if (g != null) mealCols = built.columns;
    }
    setFormError(null);
    const ok = await add({
      date,
      glucose_mg_dl: g,
      glucose_context: g != null ? context : null,
      insulin_uiu_ml: i,
      waist_cm: wa,
      hip_cm: h,
      ...mealCols,
      ...(s != null && d != null ? { systolic: Math.round(s), diastolic: Math.round(d) } : {}),
    });
    if (ok) { setGlucose(''); setInsulin(''); setSys(''); setDia(''); setWaist(''); setHip(''); setMealChoice(''); setFreeText(''); setFreeSlot(''); setIntervalChoice(null); setFormOpen(false); }
  };

  const field = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
      {label}
      <input inputMode="decimal" value={value} onChange={(ev) => set(ev.target.value)} className={fieldCls} />
    </label>
  );

  const undoBar = undo && (
    <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-1 text-sm text-foreground">
      {t.removed}<button type="button" onClick={handleUndo} className={linkBtn}>{t.undo}</button>
    </div>
  );
  const tileCls = 'flex w-full flex-col items-center gap-2.5 rounded-3xl px-2 py-4 text-center text-sm font-semibold leading-tight text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
  const xAt = active ? dateScale(active.points.map((p) => p.date)) : null;
  const y = active ? valueScale([...active.points.map((p) => p.value), active.refHigh]) : null;

  return (
    <section aria-labelledby="home-measures" className={`${card} flex flex-col gap-4`}>
      <CardHead id="home-measures" title={t.title} note={t.sub}
        action={<button type="button" onClick={() => setFormOpen(true)} aria-label={t.addNew} className={`${softBtn} max-sm:!size-11 max-sm:!px-0`}><Icon name="add" size={18} /><span className="max-sm:hidden">{t.addNew}</span></button>} />
      {loading ? <p className="text-sm text-muted-foreground">{t.loading}</p> : (
        <ul className={`grid grid-cols-2 gap-2 ${hideNumbers ? 'md:grid-cols-4' : 'md:grid-cols-3 xl:grid-cols-6'}`}>
          {tiles.map((x) => (
            <li key={x.key} className="flex">
              <button type="button" onClick={() => (x.points.length ? setSelected(x.key) : setFormOpen(true))} className={`${tileCls} cursor-pointer ${TONES[x.tone].soft}`}>
                {x.shape}
                <span className="my-auto">{x.title}</span>
                {!hideNumbers && <span><span className="text-xl tracking-tight tabular-nums">{x.value ?? '–'}</span>{x.unit && <span className="text-sm font-normal text-muted-foreground"> {x.unit}</span>}</span>}
                <span className={`text-[13px] font-normal ${x.warn ? TONES[x.tone].ink : 'text-muted-foreground'}`}>{x.note}</span>
              </button>
            </li>
          ))}
          <li className="flex"><Link href="/progress" className={`${tileCls} bg-verde-soft`}><WeightShape /><span className="my-auto">{t.cWeight}</span><span className="text-[13px] font-normal text-muted-foreground">{t.weightMoved}</span></Link></li>
        </ul>
      )}
      {!entriesOpen && undoBar}
      {listed.length > 0 && <button type="button" onClick={() => setEntriesOpen(true)} className={`${linkBtn} self-start`}>{t.entries} ({listed.length})</button>}

      {formOpen && (
        <Dialog title={t.addNew} description={t.sub} size="lg" onClose={() => setFormOpen(false)}
          footer={<button type="submit" form="body-form" disabled={saving} className={`${primaryBtn} w-full`}>{saving ? t.saving : t.save}</button>}>
          <form id="body-form" onSubmit={handleSubmit} className="flex flex-col gap-6">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
              {t.date}
              <input
                type="date"
                value={date}
                max={todayLocal()}
                onChange={(ev) => {
                  setDate(ev.target.value);
                  if (mealChoice !== 'free') setMealChoice('');
                }}
                className={fieldCls}
                required
              />
            </label>
            <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-4 content-start min-w-0">
              <legend className="text-sm font-semibold text-foreground mb-3">{t.gGlucose}</legend>
              {field(t.glucose, glucose, setGlucose)}
              <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                {t.taken}
                <select value={context} onChange={(ev) => setContext(ev.target.value as GlucoseContext)} className={fieldCls}>
                  {(Object.keys(t.ctx) as GlucoseContext[]).map((k) => <option key={k} value={k}>{t.ctx[k]}</option>)}
                </select>
              </label>
              {showMeal && (
                <>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                    {t.meal}
                    <select
                      value={mealChoice}
                      onChange={(ev) => {
                        const val = ev.target.value;
                        setMealChoice(val);
                        if (val.startsWith('analysis:')) {
                          const picked = dayAnalyses.find((a) => `analysis:${a.id}` === val);
                          if (picked) setFreeSlot(inferMealSlot(picked.created_at));
                        }
                      }}
                      className={fieldCls}
                    >
                      <option value="">{t.mealNone}</option>
                      {plannerMeals.map((m) => <option key={m.id} value={m.id}>{t.slots[m.slot]}: {m.title}</option>)}
                      {dayAnalyses.map((a) => (
                        <option key={`analysis:${a.id}`} value={`analysis:${a.id}`}>
                          {t.analyzedPrefix}: {analysisLabel(a, hideNumbers, isEs)}
                        </option>
                      ))}
                      <option value="free">{t.mealFree}</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                    {t.interval}
                    <select value={interval ?? ''} onChange={(ev) => setIntervalChoice(ev.target.value === '' ? null : (Number(ev.target.value) as 1 | 2))} className={fieldCls}>
                      <option value="">{t.mealNone}</option>
                      <option value="1">{t.oneHour}</option>
                      <option value="2">{t.twoHours}</option>
                    </select>
                  </label>
                  {selectedAnalysis && (
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary px-3.5 py-2.5">
                      <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                        <span>{t.mealSlot}</span>
                        <select value={freeSlot} onChange={(ev) => setFreeSlot(ev.target.value as MealSlot | '')} className="min-h-11 rounded-2xl bg-card px-3 text-sm text-foreground">
                          <option value="">{t.mealNone}</option>
                          {MEAL_SLOTS.map((k) => <option key={k} value={k}>{t.slots[k]}</option>)}
                        </select>
                      </label>
                      <Link
                        href={`/nutrition?tab=analyze&analysis=${selectedAnalysis.id}`}
                        className="inline-flex items-center gap-1 min-h-10 text-sm font-semibold text-vino hover:underline"
                      >
                        {t.viewAnalysis}
                        <Icon name="arrow_forward" size={15} />
                      </Link>
                    </div>
                  )}
                  {mealChoice === 'free' && (
                    <>
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                        {t.mealText}
                        <input value={freeText} onChange={(ev) => setFreeText(ev.target.value)} className={fieldCls} />
                      </label>
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                        {t.mealSlot}
                        <select value={freeSlot} onChange={(ev) => setFreeSlot(ev.target.value as MealSlot | '')} className={fieldCls}>
                          <option value="">{t.mealNone}</option>
                          {MEAL_SLOTS.map((k) => <option key={k} value={k}>{t.slots[k]}</option>)}
                        </select>
                      </label>
                    </>
                  )}
                </>
              )}
              {field(t.insulin, insulin, setInsulin)}
            </fieldset>
            <fieldset className="grid grid-cols-2 gap-4 content-start min-w-0">
              <legend className="text-sm font-semibold text-foreground mb-3">{t.gBp}</legend>
              {field(t.sys, sys, setSys)}
              {field(t.dia, dia, setDia)}
            </fieldset>
            {!hideNumbers && (
              <fieldset className="grid grid-cols-2 gap-4 content-start min-w-0">
                <legend className="text-sm font-semibold text-foreground mb-3">{t.gBody}</legend>
                {field(t.waist, waist, setWaist)}
                {field(t.hip, hip, setHip)}
              </fieldset>
            )}
            {(formError || error) && <p role="alert" className="text-sm text-destructive">{formError ?? error}</p>}
          </form>
        </Dialog>
      )}
      {active && xAt && y && (
        <Dialog title={active.title} onClose={() => setSelected(null)}>
          <p className="text-foreground">{!hideNumbers && <><b className="text-4xl font-semibold tracking-tight tabular-nums">{active.value}</b> <span className="text-muted-foreground">{active.unit}</span></>}<span className="block text-sm text-muted-foreground">{active.note}</span></p>
          <PointChart label={active.title} min={y.min} max={y.max} height={170}
            threshold={active.refHigh != null ? { at: active.refHigh, text: hideNumbers ? t.typicalMax : `${t.typicalMax}: ${active.refHigh}` } : undefined}
            series={[{ id: active.key, tone: active.tone, points: active.points.map((p, i) => ({ x: xAt(p.date), y: p.value, text: hideNumbers ? '' : r2(p.value), show: i === 0 || i === active.points.length - 1, label: hideNumbers ? fmtShort(p.date, lang) : `${fmtShort(p.date, lang)}: ${r2(p.value)} ${active.unit}` })) }]}
            xLabels={[...new Map([active.points[0], active.points.at(-1)!].map((p) => [p.date, p])).values()].map((p) => ({ x: xAt(p.date), text: fmtShort(p.date, lang, false) }))} />
          {active.chartNote && <p className="text-sm text-muted-foreground text-pretty">{active.chartNote}</p>}
        </Dialog>
      )}
      {entriesOpen && (
        <Dialog title={t.entriesTitle} onClose={() => setEntriesOpen(false)}>
          {undoBar}
          <ul className="flex flex-col gap-2">
              {[...listed].reverse().map((e) => {
                const dayList = e.glucose_context === 'post_meal' ? (analysesByDate.get(e.date) ?? []) : [];
                const normalizedLabel = normalizeMealLabel(e.meal_label);
                const matchedAnalysis = normalizedLabel
                  ? dayList.find((a) => normalizeMealLabel(analysisLabel(a, hideNumbers, isEs)) === normalizedLabel)
                  : undefined;
                const linkedAnalyses = matchedAnalysis ? [matchedAnalysis] : dayList.slice(0, 2);
                return (
                <li key={e.id} className="flex items-center justify-between gap-2 rounded-[20px] bg-secondary py-2.5 pl-4 pr-1.5 text-sm text-foreground">
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                    <span>
                      <strong className="block font-semibold">{fmtShort(e.date, lang)}</strong>
                      <span className="text-muted-foreground">
                        {[
                          e.glucose_mg_dl != null && [`${isEs ? 'glucosa' : 'glucose'}${hideNumbers ? '' : ` ${e.glucose_mg_dl}`}${e.glucose_context ? ` (${t.ctx[e.glucose_context]})` : ''}`, e.meal_label, e.minutes_after_meal && `${e.minutes_after_meal / 60} h`].filter(Boolean).join(', '),
                          e.insulin_uiu_ml != null && `${isEs ? 'insulina' : 'insulin'}${hideNumbers ? '' : ` ${e.insulin_uiu_ml}`}`,
                          e.systolic != null && (hideNumbers ? (isEs ? 'presión arterial' : 'blood pressure') : `${e.systolic}/${e.diastolic} mmHg`),
                          !hideNumbers && e.waist_cm != null && `${isEs ? 'cintura' : 'waist'} ${e.waist_cm}`,
                          !hideNumbers && e.hip_cm != null && `${isEs ? 'cadera' : 'hip'} ${e.hip_cm}`,
                        ].filter(Boolean).join('; ')}
                      </span>
                    </span>
                    {linkedAnalyses.map((a) => (
                      <Link
                        key={a.id}
                        href={`/nutrition?tab=analyze&analysis=${a.id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-rosa-soft px-3 py-1 text-[13px] font-semibold text-vino hover:underline"
                      >
                        <span>{matchedAnalysis ? t.viewAnalysis : `${t.dayAnalysis}: ${analysisLabel(a, hideNumbers, isEs)}`}</span>
                        <Icon name="arrow_forward" size={12} />
                      </Link>
                    ))}
                  </span>
                  <button type="button" onClick={() => void handleRemove(e)} aria-label={`${t.del} ${fmtShort(e.date, lang)}`} className={`${roundBtn} !bg-transparent hover:text-destructive`}><Icon name="delete" size={20} /></button>
                </li>
                );
              })}
          </ul>
        </Dialog>
      )}
    </section>
  );
};

export default BodyMetricsSection;
