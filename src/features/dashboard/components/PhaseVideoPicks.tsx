'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import workoutVideos from '@/data/workoutVideos.json';
import { parseYouTubeId } from '@/lib/youtube';
import { displayVideoTitle } from '@/data/videoTitleOverrides';
import { PROGRAMS } from '@/lib/planner/programs';
import type { PhaseKey } from '@/lib/cycle/phaseSuggestions';

interface RawVideo {
    url: string;
    title: string;
    channel_name?: string;
    category: string;
    phases: string[];
    duration_minutes: number;
    intensity: 'low' | 'medium' | 'high';
}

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

const PROGRAMS_COPY = {
    es: { title: 'Programas', weeks: 'sem', routines: 'rutinas', home: 'En casa', gym: 'Gimnasio' },
    en: { title: 'Programs', weeks: 'wk', routines: 'routines', home: 'At home', gym: 'Gym' },
};

/** One program at home and one at the gym per day; a sedentary profile only gets beginner ones. */
function pickPrograms(lowActivity: boolean) {
    const day = dayIndex();
    const out = [];
    for (const category of ['home', 'gym'] as const) {
        let pool = PROGRAMS.filter((p) => p.category === category && p.routines.length > 0);
        if (lowActivity) {
            const easy = pool.filter((p) => p.difficulty.toLowerCase() === 'principiante');
            if (easy.length > 0) pool = easy;
        }
        if (pool.length > 0) out.push(pool[day % pool.length]);
    }
    return out;
}

/**
 * A few catalog videos for the phase, with YouTube thumbnails, read from the bundled
 * list so it works for guests and offline. The pick rotates daily.
 */
export const PhaseVideoPicks: React.FC<{ phase: PhaseKey; lang: 'es' | 'en'; lowActivity?: boolean; count?: number }> = ({ phase, lang, lowActivity = false, count = 3 }) => {
    const picks = useMemo(() => {
        const allowed = lowActivity ? ['low'] : PHASE_INTENSITY[phase];
        const pool = (workoutVideos as RawVideo[]).flatMap((v) => {
            if (!(v.phases.includes(phase) || v.phases.includes('any')) || !allowed.includes(v.intensity)) return [];
            const id = parseYouTubeId(v.url);
            return id ? [{ ...v, id }] : [];
        });
        if (pool.length === 0) return [];
        // Prefer different categories so the three rows are not all the same kind of class.
        const start = dayIndex() % pool.length;
        const rotated = [...pool.slice(start), ...pool.slice(0, start)];
        const out: typeof pool = [];
        const seen = new Set<string>();
        for (const v of rotated) {
            if (out.length >= count) break;
            if (!seen.has(v.category)) { out.push(v); seen.add(v.category); }
        }
        for (const v of rotated) {
            if (out.length >= count) break;
            if (!out.includes(v)) out.push(v);
        }
        return out;
    }, [phase, lowActivity, count]);

    const programs = useMemo(() => pickPrograms(lowActivity), [lowActivity]);
    const pc = PROGRAMS_COPY[lang];
    if (picks.length === 0 && programs.length === 0) return null;
    return (
        <>
        {picks.length > 0 && (
        <ul className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-3 sm:gap-4">
            {picks.map((v) => (
                <li key={v.id} className="max-sm:w-[58%] max-sm:shrink-0 snap-start">
                    <Link
                        href="/routines?tab=phase"
                        className="group w-full h-full flex flex-col gap-2.5 rounded-xl sm:rounded-2xl border border-border bg-card hover:border-primary/50 transition-colors p-2 sm:p-2.5"
                    >
                        {/* Uniform crop: the thumbnail is darkened and tinted so its burned-in text fades, and our own title sits on top. */}
                        <div className="relative w-full aspect-video shrink-0 rounded-lg overflow-hidden bg-secondary">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={`https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`}
                                alt=""
                                loading="lazy"
                                className="w-full h-full object-cover scale-125 blur-[3px] brightness-[0.55] saturate-50 group-hover:scale-[1.35] transition-transform duration-500"
                            />
                            <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-black/30" />
                            <span aria-hidden className="absolute inset-0 bg-phase/25 mix-blend-multiply" />
                            <span className="absolute top-1.5 left-1.5 text-xs font-semibold bg-black/55 text-white px-1.5 py-0.5 rounded-md tabular-nums">
                                {v.duration_minutes} min
                            </span>
                            <p className="absolute inset-x-2 bottom-1.5 h-[2.6em] flex items-end text-white text-sm font-semibold leading-snug">
                                <span className="line-clamp-2 text-pretty">{displayVideoTitle(v.title)}</span>
                            </p>
                        </div>
                        <p className="text-sm text-muted-foreground truncate px-0.5">
                            {CATEGORY[v.category]?.[lang] ?? v.category}<span className="max-sm:hidden">{v.channel_name ? ` · ${v.channel_name}` : ''}</span>
                        </p>
                    </Link>
                </li>
            ))}
        </ul>
        )}
        {programs.length > 0 && (
            <>
                <p className="text-sm font-semibold text-foreground mt-2">{pc.title}</p>
                <ul className="flex gap-2 overflow-x-auto snap-x scrollbar-hide -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-2 sm:gap-3">
                    {programs.map((p) => (
                        <li key={p.id} className="max-sm:shrink-0 max-sm:max-w-[70%] snap-start">
                            <Link
                                href="/routines?tab=programs"
                                className="group w-full flex items-center gap-2 sm:gap-3 rounded-xl border border-border bg-card hover:border-primary/50 transition-colors px-3 py-2 sm:py-2.5 min-h-11 sm:min-h-12"
                            >
                                <span className="max-sm:hidden size-9 rounded-full bg-phase-soft text-phase flex items-center justify-center shrink-0">
                                    <Icon name={p.category === 'home' ? 'home' : 'fitness_center'} size={18} weight="duotone" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-foreground text-sm font-semibold leading-snug line-clamp-2">{p.name}</span>
                                    <span className="max-sm:hidden block text-sm text-muted-foreground truncate">
                                        {p.category === 'home' ? pc.home : pc.gym} · {p.durationWeeks} {pc.weeks} · {p.routines.length} {pc.routines}
                                    </span>
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </>
        )}
        </>
    );
};
