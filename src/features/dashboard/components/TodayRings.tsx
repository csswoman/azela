'use client';
import React, { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useHabits } from '@/hooks/useHabits';
import { useGuest } from '@/hooks/useGuest';
import type { TodayCheckinState } from '@/hooks/useTodayCheckin';
import type { Habit } from '@/types';

/** Concentric progress rings (outermost first). `dotted` draws the track as dots, an "empty" invitation. */
export const Rings: React.FC<{
    rings: { value: number | null; color: string }[];
    size: number;
    stroke: number;
    gap?: number;
    className?: string;
    dotted?: boolean;
    children?: React.ReactNode;
}> = ({ rings, size, className = '', stroke, gap = 4, dotted, children }) => {
    // Arcs start empty and grow to their value once mounted.
    const [on, setOn] = useState(false);
    useEffect(() => { const id = requestAnimationFrame(() => setOn(true)); return () => cancelAnimationFrame(id); }, []);
    return (
    <div className={`relative w-full ${dotted ? 'motion-safe:animate-pulse' : ''} ${className}`} style={{ aspectRatio: '1' }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="size-full -rotate-90" aria-hidden>
            {rings.map((ring, i) => {
                const r = size / 2 - stroke / 2 - i * (stroke + gap);
                const c = 2 * Math.PI * r;
                const v = on ? Math.max(0, Math.min(1, ring.value ?? 0)) : 0;
                return (
                    <g key={i}>
                        <circle
                            cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={dotted ? stroke * 0.55 : stroke} strokeLinecap="round"
                            stroke={dotted ? ring.color : 'currentColor'}
                            strokeOpacity={dotted ? 0.7 : (ring.value ?? 0) > 0 ? 0.12 : 0.22}
                            strokeDasharray={dotted ? `0.1 ${stroke * 1.15}` : undefined}
                            className="text-foreground"
                        />
                        <circle
                            cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round"
                            stroke={ring.color} strokeDasharray={c} strokeDashoffset={c * (1 - v)} strokeOpacity={v > 0 ? 1 : 0}
                            className="transition-[stroke-dashoffset] duration-1000 ease-out"
                            style={{ transitionDelay: `${150 + i * 150}ms` }}
                        />
                    </g>
                );
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
    );
};

const TILE = 'motion-safe:group-data-[active=true]/panel:animate-rise [animation-delay:80ms] [&:nth-child(2)]:[animation-delay:160ms] [&:nth-child(3)]:[animation-delay:240ms] relative rounded-2xl border bg-secondary/40 p-2.5 flex flex-col items-center text-center gap-1.5 min-w-0 flex-1';

const COPY = {
    es: {
        names: { water: 'Agua', mindfulness: 'Mindfulness' } as Record<string, string>,
        units: { glasses: 'vasos hoy', minutes: 'min hoy' } as Record<string, string>,
        sample: [['water', 5, 8, 'vasos hoy'], ['mindfulness', 1, 3, 'sesiones']] as const,
        energy: 'Energía',
        ask: '¿Cómo vas?',
        opts: ['Baja', 'Media', 'Alta'],
        add: (n: string) => `${n}: sumar`,
        sub: (n: string) => `${n}: quitar`,
    },
    en: {
        names: { water: 'Water', mindfulness: 'Mindfulness' } as Record<string, string>,
        units: { glasses: 'glasses today', minutes: 'min today' } as Record<string, string>,
        sample: [['water', 5, 8, 'glasses today'], ['mindfulness', 1, 3, 'sessions']] as const,
        energy: 'Energy',
        ask: 'How are you?',
        opts: ['Low', 'Medium', 'High'],
        add: (n: string) => `${n}: add`,
        sub: (n: string) => `${n}: remove`,
    },
};
/** Amount one tap adds. Other habits are a single check. */
const STEP: Record<string, number> = { water: 1, mindfulness: 5 };
const COLOR: Record<string, string> = { water: 'var(--agua)', mindfulness: 'var(--verde)' };

const HabitTile: React.FC<{
    name: string; sub: string; done: number; goal: number; color: string;
    onTap: () => void; onUndo?: () => void; tapLabel: string; undoLabel: string; plus: string;
}> = ({ name, sub, done, goal, color, onTap, onUndo, tapLabel, undoLabel, plus }) => (
    <div className={`${TILE} border-border/70`}>
        <button type="button" onClick={onTap} aria-label={tapLabel} className="absolute inset-0 rounded-2xl cursor-pointer hover:bg-secondary/50 transition-colors" />
        <div className="relative w-12 shrink-0 pointer-events-none">
            <Rings rings={[{ value: goal ? done / goal : 0, color }]} size={48} stroke={6} className="max-w-12">
                <span className="text-[11px] font-semibold tabular-nums text-foreground">{done}/{goal}</span>
            </Rings>
            <span aria-hidden className="absolute -bottom-1 -right-3 grid place-items-center min-w-6 h-6 px-1 rounded-full bg-primary text-primary-foreground text-[11px] font-bold shadow-sm">{plus}</span>
        </div>
        <div className="min-w-0 w-full pointer-events-none">
            <p className="text-sm font-semibold text-foreground truncate">{name}</p>
            <p className="text-xs text-foreground/75 truncate">{sub}</p>
        </div>
        {onUndo && done > 0 && (
            <button type="button" onClick={onUndo} aria-label={undoLabel} className="absolute top-0.5 right-0.5 grid place-items-center size-8 shrink-0 rounded-lg text-muted-foreground hover:bg-card hover:text-foreground cursor-pointer">
                <Icon name="remove" size={16} />
            </button>
        )}
    </div>
);

/** Right-hand column of the "Tu día hoy" view: small habit rings and the energy ring. */
export const SideRings: React.FC<{ checkin: TodayCheckinState; lang: 'es' | 'en' }> = ({ checkin, lang }) => {
    const c = COPY[lang];
    const { isGuest, promptSignup } = useGuest();
    const { habits, loading, getLogForHabit, logHabit } = useHabits();
    // Sleep lives in the big ring, so it is not repeated here.
    const shown = habits.filter((h) => h.type !== 'sleep').slice(0, 2);
    const set = (h: Habit, value: number) => {
        const goal = h.goal ?? 1;
        void logHabit(h.id, Math.max(0, value), value >= goal);
    };
    const e = checkin.log.energyLevel;
    const bucket = e == null ? -1 : e <= 3 ? 0 : e <= 6 ? 1 : 2;
    return (
        <>
            {isGuest ? c.sample.map(([type, done, goal, sub]) => (
                <HabitTile key={type} name={c.names[type]} sub={sub} done={done} goal={goal} color={COLOR[type]} plus={`+${STEP[type]}`} onTap={promptSignup} tapLabel={c.add(c.names[type])} undoLabel="" />
            )) : loading ? (
                <div className="flex-1 min-h-16 rounded-2xl bg-secondary/40 animate-pulse" aria-hidden />
            ) : shown.map((h) => {
                const step = STEP[h.type] ?? (h.goal ?? 1);
                const goal = h.goal ?? 1;
                const current = getLogForHabit(h.id)?.value ?? 0;
                const name = c.names[h.type] ?? h.name;
                return (
                    <HabitTile
                        key={h.id} name={name} sub={h.unit ? (c.units[h.unit] ?? h.unit) : ''}
                        done={current} goal={goal} color={COLOR[h.type] ?? 'var(--sun)'} plus={STEP[h.type] ? `+${STEP[h.type]}` : '✓'}
                        onTap={() => set(h, current >= goal && !STEP[h.type] ? 0 : current + step)}
                        onUndo={() => set(h, current - step)}
                        tapLabel={c.add(name)} undoLabel={c.sub(name)}
                    />
                );
            })}
            <div className={`${TILE} ${bucket < 0 ? 'border-dashed border-blossom/40' : 'border-border/70'}`}>
                <button
                    type="button"
                    onClick={() => document.getElementById('checkin-strip')?.querySelector<HTMLButtonElement>('[role=radio],button')?.focus({ preventScroll: true })}
                    aria-label={c.energy}
                    className="absolute inset-0 rounded-2xl cursor-pointer hover:bg-secondary/50 transition-colors"
                />
                <div className="w-12 shrink-0 pointer-events-none">
                    <Rings rings={[{ value: bucket < 0 ? 0 : (bucket + 1) / 3, color: 'var(--blossom)' }]} size={48} stroke={6} className="max-w-12" dotted={bucket < 0}>
                        <Icon name="bolt" size={16} weight={bucket < 0 ? 'regular' : 'fill'} className="text-blossom" />
                    </Rings>
                </div>
                <div className="min-w-0 w-full pointer-events-none">
                    <p className="text-sm font-semibold text-foreground truncate">{c.energy}</p>
                    <p className={`text-xs truncate ${bucket < 0 ? 'text-blossom font-medium' : 'text-foreground/75'}`}>{bucket < 0 ? c.ask : c.opts[bucket]}</p>
                </div>
            </div>
        </>
    );
};
