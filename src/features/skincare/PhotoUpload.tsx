'use client';

import React, { useEffect, useId, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { PHOTO_AREAS, PHOTO_VIEWS, type PhotoArea, type PhotoView } from '@/lib/photos/progress';
import { savePreparedPhoto, type PrivatePhoto } from '@/hooks/useProgressPhotos';
import { SKIN_PHOTO_AREAS } from '@/lib/skincare/skincare';
import { placeLabel } from './photoText';
import { chip, field, primaryBtn, softBtn, type Lang } from './ui';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 12 * 1024 * 1024;

export default function PhotoUpload({ lang, today, userId, last, onClose, onSaved }: {
  lang: Lang; today: string; userId: string; last?: PrivatePhoto; onClose: () => void; onSaved: (ok: boolean) => void;
}) {
  const es = lang === 'es';
  const id = useId();
  const [area, setArea] = useState<PhotoArea>(last?.area ?? 'face');
  const [view, setView] = useState<PhotoView>(last?.view ?? 'front');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const take = (next: File | undefined) => {
    if (!next || busy) return;
    if (!TYPES.includes(next.type)) setError(es ? 'Ese archivo no es JPG, PNG ni WebP. Elige otro.' : 'That file is not JPG, PNG or WebP. Pick another.');
    else if (next.size > MAX_BYTES) setError(es ? 'La foto pesa más de 12 MB. Elige una más ligera.' : 'The photo is over 12 MB. Pick a lighter one.');
    else { setError(''); setFile(next); }
  };
  const close = () => { if (!busy) onClose(); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || busy) return;
    setBusy(true); setError('');
    try {
      if (!(await savePreparedPhoto(userId, file, { area, view, date, note: note.trim() }))) return;
      onSaved(true); onClose();
    } catch {
      setError(es ? 'No pudimos guardar la foto. Revisa el formato, tamaño y conexión.' : 'Could not save the photo. Check its format, size and connection.');
      onSaved(false);
    } finally { setBusy(false); }
  };

  return (
    <Dialog
      onClose={close}
      title={es ? 'Subir foto privada' : 'Upload private photo'}
      footer={(
        <div className="flex gap-2.5">
          <button type="button" disabled={busy} onClick={close} className={`${softBtn} flex-1`}>{es ? 'Cancelar' : 'Cancel'}</button>
          <button type="submit" form={`${id}-form`} disabled={busy || !file} className={`${primaryBtn} flex-1`}>{busy ? (es ? 'Guardando…' : 'Saving…') : (es ? 'Guardar foto' : 'Save photo')}</button>
        </div>
      )}
    >
      <form id={`${id}-form`} onSubmit={submit}>
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
          <label
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}
            className={`flex min-h-[176px] cursor-pointer flex-col items-center justify-center gap-2 rounded-3xl bg-durazno-soft p-4 text-center text-sm text-durazno-ink focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary ${over ? 'ring-[3px] ring-inset ring-durazno' : ''}`}>
            <input type="file" accept={TYPES.join(',')} className="sr-only" onChange={(e) => take(e.target.files?.[0])} />
            {preview ? (
              <>
                <img src={preview} alt={es ? 'Vista previa de tu foto' : 'Preview of your photo'} className="max-h-[230px] max-w-full rounded-2xl" />
                <span className="font-semibold text-foreground">{es ? 'Cambiar foto' : 'Change photo'}</span>
              </>
            ) : (
              <>
                <span className="grid size-14 place-items-center rounded-full bg-card"><Icon name="add_a_photo" size={26} /></span>
                <span className="text-base font-semibold text-foreground">{es ? 'Elegir o arrastrar foto' : 'Pick or drop a photo'}</span>
                <span>{es ? 'JPG, PNG o WebP, hasta 12 MB' : 'JPG, PNG or WebP, up to 12 MB'}</span>
              </>
            )}
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-foreground">{es ? 'Zona' : 'Area'}</legend>
            <div className="flex flex-wrap gap-1.5">
              {SKIN_PHOTO_AREAS.map((a) => <button key={a} type="button" aria-pressed={area === a} onClick={() => setArea(a)} className={chip(area === a)}>{PHOTO_AREAS[a][lang]}</button>)}
            </div>
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-foreground">{es ? 'Ángulo' : 'Angle'}</legend>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PHOTO_VIEWS) as PhotoView[]).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={chip(view === v)}>{PHOTO_VIEWS[v][lang]}</button>)}
            </div>
            {last && <p className="mt-2 text-sm text-muted-foreground">{es ? `Tu última foto es de ${placeLabel(last, lang).toLowerCase()}. Repite zona y ángulo para compararlas.` : `Your last photo is of ${placeLabel(last, lang).toLowerCase()}. Repeat the area and angle to compare them.`}</p>}
          </fieldset>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-3 gap-y-4">
            <div>
              <label htmlFor={`${id}-date`} className="mb-2 block text-sm font-semibold text-foreground">{es ? 'Fecha' : 'Date'}</label>
              <input id={`${id}-date`} type="date" required max={today} className={field} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label htmlFor={`${id}-note`} className="mb-2 block text-sm font-semibold text-foreground">{es ? 'Nota (opcional)' : 'Note (optional)'}</label>
              <input id={`${id}-note`} maxLength={200} className={field} value={note} onChange={(e) => setNote(e.target.value)} placeholder={es ? 'ej., Antes de la niacinamida' : 'e.g., Before niacinamide'} />
            </div>
          </div>
          <p className="flex gap-2 text-sm text-muted-foreground"><Icon name="lock" size={18} className="mt-0.5" />{es ? 'Antes de subirla se convierte a JPG, se reduce y se quitan datos como la ubicación.' : 'Before upload it is converted to JPG, resized and stripped of data such as location.'}</p>
        </fieldset>
      </form>
    </Dialog>
  );
}
