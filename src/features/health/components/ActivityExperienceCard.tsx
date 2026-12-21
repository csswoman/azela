'use client';

import React, { useMemo } from 'react';
import { Icon } from '@/components/ui/Icon';
import { computeActivityExperience } from '@/lib/exercise/adaptiveMovement';
import type { WorkoutLog } from '@/hooks/useWorkoutLogs';

interface Props {
    logs: WorkoutLog[];
    isEs: boolean;
}

const COPY = {
    es: {
        title: 'Qué actividades te sientan mejor',
        subtitle: 'Basado en cómo te sentiste y tu energía antes y después.',
        notEnough: (have: number, need: number) =>
            `Cuando registres al menos ${need} entrenamientos con cómo te sentiste (${have}/${need}), verás aquí qué actividades sueles asociar con una mejor experiencia.`,
        sessions: (n: number) => `${n} ${n === 1 ? 'registro' : 'registros'}`,
        feeling: (v: number) => `Sensación ${v}/5`,
        energy: (before: number, after: number, delta: number) =>
            `Energía ${before}→${after} (${delta > 0 ? `+${delta}` : delta})`,
        disclaimer: 'Son observaciones de tus propios registros; no demuestran causalidad.',
    },
    en: {
        title: 'What activities feel best for you',
        subtitle: 'Based on how you felt and your energy before and after.',
        notEnough: (have: number, need: number) =>
            `Once you log at least ${need} workouts with how you felt (${have}/${need}), you will see which activities you tend to associate with a better experience.`,
        sessions: (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`,
        feeling: (v: number) => `Feeling ${v}/5`,
        energy: (before: number, after: number, delta: number) =>
            `Energy ${before}→${after} (${delta > 0 ? `+${delta}` : delta})`,
        disclaimer: 'Observations from your own logs; they do not prove causation.',
    },
};

export const ActivityExperienceCard: React.FC<Props> = ({ logs, isEs }) => {
    const lang = isEs ? 'es' : 'en';
    const tx = COPY[lang];
    const summary = useMemo(() => computeActivityExperience(logs, 3), [logs]);

    return (
        <section className="bg-card rounded-[28px] p-4 sm:p-6 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <h3 className="text-base font-semibold text-foreground">{tx.title}</h3>
                    <p className="text-sm text-muted-foreground text-pretty">{tx.subtitle}</p>
                </div>
                <span className="size-9 rounded-full bg-lila-soft text-lila-ink grid place-items-center shrink-0">
                    <Icon name="insights" size={18} />
                </span>
            </div>

            {!summary.enoughData ? (
                <p className="text-sm text-muted-foreground text-pretty bg-muted rounded-2xl p-3.5">
                    {tx.notEnough(summary.totalLogs, summary.minRequired)}
                </p>
            ) : (
                <>
                    <ul className="flex flex-col gap-2">
                        {summary.items.slice(0, 4).map((item) => (
                            <li
                                key={item.key}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-muted px-4 py-3"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-foreground">{item.label[lang]}</p>
                                    <p className="text-xs text-muted-foreground tabular-nums">{tx.sessions(item.count)}</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                                    <span className="px-2.5 py-1 rounded-full bg-rosa-soft text-vino">
                                        {tx.feeling(item.avgFeeling)}
                                    </span>
                                    {item.avgEnergyBefore != null && item.avgEnergyAfter != null && item.avgEnergyDelta != null && (
                                        <span className="px-2.5 py-1 rounded-full bg-card text-foreground border border-border">
                                            {tx.energy(item.avgEnergyBefore, item.avgEnergyAfter, item.avgEnergyDelta)}
                                        </span>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs text-muted-foreground text-pretty">{tx.disclaimer}</p>
                </>
            )}
        </section>
    );
};

export default ActivityExperienceCard;
