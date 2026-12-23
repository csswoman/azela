import React, { useEffect, useState } from 'react';
import { useOnboardingAnswers } from '@/hooks/useOnboardingAnswers';
import { persistOnboardingAnswers } from '@/stores/profileStore';
import {
    ALL_FOCUS_AREAS,
    FOCUS_AREA_ICONS,
    cycleProfile,
    getEffectiveFocusAreas,
    getLoggingMode,
    hasCustomFocus,
    type Diagnosis,
    type FocusArea,
    type Goal,
    type LifeStage,
    type LoggingMode,
    type OnboardingAnswers,
    type PmosToolsPref,
} from './onboarding';
import { onboardingText } from '@/i18n/onboardingText';
import type { Language } from '@/i18n/translations';
import { Icon } from '@/components/ui/Icon';
import { Segmented } from './components/SettingsComponents';

/** Icon, tile colour and short "focus" label per goal (also used by the profile card). */
export const GOAL_META: Record<Goal, { icon: string; tile: string; focus: { es: string; en: string } }> = {
    performance: { icon: 'fitness_center', tile: 'bg-rosa', focus: { es: 'Entrenamiento', en: 'Training' } },
    pmos: { icon: 'plant', tile: 'bg-verde', focus: { es: 'SOMP', en: 'PCOS' } },
    fertility: { icon: 'baby', tile: 'bg-lila', focus: { es: 'Embarazo', en: 'Conception' } },
    wellness: { icon: 'calendar_month', tile: 'bg-durazno', focus: { es: 'Mi ciclo', en: 'My cycle' } },
};

const COPY = {
    es: {
        goal: 'Tu objetivo', diagnosis: '¿Te diagnosticaron SOMP?', tools: 'Herramientas de SOMP',
        toolsHint: 'La sección SOMP en Mi salud y los consejos sobre resistencia a la insulina',
        focusTitle: '¿Qué te gustaría conseguir con Azela?',
        focusHint: 'Elige tus prioridades para personalizar el inicio, los accesos rápidos y los módulos visibles.',
        focusDefault: 'Mostrando todas las herramientas. Toca una o más para simplificar tu menú.',
        logModeTitle: 'Nivel de detalle del registro diario',
        logModeHint: 'El registro esencial oculta paneles secundarios hasta que los necesites.',
        logModes: { essential: 'Esencial', detailed: 'Detallado' } as Record<LoggingMode, string>,
        contextTitle: 'Contexto personal (opcional)',
        contextHint: 'Combina estas opciones sin activar ni ocultar el acompañamiento SOMP. Puedes cambiarlas cuando quieras sin perder tu historial.',
        seekingTitle: 'Estoy buscando respuestas con mi profesional',
        seekingHint: 'Destaca preguntas para consulta y registros útiles mientras aclaras tus síntomas.',
        painTitle: 'Tengo dolor pélvico o menstrual recurrente',
        painHint: 'Prioriza el registro de dolor y evolución en el diario esencial.',
        lifeStageLabel: 'Etapa vital',
        lifeStages: {
            standard: 'No aplica / habitual',
            postpartum: 'Posparto o lactancia',
            perimenopause: 'Perimenopausia',
            menopause: 'Menopausia',
            prefer_not_say: 'Prefiero no decir',
        } as Record<LifeStage, string>,
        regularityLabel: 'Regularidad del ciclo',
        contraceptionLabel: 'Anticoncepción hormonal',
        prefs: { auto: 'Automático', show: 'Mostrar', hide: 'Ocultar' } as Record<PmosToolsPref, string>,
        auto: (on: boolean) => `Según tu perfil: ${on ? 'se muestran' : 'se ocultan'}`,
        saved: 'Guardado', error: 'No se pudo guardar. Inténtalo de nuevo.',
        goals: {
            performance: ['Entrenar según mi ciclo', 'Más intensidad cuando tienes energía y recuperación cuando baja.'],
            pmos: ['Manejar mi SOMP', 'Equilibrio hormonal, sensibilidad a la insulina y alivio de síntomas con constancia de bajo impacto.'],
            fertility: ['Buscar un embarazo', 'Sigue tu ventana fértil y tu ovulación para buscar el embarazo.'],
            wellness: ['Entender mi ciclo', 'Regular o irregular: conoce tu patrón, registra síntomas y siéntete con más control.'],
        } as Record<Goal, [string, string]>,
    },
    en: {
        goal: 'Your goal', diagnosis: 'Have you been diagnosed with PMOS?', tools: 'PMOS tools',
        toolsHint: 'The PMOS section in My health and the insulin resistance tips',
        focusTitle: 'What would you like to achieve with Azela?',
        focusHint: 'Choose your priorities to personalize your dashboard, quick actions and visible modules.',
        focusDefault: 'Showing all tools. Tap one or more to simplify your menu.',
        logModeTitle: 'Daily log detail level',
        logModeHint: 'Essential log hides secondary panels until you need them.',
        logModes: { essential: 'Essential', detailed: 'Detailed' } as Record<LoggingMode, string>,
        contextTitle: 'Personal context (optional)',
        contextHint: 'Combine these options without turning the PMOS label on or off. You can change them anytime without losing history.',
        seekingTitle: 'I am looking for answers with my doctor',
        seekingHint: 'Highlights visit questions and useful tracking while you clarify symptoms.',
        painTitle: 'I experience recurrent pelvic or period pain',
        painHint: 'Prioritizes pain and follow-up tracking in the essential log.',
        lifeStageLabel: 'Life stage',
        lifeStages: {
            standard: 'Standard / N/A',
            postpartum: 'Postpartum or breastfeeding',
            perimenopause: 'Perimenopause',
            menopause: 'Menopause',
            prefer_not_say: 'Prefer not to say',
        } as Record<LifeStage, string>,
        regularityLabel: 'Cycle regularity',
        contraceptionLabel: 'Hormonal contraception',
        prefs: { auto: 'Automatic', show: 'Show', hide: 'Hide' } as Record<PmosToolsPref, string>,
        auto: (on: boolean) => `Based on your profile: ${on ? 'shown' : 'hidden'}`,
        saved: 'Saved', error: 'Could not save. Try again.',
        goals: {
            performance: ['Train with my cycle', 'More intensity when you have energy, recovery when it dips.'],
            pmos: ['Manage my PCOS', 'Hormonal balance, insulin sensitivity and symptom relief with low-impact consistency.'],
            fertility: ['Try to conceive', 'Follow your fertile window and ovulation to time conception.'],
            wellness: ['Understand my cycle', 'Regular or irregular: learn your pattern, track symptoms and feel more in control.'],
        } as Record<Goal, [string, string]>,
    },
};

/** Goal, PMOS diagnosis and the PMOS-tools override. "Get pregnant" turns on trying-to-conceive mode. */
const GoalSettings: React.FC<{ language: Language }> = ({ language }) => {
    const answers = useOnboardingAnswers();
    const options = onboardingText[language].archetype.options;
    const c = COPY[language === 'es' ? 'es' : 'en'];
    const [state, setState] = useState<'idle' | 'saved' | 'error'>('idle');

    useEffect(() => {
        if (state !== 'saved') return;
        const id = window.setTimeout(() => setState('idle'), 2500);
        return () => window.clearTimeout(id);
    }, [state]);

    // The store updates right away; a failed remote save rolls it back.
    const update = async (patch: Partial<OnboardingAnswers>) => {
        const previous = answers;
        const ok = await persistOnboardingAnswers({ ...answers, ...patch });
        if (ok) setState('saved');
        else {
            await persistOnboardingAnswers(previous).catch(() => undefined);
            setState('error');
        }
    };

    const goals: Goal[] = ['performance', 'pmos', 'fertility', 'wellness'];
    const diagnoses: Diagnosis[] = ['yes', 'suspect', 'no', 'private'];
    const prefs: PmosToolsPref[] = ['auto', 'show', 'hide'];
    const pref = answers.pmosTools ?? 'auto';
    const autoOn = cycleProfile(answers) === 'pmos';
    const customFocus = hasCustomFocus(answers);
    const activeFocus = customFocus ? getEffectiveFocusAreas(answers) : [];
    const loggingMode = getLoggingMode(answers);

    const toggleFocusArea = (area: FocusArea) => {
        const current = customFocus ? activeFocus : [];
        const next = current.includes(area)
            ? current.filter((a) => a !== area)
            : [...current, area];
        void update({ focusAreas: next });
    };

    return (
        <div className="flex flex-col gap-7">
            <fieldset>
                <legend className="sr-only">{c.goal}</legend>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
                    {goals.map((id) => {
                        const selected = answers.goal === id;
                        const [title, body] = c.goals[id];
                        return (
                            <label
                                key={id}
                                className={`relative flex flex-col gap-3 rounded-3xl border p-5 sm:p-6 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary ${selected ? 'border-rosa bg-rosa-soft/40' : 'border-transparent bg-secondary hover:border-border-empty'}`}
                            >
                                <input type="radio" name="goal" className="sr-only" checked={selected} onChange={() => update({ goal: id })} />
                                <span className={`size-12 rounded-2xl flex items-center justify-center text-white dark:text-background ${GOAL_META[id].tile}`}>
                                    <Icon name={GOAL_META[id].icon} size={24} weight="bold" />
                                </span>
                                <span
                                    aria-hidden="true"
                                    className={`absolute top-5 right-5 size-7 rounded-full flex items-center justify-center ${selected ? 'bg-primary text-primary-foreground' : 'border-2 border-border-empty bg-card'}`}
                                >
                                    {selected && <Icon name="check" size={14} weight="bold" />}
                                </span>
                                <span className="text-lg font-bold text-foreground pr-8">{title}</span>
                                <span className="text-sm text-muted-foreground">{body}</span>
                            </label>
                        );
                    })}
                </div>
            </fieldset>

            <Segmented
                label={c.diagnosis}
                name="diagnosis"
                value={answers.diagnosis}
                options={diagnoses.map((id) => ({ id, label: options[`dx_${id}`]?.label ?? id }))}
                onChange={(id) => update({ diagnosis: id })}
            />

            <Segmented
                label={c.regularityLabel}
                name="regularity"
                value={answers.regularity}
                options={(['regular', 'irregular', 'unsure', 'none'] as const).map((id) => ({ id, label: options[`reg_${id}`]?.label ?? id }))}
                onChange={(id) => update({ regularity: id })}
            />

            <Segmented
                label={c.contraceptionLabel}
                name="contraception"
                value={answers.contraception}
                options={(['none', 'pill', 'iud', 'other', 'nonhormonal'] as const).map((id) => ({ id, label: options[`con_${id}`]?.label ?? id }))}
                onChange={(id) => update({ contraception: id })}
            />

            <div className="rounded-3xl bg-secondary p-5 sm:p-6 flex flex-col gap-4">
                <div>
                    <h3 className="text-lg font-bold text-foreground">{c.contextTitle}</h3>
                    <p className="text-sm text-muted-foreground">{c.contextHint}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        aria-pressed={Boolean(answers.seekingAnswers)}
                        onClick={() => update({ seekingAnswers: !answers.seekingAnswers })}
                        className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full text-sm font-medium border-[1.5px] transition-colors cursor-pointer ${
                            answers.seekingAnswers
                                ? 'bg-rosa-soft border-rosa text-text-emphasis font-semibold'
                                : 'bg-card border-border text-foreground hover:border-rosa/60'
                        }`}
                    >
                        <Icon name="search" size={18} />
                        <span>{c.seekingTitle}</span>
                    </button>
                    <button
                        type="button"
                        aria-pressed={Boolean(answers.recurrentPain)}
                        onClick={() => update({ recurrentPain: !answers.recurrentPain })}
                        className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full text-sm font-medium border-[1.5px] transition-colors cursor-pointer ${
                            answers.recurrentPain
                                ? 'bg-rosa-soft border-rosa text-text-emphasis font-semibold'
                                : 'bg-card border-border text-foreground hover:border-rosa/60'
                        }`}
                    >
                        <Icon name="healing" size={18} />
                        <span>{c.painTitle}</span>
                    </button>
                </div>
                <Segmented
                    onMuted
                    label={c.lifeStageLabel}
                    name="lifeStage"
                    value={answers.lifeStage ?? 'standard'}
                    options={(['standard', 'postpartum', 'perimenopause', 'menopause', 'prefer_not_say'] as LifeStage[]).map((id) => ({
                        id,
                        label: c.lifeStages[id],
                    }))}
                    onChange={(id) => update({ lifeStage: id })}
                />
            </div>

            <div className="rounded-3xl bg-secondary p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
                <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-foreground">{c.tools}</h3>
                    <p className="text-sm text-muted-foreground">{c.toolsHint}</p>
                    {pref === 'auto' && (
                        <p className={`mt-3 flex items-center gap-2 text-sm font-semibold ${autoOn ? 'text-verde-ink' : 'text-muted-foreground'}`}>
                            <Icon name={autoOn ? 'check_circle' : 'visibility_off'} size={18} />
                            {c.auto(autoOn)}
                        </p>
                    )}
                </div>
                <Segmented
                    hideLabel
                    onMuted
                    label={c.tools}
                    name="pmosTools"
                    value={pref}
                    options={prefs.map((id) => ({ id, label: c.prefs[id] }))}
                    onChange={(id) => update({ pmosTools: id })}
                />
            </div>

            <div className="rounded-3xl bg-secondary p-5 sm:p-6 flex flex-col gap-4">
                <div>
                    <h3 className="text-lg font-bold text-foreground">{c.focusTitle}</h3>
                    <p className="text-sm text-muted-foreground">{c.focusHint}</p>
                    {!customFocus && (
                        <p className="mt-1.5 text-xs font-medium text-text-tertiary">{c.focusDefault}</p>
                    )}
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label={c.focusTitle}>
                    {ALL_FOCUS_AREAS.map((area) => {
                        const selected = activeFocus.includes(area);
                        return (
                            <button
                                key={area}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleFocusArea(area)}
                                className={`inline-flex items-center gap-2 min-h-10 px-4 rounded-full text-sm font-medium border-[1.5px] transition-colors cursor-pointer ${
                                    selected
                                        ? 'bg-rosa-soft border-rosa text-text-emphasis font-semibold'
                                        : 'bg-card border-border text-foreground hover:border-rosa/60'
                                }`}
                            >
                                <Icon name={FOCUS_AREA_ICONS[area]} size={18} />
                                <span>{options[`focus_${area}`]?.label ?? area}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className="rounded-3xl bg-secondary p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-6">
                <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-foreground">{c.logModeTitle}</h3>
                    <p className="text-sm text-muted-foreground">{c.logModeHint}</p>
                </div>
                <Segmented
                    hideLabel
                    onMuted
                    label={c.logModeTitle}
                    name="loggingMode"
                    value={loggingMode}
                    options={(['essential', 'detailed'] as LoggingMode[]).map((id) => ({ id, label: c.logModes[id] }))}
                    onChange={(id) => update({ loggingMode: id })}
                />
            </div>

            <div aria-live="polite" className="min-h-5 -mt-3">
                {state === 'saved' && <p className="flex items-center gap-1.5 text-sm font-semibold text-verde-ink"><Icon name="check" size={16} />{c.saved}</p>}
                {state === 'error' && <p className="text-sm text-destructive" role="alert">{c.error}</p>}
            </div>
        </div>
    );
};
export default GoalSettings;
