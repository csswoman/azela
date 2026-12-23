'use client';
import React, { useMemo } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import workoutVideos from '@/data/workoutVideos.json';
import { parseYouTubeId, youtubeThumbnailUrl } from '@/lib/youtube';
import { displayVideoTitle } from '@/data/videoTitleOverrides';
import { PROGRAMS } from '@/lib/planner/programs';
import type { PhaseKey } from '@/lib/cycle/phaseSuggestions';
import type { Effort } from '@/lib/exercise/weeklyActivity';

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

const TILE_BG = ['var(--rosa)', 'var(--vino)', 'var(--verde)'];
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

const EFFORT_INTENSITY: Record<Effort, Array<RawVideo['intensity']>> = {
    gentle: ['low'],
    moderate: ['low', 'medium'],
    strong: ['high', 'medium'],
};

/**
 * A few catalog videos for the phase (or effort level when phase is unknown), with YouTube
 * thumbnails, read from the bundled list so it works for guests and offline.
 */
export const PhaseVideoPicks: React.FC<{ phase?: PhaseKey | null; effort?: Effort | null; lang: 'es' | 'en'; lowActivity?: boolean; count?: number; showPrograms?: boolean; carousel?: boolean }> = ({ phase = null, effort = null, lang, lowActivity = false, count = 3, showPrograms = true, carousel = false }) => {
    const listRef = React.useRef<HTMLUListElement>(null);
    const [activeIdx, setActiveIdx] = React.useState(0);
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
            if (out.length >= count) break;
            if (!seen.has(v.category)) { out.push(v); seen.add(v.category); }
        }
        for (const v of rotated) {
            if (out.length >= count) break;
            if (!out.includes(v)) out.push(v);
        }
        return out;
    }, [phase, effort, lowActivity, count]);

    const programs = useMemo(() => (showPrograms ? pickPrograms(lowActivity) : []), [lowActivity, showPrograms]);
    const pc = PROGRAMS_COPY[lang];
    const single = picks.length === 1;
    const scrollTo = (idx: number) => {
        const el = listRef.current;
        if (!el) return;
        const clamped = Math.max(0, Math.min(idx, picks.length - 1));
        el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
        setActiveIdx(clamped);
    };
    if (picks.length === 0 && programs.length === 0) return null;
    return (
        <>
        {picks.length > 0 && (
        <div className="relative">
        <ul
            ref={listRef}
            onScroll={carousel ? (e) => {
                const el = e.currentTarget;
                if (el.clientWidth > 0) setActiveIdx(Math.round(el.scrollLeft / el.clientWidth));
            } : undefined}
            className={carousel
                ? 'flex overflow-x-auto snap-x snap-mandatory scrollbar-hide sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible'
                : single
                    ? 'grid grid-cols-1'
                    : 'flex gap-2.5 overflow-x-auto snap-x snap-mandatory scrollbar-hide -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-3 sm:gap-4'}
        >
            {picks.map((v, i) => (
                <li key={v.id} className={carousel ? 'w-full shrink-0 snap-start sm:w-auto' : single ? 'min-w-0' : 'max-sm:w-[58%] max-sm:shrink-0 snap-start'}>
                    <Link href="/routines?tab=phase" className="group w-full h-full flex flex-col gap-2">
                        {/* Flat tinted tile instead of the YouTube frame, whose burned-in text clashed with ours. */}
                        <div className="relative w-full aspect-video shrink-0 rounded-lg overflow-hidden grid place-items-center" style={{ background: TILE_BG[i % TILE_BG.length] }}>
                            <img src={youtubeThumbnailUrl(v.id)} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                            <div
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0"
                                style={{
                                    background: `linear-gradient(160deg, color-mix(in srgb, ${TILE_BG[i % TILE_BG.length]} 26%, transparent) 0%, color-mix(in srgb, var(--foreground) 32%, transparent) 100%)`,
                                }}
                            />
                            <span className="absolute top-1.5 left-1.5 z-10 text-xs font-semibold bg-card text-foreground px-2 py-0.5 rounded-full tabular-nums">{v.duration_minutes} min</span>
                            <span aria-hidden className="relative z-10 grid place-items-center size-8 rounded-full bg-card text-foreground group-hover:scale-110 transition-transform"><Icon name="play_arrow" size={16} weight="fill" /></span>
                        </div>
                        <p className="text-sm font-semibold text-foreground leading-snug line-clamp-2 text-pretty">{displayVideoTitle(v.title, lang)}</p>
                        <p className="text-xs text-muted-foreground truncate -mt-1">
                            {CATEGORY[v.category]?.[lang] ?? v.category}<span className="max-sm:hidden">{v.channel_name ? ` · ${v.channel_name}` : ''}</span>
                        </p>
                    </Link>
                </li>
            ))}
        </ul>
        {carousel && picks.length > 1 && (
            <div className="flex sm:hidden items-center justify-between gap-2 mt-2">
                <span className="text-xs font-medium text-muted-foreground tabular-nums">{activeIdx + 1} / {picks.length}</span>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => scrollTo(activeIdx - 1)}
                        disabled={activeIdx === 0}
                        aria-label={lang === 'es' ? 'Clase anterior' : 'Previous class'}
                        className="grid place-items-center size-11 rounded-full bg-muted text-foreground hover:bg-segmented disabled:opacity-40 cursor-pointer disabled:cursor-default transition-colors"
                    >
                        <Icon name="chevron_left" size={20} />
                    </button>
                    <button
                        type="button"
                        onClick={() => scrollTo(activeIdx + 1)}
                        disabled={activeIdx >= picks.length - 1}
                        aria-label={lang === 'es' ? 'Siguiente clase' : 'Next class'}
                        className="grid place-items-center size-11 rounded-full bg-muted text-foreground hover:bg-segmented disabled:opacity-40 cursor-pointer disabled:cursor-default transition-colors"
                    >
                        <Icon name="chevron_right" size={20} />
                    </button>
                </div>
            </div>
        )}
        </div>
        )}
        {programs.length > 0 && (
            <div className={carousel ? 'hidden sm:block' : undefined}>
                <p className="text-sm font-semibold text-foreground mt-2">{pc.title}</p>
                <ul className="flex gap-2 overflow-x-auto snap-x scrollbar-hide -mx-4 px-4 scroll-px-4 sm:mx-0 sm:px-0 sm:overflow-visible sm:grid sm:grid-cols-2 sm:gap-3 mt-2">
                    {programs.map((p) => (
                        <li key={p.id} className="max-sm:shrink-0 max-sm:max-w-[70%] snap-start flex">
                            <Link
                                href="/routines?tab=programs"
                                className="group w-full flex items-center gap-2 sm:gap-3 rounded-full bg-muted hover:bg-segmented transition-colors px-3 py-2 sm:py-2.5 min-h-11 sm:min-h-12"
                            >
                                <span className="max-sm:hidden size-9 rounded-full bg-lila-soft text-lila-ink flex items-center justify-center shrink-0">
                                    <Icon name={p.category === 'home' ? 'home' : 'fitness_center'} size={18} weight="regular" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-foreground text-sm font-semibold leading-snug line-clamp-2">{p.name}</span>
                                    <span className="max-sm:hidden block text-sm text-muted-foreground truncate">
                                        {p.category === 'home' ? pc.home : pc.gym} · {p.durationWeeks} {pc.weeks} · {p.routines.length} {p.routines.length === 1 ? (lang === 'es' ? 'rutina' : 'routine') : pc.routines}
                                    </span>
                                </span>
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        )}
        </>
    );
};
