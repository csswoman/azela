'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { localDateString } from '@/hooks/useMedications';
import type { StoredLog, TodayCheckinState } from '@/hooks/useTodayCheckin';
import { useSymptomDetails } from '@/features/health/pmos/useConfiguredSymptoms';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import {
    SYMPTOM_STATUS_OPTIONS,
    formatSymptomList,
    getPreviousDayActiveSymptoms,
    resolveSeverityFromStatus,
    type PreviousDaySymptom,
    type SymptomChangeStatus,
} from '@/lib/pmos/symptomTracking';

const COPY = {
    es: {
        title: '¿Cómo te sientes hoy?',
        mood: 'Ánimo',
        moods: ['Tranquila', 'Con energía', 'Cansada', 'Sensible'],
        energy: 'Energía',
        energies: ['Baja', 'Media', 'Alta'],
        saving: 'Guardando',
        saved: 'Guardado',
        error: 'No se pudo guardar. Intenta de nuevo.',
        signup: 'Crear cuenta para guardar',
        yesterday: (list: string) => `Ayer registraste ${list}. ¿Cómo va hoy?`,
        other: 'Registrar otro síntoma',
    },
    en: {
        title: 'How do you feel today?',
        mood: 'Mood',
        moods: ['Calm', 'Energized', 'Tired', 'Sensitive'],
        energy: 'Energy',
        energies: ['Low', 'Medium', 'High'],
        saving: 'Saving',
        saved: 'Saved',
        error: 'Could not save. Please try again.',
        signup: 'Create account to save',
        yesterday: (list: string) => `Yesterday you logged ${list}. How is it today?`,
        other: 'Log another symptom',
    },
};
const MOOD_ICONS = ['waves', 'light_mode', 'dark_mode', 'water_drop'];
/** Stored on the same 1-10 scale as the full log. */
const ENERGY_VALUES = [3, 6, 9];

/** Target of the "+" on the weekly energy chart. */
export const CHECKIN_ENERGY_ID = 'home-checkin-energy';

export interface GuestCheckinDraft {
    mood: string | null;
    energy: number | null;
}

interface Props {
    checkin: TodayCheckinState;
    guestCheckin: GuestCheckinDraft;
    onGuestCheckinChange: (next: GuestCheckinDraft) => void;
    /** Sits inside another panel: no background and no follow-up on yesterday's symptoms. */
    plain?: boolean;
}

/** Mood and energy in one tap each, plus a follow-up on yesterday's symptoms when there were any. */
export const CheckinBand: React.FC<Props> = ({ checkin, guestCheckin, onGuestCheckinChange, plain = false }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = COPY[lang];
    const { isGuest, promptSignup } = useGuest();
    const { todayEntry, entryFor, saveForDate } = usePMOSSymptoms(14);
    const { detailsFor, updateDetail } = useSymptomDetails();
    const [saving, setSaving] = useState(false);
    const [savedNow, setSavedNow] = useState(false);
    const [failed, setFailed] = useState(false);
    const today = localDateString();

    const mood = isGuest ? guestCheckin.mood : checkin.log.mood;
    const rawEnergy = isGuest ? guestCheckin.energy : checkin.log.energyLevel;
    const energy = rawEnergy == null ? null : rawEnergy <= 3 ? 3 : rawEnergy <= 6 ? 6 : 9;

    const run = async (task: () => Promise<boolean | void>) => {
        setFailed(false);
        setSaving(true);
        try {
            const ok = await task();
            if (ok === false) setFailed(true);
            else setSavedNow(true);
        } catch {
            setFailed(true);
        } finally {
            setSaving(false);
        }
    };
    const pick = (draft: Partial<GuestCheckinDraft>, patch: Partial<StoredLog>) => {
        if (isGuest) {
            onGuestCheckinChange({ ...guestCheckin, ...draft });
            return;
        }
        void run(() => checkin.save(patch));
    };

    const scores = useMemo(() => scoresFromEntry(todayEntry ?? {}), [todayEntry]);
    const yesterday = useMemo(
        () => (isGuest || plain ? [] : getPreviousDayActiveSymptoms(entryFor(toISODate(addDays(parseLocalDate(today), -1))), lang)),
        [entryFor, isGuest, plain, lang, today],
    );
    const details = useMemo(() => detailsFor(today), [detailsFor, today]);
    const followUp = (item: PreviousDaySymptom, status: SymptomChangeStatus) => void run(async () => {
        const ok = await saveForDate(today, { ...scores, [item.key]: resolveSeverityFromStatus(item.previousSeverity, status) });
        if (!ok) return false;
        updateDetail(today, item.key, {
            status,
            interference: status === 'resolved' ? undefined : details[item.key]?.interference,
        });
    });

    const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';
    const status = saving
        ? <span className="text-muted-foreground">{c.saving}</span>
        : isGuest && (mood || energy != null)
            ? <button type="button" onClick={promptSignup} className="min-h-10 font-semibold text-vino underline underline-offset-4 cursor-pointer">{c.signup}</button>
            : savedNow
                ? <span className="inline-flex items-center gap-1 font-semibold text-verde-ink"><Icon name="check_circle" size={16} />{c.saved}</span>
                : null;

    return (
        <section aria-labelledby="home-checkin" className={plain ? 'flex flex-col gap-3' : 'rounded-[28px] bg-rosa-soft p-4 sm:px-5 flex flex-col gap-3'}>
            <div className={`flex flex-wrap items-center gap-x-5 ${plain ? 'gap-y-2.5' : 'gap-y-3'}`}>
                <div className={`flex flex-wrap items-center justify-between gap-x-4 w-full ${plain ? '' : '2xl:w-auto 2xl:flex-col 2xl:items-start'}`}>
                    <h2 id="home-checkin" className={`text-foreground tracking-tight ${plain ? 'text-base' : 'text-lg sm:text-xl'}`}>{c.title}</h2>
                    <span role="status" className="text-sm">{status}</span>
                </div>
                <div role="group" aria-label={c.mood} className={`grid grid-cols-2 gap-2 w-full ${plain ? 'sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4 lg:w-auto lg:flex-[1.7]'}`}>
                    {c.moods.map((label, i) => {
                        const selected = mood === label;
                        return (
                            <button
                                key={label}
                                type="button"
                                aria-pressed={selected}
                                disabled={saving}
                                onClick={() => pick({ mood: label }, { mood: label })}
                                className={`${focus} inline-flex items-center justify-center gap-2 min-h-11 ${plain ? '' : 'sm:min-h-12'} px-2 rounded-full border-[1.5px] text-[15px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${selected ? 'border-rosa bg-rosa-soft text-vino' : 'border-transparent bg-card text-foreground hover:border-rosa/50'}`}
                            >
                                <Icon name={MOOD_ICONS[i]} size={20} className="text-vino" />
                                {label}
                            </button>
                        );
                    })}
                </div>
                <div className={`flex items-center gap-4 w-full ${plain ? '' : 'lg:w-auto lg:flex-1'}`}>
                    <span className="text-[15px] font-semibold text-foreground">{c.energy}</span>
                    <div id={CHECKIN_ENERGY_ID} role="group" aria-label={c.energy} className={`flex-1 grid grid-cols-3 rounded-full bg-card p-1 ${plain ? 'max-w-sm' : ''}`}>
                        {c.energies.map((label, i) => {
                            const value = ENERGY_VALUES[i];
                            const selected = energy === value;
                            return (
                                <button
                                    key={label}
                                    type="button"
                                    aria-pressed={selected}
                                    disabled={saving}
                                    onClick={() => pick({ energy: value }, { energyLevel: value })}
                                    className={`${focus} min-h-10 px-2 rounded-full text-[15px] font-semibold transition-colors cursor-pointer ${selected ? 'bg-foreground text-background' : 'text-foreground hover:bg-muted'}`}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
            {failed && <p role="alert" className="text-sm text-destructive">{c.error}</p>}
            {yesterday.length > 0 && (
                <div className="flex flex-col gap-3 border-t border-rosa/25 pt-4">
                    <p className="text-sm text-foreground">{c.yesterday(formatSymptomList(yesterday.map((s) => s.label), lang))}</p>
                    {yesterday.map((item) => {
                        const current = details[item.key]?.status ?? (scores[item.key] === 0 ? 'resolved' : undefined);
                        return (
                            <div key={item.key} role="group" aria-label={item.label} className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold text-foreground sm:w-44">{item.label}</span>
                                {SYMPTOM_STATUS_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        aria-pressed={current === opt.value}
                                        disabled={saving}
                                        onClick={() => followUp(item, opt.value)}
                                        className={`${focus} min-h-10 px-3.5 rounded-full border-[1.5px] text-sm font-medium transition-colors cursor-pointer ${current === opt.value ? 'border-rosa bg-rosa-soft text-vino' : 'border-transparent bg-card text-foreground hover:border-rosa/50'}`}
                                    >
                                        {opt[lang]}
                                    </button>
                                ))}
                            </div>
                        );
                    })}
                    <Link href="/log#log-card-symptoms" className="self-start inline-flex items-center min-h-10 text-sm font-semibold text-vino underline underline-offset-4">{c.other}</Link>
                </div>
            )}
        </section>
    );
};
