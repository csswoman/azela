'use client';
import { resolveSleepSeconds } from '@/lib/health/dailyMeasurements';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useHabits } from '@/hooks/useHabits';
import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { buildEntry } from './HealthConnectWidget';
import { Rings } from './TodayRings';
import { qualitativeHabitStatus, todayNumbersDisplayConfig } from '../todaySummary';

const COPY = {
    es: { title: 'Llevas hoy', of: 'de', steps: 'Pasos', sleep: 'Sueño', water: 'Agua', mind: 'Calma', glasses: 'vasos', min: 'min', undo: 'Deshacer', connect: 'Conectar mi reloj', typeSteps: 'Pasos de hoy', typeSleep: 'Ej. 7:30', save: 'Guardar', cancel: 'Cancelar', invalidSteps: 'Escribe un número entero de pasos (ej. 6500).', invalidSleep: 'Usa horas y minutos (ej. 7:30).', edit: (n: string) => `${n}: escribir`, add: (n: string) => `${n}: sumar`, loadError: 'No pudimos cargar tus datos de hoy.', retry: 'Reintentar' },
    en: { title: 'So far today', of: 'of', steps: 'Steps', sleep: 'Sleep', water: 'Water', mind: 'Calm', glasses: 'glasses', min: 'min', undo: 'Undo', connect: 'Connect my watch', typeSteps: 'Steps today', typeSleep: 'e.g. 7:30', save: 'Save', cancel: 'Cancel', invalidSteps: 'Enter a whole number of steps (e.g. 6500).', invalidSleep: 'Use hours and minutes (e.g. 7:30).', edit: (n: string) => `${n}: enter`, add: (n: string) => `${n}: add`, loadError: 'Could not load today’s data.', retry: 'Retry' },
};
const STEP: Record<string, number> = { water: 1, mindfulness: 5 };
const STEPS_GOAL = 8000;
const SLEEP_GOAL_S = 8 * 3600;

/** Today's steps and sleep from the same endpoint the health widget uses; refreshes on `health:refresh`. */
function useHealthToday(enabled: boolean) {
    const [data, setData] = useState<{ steps: number; sleep: number } | null>(null);
    const [error, setError] = useState(false);
    const load = useCallback(async () => {
        try {
            setError(false);
            const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
            const res = await fetch(`/api/health/summary?tz=${encodeURIComponent(tz)}`, { cache: 'no-store' });
            if (!res.ok) { setError(true); return; }
            const d = await res.json().catch(() => null);
            setData(d?.connected ? { steps: d.steps || 0, sleep: d.sleep_duration_seconds || 0 } : null);
        } catch { setData(null); setError(true); }
    }, []);
    useEffect(() => {
        if (!enabled) return;
        void load();
        window.addEventListener('health:refresh', load);
        window.addEventListener(RECORDS_REFRESH_EVENT, load);
        return () => {
            window.removeEventListener('health:refresh', load);
            window.removeEventListener(RECORDS_REFRESH_EVENT, load);
        };
    }, [enabled, load]);
    return { data, error, retry: load };
}

const ROUND_BTN = 'grid place-items-center size-11 shrink-0 rounded-full cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ';

const Tile: React.FC<{ icon: string; color: string; value: number; label: string; main: React.ReactNode; hint?: React.ReactNode; action: React.ReactNode; editor?: React.ReactNode }> = ({ icon, color, value, label, main, hint, action, editor }) => (
    <div className="flex flex-wrap sm:max-xl:flex-nowrap items-center gap-x-3 gap-y-2 rounded-2xl bg-muted p-3 min-w-0">
            <div className={`size-12 shrink-0 ${editor ? 'hidden' : ''}`}>
                <Rings rings={[{ value, color }]} size={48} stroke={5}>
                    <Icon name={icon} size={18} style={{ color }} />
                </Rings>
            </div>
        <div className="ml-auto sm:max-xl:order-last">{action}</div>
        <div className="w-full sm:max-xl:w-auto sm:max-xl:flex-1 min-w-0">
            {editor ?? <p className="text-[22px] font-semibold leading-tight tracking-[-0.03em] text-foreground tabular-nums">{main}</p>}
            <p className="text-sm text-muted-foreground">{label}</p>
            {hint && <p className="text-sm">{hint}</p>}
        </div>
    </div>
);

/** "Llevas hoy": water, steps, sleep and calm against their goal, each one editable in place. */
export const TodayNumbers: React.FC = () => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = COPY[lang];
    const { authReady, isGuest, promptSignup } = useGuest();
    const { hideNumbers } = useDisplayPrefs();
    const vis = todayNumbersDisplayConfig(hideNumbers);
    const healthState = useHealthToday(authReady && !isGuest && vis.showStepsAndSleep);
    const health = healthState.data;
    const checkin = useTodayCheckin();
    const { habits, getLogForHabit, logHabit } = useHabits();
    const steps = isGuest ? 3240 : health?.steps ?? 0;
    const sleep = isGuest ? 7.2 * 3600 : resolveSleepSeconds(checkin.log.sleepHours, health?.sleep) ?? 0;
    const count = new Intl.NumberFormat(lang, { useGrouping: true });
    const hours = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
    const [undo, setUndo] = useState<{ type: string; habitId: string; prev: number; goal: number } | null>(null);
    const [guestHabits, setGuestHabits] = useState<{ water: number; mindfulness: number }>({ water: 3, mindfulness: 4 });
    const [editing, setEditing] = useState<'steps' | 'sleep' | null>(null);
    const [draft, setDraft] = useState('');
    const [err, setErr] = useState(false);

    const habitTile = (type: 'water' | 'mindfulness', icon: string, color: string, label: string, unit: string) => {
        const h = habits.find((x) => x.type === type);
        const goal = (!isGuest && h?.goal) || (type === 'water' ? 8 : 10);
        const done = isGuest ? guestHabits[type] : h ? getLogForHabit(h.id)?.value ?? 0 : 0;
        const add = () => {
            if (isGuest) {
                setGuestHabits((prev) => ({ ...prev, [type]: Math.min(goal * 2, prev[type] + STEP[type]) }));
                return;
            }
            if (!h) return;
            void logHabit(h.id, done + STEP[type], done + STEP[type] >= goal);
            setUndo({ type, habitId: h.id, prev: done, goal });
            window.setTimeout(() => setUndo((u) => (u?.type === type ? null : u)), 5000);
        };
        return (
            <Tile
                icon={icon} color={color} value={done / goal}
                label={vis.showNumericHabits ? `${label}, ${c.of} ${goal}${type === 'water' ? ` ${unit}` : ''}` : label}
                main={!vis.showNumericHabits ? qualitativeHabitStatus(done, goal, lang) : type === 'water' ? done : `${done} ${unit}`}
                hint={undo?.type === type && (
                    <button type="button" onClick={() => { void logHabit(undo.habitId, undo.prev, undo.prev >= undo.goal); setUndo(null); }} className="min-h-10 font-semibold text-vino hover:underline cursor-pointer">{c.undo}</button>
                )}
                action={<button type="button" onClick={add} aria-label={c.add(label)} className={ROUND_BTN + 'bg-card text-foreground hover:bg-segmented'}><Icon name="add" size={22} /></button>}
            />
        );
    };

    const saveManual = async (e: React.FormEvent) => {
        e.preventDefault();
        const body = editing && buildEntry(editing, draft);
        if (!body) return setErr(true);
        if (editing === 'sleep') {
            if (!checkin.userId) return setErr(true);
            try { await checkin.save({ sleepHours: Number(body.hours) + Number(body.minutes) / 60 }); }
            catch { return setErr(true); }
        } else {
            const res = await fetch('/api/health/manual', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
            if (!res?.ok) return setErr(true);
            window.dispatchEvent(new Event('health:refresh'));
        }
        closeEdit();
    };
    const closeEdit = () => { setEditing(null); setDraft(''); setErr(false); };
    const openEdit = (k: 'steps' | 'sleep') => { if (isGuest) return promptSignup(); setEditing(k); setDraft(''); setErr(false); };
    const manualTile = (k: 'steps' | 'sleep', icon: string, color: string, label: string, value: number, main: string, goal: string) => {
        const placeholder = k === 'steps' ? c.typeSteps : c.typeSleep;
        return (
            <Tile
                icon={icon} color={color} value={value} label={`${label}, ${c.of} ${goal}`} main={main}
                editor={editing === k ? (
                    <input
                        autoFocus value={draft} onChange={(e) => { setDraft(e.target.value); setErr(false); }} onKeyDown={(e) => e.key === 'Escape' && closeEdit()}
                        inputMode={k === 'steps' ? 'numeric' : 'text'} placeholder={placeholder} aria-label={placeholder} aria-invalid={err} aria-describedby={err ? 'manual-entry-error' : undefined}
                        className={`mb-1 h-11 w-full min-w-0 px-3 rounded-xl bg-card border text-base text-foreground ${err ? 'border-destructive' : 'border-border'}`}
                    />
                ) : undefined}
                action={editing === k ? (
                    <div className="flex justify-end gap-1.5">
                        <button type="submit" aria-label={c.save} className={ROUND_BTN + 'bg-primary text-primary-foreground'}><Icon name="check" size={20} /></button>
                        <button type="button" onClick={closeEdit} aria-label={c.cancel} className={ROUND_BTN + 'bg-card text-muted-foreground hover:text-foreground'}><Icon name="close" size={18} /></button>
                    </div>
                ) : <button type="button" onClick={() => openEdit(k)} aria-label={c.edit(label)} className={ROUND_BTN + 'text-muted-foreground hover:bg-card hover:text-foreground'}><Icon name="edit" size={20} /></button>}
            />
        );
    };

    return (
        <section aria-labelledby="today-numbers-title" className="h-full bg-card rounded-[28px] p-4 sm:p-5 flex flex-col gap-3">
            <h2 id="today-numbers-title" className="text-foreground text-xl tracking-tight">{c.title}</h2>
            <form onSubmit={saveManual} className="flex-1 grid grid-cols-2 gap-2.5">
                {habitTile('water', 'water_drop', 'var(--agua)', c.water, c.glasses)}
                {vis.showStepsAndSleep && manualTile('steps', 'sneaker', 'var(--verde)', c.steps, steps / STEPS_GOAL, steps ? count.format(steps) : '0', count.format(STEPS_GOAL))}
                {vis.showStepsAndSleep && manualTile('sleep', 'bedtime', 'var(--lila)', c.sleep, sleep / SLEEP_GOAL_S, `${hours.format(sleep / 3600)} h`, `${SLEEP_GOAL_S / 3600} h`)}
                {habitTile('mindfulness', 'waves', 'var(--rosa)', c.mind, c.min)}
                {err && editing && (
                    <p id="manual-entry-error" role="alert" className="col-span-2 text-sm font-medium text-destructive">
                        {editing === 'steps' ? c.invalidSteps : c.invalidSleep}
                    </p>
                )}
            </form>
            {!isGuest && vis.showStepsAndSleep && healthState.error && (
                <div role="alert" className="flex items-center justify-between gap-2 rounded-2xl bg-durazno-soft px-4 py-1.5 text-sm text-durazno-ink">
                    <span>{c.loadError}</span>
                    <button type="button" onClick={() => void healthState.retry()} className="min-h-10 font-semibold underline cursor-pointer shrink-0">{c.retry}</button>
                </div>
            )}
            {!isGuest && vis.showWatchConnect && !healthState.error && !health && <Link href="/settings#watch" className="self-start inline-flex items-center min-h-10 text-[15px] font-semibold text-vino underline underline-offset-4">{c.connect}</Link>}
        </section>
    );
};
