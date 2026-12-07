'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePMOSMetrics, type MetricPatch } from '@/hooks/usePMOSMetrics';
import { LineChart, type LinePoint } from '@/components/ui/LineChart';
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
import { Icon } from '@/components/ui/Icon';
import { INPUT_CLASS, parseNum, todayLocal } from './shared';
import { LinkArrow, Panel, primaryBtn, type Lang } from './ui';

const T = {
  es: {
    title: 'Glucosa, presión y medidas', sub: 'Lo que mides en casa o en la farmacia', date: 'Fecha', glucose: 'Glucosa (mg/dL)', taken: 'Momento de la glucosa',
    ctx: { fasting: 'En ayunas', post_meal: 'Después de comer', random: 'Otro momento' } as Record<GlucoseContext, string>,
    insulin: 'Insulina en ayunas (µIU/mL)', sys: 'Sistólica (la alta)', dia: 'Diastólica (la baja)', waist: 'Cintura (cm)', hip: 'Cadera (cm)',
    save: 'Guardar medidas', addNew: 'Añadir medidas', close: 'Cerrar', gGlucose: 'Glucosa e insulina', gBp: 'Presión arterial', gBody: 'Cintura y cadera',
    undo: 'Deshacer', removed: 'Registro eliminado.', saving: 'Guardando…', errNone: 'Escribe al menos un valor.', errBp: 'Escribe las dos cifras de la presión (ej.: 118 / 76).',
    loading: 'Cargando…', noData: 'Sin datos', last: 'Último registro',
    cFasting: 'Glucosa en ayunas (medidor)', cBp: 'Presión arterial', cWaist: 'Cintura', cWhr: 'Cintura / cadera', cHoma: 'HOMA-IR (calculado)', cWeight: 'Peso',
    weightMoved: 'Ahora vive en Mi progreso, junto a tus otras medidas del cuerpo',
    homaNeeds: 'Necesita glucosa e insulina', homaHigh: 'Más de 2.5 sugiere resistencia a la insulina', homaOk: 'Por debajo de 2.5', insulinIs: (v: number) => `Insulina ${v} µIU/mL`,
    glucoseHigh: 'Por encima del rango típico', glucoseOk: 'Dentro del rango típico', glucoseLow: 'Por debajo del rango típico',
    whrHigh: `Por encima de ${WHR_RISK_THRESHOLD}, el umbral de la OMS`, whrOk: `Umbral de la OMS: ${WHR_RISK_THRESHOLD}`,
    bpCat: { normal: 'Dentro del rango típico', elevated: 'Elevada', stage1: 'Alta (etapa 1)', stage2: 'Alta (etapa 2)' },
    bpNote: 'Con SOMP se recomienda medir la presión al menos una vez al año. Si sale alta en varias mediciones, coméntalo con tu médica.',
    entries: 'Registros', del: 'Eliminar', trend: 'Evolución',
    meal: 'Comida', mealNone: 'Sin indicar', mealFree: 'Otra comida (escribir)', mealText: 'Nombre de la comida', mealSlot: 'Tipo de comida',
    analyzedPrefix: 'Analizada', viewAnalysis: 'Ver análisis en Nutrición', dayAnalysis: 'Análisis del día',
    slots: { breakfast: 'Desayuno', lunch: 'Almuerzo', snack: 'Snack', dinner: 'Cena' } as Record<MealSlot, string>,
    interval: 'Tiempo después de comer', oneHour: '1 h', twoHours: '2 h',
    errSlot: 'Elige el tipo de comida (desayuno, almuerzo, snack o cena).',
  },
  en: {
    title: 'Glucose, blood pressure and measurements', sub: 'What you measure at home or at the pharmacy', date: 'Date', glucose: 'Glucose (mg/dL)', taken: 'Glucose taken',
    ctx: { fasting: 'Fasting', post_meal: 'After a meal', random: 'Random' } as Record<GlucoseContext, string>,
    insulin: 'Fasting insulin (µIU/mL)', sys: 'Systolic (top)', dia: 'Diastolic (bottom)', waist: 'Waist (cm)', hip: 'Hip (cm)',
    save: 'Save measurements', addNew: 'Add measurements', close: 'Close', gGlucose: 'Glucose and insulin', gBp: 'Blood pressure', gBody: 'Waist and hip',
    undo: 'Undo', removed: 'Entry deleted.', saving: 'Saving…', errNone: 'Enter at least one value.', errBp: 'Enter both blood pressure numbers (e.g. 118 / 76).',
    loading: 'Loading…', noData: 'No data', last: 'Latest entry',
    cFasting: 'Fasting glucose (meter)', cBp: 'Blood pressure', cWaist: 'Waist', cWhr: 'Waist / hip', cHoma: 'HOMA-IR (calculated)', cWeight: 'Weight',
    weightMoved: 'Now lives in My progress, with your other body measurements',
    homaNeeds: 'Needs glucose and insulin', homaHigh: 'Above 2.5 suggests insulin resistance', homaOk: 'Below 2.5', insulinIs: (v: number) => `Insulin ${v} µIU/mL`,
    glucoseHigh: 'Above the typical range', glucoseOk: 'Within the typical range', glucoseLow: 'Below the typical range',
    whrHigh: `Above ${WHR_RISK_THRESHOLD}, the WHO threshold`, whrOk: `WHO threshold: ${WHR_RISK_THRESHOLD}`,
    bpCat: { normal: 'Within the typical range', elevated: 'Elevated', stage1: 'High (stage 1)', stage2: 'High (stage 2)' },
    bpNote: 'With PMOS, checking blood pressure at least once a year is recommended. If several readings are high, talk to your doctor.',
    entries: 'Entries', del: 'Delete', trend: 'Trend',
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
  const [undo, setUndo] = useState<Undo | null>(null);
  const [mealChoice, setMealChoice] = useState(''); // '' none, 'free', or a planner meal id
  const [freeText, setFreeText] = useState('');
  const [freeSlot, setFreeSlot] = useState<MealSlot | ''>('');
  const [interval, setIntervalChoice] = useState<1 | 2 | null>(null);
  const [plannerMeals, setPlannerMeals] = useState<MealEntry[]>([]);
  const [selected, setSelected] = useState<TileKey | null>(null);
  const sectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openForm) return;
    setFormOpen(true);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const tiles: { key: TileKey; icon: string; iconCls: string; title: string; value: string | null; unit: string; note: string; noteCls?: string; points: LinePoint[]; refHigh?: number; chartNote?: string }[] = [
    { key: 'fasting', icon: 'glucose', iconCls: 'text-rosa', title: t.cFasting, value: lastG != null ? r2(lastG) : null, unit: 'mg/dL', points: glucoseSeries, refHigh: 99,
      note: lastG == null ? t.noData : lastG > 99 ? t.glucoseHigh : lastG < 70 ? t.glucoseLow : t.glucoseOk,
      noteCls: lastG == null ? undefined : lastG > 99 || lastG < 70 ? 'text-vino' : undefined },
    { key: 'bp', icon: 'monitor_heart', iconCls: 'text-agua-ink', title: t.cBp, value: lastBp ? `${lastBp.systolic}/${lastBp.diastolic}` : null, unit: 'mmHg', points: bpSeries, refHigh: 130, chartNote: t.bpNote,
      note: lastBp ? t.bpCat[bloodPressureCategory(Number(lastBp.systolic), Number(lastBp.diastolic))] : t.noData,
      noteCls: lastBp && bloodPressureCategory(Number(lastBp.systolic), Number(lastBp.diastolic)) !== 'normal' ? 'text-vino' : undefined },
    ...(hideNumbers ? [] : [
      { key: 'waist' as const, icon: 'straighten', iconCls: 'text-durazno-ink', title: t.cWaist, value: lastWaist != null ? r2(lastWaist) : null, unit: 'cm', points: waistSeries,
        note: lastWaist != null ? t.last : t.noData },
      { key: 'whr' as const, icon: 'straighten', iconCls: 'text-durazno-ink', title: t.cWhr, value: lastWhr != null ? r2(lastWhr) : null, unit: '', points: whrSeries,
        note: lastWhr == null ? t.noData : lastWhr > WHR_RISK_THRESHOLD ? t.whrHigh : t.whrOk, noteCls: lastWhr != null && lastWhr > WHR_RISK_THRESHOLD ? 'text-vino' : undefined },
    ]),
    { key: 'homa', icon: 'analytics', iconCls: 'text-lila-ink', title: t.cHoma, value: lastHoma != null ? r2(lastHoma) : null, unit: '', points: homaSeries, refHigh: 2.5,
      note: lastHoma == null ? (lastInsulin != null ? t.insulinIs(lastInsulin) : t.homaNeeds) : lastHoma > 2.5 ? t.homaHigh : t.homaOk,
      noteCls: lastHoma != null && lastHoma > 2.5 ? 'text-vino' : undefined },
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
      <input inputMode="decimal" value={value} onChange={(ev) => set(ev.target.value)} className={INPUT_CLASS} />
    </label>
  );

  return (
    <div ref={sectionRef} className="scroll-mt-4">
      <Panel icon="monitor_heart" title={t.title} subtitle={t.sub}
        action={
          <button type="button" onClick={() => setFormOpen(!formOpen)} aria-expanded={formOpen} aria-controls="body-form"
            className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-full bg-secondary text-foreground text-sm font-semibold hover:bg-rosa-soft transition-colors">
            <Icon name={formOpen ? 'close' : 'add'} size={16} />
            <span className="max-sm:sr-only">{formOpen ? t.close : t.addNew}</span>
          </button>
        }>
        {formOpen && (
          <form id="body-form" onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-x-6 gap-y-5 rounded-2xl bg-secondary p-4 sm:p-5">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground sm:max-w-56 col-span-full">
              {t.date}
              <input
                type="date"
                value={date}
                max={todayLocal()}
                onChange={(ev) => {
                  setDate(ev.target.value);
                  if (mealChoice !== 'free') setMealChoice('');
                }}
                className={INPUT_CLASS}
                required
              />
            </label>
            <fieldset className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 content-start min-w-0">
              <legend className="text-sm font-semibold text-foreground mb-3">{t.gGlucose}</legend>
              {field(t.glucose, glucose, setGlucose)}
              <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                {t.taken}
                <select value={context} onChange={(ev) => setContext(ev.target.value as GlucoseContext)} className={INPUT_CLASS}>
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
                      className={INPUT_CLASS}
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
                    <select value={interval ?? ''} onChange={(ev) => setIntervalChoice(ev.target.value === '' ? null : (Number(ev.target.value) as 1 | 2))} className={INPUT_CLASS}>
                      <option value="">{t.mealNone}</option>
                      <option value="1">{t.oneHour}</option>
                      <option value="2">{t.twoHours}</option>
                    </select>
                  </label>
                  {selectedAnalysis && (
                    <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-3.5 py-2.5 border border-border">
                      <label className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                        <span>{t.mealSlot}</span>
                        <select value={freeSlot} onChange={(ev) => setFreeSlot(ev.target.value as MealSlot | '')} className="min-h-10 rounded-xl bg-secondary px-3 text-sm text-foreground">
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
                        <input value={freeText} onChange={(ev) => setFreeText(ev.target.value)} className={INPUT_CLASS} />
                      </label>
                      <label className="flex flex-col gap-1.5 text-sm font-medium text-muted-foreground">
                        {t.mealSlot}
                        <select value={freeSlot} onChange={(ev) => setFreeSlot(ev.target.value as MealSlot | '')} className={INPUT_CLASS}>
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
              <fieldset className="lg:col-span-3 grid grid-cols-2 sm:grid-cols-3 gap-4 content-start min-w-0">
                <legend className="text-sm font-semibold text-foreground mb-3">{t.gBody}</legend>
                {field(t.waist, waist, setWaist)}
                {field(t.hip, hip, setHip)}
              </fieldset>
            )}
            <div className="col-span-full flex flex-wrap items-center gap-4">
              <button type="submit" disabled={saving} className={primaryBtn}>{saving ? t.saving : t.save}</button>
              {(formError || error) && <p role="alert" className="text-sm text-destructive">{formError ?? error}</p>}
            </div>
          </form>
        )}

        {loading ? <p className="text-sm text-muted-foreground">{t.loading}</p> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {tiles.map((x) => (
              <button key={x.key} type="button" aria-pressed={selected === x.key} disabled={x.points.length === 0}
                onClick={() => setSelected(selected === x.key ? null : x.key)}
                className={`text-left flex flex-col gap-2 rounded-2xl p-4 border-2 transition-colors disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${selected === x.key ? 'bg-card border-foreground' : 'bg-secondary border-transparent enabled:hover:border-border-empty'}`}>
                <span className="flex items-center gap-2 text-base font-semibold text-foreground"><Icon name={x.icon} size={20} className={x.iconCls} /> {x.title}</span>
                <span className="flex items-baseline gap-1.5 text-foreground min-h-10">
                  {x.value != null ? <span className="text-3xl font-semibold tracking-tight tabular-nums">{x.value}</span>
                    : <span className="block w-6 h-1 rounded-full bg-border-empty self-center" aria-label={t.noData} />}
                  {x.unit && <span className="text-sm text-muted-foreground">{x.unit}</span>}
                </span>
                <span className={`text-sm ${x.noteCls ?? 'text-muted-foreground'}`}>{x.note}</span>
              </button>
            ))}
            <Link href="/progress" className="flex flex-col gap-2 rounded-2xl p-4 border-2 border-dashed border-border-empty hover:border-primary/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className="flex items-center gap-2 text-base font-semibold text-foreground"><Icon name="scale" size={20} className="text-muted-foreground" /> {t.cWeight}</span>
              <span className="text-sm text-muted-foreground"><LinkArrow>{t.weightMoved}</LinkArrow></span>
            </Link>
          </div>
        )}

        {active && (
          <div className="flex flex-col gap-2 rounded-2xl bg-secondary p-4">
            <h3 className="text-sm font-semibold text-foreground">{t.trend} · {active.title}</h3>
            <LineChart points={active.points} unit={active.unit} refHigh={active.refHigh} />
            {active.chartNote && <p className="text-sm text-muted-foreground">{active.chartNote}</p>}
          </div>
        )}

        {undo && (
          <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-2 text-sm text-muted-foreground">
            {t.removed}
            <button type="button" onClick={handleUndo} className="inline-flex items-center min-h-10 px-2 font-semibold text-vino hover:underline">{t.undo}</button>
          </div>
        )}
        {listed.length > 0 && (
          <details className="border-t border-border pt-3">
            <summary className="cursor-pointer min-h-10 flex items-center text-sm font-semibold text-foreground">{t.entries} ({listed.length})</summary>
            <ul className="mt-1 flex flex-col divide-y divide-border max-h-64 overflow-y-auto">
              {[...listed].reverse().map((e) => {
                const dayList = e.glucose_context === 'post_meal' ? (analysesByDate.get(e.date) ?? []) : [];
                const normalizedLabel = normalizeMealLabel(e.meal_label);
                const matchedAnalysis = normalizedLabel
                  ? dayList.find((a) => normalizeMealLabel(analysisLabel(a, hideNumbers, isEs)) === normalizedLabel)
                  : undefined;
                const linkedAnalyses = matchedAnalysis ? [matchedAnalysis] : dayList.slice(0, 2);
                return (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm text-muted-foreground">
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                    <span>
                      <strong className="text-foreground">{e.date}</strong>
                      {e.glucose_mg_dl != null && ` · ${lang === 'es' ? 'glucosa' : 'glucose'} ${e.glucose_mg_dl} (${t.ctx[e.glucose_context!]})${e.meal_label ? ` · ${e.meal_label}` : ''}${e.minutes_after_meal ? ` · ${e.minutes_after_meal / 60} h` : ''}`}
                      {e.insulin_uiu_ml != null && ` · ${lang === 'es' ? 'insulina' : 'insulin'} ${e.insulin_uiu_ml}`}
                      {e.systolic != null && ` · ${e.systolic}/${e.diastolic} mmHg`}
                      {!hideNumbers && e.waist_cm != null && ` · ${lang === 'es' ? 'cintura' : 'waist'} ${e.waist_cm}`}
                      {!hideNumbers && e.hip_cm != null && ` · ${lang === 'es' ? 'cadera' : 'hip'} ${e.hip_cm}`}
                    </span>
                    {linkedAnalyses.map((a) => (
                      <Link
                        key={a.id}
                        href={`/nutrition?tab=analyze&analysis=${a.id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-rosa-soft px-2.5 py-0.5 text-xs font-semibold text-vino hover:underline"
                      >
                        <span>{matchedAnalysis ? t.viewAnalysis : `${t.dayAnalysis}: ${analysisLabel(a, hideNumbers, isEs)}`}</span>
                        <Icon name="arrow_forward" size={12} />
                      </Link>
                    ))}
                  </span>
                  <button type="button" onClick={() => handleRemove(e)} className="inline-flex items-center min-h-10 px-2 text-sm font-semibold text-destructive hover:underline shrink-0" aria-label={`${t.del} ${e.date}`}>
                    {t.del}
                  </button>
                </li>
                );
              })}
            </ul>
          </details>
        )}
      </Panel>
    </div>
  );
};

export default BodyMetricsSection;
