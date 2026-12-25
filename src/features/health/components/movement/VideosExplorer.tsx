'use client';

import React, { useMemo, useState } from 'react';
import type { VideoCategory, VideoIntensity, WorkoutVideo } from '@/types/exercises';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import { CATEGORY_LABEL_EN, CATEGORY_LABEL_ES } from '../RoutinesComponents';
import { Glyph, linkBtn, pill, selectCls, softBtn } from './ui';

const PAGE = 12;
type Length = 'all' | 'short' | 'medium' | 'long';

interface Props {
  isEs: boolean;
  loading: boolean;
  videos: WorkoutVideo[];
  phaseNames: Record<string, string>;
  /** Phase filter; null shows every phase. */
  phase: string | null;
  onPhase: (p: string | null) => void;
  /** The user's own phase, when it can be trusted: its videos come first and carry a mark. */
  ownPhase: string | null;
  onPlay: (v: WorkoutVideo) => void;
}

const lengthOf = (min: number): Length => (min <= 15 ? 'short' : min <= 25 ? 'medium' : 'long');

export const VideosExplorer: React.FC<Props> = ({ isEs, loading, videos, phaseNames, phase, onPhase, ownPhase, onPlay }) => {
  const [category, setCategory] = useState<VideoCategory | 'all'>('all');
  const [intensity, setIntensity] = useState<VideoIntensity | 'all'>('all');
  const [length, setLength] = useState<Length>('all');
  const [shown, setShown] = useState(PAGE);
  const intensities: Record<VideoIntensity, string> = isEs ? { low: 'Suave', medium: 'Moderada', high: 'Intensa' } : { low: 'Gentle', medium: 'Moderate', high: 'Intense' };
  const categories: { id: VideoCategory | 'all'; label: string; icon: string }[] = [
    { id: 'all', label: isEs ? 'Todos' : 'All', icon: 'smart_display' },
    { id: 'yoga', label: 'Yoga', icon: 'self_improvement' },
    { id: 'pilates', label: 'Pilates', icon: 'eco' },
    { id: 'gym', label: isEs ? 'Fuerza' : 'Strength', icon: 'fitness_center' },
    { id: 'dance', label: isEs ? 'Danza' : 'Dance', icon: 'music_note' },
  ];

  const visible = useMemo(() => {
    const fits = (v: WorkoutVideo, p: string) => v.phases.some((x) => x === p);
    const list = videos
      .filter((v) => category === 'all' || v.category === category)
      .filter((v) => intensity === 'all' || v.intensity === intensity)
      .filter((v) => length === 'all' || lengthOf(v.durationMinutes) === length)
      .filter((v) => phase === null || fits(v, phase))
      .sort((a, b) => (ownPhase ? Number(fits(b, ownPhase)) - Number(fits(a, ownPhase)) : 0));
    if (category !== 'all') return list;
    // Without a category filter, alternate categories so the first page is not one channel's strength series.
    const groups = new Map<string, WorkoutVideo[]>();
    list.forEach((v) => groups.set(v.category, [...(groups.get(v.category) ?? []), v]));
    const lists = [...groups.values()];
    const mixed: WorkoutVideo[] = [];
    for (let i = 0; mixed.length < list.length; i++) lists.forEach((l) => { if (l[i]) mixed.push(l[i]); });
    return mixed;
  }, [videos, category, intensity, length, phase, ownPhase]);

  const reset = () => { setCategory('all'); setIntensity('all'); setLength('all'); onPhase(null); setShown(PAGE); };
  const change = <T,>(set: (v: T) => void) => (v: T) => { set(v); setShown(PAGE); };

  return (
    <section aria-label="Videos" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={isEs ? 'Disciplina' : 'Discipline'} className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => change(setCategory)(c.id)} className={pill(category === c.id)}><Glyph name={c.icon} className="!text-lg" />{c.label}</button>
          ))}
        </div>
        <select aria-label={isEs ? 'Duración' : 'Length'} value={length} onChange={(e) => change(setLength)(e.target.value as Length)} className={`${selectCls} max-sm:flex-1`}>
          <option value="all">{isEs ? 'Duración' : 'Length'}</option>
          <option value="short">{isEs ? 'Hasta 15 min' : 'Up to 15 min'}</option>
          <option value="medium">{isEs ? '16 a 25 min' : '16 to 25 min'}</option>
          <option value="long">{isEs ? 'Más de 25 min' : 'Over 25 min'}</option>
        </select>
        <select aria-label={isEs ? 'Intensidad' : 'Intensity'} value={intensity} onChange={(e) => change(setIntensity)(e.target.value as VideoIntensity | 'all')} className={`${selectCls} max-sm:flex-1`}>
          <option value="all">{isEs ? 'Intensidad' : 'Intensity'}</option>
          {(Object.keys(intensities) as VideoIntensity[]).map((k) => <option key={k} value={k}>{intensities[k]}</option>)}
        </select>
        <select aria-label={isEs ? 'Fase' : 'Phase'} value={phase ?? ''} onChange={(e) => change(onPhase)(e.target.value || null)} className={`${selectCls} max-sm:flex-1`}>
          <option value="">{isEs ? 'Fase' : 'Phase'}</option>
          {Object.keys(phaseNames).map((k) => <option key={k} value={k}>{phaseNames[k]}</option>)}
        </select>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">{loading ? (isEs ? 'Cargando videos…' : 'Loading videos…') : `${visible.length} ${visible.length === 1 ? 'video' : 'videos'}`}</p>

      {loading ? (
        <div aria-hidden className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-video rounded-card bg-card animate-pulse" />)}</div>
      ) : visible.length === 0 ? (
        <div className="bg-card rounded-card py-12 px-6 flex flex-col items-center gap-3 text-center">
          <p className="text-base font-semibold text-foreground">{isEs ? 'No hay videos con los filtros seleccionados' : 'No videos found with selected filters'}</p>
          <button type="button" onClick={reset} className={linkBtn}>{isEs ? 'Restablecer filtros' : 'Reset filters'}</button>
        </div>
      ) : (
        <ul className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-6">
          {visible.slice(0, shown).map((v, i) => {
            const lead = i === 0 && 'min-[480px]:col-span-2';
            return (
              <li key={v.id} className={`min-w-0 ${lead || ''} ${i === 0 ? 'xl:row-span-2' : ''}`}>
                <button type="button" onClick={() => onPlay(v)} aria-label={`${isEs ? 'Reproducir' : 'Play'} ${v.title}`} className={`group block w-full text-left cursor-pointer ${i === 0 ? '' : 'max-[479px]:grid max-[479px]:grid-cols-[8.5rem_1fr] max-[479px]:gap-3 max-[479px]:items-center'}`}>
                  <span className="relative block aspect-video rounded-3xl overflow-hidden bg-secondary">
                    <img src={youtubeThumbnailUrl(v.videoId)} alt="" loading="lazy" className="block size-full object-cover" />
                    <span aria-hidden className={`absolute bottom-2.5 left-2.5 rounded-full bg-white text-[#A3164F] grid place-items-center transition-transform group-hover:scale-110 ${i === 0 ? 'size-12' : 'size-9'}`}><Glyph name="play_arrow" /></span>
                    <span className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/75 text-white text-xs font-semibold tabular-nums">{v.durationMinutes} min</span>
                    {ownPhase && v.phases.some((p) => p === ownPhase) && (
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-white text-[#A3164F] text-xs font-semibold">{isEs ? 'Tu fase' : 'Your phase'}</span>
                    )}
                  </span>
                  <span className="block mt-2.5 max-[479px]:mt-0 min-w-0">
                    <span className={`font-semibold text-foreground leading-snug line-clamp-2 ${i === 0 ? 'text-lg tracking-tight !mt-2.5' : 'text-[15px]'}`}>{v.title}</span>
                    <span className="block text-sm text-muted-foreground mt-0.5 [overflow-wrap:anywhere]">{(isEs ? CATEGORY_LABEL_ES : CATEGORY_LABEL_EN)[v.category] || v.category}, {intensities[v.intensity].toLowerCase()}. {v.channelName}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!loading && visible.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + PAGE)} className={`${softBtn} self-center !bg-card`}>
          {isEs ? `Cargar más videos (${visible.length - shown} restantes)` : `Load more videos (${visible.length - shown} remaining)`}
        </button>
      )}
    </section>
  );
};
