'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { useGuest } from '@/hooks/useGuest';
import type { TodayCheckinState, StoredLog } from '@/hooks/useTodayCheckin';
import type { CravingKind } from '@/lib/today/dailyPlan';
import {
    buildYesterdayPatch,
    getAvailableCopyFields,
    type CopyableYesterdayField,
} from '@/lib/pmos/symptomTracking';

type Lang = 'es' | 'en';

const COPY = {
    es: {
        title: '¿Cómo vas hoy?',
        hint: 'Un toque por fila. Se guarda solo y puedes dejar filas vacías.',
        hintLabel: 'Cómo funciona el check-in',
        done: 'Guardado',
        same: 'Igual que ayer',
        copyTitle: '¿Qué quieres repetir de ayer?',
        copyConfirm: 'Copiar seleccionados',
        cancel: 'Cancelar',
        copyFields: {
            symptoms: 'Síntomas',
            cravings: 'Antojos',
            energyLevel: 'Energía',
            motivation: 'Ganas de moverme',
            sleepHours: 'Horas de sueño',
            mood: 'Estado de ánimo',
        } as Record<CopyableYesterdayField, string>,
        energy: 'Energía',
        energyOpts: ['Baja', 'Media', 'Alta'],
        motivation: 'Ganas de moverme',
        motivationOpts: ['Nada', 'Poquitas', 'Con todo'],
        sleep: 'Dormí',
        sleepOpts: ['< 6 h', '6–7 h', '7–8 h', '8 h +'],
        cravings: 'Antojos',
        none: 'Ninguno',
        cravingOpts: { sweet: 'Dulce', salty: 'Salado', carbs: 'Carbohidratos' } as Record<CravingKind, string>,
        intensity: '¿Qué tan fuerte?',
        intensityOpts: ['Leve', 'Medio', 'Fuerte'],
        more: 'Algo más en el cuerpo',
        less: 'Ocultar',
        full: 'Registro completo',
        prev: 'Pregunta anterior',
        next: 'Siguiente pregunta',
        go: 'Seguir',
        review: 'Revisar',
        body: { Bloating: 'Hinchazón', 'Mild Cramps': 'Cólicos', Headache: 'Dolor de cabeza', Anxiety: 'Ansiedad', 'Energy Crash After Meals': 'Bajón después de comer', 'Acne Flare': 'Brote de acné' } as Record<string, string>,
    },
    en: {
        title: 'How are you today?',
        hint: 'One tap per row. It saves on its own and rows can stay empty.',
        hintLabel: 'How the check-in works',
        done: 'Saved',
        same: 'Same as yesterday',
        copyTitle: 'What do you want to repeat from yesterday?',
        copyConfirm: 'Copy selected',
        cancel: 'Cancel',
        copyFields: {
            symptoms: 'Symptoms',
            cravings: 'Cravings',
            energyLevel: 'Energy',
            motivation: 'Up for moving',
            sleepHours: 'Sleep hours',
            mood: 'Mood',
        } as Record<CopyableYesterdayField, string>,
        energy: 'Energy',
        energyOpts: ['Low', 'Medium', 'High'],
        motivation: 'Up for moving',
        motivationOpts: ['Not at all', 'A little', 'All in'],
        sleep: 'Slept',
        sleepOpts: ['< 6 h', '6–7 h', '7–8 h', '8 h +'],
        cravings: 'Cravings',
        none: 'None',
        cravingOpts: { sweet: 'Sweet', salty: 'Salty', carbs: 'Carbs' } as Record<CravingKind, string>,
        intensity: 'How strong?',
        intensityOpts: ['Mild', 'Medium', 'Strong'],
        more: 'Anything else in your body',
        less: 'Hide',
        full: 'Full log',
        prev: 'Previous question',
        next: 'Next question',
        go: 'Continue',
        review: 'Review',
        body: { Bloating: 'Bloating', 'Mild Cramps': 'Cramps', Headache: 'Headache', Anxiety: 'Anxiety', 'Energy Crash After Meals': 'Crash after meals', 'Acne Flare': 'Acne flare' } as Record<string, string>,
    },
};

/** Energy is stored 1-10 (same scale as the full log); the card offers three buckets. */
const ENERGY_VALUES = [3, 6, 9];
const energyBucket = (v: number | null) => (v == null ? -1 : v <= 3 ? 0 : v <= 6 ? 1 : 2);
const SLEEP_VALUES = [5.5, 6.5, 7.5, 8.5];
const sleepBucket = (v: number | null) => (v == null ? -1 : v < 6 ? 0 : v < 7 ? 1 : v < 8 ? 2 : 3);
const CRAVINGS: CravingKind[] = ['sweet', 'salty', 'carbs'];

interface ChipProps {
    selected: boolean;
    onClick: () => void;
    children: React.ReactNode;
    role?: 'radio' | 'checkbox';
}
const Chip: React.FC<ChipProps> = ({ selected, onClick, children, role = 'radio' }) => (
    <button
        type="button"
        role={role}
        aria-checked={selected}
        onClick={onClick}
        className={`min-h-10 sm:min-h-8 px-3 sm:px-2.5 rounded-full text-sm sm:text-[13px] font-medium whitespace-nowrap border transition-colors cursor-pointer active:scale-[0.98] ${selected
            ? 'bg-primary/15 border-primary/40 text-primary'
            : 'bg-card border-border/60 text-muted-foreground hover:border-border hover:text-foreground'
            }`}
    >
        {children}
    </button>
);

/** Mini dashboard tile: tinted icon + label inline, chips below. `wide` spans both columns. */
const Row: React.FC<{ label: string; icon: string; children: React.ReactNode; multi?: boolean; wide?: boolean }> = ({ label, icon, children, multi, wide }) => (
    <div className={`flex flex-col gap-2 min-w-0 rounded-xl bg-card/70 border border-border/50 p-2.5 ${wide ? 'col-span-2' : ''}`}>
        <p className="flex items-center gap-2 text-[13px] text-foreground font-semibold">
            <span className="grid place-items-center size-6 rounded-lg bg-blossom/10 text-blossom shrink-0">
                <Icon name={icon} size={14} weight="regular" />
            </span>{label}
        </p>
        <div role={multi ? 'group' : 'radiogroup'} aria-label={label} className="flex flex-wrap gap-1.5">{children}</div>
    </div>
);
/**
 * One-tap daily check-in: energy, motivation, sleep, cravings and a few body signals.
 * `strip` is a thin one-row version for the dashboard's body tab: energy first, then one question at a time.
 */
export const QuickCheckin: React.FC<{ state: TodayCheckinState; lang: Lang; strip?: boolean }> = ({ state, lang, strip = false }) => {
    const copy = COPY[lang];
    const router = useRouter();
    const { isGuest, promptSignup } = useGuest();
    const [moreOpen, setMoreOpen] = useState(false);
    const [page, setPage] = useState(0);
    const [editEnergy, setEditEnergy] = useState(false);
    const [copyOpen, setCopyOpen] = useState(false);
    const [selectedCopyFields, setSelectedCopyFields] = useState<CopyableYesterdayField[]>([]);
    const { log, logged, yesterday, save } = state;

    const availableCopyFields = yesterday ? getAvailableCopyFields(yesterday) : [];

    const set = (patch: Partial<StoredLog>) => {
        if (isGuest || !state.userId) { promptSignup(); return; }
        void save(patch);
    };
    const toggleCraving = (k: CravingKind) => {
        const cravings = log.cravings.includes(k) ? log.cravings.filter((c) => c !== k) : [...log.cravings, k];
        set({ cravings, cravingIntensity: cravings.length ? log.cravingIntensity ?? 1 : null });
    };
    const toggleSymptom = (s: string) =>
        set({ symptoms: log.symptoms.includes(s) ? log.symptoms.filter((x) => x !== s) : [...log.symptoms, s] });
    const openCopySelector = () => {
        if (!yesterday || availableCopyFields.length === 0) return;
        setSelectedCopyFields(
            availableCopyFields.filter((f) => f.defaultSelected).map((f) => f.field),
        );
        setCopyOpen(true);
    };
    const toggleCopyField = (field: CopyableYesterdayField) => {
        setSelectedCopyFields((prev) =>
            prev.includes(field) ? prev.filter((f) => f !== field) : [...prev, field],
        );
    };
    const applySelectedCopy = () => {
        if (!yesterday || selectedCopyFields.length === 0) return;
        const patch = buildYesterdayPatch(yesterday, selectedCopyFields);
        set(patch);
        setCopyOpen(false);
    };

    const copyPanel = copyOpen && availableCopyFields.length > 0 ? (
        <div className="rounded-2xl bg-card border border-border p-3.5 flex flex-col gap-3">
            <p className="text-xs font-semibold text-foreground">{copy.copyTitle}</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label={copy.copyTitle}>
                {availableCopyFields.map(({ field }) => {
                    const checked = selectedCopyFields.includes(field);
                    return (
                        <button
                            key={field}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => toggleCopyField(field)}
                            className={`min-h-10 px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                                checked
                                    ? 'bg-primary/15 border-primary/40 text-primary'
                                    : 'bg-muted border-border/60 text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            {copy.copyFields[field]}
                        </button>
                    );
                })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    disabled={selectedCopyFields.length === 0}
                    onClick={applySelectedCopy}
                    className="min-h-10 px-4 rounded-full bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                    {copy.copyConfirm}
                </button>
                <button
                    type="button"
                    onClick={() => setCopyOpen(false)}
                    className="min-h-10 px-3.5 rounded-full bg-muted text-foreground text-xs font-semibold hover:bg-muted/80 cursor-pointer"
                >
                    {copy.cancel}
                </button>
            </div>
        </div>
    ) : null;

    if (state.loading) {
        return <div className={`${strip ? 'h-12' : 'h-40'} rounded-2xl bg-secondary/40 animate-pulse`} aria-hidden />;
    }

    if (strip) {
        const signedIn = !isGuest && !!state.userId;
        const last = 4;
        const total = last + 1;
        const done = page > last;
        /** Saves a single-choice answer and, when it saved, moves to the next question. */
        const pick = (patch: Partial<StoredLog>) => {
            set(patch);
            if (signedIn) setPage((p) => Math.min(p + 1, last + 1));
        };
        const steps: { id: string; label: string; multi?: boolean; body: React.ReactNode }[] = [
            {
                id: 'energy', label: copy.title,
                body: copy.energyOpts.map((o, i) => (
                    <Chip key={o} selected={energyBucket(log.energyLevel) === i} onClick={() => { set({ energyLevel: ENERGY_VALUES[i] }); if (signedIn) setEditEnergy(false); }}>{o}</Chip>
                )),
            },
            {
                id: 'motivation', label: copy.motivation,
                body: copy.motivationOpts.map((o, i) => (
                    <Chip key={o} selected={log.motivation === i + 1} onClick={() => pick({ motivation: i + 1 })}>{o}</Chip>
                )),
            },
            {
                id: 'sleep', label: copy.sleep,
                body: copy.sleepOpts.map((o, i) => (
                    <Chip key={o} selected={sleepBucket(log.sleepHours) === i} onClick={() => pick({ sleepHours: SLEEP_VALUES[i] })}>{o}</Chip>
                )),
            },
            {
                id: 'cravings', label: copy.cravings, multi: true,
                body: (
                    <>
                        <Chip role="checkbox" selected={logged && log.cravings.length === 0} onClick={() => pick({ cravings: [], cravingIntensity: null })}>{copy.none}</Chip>
                        {CRAVINGS.map((k) => (
                            <Chip key={k} role="checkbox" selected={log.cravings.includes(k)} onClick={() => toggleCraving(k)}>{copy.cravingOpts[k]}</Chip>
                        ))}
                        {log.cravings.length > 0 && copy.intensityOpts.map((o, i) => (
                            <Chip key={o} selected={log.cravingIntensity === i + 1} onClick={() => pick({ cravingIntensity: i + 1 })}>{o}</Chip>
                        ))}
                    </>
                ),
            },
            {
                id: 'body', label: copy.more, multi: true,
                body: Object.entries(copy.body).map(([key, label]) => (
                    <Chip key={key} role="checkbox" selected={log.symptoms.includes(key)} onClick={() => toggleSymptom(key)}>{label}</Chip>
                )),
            },
        ];
        const at = Math.min(page, last);
        const current = steps[at];
        const go = (d: number) => setPage((p) => Math.max(0, Math.min(last, p + d)));
        const wrap = 'rounded-xl border border-border/70 bg-secondary/40 px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-2 min-h-12';
        const linkBtn = 'inline-flex items-center gap-1 min-h-9 sm:min-h-8 px-2.5 rounded-full text-[13px] font-semibold text-blossom hover:bg-blossom/10 transition-colors cursor-pointer';
        const navBtn = 'grid place-items-center size-9 sm:size-8 rounded-lg text-muted-foreground hover:bg-card hover:text-foreground transition-colors cursor-pointer';
        const energyOn = log.energyLevel != null;

        if (done) {
            return (
                <section aria-label={copy.title} className={wrap}>
                    <p role="status" className="flex-1 min-w-0 inline-flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <Icon name="check_circle" size={16} weight="fill" className="text-leaf shrink-0" />{copy.title} · {copy.done}
                    </p>
                    <button type="button" onClick={() => setPage(1)} className={linkBtn}>{copy.review}</button>
                </section>
            );
        }
        if (at === 0 && energyOn && !editEnergy) {
            return (
                <section aria-label={copy.title} className={wrap}>
                    <button type="button" onClick={() => setEditEnergy(true)} className="flex-1 min-w-0 inline-flex items-center gap-1.5 min-h-9 text-left text-sm font-medium text-foreground cursor-pointer">
                        {copy.energy}: {copy.energyOpts[energyBucket(log.energyLevel)]}
                        <Icon name="check_circle" size={16} weight="fill" className="text-leaf shrink-0" />
                    </button>
                    <button type="button" onClick={() => setPage(1)} className={linkBtn}>
                        {copy.go} · 2/{total}<Icon name="arrow_forward" size={14} />
                    </button>
                </section>
            );
        }
        return (
            <section aria-label={copy.title} className={wrap}>
                <p className="text-sm font-medium text-foreground" aria-live="polite">
                    {current.label}{at > 0 && <span className="text-muted-foreground tabular-nums"> · {at + 1}/{total}</span>}
                </p>
                <div key={current.id} role={current.multi ? 'group' : 'radiogroup'} aria-label={current.label} className="flex flex-wrap items-center gap-1.5">
                    {current.body}
                </div>
                <div className="ml-auto flex items-center gap-1">
                    {at === 0 && !logged && yesterday && availableCopyFields.length > 0 && (
                        <button type="button" onClick={openCopySelector} title={copy.same} aria-label={copy.same} aria-expanded={copyOpen} className={navBtn}>
                            <Icon name="history" size={16} />
                        </button>
                    )}
                    {at > 0 && (
                        <>
                            <button type="button" onClick={() => go(-1)} aria-label={copy.prev} className={navBtn}><Icon name="chevron_left" size={16} /></button>
                            {at < last && <button type="button" onClick={() => go(1)} aria-label={copy.next} className={navBtn}><Icon name="chevron_right" size={16} /></button>}
                        </>
                    )}
                </div>
                {copyPanel && <div className="w-full basis-full">{copyPanel}</div>}
            </section>
        );
    }
    return (
        <section aria-labelledby="quick-checkin-title" className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 min-h-9">
                    <h3 id="quick-checkin-title" className="text-foreground text-base font-semibold">{copy.title}</h3>
                    <InfoTooltip label={copy.hintLabel}><p>{copy.hint}</p></InfoTooltip>
                    {logged && (
                        <span className="ml-1 inline-flex items-center gap-1 text-leaf text-sm font-medium" role="status">
                            <Icon name="check_circle" size={16} weight="fill" />{copy.done}
                        </span>
                    )}
                </div>
                {!logged && yesterday && availableCopyFields.length > 0 && (
                    <button
                        type="button"
                        onClick={openCopySelector}
                        aria-expanded={copyOpen}
                        className="shrink-0 inline-flex items-center gap-1 px-3.5 min-h-10 rounded-full text-sm font-semibold bg-secondary hover:bg-secondary/70 text-foreground transition-colors cursor-pointer"
                    >
                        <Icon name="history" size={16} />{copy.same}
                    </button>
                )}
            </div>

            {copyPanel}

            <div className="grid grid-cols-2 gap-2">
                <Row label={copy.energy} icon="bolt">
                    {copy.energyOpts.map((o, i) => (
                        <Chip key={o} selected={energyBucket(log.energyLevel) === i} onClick={() => set({ energyLevel: ENERGY_VALUES[i] })}>{o}</Chip>
                    ))}
                </Row>
                <Row label={copy.motivation} icon="walk">
                    {copy.motivationOpts.map((o, i) => (
                        <Chip key={o} selected={log.motivation === i + 1} onClick={() => set({ motivation: i + 1 })}>{o}</Chip>
                    ))}
                </Row>
                <Row label={copy.sleep} icon="bedtime">
                    {copy.sleepOpts.map((o, i) => (
                        <Chip key={o} selected={sleepBucket(log.sleepHours) === i} onClick={() => set({ sleepHours: SLEEP_VALUES[i] })}>{o}</Chip>
                    ))}
                </Row>
                <Row label={copy.cravings} icon="local_fire_department" multi>
                    <Chip role="checkbox" selected={logged && log.cravings.length === 0} onClick={() => set({ cravings: [], cravingIntensity: null })}>{copy.none}</Chip>
                    {CRAVINGS.map((k) => (
                        <Chip key={k} role="checkbox" selected={log.cravings.includes(k)} onClick={() => toggleCraving(k)}>{copy.cravingOpts[k]}</Chip>
                    ))}
                </Row>
                {log.cravings.length > 0 && (
                    <Row label={copy.intensity} icon="flame" wide>
                        {copy.intensityOpts.map((o, i) => (
                            <Chip key={o} selected={log.cravingIntensity === i + 1} onClick={() => set({ cravingIntensity: i + 1 })}>{o}</Chip>
                        ))}
                    </Row>
                )}
                {moreOpen && (
                    <Row label={copy.more} icon="monitor_heart" multi wide>
                        {Object.entries(copy.body).map(([key, label]) => (
                            <Chip key={key} role="checkbox" selected={log.symptoms.includes(key)} onClick={() => toggleSymptom(key)}>{label}</Chip>
                        ))}
                    </Row>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button
                    type="button"
                    onClick={() => setMoreOpen((v) => !v)}
                    aria-expanded={moreOpen}
                    className="inline-flex items-center gap-1 min-h-8 text-[13px] font-semibold text-blossom hover:text-blossom/80 cursor-pointer"
                >
                    <Icon name={moreOpen ? 'remove' : 'add'} size={14} />{moreOpen ? copy.less : copy.more}
                </button>
                <button
                    type="button"
                    onClick={() => (isGuest ? promptSignup() : router.push('/log'))}
                    className="inline-flex items-center gap-1 min-h-8 text-[13px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                >
                    {copy.full}<Icon name="arrow_forward" size={14} />
                </button>
            </div>
        </section>
    );
};
