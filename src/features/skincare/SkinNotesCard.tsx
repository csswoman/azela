'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { SKIN_ZONES, ZONE_KEYS, type SkinZone } from '@/lib/skincare/skincare';
import { BodyMap, card, chip, field, title, type Lang } from './ui';

type Status = 'idle' | 'saving' | 'saved' | 'error';

const AUTOSAVE_MS = 750;
const ZONE_IN_SENTENCE: Record<SkinZone, { es: string; en: string }> = {
  face: { es: 'la cara', en: 'your face' }, neck: { es: 'el cuello', en: 'your neck' }, armpits: { es: 'las axilas', en: 'your armpits' },
  folds: { es: 'los pliegues', en: 'your skin folds' }, chest: { es: 'el pecho', en: 'your chest' }, back: { es: 'la espalda', en: 'your back' },
  scalp: { es: 'el cuero cabelludo', en: 'your scalp' }, other: { es: 'otra zona', en: 'another area' },
};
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

  // The areas they chose to follow come first.
  const ordered = [...ZONE_KEYS].sort((a, b) => Number(caredZones.includes(b)) - Number(caredZones.includes(a)));
  const statusText = {
    idle: '',
    saving: es ? 'Guardando…' : 'Saving…',
    saved: es ? 'Guardado en este dispositivo; se sincroniza cuando sea posible.' : 'Saved on this device; syncs when possible.',
    error: es ? 'No se pudo guardar. Lo reintentaremos con tu próximo cambio.' : 'Could not save. We will retry with your next change.',
  }[status];
  const where = areas.slice(0, 2).map((z) => ZONE_IN_SENTENCE[z][lang]).join(es ? ' y ' : ' and ');

  return (
    <section className={`${card} flex flex-col gap-4`} aria-labelledby="skin-follow-title">
      <div>
        <div className="flex items-center gap-1.5">
          <h2 id="skin-follow-title" className={title}>{es ? '¿Notas algo en tu piel?' : 'Notice anything on your skin?'}</h2>
          <InfoTooltip label={es ? 'Sobre piel y notas' : 'About skin and notes'}>
            <p>{es ? 'Registra cambios respecto a tu propia piel, no a un tono ideal. El oscurecimiento no confirma acantosis ni su causa. Las notas y zonas no se añaden automáticamente al PDF.' : 'Record changes relative to your own skin, not an ideal skin tone. Darkening does not confirm acanthosis or its cause. Notes and areas are not automatically added to the PDF.'}</p>
          </InfoTooltip>
        </div>
        <p className="text-sm text-muted-foreground">{es ? 'Opcional. Toca dónde y escribe qué ves.' : 'Optional. Tap where and write what you see.'}</p>
      </div>

      {loading ? (
        <div className="h-72 rounded-3xl bg-secondary animate-pulse" />
      ) : (
        <div className="grid gap-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:items-center xl:grid-cols-1">
          <BodyMap lang={lang} isOn={(z) => areas.includes(z)} onPick={toggle} />
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={es ? 'Dónde lo notas hoy' : 'Where you notice it today'}>
              {ordered.map((zone) => (
                <button key={zone} type="button" aria-pressed={areas.includes(zone)} onClick={() => toggle(zone)} className={chip(areas.includes(zone))}>{SKIN_ZONES[zone][lang]}</button>
              ))}
            </div>
            <label htmlFor={notesId} className="sr-only">{es ? 'Notas de piel' : 'Skin notes'}</label>
            <textarea id={notesId} rows={2} maxLength={2000} value={notes}
              onChange={(e) => { edit(); setNotes(e.target.value); }}
              placeholder={where ? (es ? `Qué notas en ${where}` : `What you notice on ${where}`) : (es ? 'Qué notas hoy en tu piel' : 'What you notice on your skin today')}
              className={`${field} min-h-[84px] resize-y`} />
            <p role="status" className={`min-h-5 text-sm ${status === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{statusText}</p>
            <Link href="/log?tab=symptoms" className="inline-flex items-center gap-1.5 self-start min-h-11 text-sm font-semibold text-vino underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary">
              {es ? 'Valorar síntomas en el diario' : 'Rate symptoms in the log'}<Icon name="arrow_forward" size={16} />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}
