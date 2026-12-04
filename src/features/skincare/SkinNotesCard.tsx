'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { SKIN_ZONES, ZONE_KEYS, type SkinZone } from '@/lib/skincare/skincare';

type Lang = 'es' | 'en';
type Status = 'idle' | 'saving' | 'saved' | 'error';

const AUTOSAVE_MS = 750;
const isZone = (v: string): v is SkinZone => (ZONE_KEYS as string[]).includes(v);

/**
 * Today's skin areas and notes (moved here from the daily log). They live in the
 * same `pcos_symptoms` row as the symptom ratings, and `saveToday` replaces that
 * row's ratings, so every save sends today's existing ratings back unchanged.
 */
export default function SkinNotesCard({ lang, caredZones }: { lang: Lang; caredZones: SkinZone[] }) {
  const es = lang === 'es';
  const notesId = useId();
  const { todayEntry, loading, saveToday } = usePMOSSymptoms();
  const [areas, setAreas] = useState<SkinZone[]>([]);
  const [notes, setNotes] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const dirty = useRef(false);

  // Sync from storage only while there are no unsaved edits, so a reload never eats typing.
  useEffect(() => {
    if (loading || dirty.current) return;
    setAreas((todayEntry?.skin_areas ?? []).filter(isZone));
    setNotes(todayEntry?.skin_notes ?? '');
  }, [todayEntry, loading]);

  useEffect(() => {
    if (!dirty.current) return;
    const timer = window.setTimeout(async () => {
      setStatus('saving');
      dirty.current = false;
      const ok = await saveToday(scoresFromEntry(todayEntry ?? {}), { areas, notes });
      if (!ok) dirty.current = true;
      setStatus(ok ? 'saved' : 'error');
    }, AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
    // `saveToday` and `todayEntry` change after each save; only edits should schedule one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areas, notes]);

  const edit = () => { dirty.current = true; setStatus('idle'); };
  const toggle = (zone: SkinZone) => { edit(); setAreas((prev) => (prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone])); };

  // Cared-for zones first; when none are set yet, keep zones tucked behind "+ Pick areas today" to avoid duplicating CareZones.
  const focused = !showAll && (caredZones.length > 0 || areas.length > 0);
  const visible = showAll
    ? ZONE_KEYS
    : caredZones.length > 0
      ? ZONE_KEYS.filter((z) => caredZones.includes(z) || areas.includes(z))
      : ZONE_KEYS.filter((z) => areas.includes(z));
  const statusText = {
    idle: '',
    saving: es ? 'Guardando…' : 'Saving…',
    saved: es ? 'Guardado en este dispositivo; se sincroniza cuando sea posible.' : 'Saved on this device; syncs when possible.',
    error: es ? 'No se pudo guardar. Lo reintentaremos con tu próximo cambio.' : 'Could not save. We will retry with your next change.',
  }[status];
  const link = 'inline-flex items-center gap-1.5 min-h-11 text-sm font-semibold text-vino underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary';

  return (
    <section className="rounded-[28px] bg-card border border-border p-5 sm:p-7 flex flex-col gap-4" aria-labelledby="skin-follow-title">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 id="skin-follow-title" className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">{es ? 'Tu piel hoy' : 'Your skin today'}</h3>
          <InfoTooltip label={es ? 'Sobre piel y notas' : 'About skin and notes'}>
            <p>{es ? 'Registra cambios respecto a tu propia piel, no a un tono ideal. El oscurecimiento no confirma acantosis ni su causa. Las notas y zonas no se añaden automáticamente al PDF.' : 'Record changes relative to your own skin, not an ideal skin tone. Darkening does not confirm acanthosis or its cause. Notes and areas are not automatically added to the PDF.'}</p>
          </InfoTooltip>
        </div>
        <span className="text-xs text-muted-foreground">{es ? 'Opcional' : 'Optional'}</span>
      </div>

      {loading ? (
        <div className="h-24 rounded-2xl bg-muted animate-pulse" />
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="group" aria-label={es ? 'Dónde lo notas hoy' : 'Where you notice it today'}>
            {visible.map((zone) => {
              const on = areas.includes(zone);
              return (
                <button key={zone} type="button" aria-pressed={on} onClick={() => toggle(zone)}
                  className={`min-h-11 px-4 rounded-full text-sm border-[1.5px] transition-colors focus-visible:outline-2 focus-visible:outline-primary ${on ? 'bg-rosa-soft border-rosa text-vino font-semibold' : 'bg-muted border-transparent text-foreground font-medium hover:bg-segmented'}`}>
                  {SKIN_ZONES[zone][lang]}
                </button>
              );
            })}
            {(showAll || visible.length < ZONE_KEYS.length) && (
              <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}
                className="min-h-11 px-4 rounded-full bg-muted hover:bg-segmented text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-2 focus-visible:outline-primary cursor-pointer">
                {showAll
                  ? (es ? 'Ocultar zonas' : 'Hide areas')
                  : visible.length === 0
                    ? (es ? '+ Elegir zonas hoy' : '+ Pick areas today')
                    : (es ? '+ Otras zonas' : '+ Other areas')}
              </button>
            )}
          </div>

          <label htmlFor={notesId} className="sr-only">{es ? 'Notas de piel' : 'Skin notes'}</label>
          <textarea id={notesId} rows={3} maxLength={2000} value={notes}
            onChange={(e) => { edit(); setNotes(e.target.value); }}
            placeholder={es ? 'Qué notas hoy en tu piel' : 'What you notice on your skin today'}
            className="w-full rounded-2xl bg-muted border border-transparent px-4 py-3 text-base text-foreground placeholder:text-muted-foreground focus:border-rosa focus:bg-card focus-visible:outline-none resize-y" />

          <p role="status" className={`min-h-5 text-sm ${status === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{statusText}</p>
        </>
      )}

      <div className="flex flex-wrap gap-x-5 border-t border-border pt-3">
        <Link href="/log?tab=symptoms" className={link}>{es ? 'Valorar síntomas en el diario' : 'Rate symptoms in the log'}<Icon name="arrow_forward" size={16} /></Link>
        <button
          type="button"
          onClick={() => document.getElementById('skin-photos')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className={`${link} cursor-pointer`}
        >
          {es ? 'Antes y después' : 'Before and after'}<Icon name="arrow_forward" size={16} />
        </button>
      </div>
    </section>
  );
}
