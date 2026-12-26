'use client';
import React, { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { Icon } from '@/components/ui/Icon';
import workoutVideos from '@/data/workoutVideos.json';
import { parseYouTubeId, youtubeThumbnailUrl } from '@/lib/youtube';
import { displayVideoTitle } from '@/data/videoTitleOverrides';
import type { PhaseKey } from '@/lib/cycle/phaseSuggestions';
import type { Effort } from '@/lib/exercise/weeklyActivity';
import type { VideoCategory, VideoPhase, WorkoutVideo } from '@/types/exercises';

// The player is only downloaded when someone opens a video.
const HomeVideoDialog = dynamic(() => import('./HomeVideoDialog'), { ssr: false });

interface RawVideo {
    url: string;
    title: string;
    channel_name?: string;
    category: string;
    phases: string[];
    duration_minutes: number;
    intensity: 'low' | 'medium' | 'high';
}
type Pick = RawVideo & { id: string };

const CATEGORY: Record<string, { es: string; en: string }> = {
    yoga: { es: 'Yoga', en: 'Yoga' },
    pilates: { es: 'Pilates', en: 'Pilates' },
    gym: { es: 'Fuerza', en: 'Strength' },
    dance: { es: 'Baile', en: 'Dance' },
};

/** Intensity that suits each phase; a sedentary profile always starts low. */
const PHASE_INTENSITY: Record<PhaseKey, Array<RawVideo['intensity']>> = {
    menstrual: ['low'],
    follicular: ['medium', 'low'],
    ovulation: ['high', 'medium'],
    luteal: ['low', 'medium'],
};

function dayIndex(): number {
    const d = new Date();
    return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86_400_000);
}

const COUNT = 3;

const EFFORT_INTENSITY: Record<Effort, Array<RawVideo['intensity']>> = {
    gentle: ['low'],
    moderate: ['low', 'medium'],
    strong: ['high', 'medium'],
};

/**
 * Three catalog classes for the phase (or the effort level when the phase is unknown): one large
 * and two in a list, each opening its
 * video in a dialog. Read from the bundled catalog, so it works for guests and offline.
 */
export const PhaseVideoPicks: React.FC<{ phase?: PhaseKey | null; effort?: Effort | null; lang: 'es' | 'en'; lowActivity?: boolean; /** Phase saved with a finished video; differs from `phase` while previewing another one. */ logPhase?: PhaseKey | null }> = ({ phase = null, effort = null, lang, lowActivity = false, logPhase = null }) => {
    const { hideNumbers } = useDisplayPrefs();
    const [playing, setPlaying] = useState<WorkoutVideo | null>(null);
    const picks = useMemo(() => {
        const all = workoutVideos as RawVideo[];
        const targetIntensity = phase ? PHASE_INTENSITY[phase] : EFFORT_INTENSITY[effort ?? 'moderate'];
        const byIntensity = (allowed: Array<RawVideo['intensity']>) =>
            all.flatMap((v) => {
                const phaseOk = !phase || v.phases.includes(phase) || v.phases.includes('any');
                if (!phaseOk || !allowed.includes(v.intensity)) return [];
                const id = parseYouTubeId(v.url);
                return id ? [{ ...v, id }] : [];
            });
        let pool = byIntensity(lowActivity ? ['low'] : targetIntensity);
        if (pool.length === 0 && lowActivity) pool = byIntensity(targetIntensity);
        if (pool.length === 0) pool = byIntensity(['low', 'medium', 'high']);
        if (pool.length === 0) return [];
        // Prefer different categories so the three rows are not all the same kind of class.
        const start = dayIndex() % pool.length;
        const rotated = [...pool.slice(start), ...pool.slice(0, start)];
        const out: typeof pool = [];
        const seen = new Set<string>();
        for (const v of rotated) {
            if (out.length >= COUNT) break;
            if (!seen.has(v.category)) { out.push(v); seen.add(v.category); }
        }
        for (const v of rotated) {
            if (out.length >= COUNT) break;
            if (!out.includes(v)) out.push(v);
        }
        return out;
    }, [phase, effort, lowActivity]);

    if (picks.length === 0) return null;
    const [lead, ...others] = picks;
    const metaOf = (v: Pick, withMinutes: boolean) =>
        [withMinutes && !hideNumbers ? `${v.duration_minutes} min` : '', v.channel_name || CATEGORY[v.category]?.[lang] || ''].filter(Boolean).join(', ');
    const play = (v: Pick) => setPlaying({
        id: v.id, videoId: v.id, url: v.url, title: displayVideoTitle(v.title), channelName: v.channel_name ?? '',
        category: v.category as VideoCategory, phases: v.phases as VideoPhase[], durationMinutes: v.duration_minutes, intensity: v.intensity,
    });
    const thumb = (v: Pick) => <img src={youtubeThumbnailUrl(v.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />;
    const button = 'group w-full text-left cursor-pointer rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary';
    const title = 'text-base font-semibold text-foreground leading-snug line-clamp-2 group-hover:underline underline-offset-4';
    return (
        <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button type="button" aria-haspopup="dialog" onClick={() => play(lead)} className={`${button} flex flex-col gap-2.5 min-w-0`}>
                    <span className="relative block w-full max-sm:h-40 sm:aspect-video sm:max-h-40 rounded-2xl overflow-hidden bg-muted">
                        {thumb(lead)}
                        <span className="absolute left-2.5 bottom-2.5 inline-flex items-center gap-1.5 min-h-9 px-3 rounded-full bg-card text-[15px] font-semibold text-foreground tabular-nums">
                            <Icon name="play_arrow" size={15} weight="fill" />{!hideNumbers && `${lead.duration_minutes} min`}
                        </span>
                    </span>
                    <span className="block min-w-0">
                        <span className={title}>{displayVideoTitle(lead.title, lang)}</span>
                        <span className="block text-sm text-muted-foreground">{metaOf(lead, false)}</span>
                    </span>
                </button>
                <ul className="flex flex-col justify-center gap-4">
                    {others.map((v) => (
                        <li key={v.id}>
                            <button type="button" aria-haspopup="dialog" onClick={() => play(v)} className={`${button} flex items-center gap-3`}>
                                <span className="relative block w-28 xl:max-2xl:w-24 aspect-video shrink-0 rounded-xl overflow-hidden bg-muted">
                                    {thumb(v)}
                                    <span className="absolute inset-0 m-auto grid place-items-center size-8 rounded-full bg-card text-foreground"><Icon name="play_arrow" size={15} weight="fill" /></span>
                                </span>
                                <span className="min-w-0">
                                    <span className={title}>{displayVideoTitle(v.title, lang)}</span>
                                    <span className="block text-sm text-muted-foreground tabular-nums">{metaOf(v, true)}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
            {playing && <HomeVideoDialog video={playing} phase={logPhase} onClose={() => setPlaying(null)} />}
        </>
    );
};
