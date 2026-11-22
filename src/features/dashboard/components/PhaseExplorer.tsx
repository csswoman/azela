'use client';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useGuest } from '@/hooks/useGuest';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { Bloom } from '@/components/ui/Bloom';
import { CardFlowers } from '@/components/ui/CardFlowers';
import { CyclePhase } from '@/types';
import type { OnboardingAnswers } from '@/features/setup/onboarding';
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
        title: 'Cómo cambia tu cuerpo durante el ciclo',
        subtitle: 'Toca una fase para ver qué cambia en tu energía, tu entrenamiento y tu comida. Es un ejemplo con 28 días: tu ciclo puede ser distinto.',
        days: (a: number, b: number) => `Días ${a}–${b}`,
        energy: 'Energía',
        stripTitle: 'Un ciclo de ejemplo',
        stripDay: (d: number, phase: string) => `Día ${d} de 28 · ${phase}`,
        pause: 'Pausar',
        play: 'Reproducir',
        stripBody: 'Con la fecha de tu última regla, esta línea se ajusta a ti: verás en qué día vas y una estimación de tu ovulación y de tu próxima regla.',
        cta: 'Registrar mi última regla',
        ctaGuest: 'Crear cuenta gratis',
    },
    en: {
        title: 'How your body changes through the cycle',
        subtitle: 'Tap a phase to see what changes in your energy, training and food. This is a 28-day example: your cycle may differ.',
        days: (a: number, b: number) => `Days ${a}–${b}`,
        energy: 'Energy',
        stripTitle: 'An example cycle',
        stripDay: (d: number, phase: string) => `Day ${d} of 28 · ${phase}`,
        pause: 'Pause',
        play: 'Play',
        stripBody: 'With your last period date, this line adjusts to you: you will see which day you are on and an estimate of your ovulation and next period.',
        cta: 'Log my last period',
        ctaGuest: 'Create free account',
    },
};

const DAY_MS = 450;
const phaseOfDay = (day: number) => PHASES.find((x) => day >= x.days[0] && day <= x.days[1]) ?? PHASES[3];

/**
 * Shown while there is no period history (guests and new accounts): an interactive
 * tour of the four phases, an unsaved "what phase would I be in" preview, and the
 * same phase suggestions a tracked user gets, for whichever phase is selected.
 */
export const PhaseExplorer: React.FC<{ answers: OnboardingAnswers }> = ({ answers }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const text = dashboardText[lang];
    const copy = COPY[lang];
    const [selected, setSelected] = useState<CyclePhase>(CyclePhase.FOLLICULAR);
    const [day, setDay] = useState(6);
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
    const { isGuest, promptSignup } = useGuest();
    const current = PHASES.find((p) => p.phase === selected) ?? PHASES[1];
    const phaseCopy = text.phases[phaseKey(selected)];


    return (
        <section aria-labelledby="phase-explorer-title" className="flex flex-col gap-4">
            <div data-phase={current.tone} className="relative isolate overflow-hidden bg-card rounded-3xl border border-border shadow-sm p-5 sm:p-6 flex flex-col gap-5">
                <CardFlowers variant="explorer" />
                <header>
                    <h2 id="phase-explorer-title" className="text-foreground text-xl font-semibold tracking-tight text-balance">{copy.title}</h2>
                    <p className="text-muted-foreground text-sm max-w-2xl text-pretty">{copy.subtitle}</p>
                </header>

                {/* Phase selector: one segment per phase, sized by its reference length. */}
                <div role="tablist" aria-label={copy.title} className="grid grid-cols-2 xl:flex gap-1.5">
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
                                    ? 'bg-phase-soft border-transparent shadow-sm'
                                    : 'bg-secondary/40 border-transparent hover:bg-secondary/70'
                                    }`}
                            >
                                <span className={`block h-1.5 rounded-full mb-2 ${active ? 'bg-phase' : 'bg-phase opacity-40'}`} />
                                <span className={`block text-sm font-semibold truncate ${active ? 'text-phase' : 'text-foreground'}`}>
                                    {text.phases[phaseKey(p.phase)].name}
                                </span>
                                <span className="block text-sm text-muted-foreground truncate">{copy.days(p.days[0], p.days[1])}</span>
                            </button>
                        );
                    })}
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] gap-5">
                    <div className="phase-wash relative overflow-hidden rounded-2xl border border-border/60 p-5 flex flex-col justify-center gap-3">
                        <Bloom growth={current.growth} tone={current.tone} className="absolute -bottom-1 right-1 h-28 w-auto opacity-90" />
                        <div className="relative pr-20">
                            <h3 className="text-foreground text-2xl font-semibold tracking-tight text-balance">{phaseCopy.focus}</h3>
                            <p className="text-sm font-semibold text-phase mt-1">{phaseCopy.hormones}</p>
                        </div>
                        <div className="relative flex items-center gap-2" aria-label={`${copy.energy}: ${current.energy}/4`}>
                            <span className="text-sm font-semibold text-muted-foreground">{copy.energy}</span>
                            <span className="flex gap-1" aria-hidden="true">
                                {[1, 2, 3, 4].map((i) => (
                                    <Icon key={i} name="bolt" size={16} weight={i <= current.energy ? 'fill' : 'regular'} className={i <= current.energy ? 'text-phase' : 'text-muted-foreground/40'} />
                                ))}
                            </span>
                        </div>
                    </div>

                    {/* What an account adds: the same 28 days, placed on her real dates. */}
                    <div className="rounded-2xl bg-secondary/40 p-4 flex flex-col gap-3">
                        <div className="flex items-center gap-2">
                            <Icon name="calendar_today" size={18} className="text-blossom" />
                            <p className="text-sm font-semibold text-foreground">{copy.stripTitle}</p>
                        </div>
                        <div className="flex gap-0.5" aria-hidden="true">
                            {Array.from({ length: 28 }, (_, i) => {
                                const p = phaseOfDay(i + 1);
                                return <span key={i} data-phase={p.tone} className={`h-7 flex-1 rounded-sm bg-phase transition-all duration-300 ${i + 1 === day ? 'opacity-100 scale-y-125 ring-2 ring-foreground/70' : p.phase === selected ? 'opacity-70' : 'opacity-25'}`} />;
                            })}
                        </div>
                        <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-semibold text-foreground tabular-nums" aria-live="off">{copy.stripDay(day, phaseCopy.name)}</p>
                            <button type="button" onClick={() => setPlaying((v) => !v)} className="shrink-0 inline-flex items-center gap-1 px-2 -my-2 min-h-11 sm:min-h-9 rounded-lg text-sm font-semibold text-muted-foreground hover:text-foreground cursor-pointer">
                                {!playing && <Icon name="play_arrow" size={14} weight="fill" />}{playing ? copy.pause : copy.play}
                            </button>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed text-pretty">{copy.stripBody}</p>
                        <button
                            type="button"
                            onClick={() => (isGuest ? promptSignup() : router.push('/period-history'))}
                            className="self-start px-4 min-h-11 sm:min-h-10 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer"
                        >
                            {isGuest ? copy.ctaGuest : copy.cta}
                        </button>
                    </div>
                </div>
            </div>

            <PhaseRecommendations phase={selected} answers={answers} />
        </section>
    );
};
