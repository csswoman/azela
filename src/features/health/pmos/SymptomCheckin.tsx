'use client';
import React, { useEffect, useState, useRef, useId } from 'react';
import { AccountScope } from '@/components/AccountScope';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry, SYMPTOM_CATALOG, SYMPTOM_GROUPS, SKIN_AREAS, type SymptomScores, type Severity } from '@/lib/pmos/symptomCatalog';

export interface SymptomSummary { total: number; max: number }
interface Props {
  lang: 'es' | 'en'; configured: string[]; setConfigured: (next: string[]) => void;
  onSummary?: (summary: SymptomSummary) => void; skinOnly?: boolean;
}
const control = 'min-h-12 rounded-xl border border-border bg-background px-3 py-2 text-base text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary';
function Checkin({ lang, configured, setConfigured, onSummary, skinOnly = false }: Props) {
  const es = lang === 'es';
  const skinNotesId = useId();
  const { todayEntry, loading, saving, saveToday, error } = usePMOSSymptoms();
  const [values, setValues] = useState<SymptomScores>({});
  const [areas, setAreas] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const [dirty, setDirty] = useState(false);
  const catalog = SYMPTOM_CATALOG.filter(([, group]) => !skinOnly || group === 'skin');
  const visible = catalog.filter(([key]) => configured.includes(key));
  useEffect(() => {
    if (loading) return;
    setValues(scoresFromEntry(todayEntry ?? {}));
    setAreas(todayEntry?.skin_areas ?? []); setNotes(todayEntry?.skin_notes ?? '');
    setSaved(!!todayEntry); setDirty(false);
  }, [todayEntry, loading]);
  const rated = visible.flatMap(([key]) => values[key] == null ? [] : [values[key]!]);
  const summaryCallback = useRef(onSummary); summaryCallback.current = onSummary;
  const total = rated.reduce<number>((sum, value) => sum + value, 0);
  useEffect(() => { summaryCallback.current?.({ total, max: rated.length * 3 }); }, [total, rated.length]);
  const change = () => { setDirty(true); setSaved(false); setFailed(false); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setFailed(false);
    const ok = await saveToday(values, { areas, notes });
    setSaved(ok); setFailed(!ok); if (ok) setDirty(false);
  };
  return <section className="space-y-5" aria-label={es ? 'Registro de síntomas' : 'Symptom check-in'}>
    <div>
      <h2 className="text-xl font-semibold text-foreground">{skinOnly ? (es ? 'Cómo está mi piel hoy' : 'My skin today') : (es ? 'Síntomas de hoy' : 'Today’s symptoms')}</h2>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">{es ? 'Marca solo lo que quieras registrar. Sin registrar no significa que no tuviste el síntoma. La escala describe tu percepción, no es una evaluación clínica.' : 'Rate only what you want to record. Unrecorded does not mean absent. This scale describes your perception, not a clinical assessment.'}</p>
    </div>
    <details className="rounded-2xl border border-border bg-card p-4">
      <summary className="min-h-11 cursor-pointer font-semibold text-foreground">{es ? 'Elegir qué síntomas registrar' : 'Choose which symptoms to track'}</summary>
      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        {Object.entries(SYMPTOM_GROUPS).filter(([group]) => !skinOnly || group === 'skin').map(([group, title]) => <fieldset key={group}>
          <legend className="mb-2 text-sm font-semibold text-foreground">{title[lang]}</legend>
          {catalog.filter(([, g]) => g === group).map(([key, , nameEs, nameEn]) => <label key={key} className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-sm text-foreground">
            <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={configured.includes(key)} onChange={(e) => setConfigured(e.target.checked ? [...new Set([...configured, key])] : configured.filter((k) => k !== key))} />
            {es ? nameEs : nameEn}
          </label>)}
        </fieldset>)}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{es ? 'Ocultar un síntoma conserva su historial y lo que ya marcaste hoy.' : 'Hiding a symptom keeps its history and today’s existing rating.'}</p>
    </details>
    {loading ? <p role="status">{es ? 'Cargando registros…' : 'Loading entries…'}</p> : <form onSubmit={submit} className="space-y-5">
      <fieldset disabled={saving} className="space-y-4">
        <legend className="sr-only">{es ? 'Severidad percibida de 0 a 3' : 'Perceived severity from 0 to 3'}</legend>
        {!visible.length && <p className="text-sm text-muted-foreground">{es ? 'Elige al menos un síntoma arriba para comenzar.' : 'Choose a symptom above to get started.'}</p>}
        {visible.map(([key, , nameEs, nameEn]) => <fieldset key={key} className="border-b border-border pb-4">
          <legend className="mb-2 font-medium text-foreground">{es ? nameEs : nameEn}</legend>
          <div className="flex flex-wrap gap-2">
            {(es ? ['0 · Ninguno', '1 · Leve', '2 · Moderado', '3 · Intenso'] : ['0 · None', '1 · Mild', '2 · Moderate', '3 · Intense']).map((label, score) => <label key={score} className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm ${values[key] === score ? 'border-primary bg-primary/10 text-foreground' : 'border-border text-muted-foreground'}`}>
              <input type="radio" name={`severity-${key}`} value={score} checked={values[key] === score} onChange={() => { setValues((v) => ({ ...v, [key]: score as Severity })); change(); }} className="size-4 accent-primary" />{label}
            </label>)}
            <button type="button" onClick={() => { setValues((v) => { const next = { ...v }; delete next[key]; return next; }); change(); }} className="min-h-12 px-3 text-sm text-muted-foreground underline">{es ? 'Sin registrar' : 'Unrecorded'}</button>
          </div>
          {values[key] == null && <p className="mt-1 text-sm text-muted-foreground">{es ? 'Sin registrar hoy' : 'Unrecorded today'}</p>}
        </fieldset>)}
        <details className="rounded-2xl border border-border bg-card p-4" open={skinOnly || undefined}>
          <summary className="min-h-11 cursor-pointer font-semibold text-foreground">{es ? 'Zonas y notas de la piel' : 'Skin areas and notes'}</summary>
          <fieldset className="mt-3 flex flex-wrap gap-2">
            <legend className="mb-2 text-sm text-muted-foreground">{es ? 'Dónde lo notas (opcional)' : 'Where you notice it (optional)'}</legend>
            {Object.entries(SKIN_AREAS).map(([key, label]) => <label key={key} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-border px-3 text-sm text-foreground">
              <input type="checkbox" checked={areas.includes(key)} onChange={(e) => { setAreas((v) => e.target.checked ? [...v, key] : v.filter((a) => a !== key)); change(); }} className="size-4 accent-primary" />{label[lang]}
            </label>)}
          </fieldset>
          <label htmlFor={skinNotesId} className="mt-3 block text-sm text-foreground">{es ? 'Lo que observas hoy' : 'What you notice today'}</label>
          <textarea id={skinNotesId} value={notes} onChange={(e) => { setNotes(e.target.value); change(); }} maxLength={2000} rows={3} className={`${control} mt-2 w-full`} />
          <p className="mt-2 text-sm text-muted-foreground">{es ? 'Registra cambios respecto a tu propia piel, no a un tono ideal. El oscurecimiento no confirma acantosis ni su causa. Las notas y zonas no se añaden automáticamente al PDF.' : 'Record changes relative to your own skin, not an ideal skin tone. Darkening does not confirm acanthosis or its cause. Notes and areas are not automatically added to the PDF.'}</p>
        </details>
      </fieldset>
      {(error || failed) && <p role="alert" className="text-sm text-destructive">{es ? 'No pudimos cargar todos los datos o guardar los cambios. Puedes reintentar; los registros guardados en este dispositivo se conservan.' : 'Could not load all data or save changes. Retry; entries saved on this device are retained.'}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={saving || (!dirty && saved) || (!todayEntry && !Object.keys(values).length && !notes.trim() && !areas.length)} className="min-h-12 rounded-full bg-primary px-6 font-semibold text-primary-foreground disabled:opacity-50">{saving ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar registro' : 'Save check-in')}</button>
        <p role="status" className="text-sm text-muted-foreground">{saved && !dirty ? (es ? 'Guardado en este dispositivo; se sincroniza cuando sea posible.' : 'Saved on this device; syncs when possible.') : es ? `${rated.length} síntomas marcados hoy.` : `${rated.length} symptoms rated today.`}</p>
      </div>
    </form>}
  </section>;
}
export function SymptomCheckin(props: Props) {
  return <AccountScope>{() => <Checkin {...props} />}</AccountScope>;
}
export default SymptomCheckin;
