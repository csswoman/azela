'use client';
import { resolveSleepSeconds } from '@/lib/health/dailyMeasurements';
import { RECORDS_REFRESH_EVENT } from '@/lib/sync/recordEvents';
import { useRecordsRevision } from '@/hooks/useRecordsRevision';
import { readDailyLogs } from '@/lib/sync/readRecords';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useLanguage } from '@/i18n/LanguageContext';
import { useGuest } from '@/hooks/useGuest';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useHabits } from '@/hooks/useHabits';
import { useTodayCheckin } from '@/hooks/useTodayCheckin';
import { localDateString } from '@/hooks/useMedications';
import { addDays } from '@/lib/planner/week';
import { buildEntry } from './HealthConnectWidget';
import { Rings } from './TodayRings';
import { toPhaseKey } from '@/lib/cycle/phaseSuggestions';
import { WeekActivity } from './HabitsProgress';
import { qualitativeEnergyLabel, qualitativeHabitStatus, todayNumbersDisplayConfig } from '../todaySummary';

const COPY = {
    es: { title: 'Hoy en números', weekTitle: 'Semana en números', hiddenTitle: 'Energía y hábitos', today: 'Hoy', week: 'Semana', steps: 'Pasos', sleep: 'Sueño', water: 'Agua', mind: 'Calma', glasses: 'vasos', min: 'min', energy: 'Energía · últimos 7 días', low: 'Baja', mid: 'Media', high: 'Alta', energyAsk: 'Energía hoy', energyLevel: (n: number) => `Energía ${n} de 5`, sampleNote: 'Tu curva aparecerá después de 3 registros', progress: (n: number) => `${n} de 3 para ver tu tendencia`, progressHidden: 'Tu curva aparecerá con más registros', undo: 'Deshacer', startHint: 'Toca + para empezar', neutralHint: 'Registra tu energía de hoy para adaptar tus sugerencias.', phaseHint: { menstrual: 'En la fase menstrual la energía suele ser más baja. ¿Te pasa a ti?', follicular: 'En folicular la energía suele subir. ¿Te pasa a ti?', ovulation: 'En la ovulación la energía suele estar en su punto más alto. ¿Te pasa a ti?', luteal: 'En lútea la energía suele bajar poco a poco. ¿Te pasa a ti?' }, connect: 'Conectar', typeSteps: 'Pasos de hoy', typeSleep: 'Ej. 7:30', save: 'Guardar', cancel: 'Cancelar', invalidSteps: 'Escribe un número entero de pasos (ej. 6500).', invalidSleep: 'Usa horas y minutos (ej. 7:30).', edit: (n: string) => `${n}: escribir`, add: (n: string) => `${n}: sumar`, loadError: 'No pudimos cargar tus datos de hoy.', retry: 'Reintentar' },
    en: { title: 'Today in numbers', weekTitle: 'Week in numbers', hiddenTitle: 'Energy & habits', today: 'Today', week: 'Week', steps: 'Steps', sleep: 'Sleep', water: 'Water', mind: 'Calm', glasses: 'glasses', min: 'min', energy: 'Energy · last 7 days', low: 'Low', mid: 'Medium', high: 'High', energyAsk: 'Energy today', energyLevel: (n: number) => `Energy ${n} of 5`, sampleNote: 'Your curve will appear after 3 logs', progress: (n: number) => `${n} of 3 to see your trend`, progressHidden: 'Your trend will appear with more logs', undo: 'Undo', startHint: 'Tap + to start', neutralHint: 'Log today’s energy to tailor your suggestions.', phaseHint: { menstrual: 'In the menstrual phase energy tends to be lower. Is that true for you?', follicular: 'In the follicular phase energy tends to rise. Is that true for you?', ovulation: 'Around ovulation energy tends to peak. Is that true for you?', luteal: 'In the luteal phase energy tends to dip gradually. Is that true for you?' }, connect: 'Connect', typeSteps: 'Steps today', typeSleep: 'e.g. 7:30', save: 'Save', cancel: 'Cancel', invalidSteps: 'Enter a whole number of steps (e.g. 6500).', invalidSleep: 'Use hours and minutes (e.g. 7:30).', edit: (n: string) => `${n}: enter`, add: (n: string) => `${n}: add`, loadError: 'Could not load today’s data.', retry: 'Retry' },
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

/** Energy (1-10) for the last 7 days, oldest first; null where nothing was logged. */
function useWeekEnergy(userId: string | null, todayEnergy: number | null) {
    const recordsRevision = useRecordsRevision();
    const [rows, setRows] = useState<Record<string, number>>({});
    const [error, setError] = useState(false);
    const load = useCallback(() => {
        if (!userId) return;
        setError(false);
        const today = localDateString();
        readDailyLogs(userId, addDays(today, -6), today, false)
            .then(({ data }) => {
                const m: Record<string, number> = {};
                (data ?? []).forEach((r: any) => { if (r.energy_level != null) m[r.date] = r.energy_level; });
                setRows(m);
            })
            .catch(() => setError(true));
    }, [userId]);
    useEffect(() => { load(); }, [load, recordsRevision]);
    const today = localDateString();
    const points = Array.from({ length: 7 }, (_, i) => {
        const d = addDays(today, i - 6);
        return d === today && todayEnergy != null ? todayEnergy : rows[d] ?? null;
    });
    return { points, error, retry: load };
}

const GUEST_ENERGY = [5, 4, 5, 3, 6, 5, 8];

const Tile: React.FC<{ icon: string; color: string; value: number | null; label: string; main: React.ReactNode; sub?: string; hint?: React.ReactNode; action?: React.ReactNode; editor?: React.ReactNode }> = ({ icon, color, value, label, main, sub, hint, action, editor }) => (
    <div className={`flex flex-col justify-between gap-2.5 rounded-xl bg-muted px-3.5 py-3 min-w-0 ${editor ? 'col-span-2 sm:col-span-1' : ''}`}>
        <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="size-10 shrink-0">
                    <Rings rings={[{ value, color }]} size={40} stroke={4.5}>
                        <Icon name={icon} size={17} style={{ color }} />
                    </Rings>
                </div>
                <p className="hidden sm:block text-xs font-medium text-muted-foreground truncate">{label}</p>
            </div>
            {action}
        </div>
        <div className="min-w-0">
            {/* Two narrow columns on phones: the label gets its own line there. */}
            <p className="sm:hidden text-xs font-medium text-muted-foreground truncate mb-0.5">{label}</p>
            {editor ?? (
                <p className="text-foreground font-semibold text-xl leading-tight tracking-tight tabular-nums truncate">
                    {main}
                    {sub && <span className="ml-1 text-xs font-normal text-muted-foreground">{sub}</span>}
                </p>
            )}
            {hint && !editor && <p className="text-xs text-muted-foreground truncate mt-0.5">{hint}</p>}
        </div>
    </div>
);

/** Short weekday label for the last 7 days (oldest first), using `todayLabel` for today. */
function weekdayLabels(lang: 'es' | 'en', todayLabel: string) {
    const fmt = new Intl.DateTimeFormat(lang, { weekday: 'short' });
    const today = new Date();
    return Array.from({ length: 7 }, (_, i) => {
        if (i === 6) return todayLabel;
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - i));
        const raw = fmt.format(d).replace('.', '');
        return raw.charAt(0).toUpperCase() + raw.slice(1);
    });
}

/** Seven bars, one per day; the fill height is that day's energy (1-10) against High/Med/Low guide lines. */
const EnergyChart: React.FC<{ points: (number | null)[]; c: typeof COPY.es; lang: 'es' | 'en'; phase: string | null; canLog: boolean; hideNumbers: boolean; onPick: (value: number) => void }> = ({ points, c, lang, phase, canLog, hideNumbers, onPick }) => {
    const known = points.filter((p): p is number => p != null);
    const hasTrend = known.length >= 3;
    const avg = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 0;
    const todayVal = points[6];
    const activeTier = todayVal == null ? null : todayVal <= 3 ? 2 : todayVal <= 7 ? 6 : 10;
    const days = weekdayLabels(lang, c.today);
    const levels = [
        { label: c.low, value: 2 },
        { label: c.mid, value: 6 },
        { label: c.high, value: 10 },
    ] as const;
    return (
        <div className="flex flex-col gap-3 flex-1">
            <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm text-muted-foreground">{c.energy}</p>
                {hasTrend
                    ? <p className="text-base text-foreground font-semibold">{avg <= 3.5 ? c.low : avg <= 6.5 ? c.mid : c.high}</p>
                    : <p className="text-xs text-muted-foreground tabular-nums">{hideNumbers ? c.progressHidden : c.progress(known.length)}</p>}
            </div>
            <div className="flex-1 flex gap-2.5 min-h-36">
                <div className="flex flex-col justify-between pb-5 text-xs text-muted-foreground select-none shrink-0" aria-hidden>
                    <span>{c.high}</span>
                    <span>{c.mid}</span>
                    <span>{c.low}</span>
                </div>
                <div className="relative flex-1 flex flex-col min-w-0">
                    <div className="pointer-events-none absolute inset-x-0 top-1.5 bottom-5 flex flex-col justify-between" aria-hidden>
                        <span className="border-t border-border/50 w-full" />
                        <span className="border-t border-border/50 w-full" />
                        <span className="border-t border-border/50 w-full" />
                    </div>
                    <ol aria-label={c.energy} className="relative flex-1 grid grid-cols-7 gap-1.5 sm:gap-2">
                        {points.map((p, i) => {
                            const isToday = i === 6;
                            const barLabel = hideNumbers
                                ? `${days[i]}: ${qualitativeEnergyLabel(p, lang)}`
                                : `${days[i]}: ${p == null ? '—' : c.energyLevel(Math.round(p / 2))}`;
                            return (
                                <li key={i} className="flex flex-col items-center gap-1.5 min-h-0" aria-label={barLabel}>
                                    <div className="relative flex-1 w-full flex items-end">
                                        {p != null && (
                                            <div
                                                className="w-full rounded-t-md rounded-b-sm transition-[height] duration-700 ease-out"
                                                style={{ height: `${Math.max(12, (p / 10) * 100)}%`, background: 'var(--rosa)', opacity: isToday ? 1 : 0.65 }}
                                            />
                                        )}
                                    </div>
                                    <span className={`text-xs leading-none tabular-nums truncate max-w-full ${isToday ? 'font-semibold text-foreground' : 'text-muted-foreground'}`} aria-hidden>{days[i]}</span>
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
            {canLog && (
                <div className="flex flex-col gap-1.5 pt-1">
                    {!hasTrend && todayVal == null && (
                        <p className="text-xs text-muted-foreground text-pretty">
                            {phase ? c.phaseHint[toPhaseKey(phase)] : c.neutralHint}
                        </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{c.energyAsk}</p>
                        <div className="flex items-center gap-1.5" role="group" aria-label={c.energyAsk}>
                            {levels.map((lvl) => (
                                <button
                                    key={lvl.value}
                                    type="button"
                                    aria-pressed={activeTier === lvl.value}
                                    onClick={() => onPick(lvl.value)}
                                    className={`min-h-11 sm:min-h-10 px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors ${activeTier === lvl.value ? 'bg-[#2A1A22] text-white dark:bg-[#F5EEF4] dark:text-[#2A1A22]' : 'bg-card text-foreground border border-border hover:bg-segmented'}`}
                                >
                                    {lvl.label}
                                </button>
                            ))}
                        </div>
                        <span className="sr-only" aria-live="polite">
                            {activeTier != null ? `${c.energyAsk}: ${levels.find((l) => l.value === activeTier)?.label ?? ''}` : ''}
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
};
/** "Hoy en números": steps, sleep, water and mindfulness plus the 7-day energy line; "Semana" swaps in the weekly bars. */
export const TodayNumbers: React.FC<{ guestTodayEnergy?: number | null; onGuestEnergyPick?: (value: number) => void; phase?: string | null }> = ({ guestTodayEnergy, onGuestEnergyPick, phase = null }) => {
    const { language } = useLanguage();
    const lang = language === 'es' ? 'es' : 'en';
    const c = COPY[lang];
    const { authReady, isGuest, promptSignup } = useGuest();
    const { hideNumbers } = useDisplayPrefs();
    const vis = todayNumbersDisplayConfig(hideNumbers);
    const [tab, setTab] = useState<'today' | 'week'>('today');
    const healthState = useHealthToday(authReady && !isGuest && vis.showStepsAndSleep);
    const health = healthState.data;
    const checkin = useTodayCheckin();
    const { habits, getLogForHabit, logHabit } = useHabits();
    const energyState = useWeekEnergy(checkin.userId, checkin.log.energyLevel);
    const energy = isGuest
        ? (guestTodayEnergy != null ? [...GUEST_ENERGY.slice(0, 6), guestTodayEnergy] : GUEST_ENERGY)
        : energyState.points;
    const dataError = !isGuest && ((vis.showStepsAndSleep && healthState.error) || energyState.error);
    const steps = vis.showStepsAndSleep ? (isGuest ? 6480 : health?.steps ?? 0) : 0;
    const sleep = vis.showStepsAndSleep ? (isGuest ? 7 * 3600 + 20 * 60 : (resolveSleepSeconds(checkin.log.sleepHours, health?.sleep) ?? 0)) : 0;
    const fmtSleepGoal = `${SLEEP_GOAL_S / 3600} h`;
    const fmtSleep = (s: number) => `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}`;
    const [undo, setUndo] = useState<{ type: string; habitId: string; prev: number; goal: number } | null>(null);
    const [guestHabits, setGuestHabits] = useState<{ water: number; mindfulness: number }>({ water: 5, mindfulness: 5 });
    const habitTile = (type: 'water' | 'mindfulness', icon: string, color: string, label: string, unit: string) => {
        const h = habits.find((x) => x.type === type);
        const goal = isGuest ? (type === 'water' ? 8 : 10) : h?.goal ?? (type === 'water' ? 8 : 10);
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
        const undoBtn = undo?.type === type
            ? <button type="button" onClick={() => { void logHabit(undo.habitId, undo.prev, undo.prev >= undo.goal); setUndo(null); }} className="font-semibold text-vino-light hover:underline cursor-pointer">{c.undo}</button>
            : undefined;
        const main = vis.showNumericHabits ? done : qualitativeHabitStatus(done, goal, lang);
        const sub = vis.showNumericHabits ? `/ ${goal} ${unit}` : undefined;
        return (
            <Tile icon={icon} color={color} value={goal ? done / goal : 0} label={label} main={main} sub={sub} hint={undoBtn ?? (done === 0 ? c.startHint : undefined)}
                action={<button type="button" onClick={add} aria-label={c.add(label)} className="grid place-items-center size-11 sm:size-10 shrink-0 rounded-full bg-card text-foreground border border-border hover:bg-segmented cursor-pointer transition-colors"><Icon name="add" size={18} /></button>} />
        );
    };
    const [editing, setEditing] = useState<'steps' | 'sleep' | null>(null);
    const [draft, setDraft] = useState('');
    const [err, setErr] = useState(false);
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
        setEditing(null); setDraft(''); setErr(false);
    };
    const openEdit = (k: 'steps' | 'sleep') => { if (isGuest) return promptSignup(); setEditing(k); setDraft(''); setErr(false); };
    const manualTile = (k: 'steps' | 'sleep', icon: string, color: string, label: string, value: number, main: React.ReactNode, sub: string, empty: boolean) => {
        const on = editing === k;
        const ph = k === 'steps' ? c.typeSteps : c.typeSleep;
        const btn = 'grid place-items-center size-11 sm:size-10 shrink-0 rounded-full border cursor-pointer transition-colors ';
        return (
            <Tile icon={icon} color={color} value={value} label={label} main={main} sub={sub} hint={empty ? c.startHint : undefined}
                editor={on ? <input autoFocus value={draft} onChange={(e) => { setDraft(e.target.value); setErr(false); }} onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                    inputMode={k === 'steps' ? 'numeric' : 'text'} placeholder={ph} aria-label={ph} aria-invalid={err} aria-describedby={err ? 'manual-entry-error' : undefined}
                    className={`mt-0.5 h-11 sm:h-9 w-full min-w-0 px-3 rounded-lg bg-card border text-base sm:text-sm text-foreground ${err ? 'border-destructive' : 'border-border'}`} /> : undefined}
                action={on
                    ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button type="submit" aria-label={c.save} className={btn + 'bg-primary text-primary-foreground border-primary'}><Icon name="check" size={18} /></button>
                            <button type="button" onClick={() => { setEditing(null); setErr(false); }} aria-label={c.cancel} className={btn + 'bg-card text-muted-foreground border-border hover:text-foreground'}><Icon name="close" size={16} /></button>
                        </div>
                    )
                    : <button type="button" onClick={() => openEdit(k)} aria-label={c.edit(label)} className={btn + 'bg-card text-foreground border-border hover:bg-segmented'}><Icon name="edit" size={17} /></button>} />
        );
    };
    const cardTitle = hideNumbers ? c.hiddenTitle : tab === 'week' ? c.weekTitle : c.title;
    return (
        <section aria-labelledby="today-numbers-title" className="bg-card rounded-[28px] p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 min-w-0">
                <h2 id="today-numbers-title" className="text-foreground text-[16px] sm:text-[18px] font-semibold tracking-tight truncate min-w-0">{cardTitle}</h2>
                <div role="tablist" aria-label={cardTitle} className="inline-flex shrink-0 rounded-full bg-segmented p-1">
                    {(['today', 'week'] as const).map((id) => (
                        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                            className={`px-4 min-h-11 sm:min-h-10 rounded-full text-sm font-semibold cursor-pointer transition-colors ${tab === id ? 'bg-[#2A1A22] text-white dark:bg-[#F5EEF4] dark:text-[#2A1A22]' : 'text-muted-foreground hover:text-foreground'}`}>
                            {c[id]}
                        </button>
                    ))}
                </div>
            </div>
            {tab === 'today' ? (
                <>
                    <form onSubmit={saveManual} className="grid grid-cols-2 gap-2.5 sm:gap-3">
                        {vis.showStepsAndSleep && manualTile('steps', 'directions_walk', 'var(--verde)', c.steps, steps / STEPS_GOAL, steps ? steps.toLocaleString(lang) : '—', `/ ${STEPS_GOAL.toLocaleString(lang)}`, steps === 0)}
                        {vis.showStepsAndSleep && manualTile('sleep', 'bedtime', 'var(--lila)', c.sleep, sleep / SLEEP_GOAL_S, sleep ? fmtSleep(sleep) : '—', `/ ${fmtSleepGoal}`, sleep === 0)}
                        {habitTile('water', 'water_drop', 'var(--agua)', c.water, c.glasses)}
                        {habitTile('mindfulness', 'spa', 'var(--rosa)', c.mind, c.min)}
                        {vis.showStepsAndSleep && err && editing && (
                            <p id="manual-entry-error" role="alert" className="col-span-2 text-xs font-medium text-destructive">
                                {editing === 'steps' ? c.invalidSteps : c.invalidSleep}
                            </p>
                        )}
                    </form>
                    {dataError && (
                        <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-durazno-soft px-3.5 py-2 text-xs text-durazno-ink">
                            <span>{c.loadError}</span>
                            <button type="button" onClick={() => { if (vis.showStepsAndSleep) void healthState.retry(); energyState.retry(); }} className="font-semibold underline cursor-pointer shrink-0">
                                {c.retry}
                            </button>
                        </div>
                    )}
                    {!isGuest && vis.showWatchConnect && !health && <Link href="/settings#watch" className="self-start inline-flex items-center min-h-11 sm:min-h-10 text-xs font-semibold text-vino-light hover:underline">{c.connect}</Link>}
                    <div className="rounded-xl bg-muted p-4 sm:p-5 flex flex-col flex-1">
                        <EnergyChart
                            points={energy}
                            c={c}
                            lang={lang}
                            phase={phase}
                            canLog={isGuest ? !!onGuestEnergyPick : !!checkin.userId}
                            hideNumbers={hideNumbers}
                            onPick={(value) => (isGuest ? onGuestEnergyPick?.(value) : void checkin.save({ energyLevel: value }))}
                        />
                    </div>
                </>
            ) : <WeekActivity hideNumbers={hideNumbers} />}
        </section>
    );
};

