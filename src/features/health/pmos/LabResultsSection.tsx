'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLabResults, type LabResult } from '@/hooks/useLabResults';
import { LineChart } from '@/components/ui/LineChart';
import {
  derivedSeries, effectiveRange, FAI_HIGH, formatRange, freeAndrogenIndex, homaIr, LAB_MARKERS, markerInfo, markerLabel, markerStatus,
  type LabGroup, type LabMarker,
} from '@/lib/pmos/metrics';
import { convertToCanonical, unitOptions } from '@/lib/pmos/units';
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
  },
};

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
  const { results, loading, saving, error, add, addMany, remove } = useLabResults();
  const [marker, setMarker] = useState<LabMarker>(focus?.marker ?? 'testosterone');
  const [group, setGroup] = useState<LabGroup>(markerInfo(focus?.marker ?? 'testosterone').group);
  const [value, setValue] = useState('');
  const [unit, setUnit] = useState('');
  const [date, setDate] = useState(todayLocal());
  const [refLow, setRefLow] = useState('');
  const [refHigh, setRefHigh] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState(false);
  const [undoRow, setUndoRow] = useState<LabResult | null>(null);
  const panelRef = useRef<HTMLElement>(null);

  const homaDerived = useMemo(() => derivedSeries(results, 'fasting_glucose', 'fasting_insulin', homaIr), [results]);
  const fai = useMemo(() => derivedSeries(results, 'testosterone', 'shbg', freeAndrogenIndex), [results]);

  const seriesFor = (key: LabMarker) => {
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

  const choose = (key: LabMarker, scroll = false) => {
    setMarker(key);
    setUnit('');
    setRefLow(''); setRefHigh('');
    setFormError(null); setSavedMsg(false);
    const last = seriesFor(key).at(-1);
    setValue(last ? num(last.value) : '');
    if (scroll && window.matchMedia('(max-width: 1023px)').matches) panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Jump from another tab ("Registrar", "Añadir") straight to a test.
  useEffect(() => {
    if (!focus) return;
    setGroup(markerInfo(focus.marker).group);
    choose(focus.marker, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  // Prefill the stepper with the latest value once results load.
  const prefilled = useRef(false);
  useEffect(() => {
    if (loading || prefilled.current) return;
    prefilled.current = true;
    const last = seriesFor(marker).at(-1);
    if (last && !value) setValue(num(last.value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const selected = markerInfo(marker);
  const units = unitOptions(marker);
  const shownUnit = unit || units[0]?.label || selected.unit;
  const history = results.filter((r) => r.marker === marker).slice().reverse();
  const chartPoints = seriesFor(marker);
  const typical = formatRange(selected.low, selected.high, selected.unit, lang);
  const selectedRef = lang === 'es' ? selected.refEs : selected.refEn;

  const bump = (dir: 1 | -1) => {
    const cur = parseNum(value) ?? 0;
    const step = stepFor(cur || (selected.high ?? 1));
    const next = Math.max(0, Math.round((cur + dir * step) / step) * step);
    setValue(num(next)); setSavedMsg(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
                  <button key={info.key} type="button" aria-pressed={active} onClick={() => choose(info.key, true)}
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
                <div className="flex flex-col gap-3 rounded-2xl p-4 bg-secondary border-2 border-transparent">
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
                </div>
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
        {children}
      </div>

      <aside ref={panelRef} aria-label={`${t.register}: ${markerLabel(selected, lang)}`} className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4 lg:sticky lg:top-6 scroll-mt-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t.register}</p>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground">{markerLabel(selected, lang)}</h2>
          <p className="text-sm text-muted-foreground">{typical ? t.typical(typical) : t.noTypical}</p>
          {(lang === 'es' ? selected.noteEs : selected.noteEn) && <p className="text-sm text-muted-foreground mt-1">{lang === 'es' ? selected.noteEs : selected.noteEn}</p>}
          {selectedRef && <p className="text-sm text-foreground mt-2 rounded-xl bg-secondary px-3 py-2"><span className="font-semibold">{t.byPhase}:</span> {selectedRef}</p>}
          {marker === 'homa_ir' && <p className="text-sm text-muted-foreground mt-1">{t.homaNote}</p>}
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-full bg-secondary p-1.5">
            <button type="button" onClick={() => bump(-1)} aria-label={t.less} className="size-12 shrink-0 rounded-full bg-card text-foreground inline-flex items-center justify-center hover:text-vino"><Icon name="remove" size={20} /></button>
            <input inputMode="decimal" value={value} placeholder="—" aria-label={`${t.value} (${shownUnit})`}
              onChange={(e) => { setValue(e.target.value); setSavedMsg(false); }}
              className="flex-1 min-w-0 bg-transparent text-center text-3xl font-semibold tabular-nums text-foreground focus:outline-none" />
            <button type="button" onClick={() => bump(1)} aria-label={t.more} className="size-12 shrink-0 rounded-full bg-card text-foreground inline-flex items-center justify-center hover:text-vino"><Icon name="add" size={20} /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between gap-2 min-h-12 rounded-full bg-secondary px-4 text-sm text-muted-foreground">
              {t.unit}
              {units.length > 1 ? (
                <select value={shownUnit} onChange={(e) => setUnit(e.target.value)} className="bg-transparent text-right font-semibold text-foreground focus:outline-none min-w-0">
                  {units.map((u) => <option key={u.label} value={u.label}>{u.label}</option>)}
                </select>
              ) : <span className="font-semibold text-foreground">{selected.unit || '—'}</span>}
            </label>
            <label className="flex items-center justify-between gap-2 min-h-12 rounded-full bg-secondary px-4 text-sm text-muted-foreground">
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

        <div className="border-t border-border pt-4 flex flex-col gap-2">
          <h3 className="text-base font-semibold text-foreground">{t.history}</h3>
          {chartPoints.length > 1 && <LineChart points={chartPoints} unit={selected.unit} refLow={selected.low} refHigh={selected.high} />}
          {history.length === 0 ? <p className="text-sm text-muted-foreground">{t.noHistory}</p> : (
            <ul className="flex flex-col divide-y divide-border max-h-64 overflow-y-auto">
              {history.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="text-muted-foreground tabular-nums">{fmtDate(r.date, lang)}</span>
                  <span className="ml-auto font-semibold text-foreground tabular-nums">{num(r.value)} {selected.unit}</span>
                  <button type="button" onClick={() => handleRemove(r)} aria-label={`${t.del} ${fmtDate(r.date, lang)}`}
                    className="size-9 -mr-2 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-secondary shrink-0">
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
