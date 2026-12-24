'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useProgressPhotos, type PrivatePhoto } from '@/hooks/useProgressPhotos';
import { SKIN_PHOTO_AREAS, type SkinProduct } from '@/lib/skincare/skincare';
import { photoPair } from '@/lib/skincare/changes';
import ChangesTimeline from './ChangesTimeline';
import PhotoUpload from './PhotoUpload';
import PhotoViewer from './PhotoViewer';
import SkinPhotos from './SkinPhotos';
import { card, title, toneVars, type Lang, type Notify, type Tone } from './ui';

export default function ChangesTab({ lang, today, userId, products, notify }: { lang: Lang; today: string; userId: string; products: SkinProduct[]; notify: Notify }) {
  const es = lang === 'es';
  const store = useProgressPhotos(userId, SKIN_PHOTO_AREAS);
  const [viewing, setViewing] = useState<PrivatePhoto[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const closeViewer = useCallback(() => setViewing(null), []);

  const remove = async (id: string) => {
    const ok = await store.remove(id);
    if (ok) {
      const rest = viewing?.filter((p) => p.id !== id) ?? [];
      setViewing(rest.length > 0 ? rest : null);
      notify(es ? 'Foto eliminada' : 'Photo deleted');
    }
    return ok;
  };

  const tips: [string, Tone, string][] = [
    ['wb_sunny', 'durazno', es ? 'La misma luz, mejor si es natural' : 'The same light, natural if possible'],
    ['face', 'rosa', es ? 'La misma postura y ángulo' : 'The same posture and angle'],
    ['photo_camera', 'lila', es ? 'La misma distancia a la cámara' : 'The same distance to the camera'],
  ];
  const links: [string, string, Tone, string, string][] = [
    ['/trends', 'insights', 'rosa', es ? '¿Cambió tu acné?' : 'Did your acne change?', es ? 'Tus síntomas antes y después, en Patrones' : 'Your symptoms before and after, in Patterns'],
    ['/log?tab=symptoms', 'edit_note', 'verde', es ? 'Valorar síntomas' : 'Rate symptoms', es ? 'En tu registro diario' : 'In your daily log'],
  ];

  return (
    <div className="grid gap-4 sm:gap-5 xl:grid-cols-12">
      <div className="min-w-0 empty:hidden xl:col-span-12">
        <ChangesTimeline lang={lang} today={today} products={products} photos={store.photos} onViewPhoto={(p) => setViewing([p])} />
      </div>
      <div className="min-w-0 xl:col-span-8">
        <SkinPhotos lang={lang} products={products} store={store} onUpload={() => setUploading(true)} onView={setViewing} />
      </div>
      <section className={`${card} flex flex-col gap-4 xl:col-span-4`} aria-labelledby="skin-tips-title">
        <h2 id="skin-tips-title" className={title}>{es ? 'Para que se note el cambio' : 'To see the change'}</h2>
        <ul className="grid gap-3 md:max-xl:grid-cols-3">
          {tips.map(([icon, tone, text]) => (
            <li key={icon} style={toneVars(tone)} className="flex items-center gap-3 text-[15px] text-foreground">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--c1)] text-[var(--ct)]"><Icon name={icon} size={22} /></span>{text}
            </li>
          ))}
        </ul>
        <h3 className="mt-2 text-base font-semibold text-foreground">{es ? 'Mira también' : 'See also'}</h3>
        <div className="grid gap-2 md:max-xl:grid-cols-2">
          {links.map(([href, icon, tone, name, sub]) => (
            <Link key={href} href={href} style={toneVars(tone)} className="flex items-center gap-3 rounded-3xl bg-[var(--c1)] p-3 text-[15px] font-semibold leading-tight text-foreground hover:opacity-85 transition-opacity focus-visible:outline-2 focus-visible:outline-primary">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-[var(--ct)]"><Icon name={icon} size={22} /></span>
              <span className="min-w-0 flex-1">{name}<span className="mt-0.5 block text-xs font-normal text-muted-foreground">{sub}</span></span>
              <Icon name="chevron_right" size={18} />
            </Link>
          ))}
        </div>
        <p className="mt-auto flex gap-2 pt-1 text-xs text-muted-foreground"><Icon name="lock" size={16} />{es ? 'Tus fotos no se comparten con tu pareja ni van al PDF o a la IA.' : 'Your photos are not shared with your partner or sent to the PDF or AI.'}</p>
      </section>

      {viewing && viewing.length > 0 && <PhotoViewer lang={lang} photos={viewing} owner={userId} products={products} onClose={closeViewer} onDelete={remove} />}
      {uploading && (
        <PhotoUpload lang={lang} today={today} userId={userId} last={photoPair(store.photos).at(-1)} onClose={() => setUploading(false)}
          onSaved={(ok) => { void store.load(); if (ok) notify(es ? 'Foto guardada. Solo tú puedes verla.' : 'Photo saved. Only you can see it.'); }} />
      )}
    </div>
  );
}
