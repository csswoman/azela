'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLabResults, type LabResult } from '@/hooks/useLabResults';
import { useTreatmentAnchors } from '@/hooks/useTreatmentAnchors';
import { useAppStore } from '@/stores/appStore';
import { LineChart } from '@/components/ui/LineChart';
import {
  derivedSeries, effectiveRange, FAI_HIGH, formatRange, freeAndrogenIndex, homaIr, LAB_MARKERS, markerInfo, markerLabel, markerStatus,
  type LabGroup, type LabMarker,
} from '@/lib/pmos/metrics';
import {
  buildLabChartEvents, filterLabPointsByRange, LAB_TIME_RANGES, partitionLabChartEvents, summarizeLabSeries, type LabTimeRange,
} from '@/lib/pmos/labHistory';
import { convertToCanonical, unitOptions } from '@/lib/pmos/units';
import { getMarkerExplainer, inspectLabCompatibility, KIND_LABEL } from '@/lib/pmos/markerExplainer';
import { Icon } from '@/components/ui/Icon';
import LabScanDialog from './LabScanDialog';
import { parseNum, todayLocal } from './shared';
import { Panel, RangeBar, primaryBtn, type Lang } from './ui';

const T = {
  es: {
    title: 'Resultados de laboratorio', sub: 'Toca un análisis para registrarlo o ver su historial', upload: 'Subir PDF del laboratorio',
    register: 'Registrar', typical: (lo: string) => `Rango típico: ${lo}`, noTypical: 'Sin rango típico en la app: usa el de tu laboratorio',
    unit: 'Unidad', date: 'Fecha', labRange: 'Rango de tu laboratorio (opcional)', rangeLow: 'Mínimo', rangeHigh: 'Máximo', same: 'En la misma unidad que el valor.',
    save: 'Guardar resultado', saving: 'Guardando…', saved: 'Resultado guardado.', history: 'Historial', noHistory: 'Aún no hay resultados de este análisis.',
    privacy: 'Tus resultados son privados y nunca se envían a nadie automáticamente.',
    less: 'Restar', more: 'Sumar', value: 'Valor',
    errValue: 'Escribe un valor mayor que 0.', errRange: 'Revisa el rango: usa números y que el mínimo no supere el máximo.',
    noData: 'Sin datos', high: 'Por encima del rango típico', low: 'Por debajo del rango típico', ok: 'Dentro del rango típico', none: 'Sin rango de referencia',
    labTag: ' (rango de tu laboratorio)', loading: 'Cargando…', undo: 'Deshacer', removed: 'Resultado eliminado.', del: 'Eliminar',
    groups: { hormones: 'Hormonas', metabolic: 'Glucosa e insulina', lipids: 'Lípidos', other: 'Vitaminas' } as Record<LabGroup, string>,
    fai: 'Índice de andrógenos libres', derived: 'Se calcula con testosterona total y SHBG del mismo día.',
    homaNote: 'Se calcula con glucosa e insulina en ayunas del mismo día.',
    refShort: 'Ref.', refLab: 'Ref. de tu lab', refTitle: 'Valores de referencia', refTest: 'Análisis', refRange: 'Normal', refDetail: 'Detalle',
    byPhase: 'Según fase o categoría',
    refSource: 'Rangos orientativos para mujeres adultas, basados en guías clínicas (ADA, NCEP ATP III, Endocrine Society) y rangos habituales de laboratorio. Cada laboratorio publica el suyo según su método: ese es el que manda.',
    footer: 'La franja es un rango típico para mujeres adultas; manda el rango de tu laboratorio. LH y FSH cambian con la fase del ciclo. Revisa tus resultados con tu médica.',
    chartTitle: (name: string) => `Evolución: ${name}`,
    chartSub: 'Muestra la tendencia en el tiempo para revisar en consulta.',
    ranges: { '3m': '3 meses', '6m': '6 meses', '12m': '1 año', all: 'Todo' } as Record<LabTimeRange, string>,
    latest: 'Último', change: 'Cambio', minMax: 'Mín – Máx', entriesCount: (n: number) => `${n} ${n === 1 ? 'medición' : 'mediciones'}`,
    singlePoint: 'Con una medición más verás la línea de evolución entre fechas.',
    emptyRange: 'No hay resultados en este periodo. Cambia el rango o elige «Todo».',
    emptyChart: 'Registra tu primer resultado para comenzar la gráfica de evolución.',
    selectedPoint: 'Punto seleccionado',
    legendValue: 'Resultado',
    legendTypical: 'Rango típico',
    legendTypicalLab: 'Ref. de tu lab',
    legendMedStart: 'Inicio de medicación',
    legendDoseChange: 'Cambio de dosis',
    eventsHeading: 'Cambios de medicación en este periodo',
    priorEventsHeading: 'Medicación iniciada antes del primer análisis',
    viewChart: 'Ver gráfica',
    faiFormTitle: 'Cálculo automático',
    faiLogTesto: 'Registrar testosterona',
    faiLogShbg: 'Registrar SHBG',
    logValueBtn: 'Registrar valor',
  },
  en: {
    title: 'Lab results', sub: 'Tap a test to log it or see its history', upload: 'Upload lab PDF',
    register: 'Log', typical: (lo: string) => `Typical range: ${lo}`, noTypical: "No typical range in the app: use your lab's",
    unit: 'Unit', date: 'Date', labRange: "Your lab's range (optional)", rangeLow: 'Low', rangeHigh: 'High', same: 'In the same unit as the value.',
    save: 'Save result', saving: 'Saving…', saved: 'Result saved.', history: 'History', noHistory: 'No results for this test yet.',
    privacy: 'Your results are private and never sent to anyone automatically.',
    less: 'Decrease', more: 'Increase', value: 'Value',
    errValue: 'Enter a value greater than 0.', errRange: 'Check the range: use numbers, with the low value not above the high one.',
    noData: 'No data', high: 'Above the typical range', low: 'Below the typical range', ok: 'Within the typical range', none: 'No reference range',
    labTag: " (your lab's range)", loading: 'Loading…', undo: 'Undo', removed: 'Result deleted.', del: 'Delete',
    groups: { hormones: 'Hormones', metabolic: 'Glucose & insulin', lipids: 'Lipids', other: 'Vitamins' } as Record<LabGroup, string>,
    fai: 'Free androgen index', derived: 'Calculated from same-day total testosterone and SHBG.',
    homaNote: 'Calculated from same-day fasting glucose and insulin.',
    refShort: 'Ref.', refLab: "Your lab's ref.", refTitle: 'Reference values', refTest: 'Test', refRange: 'Normal', refDetail: 'Detail',
    byPhase: 'By phase or category',
    refSource: "Approximate ranges for adult women, based on clinical guidelines (ADA, NCEP ATP III, Endocrine Society) and common lab ranges. Each lab publishes its own for its method: that one takes priority.",
    footer: "The band is a typical range for adult women; your lab's own range takes priority. LH and FSH vary with cycle phase. Review your results with your doctor.",
    chartTitle: (name: string) => `Trend: ${name}`,
    chartSub: 'Visual history over time to review at your appointment.',
    ranges: { '3m': '3 mo', '6m': '6 mo', '12m': '1 yr', all: 'All' } as Record<LabTimeRange, string>,
    latest: 'Latest', change: 'Change', minMax: 'Min – Max', entriesCount: (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
    singlePoint: 'Add one more entry on another date to draw the trend line.',
    emptyRange: 'No results in this window. Change the range or select "All".',
    emptyChart: 'Log your first result to start tracking the trend over time.',
    selectedPoint: 'Selected reading',
    legendValue: 'Result',
    legendTypical: 'Typical range',
    legendTypicalLab: "Your lab's ref.",
    legendMedStart: 'Medication started',
    legendDoseChange: 'Dose change',
    eventsHeading: 'Medication changes in this window',
    priorEventsHeading: 'Medication started before first lab',
    viewChart: 'View chart',
    faiFormTitle: 'Calculated automatically',
    faiLogTesto: 'Log testosterone',
    faiLogShbg: 'Log SHBG',
    logValueBtn: 'Log value',
  },
};

type SelectedKey = LabMarker | 'fai';

const GROUPS: LabGroup[] = ['hormones', 'metabolic', 'lipids', 'other'];
const num = (n: number) => String(Number(n.toFixed(2)));
const stepFor = (v: number) => (v >= 10 ? 1 : v >= 1 ? 0.1 : 0.01);
const fmtDate = (iso: string, lang: Lang) => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return lang === 'es' ? `${d}/${m}/${y}` : `${m}/${d}/${y}`;
};

/**
 * Lab results as a grid of tiles with a typical-range bar, plus a side panel to log the
 * selected test and see its history. `children` render under the grid, in the left column.
 */
const LabResultsSection: React.FC<{ lang?: Lang; focus?: { marker: LabMarker } | null; children?: React.ReactNode }> = ({ lang = 'es', focus, children }) => {
  const t = T[lang];
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { results, loading, saving, error, add, addMany, remove } = useLabResults();
  const { anchors } = useTreatmentAnchors(userId);
  const [marker, setMarker] = useState<SelectedKey>(focus?.marker ?? 'testosterone');
  const [group, setGroup] = useState<LabGroup>(markerInfo(focus?.marker ?? 'testosterone').group);
  const [timeRange, setTimeRange] = useState<LabTimeRange>('12m');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [refLow, setRefLow] = useState('');
  const [refHigh, setRefHigh] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [undoRow, setUndoRow] = useState<LabResult | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);

  const homaDerived = useMemo(() => derivedSeries(results, 'fasting_glucose', 'fasting_insulin', homaIr), [results]);
  const fai = useMemo(() => derivedSeries(results, 'testosterone', 'shbg', freeAndrogenIndex), [results]);

  const seriesFor = (key: SelectedKey) => {
    if (key === 'fai') return fai;
    let points = results.filter((r) => r.marker === key).map((r) => ({ date: r.date, value: r.value }));
    if (key === 'homa_ir') {
      const typed = new Set(points.map((p) => p.date));
      points = [...points, ...homaDerived.filter((p) => !typed.has(p.date))].sort((a, b) => a.date.localeCompare(b.date));
    }
    return points;
  };
  const tiles = LAB_MARKERS.map((info) => {
    const points = seriesFor(info.key);
    const latest = points.at(-1);
    const latestRow = latest ? results.filter((r) => r.marker === info.key && r.date === latest.date).at(-1) : undefined;
    const labRange = latestRow ? { low: latestRow.ref_low, high: latestRow.ref_high } : null;
    const range = effectiveRange(info, labRange);
    return { info, points, latest, range, status: latest ? markerStatus(info, latest.value, labRange) : null };
  });

  const choose = (key: SelectedKey, scrollTarget: 'chart' | 'form' | false = false) => {
    setMarker(key);
    setSelectedPointIdx(null);
    setUnit('');
    setRefLow(''); setRefHigh('');
    setFormError(null); setSavedMsg(false);
    const last = seriesFor(key).at(-1);
    setValue(key !== 'fai' && last ? num(last.value) : '');
    if (scrollTarget && window.matchMedia('(max-width: 1023px)').matches) {
      const targetRef = scrollTarget === 'chart' && seriesFor(key).length > 0 ? chartRef : panelRef;
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Jump from another tab ("Registrar", "Añadir") straight to a test.
  useEffect(() => {
    if (!focus) return;
    setGroup(markerInfo(focus.marker).group);
    choose(focus.marker, 'form');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  // Prefill the stepper with the latest value once results load.
  const prefilled = useRef(false);
  useEffect(() => {
    if (loading || prefilled.current) return;
    prefilled.current = true;
    if (marker === 'fai') return;
    const last = seriesFor(marker).at(-1);
    if (last && !value) setValue(num(last.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const isFai = marker === 'fai';
  const selected = isFai ? null : markerInfo(marker);
  const units = isFai ? [] : unitOptions(marker);
  const shownUnit = isFai ? '%' : unit || units[0]?.label || selected!.unit;
  const history = isFai ? [] : results.filter((r) => r.marker === marker).slice().reverse();
  const chartPoints = seriesFor(marker);
  const today = todayLocal();
  const filteredPoints = useMemo(
    () => filterLabPointsByRange(chartPoints, timeRange, today),
    [chartPoints, timeRange, today],
  );
  const chartEvents = useMemo(
    () => buildLabChartEvents(anchors, timeRange, today, lang),
    [anchors, timeRange, today, lang],
  );
  const { onChart: onChartEvents, prior: priorEvents } = useMemo(
    () => partitionLabChartEvents(chartEvents, filteredPoints, timeRange),
    [chartEvents, filteredPoints, timeRange],
  );
  const summary = useMemo(() => summarizeLabSeries(filteredPoints), [filteredPoints]);
  const activePointIdx = selectedPointIdx != null && selectedPointIdx < filteredPoints.length
    ? selectedPointIdx
    : filteredPoints.length > 0 ? filteredPoints.length - 1 : null;
  const activePoint = activePointIdx != null ? filteredPoints[activePointIdx] : null;

  const latestRowForSelected = !isFai && chartPoints.length > 0
    ? results.filter((r) => r.marker === marker && r.date === chartPoints.at(-1)!.date).at(-1)
    : undefined;
  const effectiveSelectedRange = isFai
    ? { low: 0, high: FAI_HIGH, source: 'app' as const }
    : effectiveRange(selected!, latestRowForSelected ? { low: latestRowForSelected.ref_low, high: latestRowForSelected.ref_high } : null);

  const selectedLabel = isFai ? t.fai : markerLabel(selected!, lang);
  const selectedUnit = isFai ? '%' : selected!.unit;
  const explainer = getMarkerExplainer(marker);
  const compatibility = useMemo(
    () => inspectLabCompatibility(marker, history),
    [marker, history],
  );
  const hasTypicalBand = effectiveSelectedRange.low != null || effectiveSelectedRange.high != null;
  const hasMedStartEvent = onChartEvents.some((e) => e.kind === 'medication');
  const hasDoseChangeEvent = onChartEvents.some((e) => e.kind === 'dose');
  const focusHistoryDate = (targetDate: string, targetValue: number) => {
    const match = (p: { date: string; value: number }) => p.date === targetDate && p.value === targetValue;
    const idxInWindow = filteredPoints.findIndex(match);
    if (idxInWindow >= 0) {
      setSelectedPointIdx(idxInWindow);
    } else {
      const allSorted = filterLabPointsByRange(chartPoints, 'all', today);
      const idxAll = allSorted.findIndex(match);
      if (idxAll >= 0) {
        setTimeRange('all');
        setSelectedPointIdx(idxAll);
      }
    }
    chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const typical = isFai
    ? `${lang === 'es' ? 'menos de' : 'under'} ${FAI_HIGH} %`
    : formatRange(selected!.low, selected!.high, selected!.unit, lang);
  const selectedRef = isFai ? undefined : (lang === 'es' ? selected!.refEs : selected!.refEn);

  const bump = (dir: 1 | -1) => {
    if (!selected) return;
    const cur = parseNum(value) ?? 0;
    const step = stepFor(cur || (selected.high ?? 1));
    const next = Math.max(0, Math.round((cur + dir * step) / step) * step);
    setValue(num(next)); setSavedMsg(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (marker === 'fai') return;
    const v = parseNum(value);
    if (v == null) { setFormError(t.errValue); return; }
    const converted = convertToCanonical(marker, v, shownUnit);
    if (converted == null) { setFormError(t.errValue); return; }
    const bound = (s: string) => { const n = s.trim() ? parseNum(s) : null; return n == null ? null : convertToCanonical(marker, n, shownUnit); };
    const low = bound(refLow);
    const high = bound(refHigh);
    if ((refLow.trim() && low == null) || (refHigh.trim() && high == null) || (low != null && high != null && low > high)) {
      setFormError(t.errRange); return;
    }
    setFormError(null);
    if (await add(marker, converted, date, { low, high })) { setRefLow(''); setRefHigh(''); setSavedMsg(true); }
  };
  const handleRemove = async (r: LabResult) => { await remove(r.id); setUndoRow(r); };
  const handleUndo = async () => {
    if (!undoRow) return;
    await add(undoRow.marker, undoRow.value, undoRow.date, { low: undoRow.ref_low, high: undoRow.ref_high });
    setUndoRow(null);
  };

  const statusText = (s: ReturnType<typeof markerStatus> | null, fromLab: boolean) =>
    s == null ? { text: t.noData, cls: 'text-muted-foreground' }
      : s === 'high' ? { text: t.high + (fromLab ? t.labTag : ''), cls: 'text-vino' }
      : s === 'low' ? { text: t.low + (fromLab ? t.labTag : ''), cls: 'text-vino' }
      : s === 'ok' ? { text: t.ok + (fromLab ? t.labTag : ''), cls: 'text-verde-ink' }
      : { text: t.none, cls: 'text-muted-foreground' };

  const groupTiles = tiles.filter((x) => x.info.group === group);
  const count = (g: LabGroup) => {
    const all = tiles.filter((x) => x.info.group === g);
    const extra = g === 'hormones' ? 1 : 0;
    return `${all.filter((x) => x.points.length).length + (g === 'hormones' && fai.length ? 1 : 0)}/${all.length + extra}`;
  };
  const lastFai = fai.at(-1);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] gap-6 items-start">
      <div className="flex flex-col gap-6 min-w-0">
        <Panel icon="science" title={t.title} subtitle={t.sub}
          action={<span className="max-sm:hidden"><LabScanDialog lang={lang} saving={saving} onSave={addMany} label={t.upload} icon="description" /></span>}>
          <div className="sm:hidden -mt-2"><LabScanDialog lang={lang} saving={saving} onSave={addMany} label={t.upload} icon="description" /></div>
          <div className="-mx-5 sm:mx-0 px-5 sm:px-0 flex gap-2 overflow-x-auto scrollbar-hide" role="tablist" aria-label={t.title}>
            {GROUPS.map((g) => (
              <button key={g} type="button" role="tab" aria-selected={group === g} onClick={() => setGroup(g)}
                className={`shrink-0 inline-flex items-center gap-2.5 min-h-11 pl-5 pr-2 rounded-full text-sm font-semibold whitespace-nowrap transition-colors ${group === g ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-rosa-soft'}`}>
                {t.groups[g]}
                <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${group === g ? 'bg-background/20' : 'bg-card text-muted-foreground'}`}>{count(g)}</span>
              </button>
            ))}
          </div>

          {loading ? <p className="text-sm text-muted-foreground">{t.loading}</p> : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {groupTiles.map(({ info, latest, range, status }) => {
                const st = statusText(status, range.source === 'lab');
                const active = info.key === marker;
                return (
                  <button key={info.key} type="button" aria-pressed={active} onClick={() => choose(info.key, 'chart')}
                    className={`text-left flex flex-col gap-3 rounded-2xl p-4 border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? 'bg-card border-foreground' : 'bg-secondary border-transparent hover:border-border-empty'}`}>
                    <span className="text-base font-semibold text-foreground leading-snug">{markerLabel(info, lang)}</span>
                    <span className="flex items-baseline gap-1.5 text-foreground">
                      {latest ? <span className="text-3xl font-semibold tracking-tight tabular-nums">{num(latest.value)}</span>
                        : <span className="block w-6 h-1 rounded-full bg-border-empty self-center" aria-label={t.noData} />}
                      <span className="text-sm text-muted-foreground">{info.unit}</span>
                    </span>
                    <RangeBar value={latest?.value} low={range.low} high={range.high} tone={status === 'high' || status === 'low' ? 'off' : 'ok'} />
                    {(() => {
                      const r = formatRange(range.low, range.high, info.unit, lang);
                      return r && <span className="text-xs text-muted-foreground tabular-nums">{range.source === 'lab' ? t.refLab : t.refShort} {r}</span>;
                    })()}
                    <span className={`text-sm ${st.cls}`}>{st.text}</span>
                  </button>
                );
              })}
              {group === 'hormones' && (
                <button type="button" aria-pressed={marker === 'fai'} onClick={() => choose('fai', 'chart')}
                  className={`text-left flex flex-col gap-3 rounded-2xl p-4 border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${marker === 'fai' ? 'bg-card border-foreground' : 'bg-secondary border-transparent hover:border-border-empty'}`}>
                  <span className="text-base font-semibold text-foreground leading-snug">{t.fai}</span>
                  <span className="flex items-baseline gap-1.5 text-foreground">
                    {lastFai ? <span className="text-3xl font-semibold tracking-tight tabular-nums">{num(lastFai.value)}</span>
                      : <span className="block w-6 h-1 rounded-full bg-border-empty self-center" aria-label={t.noData} />}
                    <span className="text-sm text-muted-foreground">%</span>
                  </span>
                  <RangeBar value={lastFai?.value} low={0} high={FAI_HIGH} tone={lastFai && lastFai.value >= FAI_HIGH ? 'off' : 'ok'} />
                  <span className="text-xs text-muted-foreground tabular-nums">{t.refShort} {lang === 'es' ? 'menos de' : 'under'} {FAI_HIGH} %</span>
                  <span className={`text-sm ${!lastFai ? 'text-muted-foreground' : lastFai.value >= FAI_HIGH ? 'text-vino' : 'text-verde-ink'}`}>
                    {!lastFai ? t.derived : lastFai.value >= FAI_HIGH ? t.high : t.ok}
                  </span>
                </button>
              )}
            </div>
          )}
          <details className="group rounded-2xl bg-secondary">
            <summary className="flex items-center justify-between gap-2 min-h-12 px-4 cursor-pointer list-none text-sm font-semibold text-foreground">
              <span className="inline-flex items-center gap-2"><Icon name="menu_book" size={18} />{t.refTitle}: {t.groups[group]}</span>
              <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4 flex flex-col gap-3">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-muted-foreground border-b border-border">
                      <th scope="col" className="py-2 pr-3 font-semibold">{t.refTest}</th>
                      <th scope="col" className="py-2 pr-3 font-semibold whitespace-nowrap">{t.refRange}</th>
                      <th scope="col" className="py-2 font-semibold">{t.refDetail}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {groupTiles.map(({ info }) => (
                      <tr key={info.key} className="align-top">
                        <th scope="row" className="py-2 pr-3 font-semibold text-foreground text-left">{markerLabel(info, lang)}</th>
                        <td className="py-2 pr-3 text-foreground tabular-nums whitespace-nowrap">{formatRange(info.low, info.high, info.unit, lang) ?? '—'}</td>
                        <td className="py-2 text-muted-foreground text-pretty">{(lang === 'es' ? info.refEs : info.refEn) ?? (lang === 'es' ? info.noteEs : info.noteEn) ?? ''}</td>
                      </tr>
                    ))}
                    {group === 'hormones' && (
                      <tr className="align-top">
                        <th scope="row" className="py-2 pr-3 font-semibold text-foreground text-left">{t.fai}</th>
                        <td className="py-2 pr-3 text-foreground tabular-nums whitespace-nowrap">{lang === 'es' ? 'menos de' : 'under'} {FAI_HIGH} %</td>
                        <td className="py-2 text-muted-foreground text-pretty">{t.derived}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground text-pretty">{t.refSource}</p>
            </div>
          </details>
          <p className="text-sm text-muted-foreground text-pretty">{t.footer}</p>
          {undoRow && (
            <div role="status" className="flex items-center justify-between gap-3 rounded-2xl bg-secondary px-4 py-2 text-sm text-muted-foreground">
              {t.removed}
              <button type="button" onClick={handleUndo} className="inline-flex items-center min-h-10 px-2 font-semibold text-vino hover:underline">{t.undo}</button>
            </div>
          )}
        </Panel>

        <div ref={chartRef} className="scroll-mt-4">
          <Panel
            icon="show_chart"
            title={t.chartTitle(selectedLabel)}
            subtitle={t.chartSub}
            action={!isFai ? (
              <button
                type="button"
                onClick={() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="lg:hidden inline-flex items-center gap-1 min-h-10 px-4 rounded-full bg-secondary text-sm font-semibold text-vino hover:bg-rosa-soft transition-colors"
              >
                <Icon name="add" size={16} /> {t.logValueBtn}
              </button>
            ) : undefined}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap gap-1 rounded-full bg-secondary p-1" role="group" aria-label={t.chartTitle(selectedLabel)}>
                {LAB_TIME_RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={timeRange === r}
                    onClick={() => { setTimeRange(r); setSelectedPointIdx(null); }}
                    className={`min-h-10 px-4 rounded-full text-sm font-semibold transition-colors ${timeRange === r ? 'bg-foreground text-background' : 'text-foreground hover:bg-card'}`}
                  >
                    {t.ranges[r]}
                  </button>
                ))}
              </div>
              {summary.count > 0 && (
                <span className="text-sm text-muted-foreground tabular-nums">{t.entriesCount(summary.count)}</span>
              )}
            </div>

            <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-card border border-border text-foreground">
                  {KIND_LABEL[explainer.kind][lang]}
                </span>
                {explainer.methodSensitive && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-durazno-soft text-durazno-ink">
                    {lang === 'es' ? 'Sensible al método de lab' : 'Lab method-sensitive'}
                  </span>
                )}
              </div>
              <p className="text-sm text-foreground leading-relaxed">
                {lang === 'es' ? explainer.whatEs : explainer.whatEn}
              </p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {lang === 'es' ? explainer.contextEs : explainer.contextEn}
              </p>
              <p className="text-xs text-vino font-medium leading-relaxed">
                {lang === 'es' ? `Pregunta sugerida: ${explainer.questionEs}` : `Suggested question: ${explainer.questionEn}`}
              </p>
              {(compatibility.hasIncompatibleUnit || compatibility.hasMixedUnits || (history.length > 0 && compatibility.missingRangeCount > 0)) && (
                <div className="rounded-xl bg-durazno-soft/70 px-3 py-2 text-xs text-foreground flex flex-col gap-1">
                  {compatibility.hasIncompatibleUnit && (
                    <p>
                      {lang === 'es'
                        ? 'Hay un resultado con una unidad no compatible con este marcador. Sepáralo antes de comparar tendencias.'
                        : 'One or more results use a unit incompatible with this marker. Separate them before comparing trends.'}
                    </p>
                  )}
                  {!compatibility.hasIncompatibleUnit && compatibility.hasMixedUnits && (
                    <p>
                      {lang === 'es'
                        ? `Se detectaron unidades distintas (${compatibility.distinctUnits.join(', ')}). Verifica la conversión antes de comparar.`
                        : `Mixed units detected (${compatibility.distinctUnits.join(', ')}). Verify conversion before comparing.`}
                    </p>
                  )}
                  {history.length > 0 && compatibility.missingRangeCount > 0 && (
                    <p>
                      {lang === 'es'
                        ? `${compatibility.missingRangeCount} de ${history.length} resultados no incluyen el rango de referencia de tu laboratorio.`
                        : `${compatibility.missingRangeCount} of ${history.length} results are missing your lab's reference range.`}
                    </p>
                  )}
                </div>
              )}
            </div>

            {chartPoints.length === 0 ? (
              <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{t.emptyChart}</p>
            ) : filteredPoints.length === 0 ? (
              <p className="text-sm text-muted-foreground rounded-2xl bg-secondary p-4">{t.emptyRange}</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-secondary px-4 py-3">
                    <p className="text-xs text-muted-foreground">{t.latest}</p>
                    <p className="text-lg font-semibold text-foreground tabular-nums">
                      {num(summary.latest!.value)} <span className="text-sm font-normal text-muted-foreground">{selectedUnit}</span>
                    </p>
                  </div>
                  <div className="rounded-2xl bg-secondary px-4 py-3">
                    <p className="text-xs text-muted-foreground">{t.change}</p>
                    <p className="text-lg font-semibold text-foreground tabular-nums">
                      {summary.delta == null ? '—' : `${summary.delta > 0 ? '+' : ''}${num(summary.delta)} ${selectedUnit}`}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-secondary px-4 py-3">
                    <p className="text-xs text-muted-foreground">{t.minMax}</p>
                    <p className="text-lg font-semibold text-foreground tabular-nums">
                      {num(summary.min!)} – {num(summary.max!)} <span className="text-sm font-normal text-muted-foreground">{selectedUnit}</span>
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-secondary p-4 flex flex-col gap-3">
                  <figure className="flex flex-col gap-3">
                    <LineChart
                      points={filteredPoints}
                      unit={selectedUnit}
                      refLow={effectiveSelectedRange.low}
                      refHigh={effectiveSelectedRange.high}
                      showRefLines
                      annotations={onChartEvents}
                      lang={lang}
                      width={560}
                      height={onChartEvents.length > 0 ? 236 : 210}
                      className="w-full"
                      selectedIndex={activePointIdx}
                      onSelectPoint={setSelectedPointIdx}
                    />
                    <figcaption className="sr-only">
                      {`${t.chartTitle(selectedLabel)}: ${t.entriesCount(summary.count)}`}
                      {onChartEvents.length > 0 ? `. ${onChartEvents.map((e) => (e.detail ? `${e.label} (${e.detail})` : e.label)).join(', ')}` : ''}
                    </figcaption>
                  </figure>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-4 h-0.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                      {t.legendValue}
                    </span>
                    {hasTypicalBand && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 h-2.5 rounded-sm bg-leaf/20 border border-dashed border-leaf/60 shrink-0" aria-hidden="true" />
                        {effectiveSelectedRange.source === 'lab' ? t.legendTypicalLab : t.legendTypical}
                      </span>
                    )}
                    {hasMedStartEvent && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-0.5 h-3.5 border-l-2 border-dashed border-lila shrink-0" aria-hidden="true" />
                        {t.legendMedStart}
                      </span>
                    )}
                    {hasDoseChangeEvent && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-0.5 h-3.5 border-l-2 border-dashed border-durazno shrink-0" aria-hidden="true" />
                        {t.legendDoseChange}
                      </span>
                    )}
                  </div>
                  {onChartEvents.length > 0 && (
                    <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
                      <p className="text-xs font-semibold text-muted-foreground">{t.eventsHeading}</p>
                      <ul className="flex flex-wrap gap-2">
                        {onChartEvents.map((ev) => (
                          <li
                            key={ev.id}
                            className={`inline-flex items-center gap-1.5 min-h-8 px-3 py-1 rounded-full text-xs font-semibold ${
                              ev.kind === 'dose' ? 'bg-durazno-soft text-durazno-ink' : 'bg-lila-soft text-lila-ink'
                            }`}
                          >
                            <Icon name={ev.kind === 'dose' ? 'tune' : 'medication'} size={14} />
                            <span>{ev.detail ? `${ev.label} · ${ev.detail}` : ev.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {priorEvents.length > 0 && (
                    <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
                      <p className="text-xs font-semibold text-muted-foreground">{t.priorEventsHeading}</p>
                      <ul className="flex flex-wrap gap-2">
                        {priorEvents.map((ev) => (
                          <li
                            key={ev.id}
                            className="inline-flex items-center gap-1.5 min-h-8 px-3 py-1 rounded-full text-xs font-semibold bg-card text-muted-foreground border border-border"
                          >
                            <Icon name={ev.kind === 'dose' ? 'tune' : 'medication'} size={14} />
                            <span>{ev.detail ? `${ev.label} · ${ev.detail}` : ev.label}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {activePoint && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm border-t border-border pt-2.5">
                      <span className="text-muted-foreground">
                        {t.selectedPoint}: <strong className="text-foreground tabular-nums">{fmtDate(activePoint.date, lang)}</strong>
                      </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {num(activePoint.value)} {selectedUnit}
                      </span>
                    </div>
                  )}
                  {filteredPoints.length === 1 && (
                    <p className="text-xs text-muted-foreground">{t.singlePoint}</p>
                  )}
                </div>
              </>
            )}
          </Panel>
        </div>

        {children}
      </div>

      <aside ref={panelRef} aria-label={`${t.register}: ${selectedLabel}`} className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4 lg:sticky lg:top-6 scroll-mt-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{isFai ? t.faiFormTitle : t.register}</p>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">{selectedLabel}</h2>
          <p className="text-sm text-muted-foreground">{typical ? t.typical(typical) : t.noTypical}</p>
          {selected && (lang === 'es' ? selected.noteEs : selected.noteEn) && <p className="text-sm text-muted-foreground mt-1">{lang === 'es' ? selected.noteEs : selected.noteEn}</p>}
          {selectedRef && <p className="text-sm text-foreground mt-2 rounded-xl bg-secondary px-3 py-2"><span className="font-semibold">{t.byPhase}:</span> {selectedRef}</p>}
          {marker === 'homa_ir' && <p className="text-sm text-muted-foreground mt-1">{t.homaNote}</p>}
          {isFai && <p className="text-sm text-muted-foreground mt-1">{t.derived}</p>}
        </div>
        {isFai ? (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => choose('testosterone', 'form')} className="min-h-11 px-4 rounded-full bg-secondary text-sm font-semibold text-vino hover:bg-rosa-soft transition-colors">
              {t.faiLogTesto}
            </button>
            <button type="button" onClick={() => choose('shbg', 'form')} className="min-h-11 px-4 rounded-full bg-secondary text-sm font-semibold text-vino hover:bg-rosa-soft transition-colors">
              {t.faiLogShbg}
            </button>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-full bg-secondary p-1.5 focus-within:ring-2 focus-within:ring-primary/50">
            <button type="button" onClick={() => bump(-1)} aria-label={t.less} className="size-12 shrink-0 rounded-full bg-card text-foreground inline-flex items-center justify-center hover:text-vino"><Icon name="remove" size={20} /></button>
            <input inputMode="decimal" value={value} placeholder="—" aria-label={`${t.value} (${shownUnit})`}
              onChange={(e) => { setValue(e.target.value); setSavedMsg(false); }}
              className="flex-1 min-w-0 bg-transparent text-center text-3xl font-semibold tabular-nums text-foreground focus:outline-none" />
            <button type="button" onClick={() => bump(1)} aria-label={t.more} className="size-12 shrink-0 rounded-full bg-card text-foreground inline-flex items-center justify-center hover:text-vino"><Icon name="add" size={20} /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between gap-2 min-h-12 rounded-full bg-secondary px-4 text-sm text-muted-foreground focus-within:ring-2 focus-within:ring-primary/50">
              {t.unit}
              {units.length > 1 ? (
                <select value={shownUnit} onChange={(e) => setUnit(e.target.value)} className="bg-transparent text-right font-semibold text-foreground focus:outline-none min-w-0">
                  {units.map((u) => <option key={u.label} value={u.label}>{u.label}</option>)}
                </select>
              ) : <span className="font-semibold text-foreground">{selected!.unit || '—'}</span>}
            </label>
            <label className="flex items-center justify-between gap-2 min-h-12 rounded-full bg-secondary px-4 text-sm text-muted-foreground focus-within:ring-2 focus-within:ring-primary/50">
              <span className="max-sm:sr-only">{t.date}</span>
              <input type="date" value={date} max={todayLocal()} required onChange={(e) => setDate(e.target.value)}
                className="bg-transparent text-right font-semibold text-foreground focus:outline-none min-w-0 w-full" />
            </label>
          </div>
          <details className="group rounded-2xl bg-secondary">
            <summary className="flex items-center justify-between gap-2 min-h-12 px-4 cursor-pointer list-none text-sm font-semibold text-foreground">
              {t.labRange}
              <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-4 flex flex-col gap-2">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-sm text-muted-foreground">{t.rangeLow}
                  <input inputMode="decimal" value={refLow} onChange={(e) => setRefLow(e.target.value)} className="bg-card min-h-10 rounded-xl px-3 text-sm text-foreground border border-border focus:outline-none focus:ring-2 focus:ring-primary/40" />
                </label>
                <label className="flex flex-col gap-1 text-sm text-muted-foreground">{t.rangeHigh}
                  <input inputMode="decimal" value={refHigh} onChange={(e) => setRefHigh(e.target.value)} className="bg-card min-h-10 rounded-xl px-3 text-sm text-foreground border border-border focus:outline-none focus:ring-2 focus:ring-primary/40" />
                </label>
              </div>
              <p className="text-xs text-muted-foreground">{t.same}</p>
            </div>
          </details>
          <button type="submit" disabled={saving} className={`${primaryBtn} w-full min-h-14 text-base`}>{saving ? t.saving : t.save}</button>
          {(formError || error) && <p role="alert" className="text-sm text-destructive">{formError ?? error}</p>}
          {savedMsg && !formError && !error && <p role="status" className="text-sm text-verde-ink">{t.saved}</p>}
        </form>
        )}

        <div className="border-t border-border pt-4 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">{t.history}</h3>
            {chartPoints.length > 0 && (
              <button
                type="button"
                onClick={() => chartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="inline-flex items-center gap-1 min-h-10 px-2.5 rounded-full text-xs font-semibold text-vino hover:bg-rosa-soft transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Icon name="show_chart" size={16} />
                {t.viewChart}
              </button>
            )}
          </div>
          {isFai ? (
            fai.length === 0 ? <p className="text-sm text-muted-foreground">{t.noHistory}</p> : (
              <ul className="flex flex-col divide-y divide-border max-h-64 overflow-y-auto">
                {[...fai].reverse().map((r) => (
                  <li key={r.date} className="flex items-center justify-between gap-3 py-1 text-sm">
                    <button
                      type="button"
                      onClick={() => focusHistoryDate(r.date, r.value)}
                      className="flex-1 min-h-10 flex items-center justify-between gap-3 px-2 -mx-2 rounded-xl text-left hover:bg-secondary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span className="text-muted-foreground tabular-nums">{fmtDate(r.date, lang)}</span>
                      <span className="ml-auto font-semibold text-foreground tabular-nums">{num(r.value)} %</span>
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : history.length === 0 ? <p className="text-sm text-muted-foreground">{t.noHistory}</p> : (
            <ul className="flex flex-col divide-y divide-border max-h-64 overflow-y-auto">
              {history.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                  <button
                    type="button"
                    onClick={() => focusHistoryDate(r.date, r.value)}
                    className="flex-1 min-w-0 min-h-10 flex items-center justify-between gap-3 px-2 -ml-2 rounded-xl text-left hover:bg-secondary transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="text-muted-foreground tabular-nums">{fmtDate(r.date, lang)}</span>
                    <span className="ml-auto font-semibold text-foreground tabular-nums">{num(r.value)} {selected!.unit}</span>
                  </button>
                  <button type="button" onClick={() => handleRemove(r)} aria-label={`${t.del} ${fmtDate(r.date, lang)}`}
                    className="size-10 -mr-2 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-secondary shrink-0">
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground pt-1">{t.privacy}</p>
        </div>
      </aside>
    </div>
  );
};

export default LabResultsSection;
