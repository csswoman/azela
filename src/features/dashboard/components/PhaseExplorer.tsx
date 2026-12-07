'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useGuest } from '@/hooks/useGuest';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { CyclePhase } from '@/types';
import type { OnboardingAnswers } from '@/features/setup/onboarding';
import { hasPmosExplorerContext } from '../todaySummary';
import { PhaseRecommendations } from './PhaseRecommendations';
import { dashboardText, phaseKey } from '../dashboardText';

/** Reference ranges for a 28-day cycle, only to orient someone with no data yet. */
const PHASES = [
    { phase: CyclePhase.MENSTRUAL, tone: 'menstrual', days: [1, 5], energy: 1, growth: 0.1 },
    { phase: CyclePhase.FOLLICULAR, tone: 'follicular', days: [6, 13], energy: 3, growth: 0.45 },
    { phase: CyclePhase.OVULATION, tone: 'ovulation', days: [14, 15], energy: 4, growth: 1 },
    { phase: CyclePhase.LUTEAL, tone: 'luteal', days: [16, 28], energy: 2, growth: 1 },
] as const;

const COPY = {
    es: {
        title: 'Tu cuerpo según la fase',
        subtitle: 'Toca una fase y mira qué cambia. Ejemplo de 28 días.',
        days: (a: number, b: number) => `Días ${a}–${b}`,
        energy: 'Energía',
        stripDay: (d: number, phase: string) => `Día ${d} de 28 · ${phase}`,
        pause: 'Pausar animación',
        play: 'Reproducir animación',
        today: 'Hoy',
        stripBody: 'Con tu última regla, la línea se ajusta a ti.',
        stripBodyPmos: 'Si tienes regla, al registrarla ajustaremos esta guía a tus ciclos reales.',
        pmosTitle: 'Con SOMP no necesitas una fase para empezar',
        pmosBody: 'Con SOMP es común no tener ciclos regulares ni ovulación. Este ejemplo de 28 días es solo una guía: puedes registrar síntomas, energía y hábitos cada día sin saber en qué fase estás.',
        pmosLogCta: 'Registrar hoy sin fase',
        cta: 'Registrar mi última regla',
    },
    en: {
        title: 'Your body by phase',
        subtitle: 'Tap a phase to see what changes. 28-day example.',
        days: (a: number, b: number) => `Days ${a}–${b}`,
        energy: 'Energy',
        stripDay: (d: number, phase: string) => `Day ${d} of 28 · ${phase}`,
        pause: 'Pause animation',
        play: 'Play animation',
        today: 'Today',
        stripBody: 'With your last period, the line adjusts to you.',
        stripBodyPmos: 'If you get a period, logging it adjusts this guide to your real cycles.',
        pmosTitle: 'With PMOS you don’t need a phase to start',
        pmosBody: 'With PMOS it is common not to have regular cycles or ovulation. This 28-day example is only a guide: you can log symptoms, energy, and habits any day without knowing your phase.',
        pmosLogCta: 'Log today without a phase',
        cta: 'Log my last period',
    },
};

const DAY_MS = 900;
/** Same sample day the cycle hero shows for guests, so the "today" tag matches it. */
const SAMPLE_DAY = 16;
const phaseOfDay = (day: number) => PHASES.find((x) => day >= x.days[0] && day <= x.days[1]) ?? PHASES[3];

/**
 * Shown while there is no period history (guests and new accounts): an interactive
 * tour of the four phases, an unsaved "what phase would I be in" preview, and the
 * same phase suggestions a tracked user gets, for whichever phase is selected.
 */
export const PhaseExplorer: React.FC<{ answers: OnboardingAnswers; lead?: React.ReactNode; showRecommendations?: boolean }> = ({ answers, lead, showRecommendations = true }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const copy = COPY[lang];
    const [selected, setSelected] = useState<CyclePhase>(phaseOfDay(SAMPLE_DAY).phase);
    const [day, setDay] = useState(SAMPLE_DAY);
    const [playing, setPlaying] = useState(true);
    // The line walks through the 28 days on its own and the phase follows; tapping a phase stops it there.
    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPlaying(false); return; }
        if (!playing) return;
        const id = window.setInterval(() => setDay((d) => (d % 28) + 1), DAY_MS);
        return () => window.clearInterval(id);
    }, [playing]);
    useEffect(() => { if (playing) setSelected(phaseOfDay(day).phase); }, [day, playing]);
    const router = useRouter();
    const { isGuest } = useGuest();
    const current = PHASES.find((p) => p.phase === selected) ?? PHASES[1];
    const phaseCopy = text.phases[phaseKey(selected)];
    const todayPhase = phaseOfDay(SAMPLE_DAY).phase;
    const pmos = hasPmosExplorerContext(answers);


    return (
        <div className={`grid gap-4 sm:gap-6 ${showRecommendations || lead ? 'xl:grid-cols-2 xl:items-start' : ''}`}>
            <section aria-labelledby="phase-explorer-title" data-phase={current.tone} className="relative isolate overflow-hidden bg-card rounded-[28px] p-4 sm:p-6 flex flex-col gap-4 sm:gap-5">
                <header>
                    <h2 id="phase-explorer-title" className="text-foreground text-xl font-semibold tracking-tight text-balance">{copy.title}</h2>
                    <p className="text-foreground/80 text-sm max-w-2xl text-pretty">{copy.subtitle}</p>
                </header>

                {pmos && (
                    <div className="rounded-2xl bg-rosa-soft/70 border border-border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0">
                            <Icon name="info" size={18} className="text-vino shrink-0 mt-0.5" />
                            <div className="min-w-0">
                                <p className="text-sm font-semibold text-foreground text-pretty">{copy.pmosTitle}</p>
                                <p className="text-xs sm:text-sm text-muted-foreground text-pretty mt-0.5">{copy.pmosBody}</p>
                            </div>
                        </div>
                        {!isGuest && (
                            <Link
                                href="/log"
                                className="shrink-0 inline-flex items-center justify-center px-4 min-h-10 rounded-full bg-card border border-border text-sm font-semibold text-foreground hover:bg-segmented transition-colors"
                            >
                                {copy.pmosLogCta}
                            </Link>
                        )}
                    </div>
                )}

                {/* Phase selector: one segment per phase, sized by its reference length. */}
                <div role="tablist" aria-label={copy.title} className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {PHASES.map((p) => {
                        const active = p.phase === selected;
                        const len = p.days[1] - p.days[0] + 1;
                        return (
                            <button
                                key={p.phase}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                data-phase={p.tone}
                                onClick={() => { setPlaying(false); setSelected(p.phase); setDay(p.days[0]); }}
                                style={{ flexGrow: Math.max(len, 4), flexBasis: 0 }}
                                className={`min-w-0 rounded-2xl px-2.5 py-2.5 text-left transition-all duration-300 cursor-pointer border ${active
                                    ? 'bg-phase-soft border-transparent'
                                    : 'bg-secondary/40 border-transparent hover:bg-secondary/70'
                                    }`}
                            >
                                <span className={`block h-1.5 rounded-full mb-2 ${active ? 'bg-phase' : 'bg-phase opacity-40'}`} />
                                <span className="flex items-center gap-1.5 min-w-0">
                                    <span className={`text-sm font-semibold truncate ${active ? 'text-phase' : 'text-foreground'}`}>
                                        {text.phases[phaseKey(p.phase)].name}
                                    </span>
                                    {p.phase === todayPhase && (
                                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-phase px-1.5 text-[11px] font-semibold text-card leading-4">
                                            {copy.today}
                                        </span>
                                    )}
                                </span>
                                <span className="block text-sm text-foreground/80 truncate">{copy.days(p.days[0], p.days[1])}</span>
                            </button>
                        );
                    })}
                </div>

                {/* One panel: the phase focus, then the 28 days with the current one marked, then what an account adds. */}
                <div className="bg-muted rounded-2xl border border-border p-4 sm:p-5 flex flex-col gap-4">
                    <div className="flex flex-col gap-1">
                        <h3 className="text-foreground text-xl sm:text-2xl font-semibold tracking-tight text-balance">{phaseCopy.focus}</h3>
                        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                            <span className="font-semibold text-phase">{phaseCopy.hormones}</span>
                            <span className="inline-flex items-center gap-1" aria-label={`${copy.energy}: ${current.energy}/4`}>
                                <span className="text-muted-foreground">{copy.energy}</span>
                                {[1, 2, 3, 4].map((i) => (
                                    <Icon key={i} name="bolt" size={14} weight={i <= current.energy ? 'fill' : 'regular'} className={i <= current.energy ? 'text-phase' : 'text-muted-foreground/40'} aria-hidden />
                                ))}
                            </span>
                        </p>
                    </div>
                    <p className="relative flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground">
                        <span className="font-semibold">{selected === todayPhase ? copy.today : phaseCopy.name}:</span>
                        <span className="inline-flex items-center gap-1.5"><Icon name="fitness_center" size={14} className="text-phase shrink-0" />{phaseCopy.movement.title}</span>
                        <span className="inline-flex items-center gap-1.5"><Icon name="restaurant" size={14} className="text-phase shrink-0" />{phaseCopy.food.title}</span>
                    </p>
                    <div className="relative flex flex-col gap-2">
                        {/* Four phase blocks sized by length, one marker for the current day. */}
                        <div className="relative h-5 flex items-center gap-1" aria-hidden="true">
                            {PHASES.map((p) => (
                                <span key={p.phase} data-phase={p.tone} style={{ flex: `${p.days[1] - p.days[0] + 1} 1 0` }} className={`h-2.5 rounded-full bg-phase transition-opacity duration-300 ${p.phase === selected ? 'opacity-100' : 'opacity-35'}`} />
                            ))}
                            <span className="absolute top-0 bottom-0 w-1 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-card transition-[left] duration-500 ease-out" style={{ left: `${((day - 0.5) / 28) * 100}%` }} />
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-foreground tabular-nums" aria-live="off">{copy.stripDay(day, phaseCopy.name)}</p>
                            <button type="button" onClick={() => setPlaying((v) => !v)} aria-label={playing ? copy.pause : copy.play} title={playing ? copy.pause : copy.play} className="shrink-0 grid place-items-center size-9 -my-2 rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer">
                                <Icon name={playing ? 'pause' : 'play_arrow'} size={16} weight="fill" />
                            </button>
                        </div>
                    </div>
                    <div className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border/50 pt-3">
                        <p className="text-sm text-muted-foreground text-pretty">{pmos ? copy.stripBodyPmos : copy.stripBody}</p>
                        {/* Guests already have the sign-up pill at the top of the page. */}
                        {!isGuest && (
                            <button
                                type="button"
                                onClick={() => router.push('/period-history')}
                                className="shrink-0 px-4 min-h-11 sm:min-h-9 rounded-full text-sm font-semibold transition-colors cursor-pointer bg-primary text-primary-foreground hover:bg-primary/90"
                            >
                                {copy.cta}
                            </button>
                        )}
                    </div>
                </div>
            </section>
            {lead}
            {showRecommendations && <PhaseRecommendations phase={selected} answers={answers} />}
        </div>
    );
};
