'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { youtubeThumbnailUrl } from '@/lib/youtube';
import type { Routine, VideoCategory, VideoIntensity, VideoPhase, WorkoutVideo } from '@/types/exercises';
import type { WorkoutEntry } from '@/services/plannerService';
import { PROGRAMS, programEntryTitle } from '@/lib/planner/programs';
import { Icon } from '@/components/ui/Icon';

/** Icon for a planned workout, from its video category or, failing that, its title. */
const workoutIcon = (entry: WorkoutEntry, video?: WorkoutVideo): string => {
    if (entry.kind === 'rest') return 'bedtime';
    const text = fold(entry.title);
    if (video?.category === 'yoga' || video?.category === 'pilates' || /yoga|pilates|estira|stretch|movilidad|mobility/.test(text)) return 'self_improvement';
    if (/camina|walk|paseo/.test(text)) return 'directions_walk';
    if (video?.category === 'dance' || /baile|danc|cardio/.test(text)) return 'bolt';
    return 'fitness_center';
};

type Category = VideoCategory | 'all' | 'routines' | 'programs';
type Duration = 'all' | 'short' | 'mid' | 'long' | 'xl';

const DURATION_TESTS: Record<Duration, (min: number) => boolean> = {
    all: () => true,
    short: (m) => m <= 10,
    mid: (m) => m > 10 && m <= 20,
    long: (m) => m > 20 && m <= 30,
    xl: (m) => m > 30,
};

const T = {
    es: {
        chooseTrigger: 'Elegir entreno',
        changeLabel: (title: string) => `Cambiar entrenamiento: ${title}`,
        chooseLabel: 'Elegir entrenamiento',
        modalTitle: 'Elegir entrenamiento',
        close: 'Cerrar',
        searchLabel: 'Buscar entrenamiento',
        searchPlaceholder: 'Buscar por nombre o canal',
        durationLabel: 'Duración',
        typeLabel: 'Tipo',
        categories: {
            all: 'Todos',
            programs: 'Programas',
            routines: 'Mis rutinas',
            dance: 'Baile',
            gym: 'Fuerza',
            yoga: 'Yoga',
            pilates: 'Pilates',
        } as Record<Category, string>,
        durations: {
            all: 'Cualquier duración',
            short: 'Hasta 10 min',
            mid: '10–20 min',
            long: '20–30 min',
            xl: 'Más de 30 min',
        } as Record<Duration, string>,
        intensity: { low: 'Suave', medium: 'Moderada', high: 'Alta' } as Record<VideoIntensity, string>,
        noVideo: 'Sin vídeo:',
        restDay: 'Día de descanso',
        gymStrength: 'Gimnasio / Fuerza',
        removeWorkout: 'Quitar entreno',
        programsAria: 'Programas',
        noProgramsMatch: 'Ningún programa coincide con la búsqueda.',
        home: 'En casa',
        gym: 'Gimnasio',
        weeks: (n: number) => `${n} semanas`,
        routinesCount: (n: number) => `${n} ${n === 1 ? 'rutina' : 'rutinas'}`,
        exercisesCount: (n: number) => `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}`,
        noRoutinesYet: 'Aún no tienes rutinas guardadas. Créalas en la página de Rutinas.',
        myRoutines: 'Mis rutinas',
        noRoutinesMatch: 'Ninguna rutina coincide con la búsqueda.',
        videosCount: (n: number) => `${n} ${n === 1 ? 'vídeo' : 'vídeos'}`,
        noVideosMatch: 'Ningún vídeo coincide. Prueba otra duración o quita el filtro de tipo.',
        showMore: 'Ver más',
    },
    en: {
        chooseTrigger: 'Choose workout',
        changeLabel: (title: string) => `Change workout: ${title}`,
        chooseLabel: 'Choose workout',
        modalTitle: 'Choose workout',
        close: 'Close',
        searchLabel: 'Search workout',
        searchPlaceholder: 'Search by name or channel',
        durationLabel: 'Duration',
        typeLabel: 'Type',
        categories: {
            all: 'All',
            programs: 'Programs',
            routines: 'My routines',
            dance: 'Dance',
            gym: 'Strength',
            yoga: 'Yoga',
            pilates: 'Pilates',
        } as Record<Category, string>,
        durations: {
            all: 'Any duration',
            short: 'Up to 10 min',
            mid: '10–20 min',
            long: '20–30 min',
            xl: 'Over 30 min',
        } as Record<Duration, string>,
        intensity: { low: 'Light', medium: 'Moderate', high: 'High' } as Record<VideoIntensity, string>,
        noVideo: 'No video:',
        restDay: 'Rest day',
        gymStrength: 'Gym / Strength',
        removeWorkout: 'Remove workout',
        programsAria: 'Programs',
        noProgramsMatch: 'No programs match your search.',
        home: 'At home',
        gym: 'Gym',
        weeks: (n: number) => `${n} weeks`,
        routinesCount: (n: number) => `${n} ${n === 1 ? 'routine' : 'routines'}`,
        exercisesCount: (n: number) => `${n} ${n === 1 ? 'exercise' : 'exercises'}`,
        noRoutinesYet: 'You have no saved routines yet. Create them on the Routines page.',
        myRoutines: 'My routines',
        noRoutinesMatch: 'No routines match your search.',
        videosCount: (n: number) => `${n} ${n === 1 ? 'video' : 'videos'}`,
        noVideosMatch: 'No videos match. Try another duration or clear the type filter.',
        showMore: 'Show more',
    },
};

const CATEGORY_ORDER: { id: Category; icon: string }[] = [
    { id: 'all', icon: 'grid_view' },
    { id: 'programs', icon: 'event_note' },
    { id: 'routines', icon: 'checklist' },
    { id: 'dance', icon: 'music_note' },
    { id: 'gym', icon: 'fitness_center' },
    { id: 'yoga', icon: 'self_improvement' },
    { id: 'pilates', icon: 'accessibility_new' },
];

const DURATION_ORDER: Duration[] = ['all', 'short', 'mid', 'long', 'xl'];

const INTENSITY_CLS: Record<VideoIntensity, string> = {
    low: 'bg-black/75',
    medium: 'bg-black/75',
    high: 'bg-black/75',
};

const CATEGORY_ICON: Record<VideoCategory, string> = {
    dance: 'music_note',
    gym: 'fitness_center',
    yoga: 'self_improvement',
    pilates: 'accessibility_new',
};

const PAGE = 12;

const fold = (s: string) =>
    s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const Glyph: React.FC<{ name: string; className?: string }> = ({ name, className = '' }) => (
    <span aria-hidden="true" className={`material-symbols-outlined ${className}`}>{name}</span>
);

interface PickerProps {
    isEs?: boolean;
    videos: WorkoutVideo[];
    /** The user's saved routines (Routines page). */
    routines?: Routine[];
    entry: WorkoutEntry | undefined;
    phase: VideoPhase;
    disabled?: boolean;
    /** '' clears the day, 'rest' / 'gym' are fixed options, 'routine:<id>' is a saved routine, anything else is a video id. */
    onChange: (value: string) => void;
}

export const Chip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
    <button
        type="button"
        aria-pressed={active}
        onClick={onClick}
        className={`inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
            active
                ? 'bg-rosa-soft text-vino border-[1.5px] border-rosa dark:text-[#F7A8C2]'
                : 'bg-background text-muted-foreground border border-border hover:text-foreground hover:border-rosa/50'
        }`}
    >
        {children}
    </button>
);

const WorkoutPicker: React.FC<PickerProps> = ({ isEs = true, videos, routines = [], entry, phase, disabled, onChange }) => {
    const tx = T[isEs ? 'es' : 'en'];
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState<Category>('all');
    const [duration, setDuration] = useState<Duration>('all');
    const [visible, setVisible] = useState(PAGE);
    const searchRef = useRef<HTMLInputElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    const selectedVideo = entry?.kind === 'video' ? videos.find((v) => v.id === entry.videoId) : undefined;

    const [openProgram, setOpenProgram] = useState<string | null>(null);
    const showVideos = category !== 'routines' && category !== 'programs';
    const showPrograms = category === 'programs';
    const programResults = useMemo(() => {
        const q = fold(query.trim());
        return PROGRAMS.filter((p) => !q || fold(p.name).includes(q) || p.routines.some((r) => fold(r.label).includes(q)));
    }, [query]);
    const showRoutines = (category === 'all' || category === 'routines') && routines.length > 0;
    const noRoutinesYet = category === 'routines' && routines.length === 0;
    const routineResults = useMemo(() => {
        const q = fold(query.trim());
        return routines.filter((r) => !q || fold(`${r.name} ${r.description ?? ''}`).includes(q));
    }, [routines, query]);
    const results = useMemo(() => {
        const q = fold(query.trim());
        const test = DURATION_TESTS[duration];
        return videos
            .filter((v) => (category === 'all' || v.category === category) && test(v.durationMinutes))
            .filter((v) => !q || fold(`${v.title} ${v.channelName}`).includes(q))
            .sort((a, b) => Number(b.phases.includes(phase)) - Number(a.phases.includes(phase)));
    }, [videos, query, category, duration, phase]);

    useEffect(() => setVisible(PAGE), [query, category, duration]);

    const close = () => {
        setOpen(false);
        triggerRef.current?.focus();
    };

    useEffect(() => {
        if (!open) return;
        searchRef.current?.focus();
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
        window.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const choose = (value: string) => {
        onChange(value);
        close();
    };

    // --- Trigger shown inside the day row (the cell around it paints the background) ---
    const minutes = selectedVideo?.durationMinutes ?? entry?.durationMinutes ?? null;
    const triggerBody = entry ? (
        <>
            <span className={`size-9 xl:hidden 2xl:flex rounded-lg flex items-center justify-center shrink-0 ${entry.kind === 'rest' ? 'bg-leaf-soft text-leaf' : 'bg-lila-soft text-lila-ink'}`}>
                <Icon name={workoutIcon(entry, selectedVideo)} size={18} weight="bold" />
            </span>
            <span className="min-w-0 flex flex-col text-left">
                <span className="text-sm font-semibold leading-tight line-clamp-2 break-words text-foreground">
                    {selectedVideo?.title ?? entry.title}
                </span>
                {minutes ? <span className="text-xs text-muted-foreground tabular-nums mt-0.5">{minutes} min</span> : null}
            </span>
        </>
    ) : (
        <span className="flex items-center justify-center gap-1.5 w-full text-sm text-muted-foreground group-hover:text-primary">
            <Icon name="add" size={16} />
            <span>{tx.chooseTrigger}</span>
        </span>
    );

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                disabled={disabled}
                onClick={() => setOpen(true)}
                aria-haspopup="dialog"
                aria-label={entry ? tx.changeLabel(entry.title) : tx.chooseLabel}
                className={`group min-w-0 flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                    entry
                        ? 'flex-1 min-h-12 rounded-lg'
                        : 'w-full min-h-[4.75rem] p-2 rounded-lg border border-dashed border-border-empty dark:border-muted-foreground/30 hover:border-primary/50 hover:bg-primary/5'
                }`}
            >
                {triggerBody}
            </button>

            {open && (
                <div
                    className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
                    onClick={close}
                >
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="workout-picker-title"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full sm:max-w-4xl h-[92vh] sm:h-auto sm:max-h-[88vh] bg-card border border-border rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden"
                    >
                        <header className="flex flex-col gap-3 p-4 sm:p-5 border-b border-border">
                            <div className="flex items-center justify-between gap-3">
                                <h2 id="workout-picker-title" className="text-lg font-semibold text-foreground text-balance">
                                    {tx.modalTitle}
                                </h2>
                                <button
                                    type="button"
                                    onClick={close}
                                    aria-label={tx.close}
                                    className="size-10 -mr-2 flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
                                >
                                    <Glyph name="close" className="text-xl" />
                                </button>
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2">
                                <label className="relative block flex-1">
                                    <span className="sr-only">{tx.searchLabel}</span>
                                    <Glyph name="search" className="absolute left-3 top-1/2 -translate-y-1/2 text-xl text-muted-foreground pointer-events-none" />
                                    <input
                                        ref={searchRef}
                                        type="search"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder={tx.searchPlaceholder}
                                        className="w-full min-h-11 rounded-xl border border-border bg-background pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-primary/40"
                                    />
                                </label>
                                {showVideos && (
                                    <label className="flex items-center gap-2 shrink-0">
                                        <span className="sr-only">{tx.durationLabel}</span>
                                        <select
                                            aria-label={tx.durationLabel}
                                            value={duration}
                                            onChange={(e) => setDuration(e.target.value as Duration)}
                                            className="min-h-11 rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                                        >
                                            {DURATION_ORDER.map((d) => (
                                                <option key={d} value={d}>{tx.durations[d]}</option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                            </div>

                            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 pb-0.5 scrollbar-hide" role="group" aria-label={tx.typeLabel}>
                                {CATEGORY_ORDER.map((c) => (
                                    <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
                                        <Glyph name={c.icon} className="text-lg" />
                                        {tx.categories[c.id]}
                                    </Chip>
                                ))}
                            </div>
                        </header>

                        <div className="flex-1 overflow-y-auto p-4 sm:p-5 flex flex-col gap-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm text-muted-foreground mr-1">{tx.noVideo}</span>
                                <button
                                    type="button"
                                    onClick={() => choose('rest')}
                                    className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${
                                        entry?.kind === 'rest' ? 'border-rosa bg-rosa-soft text-vino' : 'border-border text-foreground hover:border-primary/40'
                                    }`}
                                >
                                    <Glyph name="bedtime" className="text-lg" />
                                    {tx.restDay}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => choose('gym')}
                                    className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${
                                        entry?.kind === 'gym' ? 'border-rosa bg-rosa-soft text-vino' : 'border-border text-foreground hover:border-primary/40'
                                    }`}
                                >
                                    <Glyph name="fitness_center" className="text-lg" />
                                    {tx.gymStrength}
                                </button>
                                {entry && (
                                    <button
                                        type="button"
                                        onClick={() => choose('')}
                                        className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-xl text-sm font-medium text-muted-foreground hover:text-destructive cursor-pointer transition-colors"
                                    >
                                        <Glyph name="delete" className="text-lg" />
                                        {tx.removeWorkout}
                                    </button>
                                )}
                            </div>

                            {showPrograms && (
                                <section className="flex flex-col gap-4" aria-label={tx.programsAria}>
                                    {programResults.length === 0 && (
                                        <p className="text-sm text-muted-foreground">{tx.noProgramsMatch}</p>
                                    )}
                                    {(['home', 'gym'] as const).map((cat) => {
                                        const list = programResults.filter((p) => p.category === cat);
                                        if (list.length === 0) return null;
                                        return (
                                            <div key={cat} className="flex flex-col gap-2">
                                                <h3 className="text-sm font-semibold text-foreground">{cat === 'home' ? tx.home : tx.gym}</h3>
                                                <ul className="flex flex-col gap-2">
                                                    {list.map((p) => {
                                                        const expanded = openProgram === p.id || !!query.trim();
                                                        return (
                                                            <li key={p.id} className="rounded-2xl border border-border">
                                                                <button
                                                                    type="button"
                                                                    aria-expanded={expanded}
                                                                    onClick={() => setOpenProgram(openProgram === p.id ? null : p.id)}
                                                                    className="w-full min-h-14 px-3 py-2 flex items-center gap-3 text-left cursor-pointer rounded-2xl hover:bg-muted/40 transition-colors"
                                                                >
                                                                    <span className="size-10 rounded-xl bg-rosa-soft text-vino flex items-center justify-center shrink-0">
                                                                        <Glyph name="fitness_center" className="text-xl" />
                                                                    </span>
                                                                    <span className="min-w-0 flex-1 flex flex-col">
                                                                        <span className="text-sm font-medium text-foreground leading-snug">{p.name}</span>
                                                                        <span className="text-xs text-muted-foreground capitalize">
                                                                            {p.difficulty} · {tx.weeks(p.durationWeeks)} · {tx.routinesCount(p.routines.length)}
                                                                        </span>
                                                                    </span>
                                                                    <Glyph name={expanded ? 'expand_less' : 'expand_more'} className="text-xl text-muted-foreground" />
                                                                </button>
                                                                {expanded && (
                                                                    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-3 pt-0">
                                                                        {p.routines.map((r) => {
                                                                            const title = programEntryTitle(p, r);
                                                                            const selected = entry?.kind === 'gym' && entry.title === title;
                                                                            return (
                                                                                <li key={r.id}>
                                                                                    <button
                                                                                        type="button"
                                                                                        aria-pressed={selected}
                                                                                        onClick={() => choose(`program:${r.id}`)}
                                                                                        className={`w-full min-h-12 px-3 py-2 rounded-xl border text-left flex flex-col cursor-pointer transition-colors ${
                                                                                            selected ? 'border-primary ring-2 ring-primary/40' : 'border-border hover:border-primary/40'
                                                                                        }`}
                                                                                    >
                                                                                        <span className="text-sm font-medium text-foreground leading-snug">{r.label}</span>
                                                                                        <span className="text-xs text-muted-foreground tabular-nums">
                                                                                            {r.minutes ? `${r.minutes} min · ` : ''}{tx.exercisesCount(r.exerciseCount)}
                                                                                        </span>
                                                                                    </button>
                                                                                </li>
                                                                            );
                                                                        })}
                                                                    </ul>
                                                                )}
                                                            </li>
                                                        );
                                                    })}
                                                </ul>
                                            </div>
                                        );
                                    })}
                                </section>
                            )}
                            {noRoutinesYet && (
                                <p className="text-sm text-muted-foreground text-pretty">{tx.noRoutinesYet}</p>
                            )}
                            {showRoutines && (
                                <section className="flex flex-col gap-2" aria-label={tx.myRoutines}>
                                    <h3 className="text-sm font-semibold text-foreground">{tx.myRoutines}</h3>
                                    {routineResults.length === 0 ? (
                                        <p className="text-sm text-muted-foreground">{tx.noRoutinesMatch}</p>
                                    ) : (
                                        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {routineResults.map((r) => {
                                                const selected = entry?.kind === 'gym' && entry.title === r.name;
                                                const count = r.exercises?.length ?? 0;
                                                return (
                                                    <li key={r.id}>
                                                        <button
                                                            type="button"
                                                            onClick={() => choose(`routine:${r.id}`)}
                                                            aria-pressed={selected}
                                                            className={`w-full min-h-16 text-left flex items-center gap-3 rounded-2xl border p-3 transition-colors cursor-pointer ${
                                                                selected ? 'border-primary ring-2 ring-primary/40' : 'border-border hover:border-primary/40'
                                                            }`}
                                                        >
                                                            <span className="size-11 rounded-xl bg-rosa-soft text-vino flex items-center justify-center shrink-0">
                                                                <Glyph name="fitness_center" className="text-2xl" />
                                                            </span>
                                                            <span className="min-w-0 flex flex-col gap-0.5">
                                                                <span className="text-sm font-medium text-foreground leading-snug line-clamp-2">{r.name}</span>
                                                                <span className="text-xs text-muted-foreground">
                                                                    {tx.exercisesCount(count)}
                                                                </span>
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </section>
                            )}
                            {showVideos && (
                                <>
                            <p className="text-sm text-muted-foreground" aria-live="polite">
                                {tx.videosCount(results.length)}
                            </p>

                            {results.length === 0 ? (
                                <div className="flex flex-col items-center gap-2 py-12 text-center">
                                    <Glyph name="search_off" className="text-4xl text-muted-foreground/60" />
                                    <p className="text-sm text-muted-foreground text-pretty max-w-xs">
                                        {tx.noVideosMatch}
                                    </p>
                                </div>
                            ) : (
                                <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {results.slice(0, visible).map((v) => {
                                        const selected = entry?.kind === 'video' && entry.videoId === v.id;
                                        return (
                                            <li key={v.id}>
                                                <button
                                                    type="button"
                                                    onClick={() => choose(v.id)}
                                                    aria-pressed={selected}
                                                    className={`group w-full text-left flex flex-col gap-2 rounded-2xl border p-2 transition-colors cursor-pointer ${
                                                        selected ? 'border-primary ring-2 ring-primary/40' : 'border-border hover:border-primary/40'
                                                    }`}
                                                >
                                                    <span className="relative block aspect-video rounded-xl overflow-hidden bg-muted">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img
                                                            src={youtubeThumbnailUrl(v.videoId)}
                                                            alt=""
                                                            loading="lazy"
                                                            className="absolute inset-0 size-full object-cover group-hover:scale-105 transition-transform duration-300"
                                                        />
                                                        <span className={`absolute top-2 left-2 px-2 py-0.5 rounded-md text-xs font-semibold text-white ${INTENSITY_CLS[v.intensity]}`}>
                                                            {tx.intensity[v.intensity]}
                                                        </span>
                                                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 text-white text-xs font-medium tabular-nums">
                                                            <Glyph name="schedule" className="text-sm" />
                                                            {v.durationMinutes} min
                                                        </span>
                                                    </span>
                                                    <span className="px-1 pb-1 flex flex-col gap-0.5">
                                                        <span className="text-sm font-medium text-foreground leading-snug line-clamp-2">{v.title}</span>
                                                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                                            <Glyph name={CATEGORY_ICON[v.category]} className="text-sm" />
                                                            <span className="truncate">{v.channelName}</span>
                                                        </span>
                                                    </span>
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}

                            {results.length > visible && (
                                <button
                                    type="button"
                                    onClick={() => setVisible((n) => n + PAGE)}
                                    className="self-center min-h-10 px-4 rounded-xl border border-border text-sm font-medium text-foreground hover:border-primary/40 cursor-pointer transition-colors"
                                >
                                    {tx.showMore}
                                </button>
                            )}
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default WorkoutPicker;
