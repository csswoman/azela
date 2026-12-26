'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useLabResults, type LabResult } from '@/hooks/useLabResults';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { useAppStore } from '@/stores/appStore';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { card, field, linkBtn, primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import {
  derivedSeries, effectiveRange, FAI_HIGH, formatRange, freeAndrogenIndex, homaIr, LAB_MARKERS, markerInfo, markerLabel, markerStatus,
  type LabMarker,
} from '@/lib/pmos/metrics';
import {
  buildLabChartEvents, filterLabPointsByRange, LAB_TIME_RANGES, partitionLabChartEvents, summarizeLabSeries, type LabTimeRange,
} from '@/lib/pmos/labHistory';
import { LAB_TOPICS, topicOf, type LabKey, type LabTopic } from '@/lib/pmos/labGroups';
import { convertToCanonical, unitOptions } from '@/lib/pmos/units';
import { getMarkerExplainer, inspectLabCompatibility, KIND_LABEL } from '@/lib/pmos/markerExplainer';
import LabScanDialog from './LabScanDialog';
import { parseNum, todayLocal } from './shared';
import { useDoctorQuestion } from './useDoctorQuestion';
import { type Lang, fmtShort } from './ui';
import { dateScale, Gauge, MiniGauge, PointChart, TONES, valueScale, type Tone } from './visuals';

const T = {
  es: {
    topicsLabel: 'Grupos de análisis', of: 'de', upload: 'Subir PDF del laboratorio', refTable: 'Ver tabla de valores de referencia',
    typical: (r: string) => `Rango típico: ${r}`, labTypical: (r: string) => `Rango de tu laboratorio: ${r}`, noTypical: 'Sin rango típico en la app: usa el de tu laboratorio',
    unit: 'Unidad', date: 'Fecha', labRange: 'Rango de tu laboratorio (opcional)', rangeLow: 'Mínimo', rangeHigh: 'Máximo', same: 'En la misma unidad que el valor.',
    save: 'Guardar resultado', saving: 'Guardando…', saved: 'Resultado guardado.', history: 'Historial',
    less: 'Restar', more: 'Sumar', value: 'Valor', write: 'Escribe tu resultado',
    errValue: 'Escribe un valor mayor que 0.', errRange: 'Revisa el rango: usa números y que el mínimo no supere el máximo.',
    noData: 'Sin datos', high: 'Por encima del rango típico', low: 'Por debajo del rango típico', ok: 'Dentro del rango típico', none: 'Sin rango de referencia',
    labTag: ' (rango de tu laboratorio)', loading: 'Cargando…', undo: 'Deshacer', removed: 'Resultado eliminado.', del: 'Eliminar resultado del',
    fai: 'Índice de andrógenos libres', derived: 'Se calcula con testosterona total y SHBG del mismo día.', homaNote: 'Se calcula con glucosa e insulina en ayunas del mismo día.',
    refTitle: 'Valores de referencia', refTest: 'Análisis', refRange: 'Normal', refDetail: 'Detalle', byPhase: 'Según fase o categoría', under: 'menos de',
    refSource: 'Rangos orientativos para mujeres adultas, basados en guías clínicas (ADA, NCEP ATP III, Endocrine Society) y rangos habituales de laboratorio. Cada laboratorio publica el suyo según su método: ese es el que manda.',
    footer: 'La zona verde es un rango típico para mujeres adultas; manda el rango de tu laboratorio. LH y FSH cambian con la fase del ciclo. Tus resultados son privados y nunca se envían a nadie automáticamente. Revísalos con tu médica.',
    trend: 'Evolución', period: 'Periodo', ranges: { '3m': '3 meses', '6m': '6 meses', '12m': '1 año', all: 'Todo' } as Record<LabTimeRange, string>,
    latest: 'Último', change: 'Cambio', minMax: 'Mín y máx',
    singlePoint: 'Con una medición más verás la línea entre fechas.', emptyRange: 'No hay resultados en este periodo.', seeAll: 'Ver todo',
    emptyChart: 'Guarda tu primer resultado para empezar la gráfica.', band: 'Rango típico', bandLab: 'Rango de tu laboratorio',
    events: 'Cambios de medicación en este periodo', prior: 'Medicación iniciada antes del primer análisis',
    logTesto: 'Registrar testosterona', logShbg: 'Registrar SHBG', method: 'Sensible al método de lab', visit: 'Para tu consulta',
    add: 'Añadir a mi consulta', added: 'En tu consulta', addErr: 'No se pudo guardar la pregunta. Revisa tu conexión.',
    incompatible: 'Hay un resultado con una unidad no compatible con este marcador. Sepáralo antes de comparar tendencias.',
    mixed: (u: string) => `Se detectaron unidades distintas (${u}). Verifica la conversión antes de comparar.`,
    missing: (n: number, all: number) => `${n} de ${all} resultados no incluyen el rango de referencia de tu laboratorio.`,
  },
  en: {
    topicsLabel: 'Test groups', of: 'of', upload: 'Upload lab PDF', refTable: 'See the reference table',
    typical: (r: string) => `Typical range: ${r}`, labTypical: (r: string) => `Your lab's range: ${r}`, noTypical: "No typical range in the app: use your lab's",
    unit: 'Unit', date: 'Date', labRange: "Your lab's range (optional)", rangeLow: 'Low', rangeHigh: 'High', same: 'In the same unit as the value.',
    save: 'Save result', saving: 'Saving…', saved: 'Result saved.', history: 'History',
    less: 'Decrease', more: 'Increase', value: 'Value', write: 'Enter your result',
    errValue: 'Enter a value greater than 0.', errRange: 'Check the range: use numbers, with the low value not above the high one.',
    noData: 'No data', high: 'Above the typical range', low: 'Below the typical range', ok: 'Within the typical range', none: 'No reference range',
    labTag: " (your lab's range)", loading: 'Loading…', undo: 'Undo', removed: 'Result deleted.', del: 'Delete result from',
    fai: 'Free androgen index', derived: 'Calculated from same-day total testosterone and SHBG.', homaNote: 'Calculated from same-day fasting glucose and insulin.',
    refTitle: 'Reference values', refTest: 'Test', refRange: 'Normal', refDetail: 'Detail', byPhase: 'By phase or category', under: 'under',
    refSource: 'Approximate ranges for adult women, based on clinical guidelines (ADA, NCEP ATP III, Endocrine Society) and common lab ranges. Each lab publishes its own for its method: that one takes priority.',
    footer: "The green zone is a typical range for adult women; your lab's own range takes priority. LH and FSH vary with cycle phase. Your results are private and never sent to anyone automatically. Review them with your doctor.",
    trend: 'Trend', period: 'Period', ranges: { '3m': '3 months', '6m': '6 months', '12m': '1 year', all: 'All' } as Record<LabTimeRange, string>,
    latest: 'Latest', change: 'Change', minMax: 'Min and max',
    singlePoint: 'One more result will draw the line between dates.', emptyRange: 'No results in this period.', seeAll: 'See all',
    emptyChart: 'Save your first result to start the chart.', band: 'Typical range', bandLab: "Your lab's range",
    events: 'Medication changes in this period', prior: 'Medication started before the first test',
    logTesto: 'Log testosterone', logShbg: 'Log SHBG', method: 'Lab method-sensitive', visit: 'For your visit',
    add: 'Add to my visit', added: 'In your visit', addErr: 'Could not save the question. Check your connection.',
    incompatible: 'One or more results use a unit incompatible with this marker. Separate them before comparing trends.',
    mixed: (u: string) => `Mixed units detected (${u}). Verify conversion before comparing.`,
    missing: (n: number, all: number) => `${n} of ${all} results are missing your lab's reference range.`,
  },
};

const TOPIC: Record<LabTopic, { es: string; en: string; icon: string; tone: Tone }> = {
  androgens: { es: 'Andrógenos', en: 'Androgens', icon: 'biotech', tone: 'rosa' },
  ovulation: { es: 'Ciclo y ovulación', en: 'Cycle and ovulation', icon: 'calendar_month', tone: 'lila' },
  thyroid: { es: 'Tiroides y otras', en: 'Thyroid and others', icon: 'neck', tone: 'agua' },
  glucose: { es: 'Glucosa e insulina', en: 'Glucose and insulin', icon: 'glucose', tone: 'durazno' },
  lipids: { es: 'Lípidos', en: 'Lipids', icon: 'drop_half', tone: 'verde' },
  vitamins: { es: 'Vitaminas e hígado', en: 'Vitamins and liver', icon: 'wb_sunny', tone: 'durazno' },
};

const num = (n: number) => String(Number(n.toFixed(2)));
const stepFor = (v: number) => (v >= 10 ? 1 : v >= 1 ? 0.1 : 0.01);

/** Lab results by topic: a list with a small gauge each, and one panel to log a test and see its trend. */
const LabResultsSection: React.FC<{ lang?: Lang; focus?: { marker: LabMarker } | null; children?: React.ReactNode }> = ({ lang = 'es', focus, children }) => {
  const t = T[lang];
  const es = lang === 'es';
  const today = todayLocal();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { results, loading, saving, error, add, addMany, remove } = useLabResults();
  const { anchors } = useTreatmentAnchors(userId);
  const { hideNumbers } = useDisplayPrefs();
  const { state: questions, ask } = useDoctorQuestion();
  const [marker, setMarker] = useState<LabKey>(focus?.marker ?? 'testosterone');
  const [timeRange, setTimeRange] = useState<LabTimeRange>('12m');
  const [value, setValue] = useState('');
  /** The field still shows the latest result as it was saved, not something typed. */
  const [prefilledWith, setPrefilledWith] = useState<number | null>(null);
  const [unit, setUnit] = useState('');
  const [date, setDate] = useState(today);
  const [refLow, setRefLow] = useState('');
  const [refHigh, setRefHigh] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [undoRow, setUndoRow] = useState<LabResult | null>(null);
  const [tableOpen, setTableOpen] = useState(false);
  const panelRef = useRef<HTMLElement>(null);

  const homaDerived = useMemo(() => derivedSeries(results, 'fasting_glucose', 'fasting_insulin', homaIr), [results]);
  const fai = useMemo(() => derivedSeries(results, 'testosterone', 'shbg', freeAndrogenIndex), [results]);

  const seriesFor = (key: LabKey) => {
    if (key === 'fai') return fai;
    let points = results.filter((r) => r.marker === key).map((r) => ({ date: r.date, value: r.value }));
    if (key === 'homa_ir') {
      const typed = new Set(points.map((p) => p.date));
      points = [...points, ...homaDerived.filter((p) => !typed.has(p.date))].sort((a, b) => a.date.localeCompare(b.date));
    }
    return points;
  };
  const topic = topicOf(marker);
  const describe = (key: LabKey) => {
    const points = seriesFor(key);
    const latest = points.at(-1) ?? null;
    if (key === 'fai') {
      return {
        key, points, latest, label: t.fai, unit: '%', low: 0 as number | null, high: FAI_HIGH as number | null, fromLab: false,
        typical: `${t.under} ${FAI_HIGH} %` as string | null, status: !latest ? null : latest.value >= FAI_HIGH ? 'high' as const : 'ok' as const, statusFor: (v: number) => (v >= FAI_HIGH ? 'high' as const : 'ok' as const),
      };
    }
    const info = markerInfo(key);
    const row = latest ? results.filter((r) => r.marker === key && r.date === latest.date).at(-1) : undefined;
    const lab = row ? { low: row.ref_low, high: row.ref_high } : null;
    const range = effectiveRange(info, lab);
    return {
      key, points, latest, label: markerLabel(info, lang), unit: info.unit, low: range.low, high: range.high, fromLab: range.source === 'lab',
      typical: formatRange(range.low, range.high, info.unit, lang), status: latest ? markerStatus(info, latest.value, lab) : null, statusFor: (v: number) => markerStatus(info, v, lab),
    };
  };
  const statusText = (s: ReturnType<typeof markerStatus> | null, fromLab: boolean) => {
    if (s == null) return { text: t.noData, cls: 'text-muted-foreground' };
    if (s === 'none') return { text: t.none, cls: 'text-muted-foreground' };
    return { text: t[s] + (fromLab ? t.labTag : ''), cls: s === 'ok' ? 'text-verde-ink' : 'text-durazno-ink' };
  };

  const choose = (key: LabKey, scroll = false) => {
    setMarker(key);
    setUnit(''); setRefLow(''); setRefHigh('');
    setFormError(null); setSavedMsg(false);
    const last = key === 'fai' ? undefined : seriesFor(key).at(-1);
    setValue(last ? num(last.value) : '');
    setPrefilledWith(last?.value ?? null);
    // Below the two-column layout the panel sits under the list.
    if (scroll && window.matchMedia('(max-width: 1279px)').matches) requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  // Jump from another tab ("Marcar como realizada", "Añadir") straight to a test.
  useEffect(() => {
    if (focus) choose(focus.marker, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  // Fill the field with the latest value once results load.
  const prefilled = useRef(false);
  useEffect(() => {
    if (loading || prefilled.current) return;
    prefilled.current = true;
    if (!value) choose(marker);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const isFai = marker === 'fai';
  const info = isFai ? null : markerInfo(marker);
  const current = describe(marker);
  const units = isFai ? [] : unitOptions(marker);
  const shownUnit = isFai ? '%' : unit || units[0]?.label || info!.unit;
  const perUnit = units.find((u) => u.label === shownUnit)?.toCanonical(1) || 1;
  const history = isFai ? [] : results.filter((r) => r.marker === marker).slice().reverse();
  const compatibility = useMemo(() => inspectLabCompatibility(marker, history), [marker, history]);
  const explainer = getMarkerExplainer(marker);
  const question = es ? explainer.questionEs : explainer.questionEn;
  const asked = questions[marker];

  /** No-numbers mode: the saved result stays out of the field; only what she types shows. */
  const savedHidden = hideNumbers && prefilledWith != null;
  const typed = parseNum(value);
  const reading = isFai ? current.latest?.value ?? null : prefilledWith ?? (typed == null ? null : convertToCanonical(marker, typed, shownUnit));
  const readingStatus = reading == null ? null : current.statusFor(reading);
  const readingText = statusText(readingStatus, current.fromLab);

  const points = useMemo(() => filterLabPointsByRange(current.points, timeRange, today), [current.points, timeRange, today]);
  const { onChart, prior } = useMemo(
    () => partitionLabChartEvents(buildLabChartEvents(anchors, timeRange, today, lang), points, timeRange),
    [anchors, timeRange, today, lang, points],
  );
  const summary = summarizeLabSeries(points);
  const xAt = dateScale([...points.map((p) => p.date), ...onChart.map((e) => e.date)]);
  const y = valueScale([...points.map((p) => p.value), current.low, current.high]);
  const labelled = new Set([0, points.length - 1]);

  const type = (next: string) => { setValue(next); setPrefilledWith(null); setSavedMsg(false); };
  const bump = (dir: 1 | -1) => {
    const cur = savedHidden ? 0 : parseNum(value) ?? 0;
    const step = stepFor(cur || (current.high ?? 1) / perUnit);
    type(num(Math.max(0, Math.round((cur + dir * step) / step) * step)));
  };
  /** A saved result is rewritten in the new unit; a typed number stays, since the unit describes it. */
  const changeUnit = (next: string) => {
    setUnit(next);
    const factor = units.find((u) => u.label === next)?.toCanonical(1) || 1;
    if (prefilledWith != null) setValue(num(prefilledWith / factor));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (marker === 'fai') return;
    if (reading == null || savedHidden) { setFormError(t.errValue); return; }
    const bound = (s: string) => { const n = s.trim() ? parseNum(s) : null; return n == null ? null : convertToCanonical(marker, n, shownUnit); };
    const low = bound(refLow);
    const high = bound(refHigh);
    if ((refLow.trim() && low == null) || (refHigh.trim() && high == null) || (low != null && high != null && low > high)) {
      setFormError(t.errRange); return;
    }
    setFormError(null);
    if (await add(marker, reading, date, { low, high })) {
      setRefLow(''); setRefHigh(''); setSavedMsg(true);
      if (hideNumbers) { setValue(''); setPrefilledWith(null); }
    }
  };
  const handleRemove = async (r: LabResult) => { await remove(r.id); setUndoRow(r); };
  const handleUndo = async () => {
    if (!undoRow) return;
    await add(undoRow.marker, undoRow.value, undoRow.date, { low: undoRow.ref_low, high: undoRow.ref_high });
    setUndoRow(null);
  };

  const warnings = [
    compatibility.hasIncompatibleUnit && t.incompatible,
    !compatibility.hasIncompatibleUnit && compatibility.hasMixedUnits && t.mixed(compatibility.distinctUnits.join(', ')),
    history.length > 0 && compatibility.missingRangeCount > 0 && t.missing(compatibility.missingRangeCount, history.length),
  ].filter((w): w is string => !!w);
  const notes = [info && (es ? info.noteEs : info.noteEn), marker === 'homa_ir' && !info?.noteEs && t.homaNote, isFai && t.derived].filter((n): n is string => !!n);
  const phases = !hideNumbers && info && (es ? info.refEs : info.refEn);
  const topicMarkers = LAB_TOPICS.find((x) => x.id === topic)!.markers.map(describe);
  const undoBar = undoRow && (
    <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-1 text-sm text-foreground">
      {t.removed}<button type="button" onClick={handleUndo} className={linkBtn}>{t.undo}</button>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t.topicsLabel} className="grid grid-cols-3 lg:grid-cols-6 gap-1 sm:gap-2">
        {LAB_TOPICS.map((g) => {
          const look = TOPIC[g.id];
          const tone = TONES[look.tone];
          const on = g.id === topic;
          const done = g.markers.filter((m) => seriesFor(m).length > 0).length;
          return (
            <button key={g.id} type="button" aria-pressed={on} onClick={() => { if (!on) choose(g.markers.find((m) => seriesFor(m).length > 0) ?? g.markers[0]); }}
              className={`flex flex-col items-center gap-2 rounded-3xl px-1 py-3 text-center text-sm font-semibold leading-tight text-foreground transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-card' : 'hover:bg-card/60'}`}>
              <ProgressRing value={done} goal={g.markers.length} stroke={tone.stroke} width={7} className="size-[62px]">
                <span className={`grid size-[46px] place-items-center rounded-full ${on ? `${tone.solid} text-white dark:text-[#2A1A22]` : `${tone.soft} ${tone.ink}`}`}><Icon name={look.icon} size={22} /></span>
              </ProgressRing>
              <span>{look[lang]}<span className="block text-[13px] font-normal text-muted-foreground tabular-nums">{done} {t.of} {g.markers.length}</span></span>
            </button>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-12">
        <section aria-label={TOPIC[topic][lang]} className={`${card} flex flex-col gap-3 min-w-0 xl:col-span-4`}>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">{TOPIC[topic][lang]}</h2>
          {loading ? <p className="text-sm text-muted-foreground">{t.loading}</p> : (
            <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-1 xl:auto-rows-[76px] gap-2">
              {topicMarkers.map((m) => {
                const active = m.key === marker;
                const off = m.status === 'high' || m.status === 'low';
                return (
                  <li key={m.key} className="flex min-w-0">
                    <button type="button" aria-pressed={active} onClick={() => choose(m.key, true)}
                      className={`w-full min-w-0 flex max-xl:flex-col xl:items-center gap-1.5 xl:gap-3.5 rounded-[20px] border-2 px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? 'bg-rosa-soft border-primary' : 'bg-secondary border-transparent hover:bg-segmented'}`}>
                      <MiniGauge value={m.latest?.value ?? null} low={m.low} high={m.high} off={off} />
                      <span className="min-w-0 flex-1 text-sm font-semibold leading-tight text-foreground">{m.label}
                        <span className={`mt-0.5 block text-[13px] font-normal ${off ? 'text-durazno-ink' : 'text-muted-foreground'}`}>
                          {m.latest && hideNumbers ? statusText(m.status, m.fromLab).text : m.latest ? <><b className="font-semibold tabular-nums">{num(m.latest.value)}</b> {m.unit}<span className="sr-only">. {statusText(m.status, m.fromLab).text}</span></> : t.noData}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 xl:flex-col xl:items-stretch">
            <div className="max-sm:w-full max-sm:[&>button]:w-full max-sm:[&>button]:justify-center xl:[&>button]:w-full xl:[&>button]:justify-center"><LabScanDialog lang={lang} saving={saving} onSave={addMany} label={t.upload} icon="description" /></div>
            {!hideNumbers && <button type="button" onClick={() => setTableOpen(true)} className={`${linkBtn} xl:self-start`}>{t.refTable}</button>}
          </div>
        </section>

        <section ref={panelRef} aria-labelledby="lab-panel-title" className={`${card} flex flex-col gap-5 min-w-0 scroll-mt-4 xl:col-span-8`}>
          <div>
            <h2 id="lab-panel-title" className="text-2xl font-semibold tracking-tight text-foreground">{current.label}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{hideNumbers && current.typical ? (current.fromLab ? t.bandLab : t.band) : !current.typical ? t.noTypical : current.fromLab ? t.labTypical(current.typical) : t.typical(current.typical)}</p>
          </div>
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-7">
            {isFai ? (
              <div className="flex flex-col gap-4">
                <Gauge value={reading} low={null} high={FAI_HIGH} off={readingStatus === 'high'} format={hideNumbers ? () => '' : num}>
                  {!hideNumbers && <><b className="text-5xl font-semibold tracking-tight tabular-nums text-foreground">{reading != null ? num(reading) : '–'}</b>%</>}
                </Gauge>
                <p className={`text-center text-sm font-semibold ${readingText.cls}`}>{readingText.text}</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => choose('testosterone')} className={softBtn}>{t.logTesto}</button>
                  <button type="button" onClick={() => choose('shbg')} className={softBtn}>{t.logShbg}</button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4 min-w-0">
                <Gauge value={reading} low={current.low} high={current.high} off={readingStatus === 'high' || readingStatus === 'low'} format={(v) => (hideNumbers ? '' : num(v / perUnit))}>
                  <input inputMode="decimal" value={savedHidden ? '' : value} placeholder="–" aria-label={`${t.value} (${shownUnit || current.label})`} onChange={(e) => type(e.target.value)}
                    className="w-40 rounded-2xl bg-transparent text-center text-5xl font-semibold tracking-tight tabular-nums text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary" />
                  {shownUnit}
                </Gauge>
                <div className="flex items-center justify-center gap-3">
                  <button type="button" onClick={() => bump(-1)} aria-label={t.less} className={roundBtn}><Icon name="remove" size={20} /></button>
                  <p aria-live="polite" className={`w-48 text-center text-sm font-semibold text-balance ${reading == null ? 'text-foreground' : readingText.cls}`}>{reading == null ? t.write : readingText.text}</p>
                  <button type="button" onClick={() => bump(1)} aria-label={t.more} className={roundBtn}><Icon name="add" size={20} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground">{t.unit}
                    {units.length > 1
                      ? <select value={shownUnit} onChange={(e) => changeUnit(e.target.value)} className={field}>{units.map((u) => <option key={u.label} value={u.label}>{u.label}</option>)}</select>
                      : <span className={`${field} flex items-center`}>{info!.unit || '–'}</span>}
                  </label>
                  <label className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground">{t.date}
                    <input type="date" value={date} max={today} required onChange={(e) => { setDate(e.target.value); setSavedMsg(false); }} className={field} />
                  </label>
                </div>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">{t.labRange}<Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" /></summary>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <label className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground">{t.rangeLow}<input inputMode="decimal" value={refLow} onChange={(e) => setRefLow(e.target.value)} className={field} /></label>
                    <label className="flex min-w-0 flex-col gap-1 text-sm text-muted-foreground">{t.rangeHigh}<input inputMode="decimal" value={refHigh} onChange={(e) => setRefHigh(e.target.value)} className={field} /></label>
                    <p className="col-span-2 text-sm text-muted-foreground">{t.same}</p>
                  </div>
                </details>
                <button type="submit" disabled={saving} className={`${primaryBtn} w-full`}>{saving ? t.saving : t.save}</button>
                {(formError || error) && <p role="alert" className="text-sm text-destructive">{formError ?? error}</p>}
                {savedMsg && !formError && !error && <p role="status" className="flex items-center gap-1.5 text-sm text-verde-ink"><Icon name="check_circle" size={18} />{t.saved}</p>}
              </form>
            )}

            <div className="flex min-w-0 flex-col gap-3">
              <h3 className="text-base font-semibold text-foreground">{t.trend}</h3>
              <SegmentedControl<LabTimeRange> dense label={t.period} value={timeRange} onChange={setTimeRange} options={LAB_TIME_RANGES.map((r) => ({ id: r, label: t.ranges[r] }))} />
              {current.points.length === 0 ? (
                <div className="grid min-h-[150px] place-items-center rounded-3xl bg-verde-soft-alt p-6"><p className="max-w-[26ch] text-center text-sm text-foreground text-balance">{t.emptyChart}</p></div>
              ) : points.length === 0 ? (
                <div className="grid min-h-[150px] place-items-center rounded-3xl bg-secondary p-6 text-center text-sm text-foreground"><div>{t.emptyRange}<br /><button type="button" onClick={() => setTimeRange('all')} className={linkBtn}>{t.seeAll}</button></div></div>
              ) : (
                <>
                  <PointChart
                    label={`${t.trend}: ${current.label}`} min={y.min} max={y.max} height={150}
                    band={current.low != null || current.high != null ? { from: current.low ?? y.min, to: current.high ?? y.max, text: current.fromLab ? t.bandLab : t.band } : undefined}
                    marks={onChart.map((e) => ({ id: e.id, x: xAt(e.date), text: '', tone: e.kind === 'dose' ? 'durazno' as const : 'lila' as const }))}
                    series={[{ id: 'values', tone: 'rosa', points: points.map((p, i) => ({ x: xAt(p.date), y: p.value, text: hideNumbers ? '' : num(p.value), show: labelled.has(i), label: `${fmtShort(p.date, lang)}: ${hideNumbers ? statusText(current.statusFor(p.value), current.fromLab).text : `${num(p.value)} ${current.unit}`}` })) }]}
                    xLabels={[...new Map([points[0], points.at(-1)!].map((p) => [p.date, p])).values()].map((p) => ({ x: xAt(p.date), text: fmtShort(p.date, lang, false) }))}
                  />
                  {!hideNumbers && <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                    {[[t.latest, num(summary.latest!.value)], ...(summary.delta != null ? [[t.change, `${summary.delta > 0 ? '+' : ''}${num(summary.delta)}`], [t.minMax, `${num(summary.min!)} ${es ? 'a' : 'to'} ${num(summary.max!)}`]] : [])].map(([k, v]) => (
                      <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold tabular-nums text-foreground">{v}</dd></div>
                    ))}
                  </dl>}
                  {points.length === 1 && <p className="text-sm text-muted-foreground">{t.singlePoint}</p>}
                </>
              )}
              {(history.length > 0 || (isFai && fai.length > 0)) && (
                <details className="group" >
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-foreground [&::-webkit-details-marker]:hidden">{t.history} ({isFai ? fai.length : history.length})<Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" /></summary>
                  <ul className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
                    {isFai
                      ? [...fai].reverse().map((r) => <li key={r.date} className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-2.5 text-sm"><b className="font-semibold tabular-nums">{hideNumbers ? statusText(current.statusFor(r.value), false).text : `${num(r.value)} %`}</b><span className="text-muted-foreground">{fmtShort(r.date, lang)}</span></li>)
                      : history.map((r) => (
                        <li key={r.id} className="flex items-center gap-3 rounded-2xl bg-secondary pl-4 pr-1 text-sm">
                          <b className="font-semibold tabular-nums">{hideNumbers ? statusText(markerStatus(info!, r.value, { low: r.ref_low, high: r.ref_high }), false).text : `${num(r.value)} ${current.unit}`}</b><span className="ml-auto text-muted-foreground">{fmtShort(r.date, lang)}</span>
                          <button type="button" onClick={() => void handleRemove(r)} aria-label={`${t.del} ${fmtShort(r.date, lang)}`} className={`${roundBtn} !bg-transparent hover:text-destructive`}><Icon name="delete" size={18} /></button>
                        </li>
                      ))}
                  </ul>
                </details>
              )}
              {undoBar}
            </div>
          </div>

          {points.length > 0 && ([[t.events, onChart], [t.prior, prior]] as const).map(([title, list]) => list.length > 0 && (
            <div key={title}>
              <h4 className="text-sm text-muted-foreground">{title}</h4>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {list.map((ev) => (
                  <li key={ev.id} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold ${ev.kind === 'dose' ? 'bg-durazno-soft text-durazno-ink' : 'bg-lila-soft text-lila-ink'}`}>
                    <Icon name={ev.kind === 'dose' ? 'tune' : 'medication'} size={15} className="shrink-0" />{ev.detail ? `${ev.label}, ${ev.detail.replace(' · ', ' ')}` : ev.label}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="mt-auto rounded-3xl bg-rosa-soft p-4">
            <div className="flex flex-wrap gap-1.5 text-[13px] font-semibold text-vino">
              <span className="rounded-full bg-card px-2.5 py-1">{KIND_LABEL[explainer.kind][lang]}</span>
              {explainer.methodSensitive && <span className="rounded-full bg-card px-2.5 py-1">{t.method}</span>}
            </div>
            <div className="mt-3 grid gap-4 text-sm text-foreground md:grid-cols-2 md:gap-6">
              <div className="flex flex-col gap-1.5 text-pretty">
                <p><b className="font-semibold">{es ? explainer.whatEs : explainer.whatEn}</b> {es ? explainer.contextEs : explainer.contextEn}</p>
                {notes.map((n) => <p key={n}>{n}</p>)}
                {phases && <p><b className="font-semibold">{t.byPhase}:</b> {phases}</p>}
                {warnings.map((w) => <p key={w} className="text-durazno-ink">{w}</p>)}
              </div>
              <div className="flex flex-col items-start gap-2 text-pretty">
                <p><b className="block font-semibold">{t.visit}</b>{question}</p>
                <button type="button" disabled={asked === 'saving' || asked === 'saved'} onClick={() => void ask(marker, question)}
                  className={`${softBtn} !bg-card hover:!bg-secondary ${asked === 'saved' ? 'text-verde-ink !opacity-100' : ''}`}>
                  {asked === 'saved' && <Icon name="check" size={18} />}{asked === 'saved' ? t.added : asked === 'saving' ? t.saving : t.add}
                </button>
                {asked === 'error' && <p role="alert" className="text-destructive">{t.addErr}</p>}
              </div>
            </div>
          </div>
        </section>
      </div>

      {children}
      <p className="text-sm text-muted-foreground text-pretty">{t.footer}</p>

      {tableOpen && (
        <Dialog title={t.refTitle} description={t.refSource} size="lg" onClose={() => setTableOpen(false)}>
          <table className="w-full text-left text-sm">
            <thead className="max-sm:sr-only text-muted-foreground"><tr><th scope="col" className="pb-2 pr-3 font-semibold">{t.refTest}</th><th scope="col" className="pb-2 pr-3 font-semibold">{t.refRange}</th><th scope="col" className="pb-2 font-semibold">{t.refDetail}</th></tr></thead>
            {LAB_TOPICS.map((g) => (
              <tbody key={g.id} className="max-sm:block">
                <tr className="max-sm:block"><th scope="colgroup" colSpan={3} className={`max-sm:block pt-4 pb-1.5 text-base font-semibold ${TONES[TOPIC[g.id].tone].ink}`}>{TOPIC[g.id][lang]}</th></tr>
                {g.markers.map((k) => {
                  const m = k === 'fai' ? null : LAB_MARKERS.find((x) => x.key === k)!;
                  return (
                    <tr key={k} className="align-top max-sm:grid max-sm:grid-cols-[1fr_auto] max-sm:gap-x-3 max-sm:py-1.5">
                      <th scope="row" className="py-1.5 pr-3 font-semibold text-foreground max-sm:p-0">{m ? markerLabel(m, lang) : t.fai}</th>
                      <td className="py-1.5 pr-3 whitespace-nowrap tabular-nums text-foreground max-sm:p-0">{m ? formatRange(m.low, m.high, m.unit, lang) ?? '–' : `${t.under} ${FAI_HIGH} %`}</td>
                      <td className="py-1.5 text-muted-foreground text-pretty max-sm:col-span-2 max-sm:p-0">{m ? (es ? m.refEs : m.refEn) ?? (es ? m.noteEs : m.noteEn) ?? '' : t.derived}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </Dialog>
      )}
    </div>
  );
};

export default LabResultsSection;
