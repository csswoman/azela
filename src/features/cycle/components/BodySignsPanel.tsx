'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import { db } from '@/lib/offlineDb';
import {
  BBT_HIGH_READINGS,
  BBT_LOW_READINGS,
  bbtPattern,
  detectTemperatureShift,
  fertilityReference,
  isEmptySign,
  isFertileMucus,
  MUCUS_ORDER,
  parseTemperature,
  readingsInCycle,
  type CervicalMucus,
  type CycleSign,
} from '@/lib/cycle/fertilitySigns';
import { useCycleSigns } from '@/hooks/useCycleSigns';
import { usePregnancies } from '@/hooks/usePregnancies';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { flowCopy } from './FlowFields';
import { BBTChart } from './BBTChart';
import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { primaryBtn, roundBtn, softBtn } from '@/components/ui/classes';
import { FLOW_LEVELS } from '@/lib/cycle/bleeding';
import { cardTitle, CheckPill, Choice, focusRing, onSolid, PainFace, PainSlider, TestStrip } from './logVisuals';

type Lang = 'es' | 'en';
export type BodySectionKey = 'flow' | 'bbt' | 'mucus' | 'tests' | 'sex';

export interface BodySignsHandle {
  saveIfDirty: () => Promise<boolean>;
  openSection: (section: BodySectionKey) => void;
}

const copy = {
  es: {
    title: 'Cuerpo y fertilidad',
    modeTrack: 'Solo registro',
    modeFert: 'Método de fertilidad',
    modeConfirmTitle: 'Antes de activar este modo',
    modeWarn: [
      'Un cambio de temperatura basal solo se observa después del posible momento ovulatorio y por sí solo no confirma ovulación ni sirve para los días previos.',
      'La fiabilidad depende mucho de medir bien y todos los días.',
      'Enfermedad, alcohol, poco sueño o cambios de horario alteran la lectura.',
      'No sustituye la orientación de un profesional o de una instructora certificada en el método.',
    ],
    modeConfirm: 'Entiendo que es solo una referencia',
    modeCancel: 'Cancelar',
    hormonal: 'Con anticoncepción hormonal no hay ovulación natural, así que la temperatura basal y el flujo no reflejan tu fertilidad.',
    tabs: { flow: 'Sangrado', bbt: 'Temp.', mucus: 'Moco', tests: 'Pruebas', sex: 'Intimidad' } as Record<BodySectionKey, string>,
    tabsLabel: 'Señales',
    open: 'Abrir',
    hide: 'Ocultar',
    clearDay: 'Borrar',
    retry: 'Reintentar',
    lhShort: 'Ovulación (LH)',
    pregShort: 'Embarazo',
    modeLabel: 'Modo',
    flowSectionTitle: 'Sangrado y dolor',
    spottingShort: 'Manchado',
    bbtTitle: 'Temperatura basal',
    bbtHelp: 'Al despertar, antes de levantarte, a la misma hora y tras al menos 3 horas de sueño. Acepta °C o °F.',
    bbtDisturbed: 'Lectura alterada',
    bbtInvalid: 'Escribe una temperatura entre 34 y 40 °C.',
    tempMinus: 'Bajar 0,05 °C',
    tempPlus: 'Subir 0,05 °C',
    tempLast: 'Última lectura',
    tempShort: 'Temperatura',
    mucusTitle: 'Moco cervical',
    mucus: { dry: 'Seco', sticky: 'Pegajoso', creamy: 'Cremoso', watery: 'Acuoso', eggwhite: 'Clara de huevo' } as Record<CervicalMucus, string>,
    mucusScale: 'De menos a más fértil',
    mucusFertile: 'Flujo de tipo fértil: la ovulación suele estar cerca.',
    testsTitle: 'Pruebas',
    notDone: 'No hecho',
    lhTitle: 'Prueba de ovulación (LH)',
    lh: { negative: 'Negativo', positive: 'Positivo' },
    pregTitle: 'Prueba de embarazo',
    preg: { negative: 'Negativo', positive: 'Positivo' },
    pregOffer: 'Puedes activar el modo embarazo: se pausan la predicción de regla, la ventana fértil y las alertas de retraso.',
    pregActivate: 'Activar modo embarazo',
    pregActive: 'Modo embarazo activado. Puedes salir desde el Inicio.',
    pregError: 'No se pudo activar. Inténtalo de nuevo.',
    sexTitle: 'Intimidad',
    sexCount: 'Veces',
    protection: 'Protección',
    protected: 'Preservativo',
    unprotected: 'Ninguna',
    sexPrivate: 'Solo tú puedes ver este dato. No se incluye en informes ni en el asistente.',
    timesUnit: (n: number) => (n === 1 ? 'vez' : 'veces'),
    saving: 'Guardando…',
    saved: 'Guardado',
    savedOffline: 'Guardado sin conexión',
    saveError: 'No pudimos guardar estos signos. Intenta de nuevo.',
    loadError: 'No pudimos cargar lo que ya registraste. Reintenta antes de anotar.',
    close: 'Cerrar',
    chartTitle: 'Tu temperatura en este ciclo',
    coverline: 'Línea base',
    pattern: {
      notEnough: 'Hacen falta al menos 9 lecturas válidas para buscar el cambio de temperatura.',
      waiting: 'Todavía no se ve una subida sostenida. Sigue registrando a diario.',
      shift: (d: string) => `Cambio de temperatura compatible con una posible ovulación alrededor del ${d}. Se observa después y por sí solo no confirma ovulación ni predice días previos.`,
      monophasic: 'Tu temperatura no ha mostrado una subida sostenida en este ciclo. Con SOMP esto puede ocurrir en ciclos más largos o sin ovulación.',
    },
    readingsCount: (n: number, total: number) => `${n} de ${total} lecturas`,
    chartNote: 'Referencia orientativa. No la uses como único método anticonceptivo.',
    chartExample: 'Ejemplo de referencia',
    chartDay: 'Día del ciclo',
    chartLh: 'LH positiva',
    chartBleeding: 'Sangrado',
    chartOv: 'Cambio compatible',
    chartDisturbed: 'Alterada',
    guideBtn: 'Cómo leerlo',
    guideHow: 'Cómo medir',
    guideHowItems: ['Siempre a la misma hora.', 'Antes de levantarte, sin moverte mucho.', 'Tras al menos 3 horas de sueño seguido.'],
    guidePattern: 'Cómo se ve un patrón con ovulación',
    guidePatternText: 'Muestra dos niveles: temperaturas más bajas antes de ovular y unas 0,2 a 0,5 °C más altas después. Con ciclos variables o SOMP, este cambio puede ocurrir más tarde.',
    guideAlters: 'Qué lo altera',
    guideAltersItems: ['Enfermedad o fiebre.', 'Alcohol.', 'Poco sueño o sueño interrumpido.', 'Cambios de horario o de lugar.'],
    refLower: ['Cambio de temperatura compatible', 'Días posteriores a un cambio de temperatura (referencia). No confirma ovulación por sí solo ni es una garantía.'],
    refHigher: ['Flujo de tipo fértil', 'Días con mayor probabilidad de fertilidad.'],
    refUnknown: ['Aún sin cambio detectado', 'Todavía no se observa un cambio de temperatura compatible.'],
    infoTitle: 'Sobre los métodos de fertilidad',
    info: [
      'Tras una ovulación, la progesterona suele elevar la temperatura en reposo unos 0,2–0,5 °C hasta la siguiente regla. Es una señal compatible con una posible ovulación observada después; por sí sola no confirma ovulación ni la predice.',
      'Con SOMP estos métodos requieren paciencia: la ovulación puede tardar más o no ocurrir, el flujo fértil puede aparecer varias veces y las tiras de LH pueden dar positivos engañosos.',
      'Esta información es solo de referencia. La app no es un método anticonceptivo.',
    ],
  },
  en: {
    title: 'Body & fertility',
    modeTrack: 'Tracking only',
    modeFert: 'Fertility method',
    modeConfirmTitle: 'Before turning this mode on',
    modeWarn: [
      'A basal temperature shift is only observed after the possible ovulatory window, and on its own it does not confirm ovulation or predict prior days.',
      'Reliability depends a lot on measuring correctly every day.',
      'Illness, alcohol, little sleep or schedule changes alter the reading.',
      'It does not replace advice from a professional or a certified instructor in the method.',
    ],
    modeConfirm: 'I understand it is only a reference',
    modeCancel: 'Cancel',
    hormonal: 'With hormonal contraception there is no natural ovulation, so basal temperature and mucus do not reflect your fertility.',
    tabs: { flow: 'Bleeding', bbt: 'Temp.', mucus: 'Mucus', tests: 'Tests', sex: 'Intimacy' } as Record<BodySectionKey, string>,
    tabsLabel: 'Signs',
    open: 'Open',
    hide: 'Hide',
    clearDay: 'Clear',
    retry: 'Retry',
    lhShort: 'Ovulation (LH)',
    pregShort: 'Pregnancy',
    modeLabel: 'Mode',
    flowSectionTitle: 'Bleeding and pain',
    spottingShort: 'Spotting',
    bbtTitle: 'Basal body temperature',
    bbtHelp: 'On waking, before getting up, at the same time and after at least 3 hours of sleep. °C or °F.',
    bbtDisturbed: 'Disturbed reading',
    bbtInvalid: 'Enter a temperature between 34 and 40 °C.',
    tempMinus: 'Lower by 0.05 °C',
    tempPlus: 'Raise by 0.05 °C',
    tempLast: 'Last reading',
    tempShort: 'Temperature',
    mucusTitle: 'Cervical mucus',
    mucus: { dry: 'Dry', sticky: 'Sticky', creamy: 'Creamy', watery: 'Watery', eggwhite: 'Egg white' } as Record<CervicalMucus, string>,
    mucusScale: 'From less to more fertile',
    mucusFertile: 'Fertile-type mucus: ovulation is usually close.',
    testsTitle: 'Tests',
    notDone: 'Not done',
    lhTitle: 'Ovulation test (LH)',
    lh: { negative: 'Negative', positive: 'Positive' },
    pregTitle: 'Pregnancy test',
    preg: { negative: 'Negative', positive: 'Positive' },
    pregOffer: 'You can turn on pregnancy mode: period prediction, fertile window and late-period alerts are paused.',
    pregActivate: 'Turn on pregnancy mode',
    pregActive: 'Pregnancy mode is on. You can leave it from Home.',
    pregError: 'Could not turn it on. Try again.',
    sexTitle: 'Intimacy',
    sexCount: 'Times',
    protection: 'Protection',
    protected: 'Condom',
    unprotected: 'None',
    sexPrivate: 'Only you can see this. It is not included in reports or the assistant.',
    timesUnit: (n: number) => (n === 1 ? 'time' : 'times'),
    saving: 'Saving…',
    saved: 'Saved',
    savedOffline: 'Saved offline',
    saveError: 'Could not save these signs. Try again.',
    loadError: 'Could not load what you already logged. Retry before adding more.',
    close: 'Close',
    chartTitle: 'Your temperature this cycle',
    coverline: 'Coverline',
    pattern: {
      notEnough: 'At least 9 valid readings are needed to look for the temperature shift.',
      waiting: 'No sustained rise yet. Keep logging every day.',
      shift: (d: string) => `Temperature shift compatible with possible ovulation around ${d}. It is observed afterwards and on its own does not confirm or predict ovulation.`,
      monophasic: 'Your temperature has not shown a sustained rise this cycle. With PMOS this can happen in longer or anovulatory cycles.',
    },
    readingsCount: (n: number, total: number) => `${n} of ${total} readings`,
    chartNote: 'Guiding reference. Do not use it as your only contraceptive method.',
    chartExample: 'Reference example',
    chartDay: 'Cycle day',
    chartLh: 'LH positive',
    chartBleeding: 'Bleeding',
    chartOv: 'Compatible shift',
    chartDisturbed: 'Disturbed',
    guideBtn: 'How to read it',
    guideHow: 'How to measure',
    guideHowItems: ['Always at the same time.', 'Before getting up, without moving much.', 'After at least 3 hours of continuous sleep.'],
    guidePattern: 'What an ovulatory pattern looks like',
    guidePatternText: 'Two levels: lower temperatures before ovulation and about 0.2 to 0.5 °C higher after. With variable cycles or PMOS, this shift can occur later.',
    guideAlters: 'What alters it',
    guideAltersItems: ['Illness or fever.', 'Alcohol.', 'Little or interrupted sleep.', 'Schedule or location changes.'],
    refLower: ['Compatible temperature shift', 'Days after a temperature shift (reference). Does not confirm ovulation on its own and is not a guarantee.'],
    refHigher: ['Fertile-type mucus', 'Days with higher fertility probability.'],
    refUnknown: ['No shift detected yet', 'No compatible temperature shift has been observed yet.'],
    infoTitle: 'About fertility awareness',
    info: [
      'After ovulation, progesterone typically raises resting temperature by about 0.2–0.5 °C until the next period. It is a sign compatible with possible ovulation observed afterwards; on its own it does not confirm or predict ovulation.',
      'With PMOS these methods require patience: ovulation may be late or absent, fertile mucus can appear several times and LH strips give false positives.',
      'Reference information only. The app is not a contraceptive method.',
    ],
  },
};

const tips = {
  es: {
    spotting: ['Manchado es sangrado leve fuera de la regla: unas gotas, rosado o marrón, sin necesitar compresa. No cuenta como regla ni cambia tus predicciones.'],
    bbt: ['Tras ovular, la progesterona sube tu temperatura en reposo unos 0,2 a 0,5 °C hasta la siguiente regla. Mide a la misma hora, antes de levantarte.'],
    disturbed: ['Marca la lectura si dormiste poco, estuviste enferma, tomaste alcohol o mediste a otra hora.'],
    lh: ['Con SOMP la LH suele estar alta, así que pueden dar positivos falsos. Un cambio sostenido de temperatura basal es compatible con una posible ovulación, pero por sí solo no la confirma.'],
    preg: ['Anota el resultado si te hiciste una prueba. Con un positivo, confírmalo con tu médica.'],
  },
  en: {
    spotting: ['Spotting is light bleeding outside your period: a few drops, pink or brown, no pad needed.'],
    bbt: ['After ovulation, progesterone raises resting temperature by about 0.2–0.5 °C. Measure at the same time, before getting up.'],
    disturbed: ['Mark the reading if you slept little, were ill, had alcohol or measured at a different time.'],
    lh: ['With PMOS LH is often high, so strips can give false positives. A sustained basal temperature shift is compatible with possible ovulation, but does not confirm it on its own.'],
    preg: ['Log the result if you took a test. Confirm a positive result with your doctor.'],
  },
};

const Tip: React.FC<{ label: string; paras: string[]; className?: string }> = ({ label, paras, className }) => (
  <InfoTooltip label={label} className={className}>
    {paras.map((p, i) => <p key={i}>{p}</p>)}
  </InfoTooltip>
);

const FERT_MODE_KEY = 'fertility_mode';
const BBT_NEEDED = BBT_LOW_READINGS + BBT_HIGH_READINGS;

interface Props {
  lang: Lang;
  cycleStart: string | null;
  hormonal: boolean;
  initialDate?: string;
  selectedDate?: string;
  userId: string | null;
  onSignedDatesChange?: (dates: Set<string>) => void;
  onDirtyChange?: (dirty: boolean) => void;
  panelRef?: React.Ref<BodySignsHandle>;
}

const BodySignsPanel: React.FC<Props> = ({
  lang,
  cycleStart,
  hormonal,
  initialDate,
  selectedDate,
  userId,
  onSignedDatesChange,
  onDirtyChange,
  panelRef,
}) => {
  const es = lang === 'es';
  const c = copy[lang];
  const todayIso = toISODate(new Date());
  const fromDate = useMemo(() => {
    const ninety = toISODate(addDays(new Date(), -90));
    return cycleStart && cycleStart < ninety ? cycleStart : ninety;
  }, [cycleStart]);
  const { signs, signFor, saveSign, error, reload } = useCycleSigns(fromDate);

  const date = selectedDate ?? (initialDate && initialDate <= todayIso ? initialDate : todayIso);
  const [draft, setDraft] = useState<CycleSign>(() => signFor(date));
  const [tempText, setTempText] = useState('');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'offline' | 'error'>('idle');
  const [activeTile, setActiveTile] = useState<BodySectionKey>('flow');
  const [showGuide, setShowGuide] = useState(false);
  const [sexOpen, setSexOpen] = useState(false);
  const [fertMode, setFertMode] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { active: activePreg, start: startPregnancy } = usePregnancies();
  const [pregState, setPregState] = useState<'idle' | 'error'>('idle');
  const prevDateRef = useRef(date);
  const dirtyRef = useRef(false);
  dirtyRef.current = dirty;
  const savingRef = useRef(false);
  const ownSaveRef = useRef(false);

  useEffect(() => {
    setFertMode(readUserJson(userId, FERT_MODE_KEY) === true);
  }, [userId]);

  const setMode = (on: boolean) => {
    setFertMode(on);
    setConfirming(false);
    writeUserJson(userId, FERT_MODE_KEY, on);
  };

  useEffect(() => {
    const dateChanged = prevDateRef.current !== date;
    prevDateRef.current = date;
    if (!dateChanged && (dirtyRef.current || savingRef.current)) return;
    if (!dateChanged && ownSaveRef.current) {
      ownSaveRef.current = false;
      return;
    }
    const s = signFor(date);
    setDraft(s);
    setTempText(s.bbtCelsius != null ? String(s.bbtCelsius) : '');
    setDirty(false);
    if (dateChanged) {
      setStatus('idle');
      setSexOpen(false);
    }
  }, [date, signFor]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!onSignedDatesChange) return;
    onSignedDatesChange(new Set(signs.filter((s) => !isEmptySign(s)).map((s) => s.date)));
  }, [signs, onSignedDatesChange]);

  const tempValue = parseTemperature(tempText);
  const tempInvalid = tempText.trim() !== '' && tempValue == null;

  const update = (patch: Partial<CycleSign>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setStatus(tempInvalid ? 'idle' : 'saving');
  };

  const lastTemp = useMemo(
    () => [...signs].reverse().find((s) => s.bbtCelsius != null && s.date < date)?.bbtCelsius ?? null,
    [signs, date],
  );
  const fmtTemp = (n: number) => n.toFixed(2).replace('.', es ? ',' : '.');
  const stepTemp = (d: number) => {
    const next = Math.round(((tempValue ?? lastTemp ?? 36.5) + d) * 100) / 100;
    if (next < 34 || next > 40) return;
    setTempText(fmtTemp(next));
    setDirty(true);
    setStatus('saving');
  };

  const onSave = useCallback(async (): Promise<boolean> => {
    if (tempInvalid || savingRef.current) return false;
    savingRef.current = true;
    ownSaveRef.current = true;
    setStatus('saving');
    try {
      const ok = await saveSign({ ...draft, bbtCelsius: tempValue, notes: draft.notes?.trim() || null });
      if (!ok) {
        ownSaveRef.current = false;
        setStatus('error');
        return false;
      }
      setDirty(false);
      let isSynced = typeof navigator === 'undefined' || navigator.onLine;
      if (userId) {
        try {
          const row = await db.cycleSigns.where('[userId+date]').equals([userId, date]).first();
          if (row) isSynced = row.synced;
        } catch {
          // Fall back to navigator.onLine if local read fails.
        }
      }
      setStatus(isSynced ? 'saved' : 'offline');
      return true;
    } finally {
      savingRef.current = false;
    }
  }, [date, draft, saveSign, tempInvalid, tempValue, userId]);

  useEffect(() => {
    if (!dirty || tempInvalid) return;
    const timer = window.setTimeout(() => {
      void onSave();
    }, 750);
    return () => window.clearTimeout(timer);
  }, [dirty, tempInvalid, onSave]);

  useImperativeHandle(
    panelRef,
    () => ({
      saveIfDirty: async () => (dirty ? onSave() : true),
      openSection: (section) => setActiveTile(section),
    }),
    [dirty, onSave],
  );

  const readings = cycleStart ? readingsInCycle(signs, cycleStart) : [];
  const validCount = readings.filter((r) => !r.disturbed).length;
  const shift = detectTemperatureShift(readings);
  const pattern = bbtPattern(readings);
  const fmt = (iso: string) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(parseLocalDate(iso));
  const useMode = fertMode && !hormonal;
  const reference = fertilityReference(date, draft.cervicalMucus, shift, cycleStart);

  const done: Record<BodySectionKey, boolean> = {
    flow: !!(draft.flow || draft.clots || draft.pain != null || draft.spotting),
    bbt: tempValue != null,
    mucus: !!draft.cervicalMucus,
    tests: !!(draft.lhTest || draft.pregnancyTest),
    sex: draft.sexCount > 0,
  };
  const clearBleeding = () => {
    const confirmMsg = es
      ? '¿Quieres borrar el sangrado, el dolor y el manchado de este día?'
      : 'Do you want to clear the bleeding, pain and spotting for this day?';
    if (window.confirm(confirmMsg)) update({ flow: null, clots: false, pain: null, spotting: false });
  };

  const chartCopy = {
    day: c.chartDay,
    temperature: c.tempShort,
    example: c.chartExample,
    lh: c.chartLh,
    bleeding: c.chartBleeding,
    coverline: c.coverline,
    ovulation: c.chartOv,
    disturbed: c.chartDisturbed,
  };

  const tabs: { key: BodySectionKey; icon: string; tone: string }[] = [
    { key: 'flow', icon: 'water_drop', tone: 'rosa' },
    { key: 'bbt', icon: 'thermometer', tone: 'durazno' },
    { key: 'mucus', icon: 'drop_half', tone: 'agua' },
    { key: 'tests', icon: 'science', tone: 'verde' },
    { key: 'sex', icon: 'lock', tone: 'lila' },
  ];

  const fc = flowCopy[lang];
  const failed = (status === 'error' || error) && status !== 'saved';
  /** Phones show one sign at a time; wider screens show them all. */
  const panel = (key: BodySectionKey, className: string) =>
    `${activeTile === key ? 'flex' : 'hidden'} min-w-0 flex-col gap-4 rounded-card p-5 sm:p-6 lg:flex ${className}`;
  const cardHead = 'text-inherit text-lg font-semibold tracking-[-0.015em]';
  const onDark = `grid size-11 cursor-pointer place-items-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 ${focusRing} focus-visible:outline-white`;
  const testLabels = [{ id: 'none', label: c.notDone }, { id: 'negative', label: c.lh.negative }, { id: 'positive', label: c.lh.positive }] as const;
  const testValue = (v: string) => (v === 'none' ? null : (v as 'negative' | 'positive'));

  return (
    <section className="flex flex-col gap-3 lg:gap-4" aria-labelledby="log-body-title">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-1">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          <h2 id="log-body-title" className={cardTitle}>{c.title}</h2>
          <InfoTooltip label={c.infoTitle}>{c.info.map((p, i) => <p key={i}>{p}</p>)}</InfoTooltip>
          {status !== 'idle' && !failed && (
            <span role="status" className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${status === 'offline' ? 'bg-durazno-soft text-durazno-ink' : status === 'saved' ? 'bg-verde-soft text-verde-ink' : 'bg-card text-muted-foreground'}`}>
              <Icon name={status === 'offline' ? 'wifi_off' : status === 'saved' ? 'check_circle' : 'sync'} size={14} />
              {status === 'offline' ? c.savedOffline : status === 'saved' ? c.saved : c.saving}
            </span>
          )}
        </div>
        {!hormonal && (
          <Choice label={c.modeLabel} className="w-full bg-border-separator sm:w-auto sm:min-w-[340px]" value={fertMode || confirming ? 'fert' : 'track'}
            options={[{ id: 'track', label: c.modeTrack }, { id: 'fert', label: c.modeFert }]}
            onChange={(v) => { if (v === 'track') setMode(false); else if (!fertMode) setConfirming(true); }} />
        )}
      </div>

      {failed && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 rounded-3xl bg-destructive/10 px-4 py-1.5 text-sm font-medium text-destructive">
          <span>{status === 'error' ? c.saveError : c.loadError}</span>
          {(dirty || status !== 'error') && <button type="button" onClick={() => void (status === 'error' ? onSave() : reload())} className={`min-h-11 cursor-pointer font-semibold underline underline-offset-4 ${focusRing}`}>{c.retry}</button>}
        </p>
      )}

      {hormonal && <p className="rounded-3xl bg-durazno-soft px-4 py-3 text-sm text-durazno-ink">{c.hormonal}</p>}

      {!hormonal && confirming && (
        <div role="alertdialog" aria-label={c.modeConfirmTitle} className="flex flex-col gap-3 rounded-card bg-durazno-soft p-5">
          <h3 className="text-base font-semibold text-durazno-ink">{c.modeConfirmTitle}</h3>
          <ul className="flex max-w-[75ch] list-disc flex-col gap-1.5 pl-5 text-sm text-foreground">
            {c.modeWarn.map((w) => <li key={w}>{w}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMode(true)} className={`${primaryBtn} max-sm:whitespace-normal`}>{c.modeConfirm}</button>
            <button type="button" onClick={() => setConfirming(false)} className="min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold text-foreground hover:bg-card">{c.modeCancel}</button>
          </div>
        </div>
      )}

      {useMode && (
        <div role="status" className={`flex items-center gap-3 rounded-3xl px-4 py-3 ${reference === 'lower' ? 'bg-verde-soft' : reference === 'higher' ? 'bg-rosa-soft' : 'bg-card'}`}>
          <span className={`grid size-11 shrink-0 place-items-center rounded-full ${reference === 'lower' ? 'bg-card text-verde-ink' : reference === 'higher' ? 'bg-card text-vino' : 'bg-secondary text-muted-foreground'}`}>
            <Icon name={reference === 'lower' ? 'verified' : reference === 'higher' ? 'water_drop' : 'hourglass_empty'} size={22} />
          </span>
          <p className="min-w-0 text-sm text-muted-foreground">
            <b className="block text-[15px] font-semibold text-foreground">{(reference === 'lower' ? c.refLower : reference === 'higher' ? c.refHigher : c.refUnknown)[0]}</b>
            {(reference === 'lower' ? c.refLower : reference === 'higher' ? c.refHigher : c.refUnknown)[1]}
          </p>
        </div>
      )}

      <div className="grid grid-cols-5 lg:hidden" role="group" aria-label={c.tabsLabel}>
        {tabs.map(({ key, icon, tone }) => {
          const on = activeTile === key;
          return (
            <button key={key} type="button" aria-pressed={on} onClick={() => setActiveTile(key)} style={{ '--c': `var(--${tone})` } as React.CSSProperties}
              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl py-1 text-[13px] tracking-[-0.02em] ${focusRing} ${on ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
              <span className={`grid size-[50px] place-items-center rounded-full ${done[key] ? `bg-[var(--c)] ${onSolid}` : 'bg-card'} ${on ? 'outline outline-[2.5px] outline-offset-2 outline-foreground' : ''}`}><Icon name={icon} size={22} /></span>
              {c.tabs[key]}
            </button>
          );
        })}
      </div>

      <div className="grid gap-3 lg:grid-cols-12 lg:gap-4">
        {/* Bleeding and pain */}
        <div className={panel('flow', 'bg-[#A3164F] text-white dark:bg-rosa-soft lg:col-span-6')}>
          <div className="flex items-center justify-between gap-2">
            <h3 className={`flex items-center gap-1 ${cardHead}`}>
              {c.flowSectionTitle}
              <InfoTooltip label={c.flowSectionTitle} className="!text-white hover:!bg-white/15">
                <p>{fc.veryHeavyHelp}</p>
                <p>{es ? 'Los coágulos grandes (más que una moneda) o que se repiten ciclo tras ciclo son útiles de comentar en consulta.' : 'Large clots (bigger than a coin) or clots that repeat cycle after cycle are worth mentioning to your doctor.'}</p>
                {tips[lang].spotting.map((p) => <p key={p}>{p}</p>)}
                <p>{es ? 'En el dolor, 0 es sin dolor y 10 el peor que has sentido. Si limita tus actividades o no mejora con el tiempo, coméntalo en consulta.' : 'For pain, 0 is no pain and 10 is the worst you have felt. If it limits your activities or does not improve, mention it to your doctor.'}</p>
              </InfoTooltip>
            </h3>
            {done.flow && <button type="button" onClick={clearBleeding} className={`-my-2 min-h-11 cursor-pointer text-sm font-semibold underline underline-offset-4 ${focusRing} focus-visible:outline-white`}>{c.clearDay}</button>}
          </div>
          <div className="my-auto grid grid-cols-4 items-end" role="group" aria-label={fc.flowTitle}>
            {FLOW_LEVELS.map((f, i) => {
              const on = draft.flow === f;
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => update({ flow: on ? null : f })}
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl pt-1 text-sm leading-[1.15] ${focusRing} focus-visible:outline-white ${on ? 'font-bold' : 'font-medium'}`}>
                  <Icon name="water_drop" size={40 + i * 12} weight={on ? 'fill' : 'light'} />
                  <span className="min-h-[33px]">{fc.flow[f]}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <CheckPill solid on={!!draft.spotting} onChange={(v) => update({ spotting: v })}>{c.spottingShort}</CheckPill>
            <CheckPill solid on={!!draft.clots} onChange={(v) => update({ clots: v })}>{fc.clots}</CheckPill>
          </div>
          <div className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-x-3 text-sm">
            <PainFace pain={draft.pain ?? null} className="row-span-2 size-[52px]" />
            <div className="flex min-h-8 items-center justify-between gap-2 font-semibold">
              <label htmlFor="log-pain">{fc.painTitle}</label>
              <span className="flex items-center gap-3 tabular-nums">
                {draft.pain == null ? fc.painNone : `${draft.pain}/10`}
                {draft.pain != null && <button type="button" onClick={() => update({ pain: null })} aria-label={es ? 'Quitar dolor' : 'Clear pain'} className={`-my-2 min-h-11 cursor-pointer underline underline-offset-4 ${focusRing} focus-visible:outline-white`}>{fc.painClear}</button>}
              </span>
            </div>
            <PainSlider id="log-pain" value={draft.pain ?? null} onChange={(v) => update({ pain: v })}
              className="[&::-webkit-slider-runnable-track]:!bg-white/45 [&::-webkit-slider-thumb]:!bg-white [&::-moz-range-track]:bg-white/45" />
          </div>
          {(draft.flow === 'heavy' || draft.flow === 'very_heavy') && (
            <p className="text-sm text-inherit">{fc.iron}{' '}<Link href="/nutrition?tab=tastes" className="font-semibold underline underline-offset-4">{fc.ironLink}</Link></p>
          )}
        </div>

        {/* Basal temperature */}
        <div className={panel('bbt', 'bg-card lg:col-span-6 lg:row-span-2')}>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h3 className={`flex items-center gap-1 ${cardHead}`}>{c.bbtTitle}<Tip label={c.bbtTitle} paras={[c.bbtHelp, ...tips[lang].bbt, ...tips[lang].disturbed]} /></h3>
            {lastTemp != null && <span className="text-sm text-muted-foreground tabular-nums">{c.tempLast}: {fmtTemp(lastTemp)} °C</span>}
          </div>
          <div className="flex items-center justify-center gap-2">
            <button type="button" aria-label={c.tempMinus} onClick={() => stepTemp(-0.05)} className={roundBtn}><Icon name="remove" size={20} /></button>
            <span className="flex items-baseline gap-1">
              <input
                className="w-[126px] rounded-2xl border-0 bg-transparent p-0 text-center text-[44px] font-semibold leading-tight tracking-[-0.045em] text-foreground tabular-nums placeholder:text-muted-foreground/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                inputMode="decimal" placeholder={es ? '36,5' : '36.5'} aria-label={c.bbtTitle} aria-invalid={tempInvalid} value={tempText}
                onChange={(e) => {
                  const next = e.target.value;
                  const validNext = next.trim() === '' || parseTemperature(next) != null;
                  setTempText(next);
                  setDirty(true);
                  setStatus(validNext ? 'saving' : 'idle');
                }}
              />
              <span className="text-lg font-semibold text-muted-foreground">°C</span>
            </span>
            <button type="button" aria-label={c.tempPlus} onClick={() => stepTemp(0.05)} className={roundBtn}><Icon name="add" size={20} /></button>
          </div>
          {tempInvalid && <p role="alert" className="text-center text-sm font-semibold text-destructive">{c.bbtInvalid}</p>}
          <div className="flex justify-center"><CheckPill on={!!draft.bbtDisturbed} onChange={(v) => update({ bbtDisturbed: v })}>{c.bbtDisturbed}</CheckPill></div>
          <div className="mt-auto flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">{c.chartTitle}</p>
              <button type="button" aria-haspopup="dialog" onClick={() => setShowGuide(true)} className={`min-h-11 cursor-pointer text-sm font-semibold text-vino underline-offset-4 hover:underline ${focusRing}`}>{c.guideBtn}</button>
            </div>
            <BBTChart readings={readings} signs={signs} cycleStart={cycleStart} shift={shift} label={c.chartTitle} copy={chartCopy} ghost={readings.length < 2} />
            <p className="text-sm text-muted-foreground tabular-nums">
              {[
                validCount < BBT_NEEDED && `${c.readingsCount(validCount, BBT_NEEDED)}.`,
                shift && `${c.coverline}: ${fmtTemp(shift.coverline)} °C.`,
                !hormonal && readings.length >= 2 && (pattern === 'shift' ? shift && c.pattern.shift(fmt(shift.ovulationDate)) : c.pattern[pattern]),
                c.chartNote,
              ].filter(Boolean).join(' ')}
            </p>
          </div>
        </div>

        {/* Cervical mucus */}
        <div className={panel('mucus', 'bg-agua-soft lg:col-span-6')}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className={cardHead}>{c.mucusTitle}</h3>
            <span className="text-sm text-muted-foreground">{c.mucusScale}</span>
          </div>
          <div className="my-auto grid grid-cols-5" role="group" aria-label={c.mucusTitle}>
            {MUCUS_ORDER.map((m, i) => {
              const on = draft.cervicalMucus === m;
              return (
                <button key={m} type="button" aria-pressed={on} onClick={() => update({ cervicalMucus: on ? null : m })}
                  className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 text-[13px] leading-[1.15] tracking-[-0.02em] transition-colors ${focusRing} ${on ? 'bg-foreground font-semibold text-background' : 'font-medium text-foreground hover:bg-card/60'}`}>
                  <span className="relative text-agua">
                    <Icon name="drop_simple" size={48} weight="light" />
                    <Icon name="drop_simple" size={48} weight="fill" className="absolute inset-0" style={{ clipPath: `inset(${88 - i * 20}% 0 0 0)` }} />
                  </span>
                  {c.mucus[m]}
                </button>
              );
            })}
          </div>
          {isFertileMucus(draft.cervicalMucus) && <p className="text-sm font-medium text-agua-ink">{c.mucusFertile}</p>}
        </div>

        {/* Tests */}
        <div className={panel('tests', 'bg-verde-soft lg:col-span-6 xl:col-span-7')}>
          <h3 className={`flex items-center gap-1 ${cardHead}`}>{c.testsTitle}<Tip label={c.testsTitle} paras={hormonal ? tips[lang].preg : [...tips[lang].lh, ...tips[lang].preg]} /></h3>
          {!hormonal && (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-semibold text-foreground">{c.lhShort}</p>
              <TestStrip value={draft.lhTest} color="var(--agua)" />
              <Choice label={c.lhTitle} className="bg-card" value={draft.lhTest ?? 'none'} options={[...testLabels]} onChange={(v) => update({ lhTest: testValue(v) })} />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-foreground">{c.pregShort}</p>
            <TestStrip value={draft.pregnancyTest} color="var(--rosa)" />
            <Choice label={c.pregTitle} className="bg-card" value={draft.pregnancyTest ?? 'none'} options={[...testLabels]} onChange={(v) => update({ pregnancyTest: testValue(v) })} />
          </div>
          {draft.pregnancyTest === 'positive' && (
            activePreg ? <p className="text-sm font-semibold text-verde-ink">{c.pregActive}</p> : (
              <div className="flex flex-col items-start gap-3">
                <p className="text-sm text-foreground">{c.pregOffer}</p>
                <button type="button" className={primaryBtn}
                  onClick={async () => { setPregState((await startPregnancy(cycleStart ?? date, date)) ? 'idle' : 'error'); }}>
                  {c.pregActivate}
                </button>
                {pregState === 'error' && <p role="alert" className="text-sm font-medium text-destructive">{c.pregError}</p>}
              </div>
            )
          )}
        </div>

        {/* Intimacy: closed until asked for */}
        <div className={panel('sex', 'bg-[#2A1A22] text-white dark:bg-lila-soft lg:col-span-6 xl:col-span-5')}>
          <div className="flex items-center justify-between gap-3">
            <h3 className={`flex items-center gap-2 ${cardHead}`}><Icon name="lock" size={20} />{c.sexTitle}</h3>
            <button type="button" aria-expanded={sexOpen} onClick={() => setSexOpen((v) => !v)}
              className={`min-h-11 cursor-pointer rounded-full bg-white/15 px-5 text-sm font-semibold transition-colors hover:bg-white/25 ${focusRing} focus-visible:outline-white`}>{sexOpen ? c.hide : c.open}</button>
          </div>
          {sexOpen && (
            <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
              <div className="flex items-center gap-3.5" role="group" aria-label={c.sexCount}>
                <button type="button" aria-label={`${c.sexCount}: -1`} className={onDark} onClick={() => update({ sexCount: Math.max(0, draft.sexCount - 1) })}><Icon name="remove" size={20} /></button>
                <span aria-live="polite" className="min-w-16 text-center text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums">{draft.sexCount} <small className="text-sm font-medium tracking-normal text-inherit">{c.timesUnit(draft.sexCount)}</small></span>
                <button type="button" aria-label={`${c.sexCount}: +1`} className={onDark} onClick={() => update({ sexCount: Math.min(10, draft.sexCount + 1) })}><Icon name="add" size={20} /></button>
              </div>
              {draft.sexCount > 0 && (
                <div className="flex min-w-[240px] flex-1 flex-col gap-1.5 sm:max-w-sm">
                  <p className="text-sm font-semibold text-inherit">{c.protection}</p>
                  <Choice onDark label={c.protection} className="bg-white/15" value={draft.sexProtection}
                    options={[{ id: 'protected', label: c.protected }, { id: 'unprotected', label: c.unprotected }]}
                    onChange={(v) => update({ sexProtection: draft.sexProtection === v ? null : v })} />
                </div>
              )}
            </div>
          )}
          <p className="mt-auto text-sm text-white/85">{c.sexPrivate}</p>
        </div>
      </div>

      {showGuide && (
        <Dialog onClose={() => setShowGuide(false)} title={c.guideBtn} description={c.chartNote}
          footer={<button type="button" onClick={() => setShowGuide(false)} className={`${softBtn} w-full sm:w-auto`}>{c.close}</button>}>
          {([[c.guideHow, c.guideHowItems], [c.guideAlters, c.guideAltersItems]] as const).map(([title, items], i) => (
            <div key={title} className={i ? 'order-2' : ''}>
              <h3 className="mb-1.5 text-base font-semibold text-foreground">{title}</h3>
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">{items.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          ))}
          <div className="order-1">
            <h3 className="mb-1.5 text-base font-semibold text-foreground">{c.guidePattern}</h3>
            <BBTChart readings={[]} signs={[]} cycleStart={null} label={c.guidePattern} copy={chartCopy} ghost compact />
            <p className="text-sm text-muted-foreground">{c.guidePatternText}</p>
          </div>
        </Dialog>
      )}
    </section>
  );
};

export default BodySignsPanel;
