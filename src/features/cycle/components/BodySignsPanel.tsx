'use client';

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
import { FlowFields } from './FlowFields';
import { BBTChart } from './BBTChart';
import { InfoTooltip } from '@/components/ui/InfoTooltip';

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
    tiles: {
      flow: { label: 'Sangrado', empty: 'Sin registrar' },
      bbt: { label: 'Temperatura', empty: 'Opcional' },
      mucus: { label: 'Moco cervical', empty: 'Sin registrar' },
      tests: { label: 'Pruebas', empty: 'Sin registrar' },
      sex: { label: 'Intimidad', empty: 'Privado' },
    },
    flowSectionTitle: 'Sangrado y dolor',
    flowSectionHelp: 'Para los días de regla. El sangrado muy abundante o con coágulos es útil comentarlo en consulta.',
    bleedToday: 'Hoy tengo sangrado',
    bleedThatDay: 'Ese día tuve sangrado',
    spottingTitle: 'Manchado (spotting)',
    spottingHelp: 'Sangrado leve fuera de la regla: unas gotas, rosado o marrón, sin necesitar compresa. No cuenta como regla ni cambia tus predicciones.',
    spottingToggle: 'Tuve manchado este día',
    spottingShort: 'Manchado',
    painShort: 'Dolor',
    bbtTitle: 'Temperatura basal',
    bbtHelp: 'Al despertar, antes de levantarte, a la misma hora y tras al menos 3 horas de sueño. Acepta °C o °F.',
    bbtDisturbed: 'Lectura alterada (dormí poco, enfermedad, alcohol, otra hora)',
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
    timesShort: (n: number) => `${n} ${n === 1 ? 'vez' : 'veces'}`,
    save: 'Guardar signos',
    saving: 'Guardando…',
    saved: 'Guardado',
    savedOffline: 'Guardado sin conexión',
    saveError: 'No pudimos guardar estos signos. Intenta de nuevo.',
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
    guideClose: 'Cerrar guía',
    guideHow: 'Cómo medir',
    guideHowItems: ['Siempre a la misma hora.', 'Antes de levantarte, sin moverte mucho.', 'Tras al menos 3 horas de sueño seguido.'],
    guidePattern: 'Cómo se ve un patrón con ovulación',
    guidePatternText: 'Muestra dos niveles: temperaturas más bajas antes de ovular y unas 0,2 a 0,5 °C más altas después. Con ciclos variables o SOMP, este cambio puede ocurrir más tarde.',
    guideAlters: 'Qué lo altera',
    guideAltersItems: ['Enfermedad o fiebre.', 'Alcohol.', 'Poco sueño o sueño interrumpido.', 'Cambios de horario o de lugar.'],
    guideMore: 'Más sobre los métodos',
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
    tiles: {
      flow: { label: 'Bleeding', empty: 'Not logged' },
      bbt: { label: 'Temperature', empty: 'Optional' },
      mucus: { label: 'Cervical mucus', empty: 'Not logged' },
      tests: { label: 'Tests', empty: 'Not logged' },
      sex: { label: 'Intimacy', empty: 'Private' },
    },
    flowSectionTitle: 'Bleeding and pain',
    flowSectionHelp: 'For period days. Very heavy bleeding or clots are worth mentioning at your appointment.',
    bleedToday: 'I have bleeding today',
    bleedThatDay: 'I had bleeding that day',
    spottingTitle: 'Spotting',
    spottingHelp: 'Light bleeding outside your period: a few drops, pink or brown, no pad needed. It does not count as a period or change your predictions.',
    spottingToggle: 'I had spotting this day',
    spottingShort: 'Spotting',
    painShort: 'Pain',
    bbtTitle: 'Basal body temperature',
    bbtHelp: 'On waking, before getting up, at the same time and after at least 3 hours of sleep. °C or °F.',
    bbtDisturbed: 'Disturbed reading (short sleep, illness, alcohol, different time)',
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
    timesShort: (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`,
    save: 'Save signs',
    saving: 'Saving…',
    saved: 'Saved',
    savedOffline: 'Saved offline',
    saveError: 'Could not save these signs. Try again.',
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
    guideClose: 'Close guide',
    guideHow: 'How to measure',
    guideHowItems: ['Always at the same time.', 'Before getting up, without moving much.', 'After at least 3 hours of continuous sleep.'],
    guidePattern: 'What an ovulatory pattern looks like',
    guidePatternText: 'Two levels: lower temperatures before ovulation and about 0.2 to 0.5 °C higher after. With variable cycles or PMOS, this shift can occur later.',
    guideAlters: 'What alters it',
    guideAltersItems: ['Illness or fever.', 'Alcohol.', 'Little or interrupted sleep.', 'Schedule or location changes.'],
    guideMore: 'More about the methods',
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

const pill = (active: boolean) =>
  `min-h-10 px-4 rounded-full text-sm font-medium border-[1.5px] transition-colors cursor-pointer ${
    active
      ? 'bg-rosa-soft border-rosa text-vino font-semibold'
      : 'bg-card border-transparent text-foreground hover:bg-segmented'
  }`;

const inputClass =
  'w-full min-h-11 rounded-xl border border-border bg-card px-3 text-base sm:text-sm text-foreground placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-ring';

const FERT_MODE_KEY = 'fertility_mode';
const BBT_NEEDED = BBT_LOW_READINGS + BBT_HIGH_READINGS;

const Switch: React.FC<{ on: boolean; onChange: (v: boolean) => void; label: string }> = ({ on, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    onClick={() => onChange(!on)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${on ? 'bg-primary' : 'bg-muted-foreground/40'}`}
  >
    <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white transition-transform ${on ? 'translate-x-5' : ''}`} />
  </button>
);

const Tri: React.FC<{
  value: 'negative' | 'positive' | null | undefined;
  onChange: (v: 'negative' | 'positive' | null) => void;
  labels: { none: string; negative: string; positive: string };
  label: string;
}> = ({ value, onChange, labels, label }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex self-start rounded-full bg-segmented p-1">
    {([[null, labels.none], ['negative', labels.negative], ['positive', labels.positive]] as const).map(([v, text]) => {
      const active = (value ?? null) === v;
      return (
        <button
          key={String(v)}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(v)}
          className={`min-h-10 px-3 sm:px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
            active ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          {text}
        </button>
      );
    })}
  </div>
);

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
  const { signs, signFor, saveSign, error } = useCycleSigns(fromDate);

  const date = selectedDate ?? (initialDate && initialDate <= todayIso ? initialDate : todayIso);
  const [draft, setDraft] = useState<CycleSign>(() => signFor(date));
  const [tempText, setTempText] = useState('');
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'offline' | 'error'>('idle');
  const [activeTile, setActiveTile] = useState<BodySectionKey | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [bleedOpen, setBleedOpen] = useState(false);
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
      setBleedOpen(false);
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

  const flowLabel = {
    light: es ? 'Ligero' : 'Light',
    medium: es ? 'Medio' : 'Medium',
    heavy: es ? 'Abundante' : 'Heavy',
    very_heavy: es ? 'Muy abundante' : 'Very heavy',
  };
  const done: Record<BodySectionKey, boolean> = {
    flow: !!(draft.flow || draft.clots || draft.pain != null || draft.spotting),
    bbt: tempValue != null,
    mucus: !!draft.cervicalMucus,
    tests: !!(draft.lhTest || draft.pregnancyTest),
    sex: draft.sexCount > 0,
  };
  const join = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ') || null;
  const summary: Record<BodySectionKey, string | null> = {
    flow: join([
      draft.flow && flowLabel[draft.flow],
      draft.pain != null && `${c.painShort} ${draft.pain}`,
      draft.clots && (es ? 'Coágulos' : 'Clots'),
      draft.spotting && c.spottingShort,
    ]),
    bbt: tempValue != null ? join([`${fmtTemp(tempValue)} °C`, draft.bbtDisturbed && (es ? 'alterada' : 'disturbed')]) : null,
    mucus: draft.cervicalMucus ? c.mucus[draft.cervicalMucus] : null,
    tests: join([
      !hormonal && draft.lhTest && `LH ${c.lh[draft.lhTest].toLowerCase()}`,
      draft.pregnancyTest && `${es ? 'Embarazo' : 'Pregnancy'} ${c.preg[draft.pregnancyTest].toLowerCase()}`,
    ]),
    sex: draft.sexCount > 0 ? join([c.timesShort(draft.sexCount), draft.sexProtection && c[draft.sexProtection].toLowerCase()]) : null,
  };

  const flowOn = done.flow || bleedOpen;
  const setBleeding = (on: boolean) => {
    if (!on && done.flow) {
      const confirmMsg = es
        ? '¿Quieres desactivar el registro de sangrado y descartar los datos ingresados para este día?'
        : 'Do you want to turn off bleeding and discard the data entered for this day?';
      if (typeof window !== 'undefined' && !window.confirm(confirmMsg)) return;
    }
    setBleedOpen(on);
    if (!on) update({ flow: null, clots: false, pain: null, spotting: false });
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

  const tileConfigs: { key: BodySectionKey; icon: string }[] = [
    { key: 'flow', icon: 'water_drop' },
    { key: 'bbt', icon: 'thermometer' },
    { key: 'mucus', icon: 'opacity' },
    { key: 'tests', icon: 'science' },
    { key: 'sex', icon: 'lock' },
  ];

  return (
    <section className="flex flex-col gap-4" aria-labelledby="log-body-title">
      {/* Header + Mode Segmented Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id="log-body-title" className="text-lg font-semibold text-foreground tracking-[-0.015em]">
            {c.title}
          </h2>
          {status !== 'idle' && (
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
                status === 'error'
                  ? 'bg-destructive/10 text-destructive'
                  : status === 'offline'
                    ? 'bg-durazno-soft text-durazno-ink'
                    : status === 'saved'
                      ? 'bg-verde-soft text-verde-ink'
                      : 'bg-muted text-text-tertiary'
              }`}
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                {status === 'error' ? 'warning' : status === 'offline' ? 'wifi_off' : status === 'saved' ? 'check_circle' : 'sync'}
              </span>
              {status === 'error' ? c.saveError : status === 'offline' ? c.savedOffline : status === 'saved' ? c.saved : c.saving}
            </span>
          )}
        </div>
        {!hormonal && (
          <div className="inline-flex items-center rounded-full bg-segmented p-1 gap-1" role="radiogroup" aria-label={c.title}>
            <button
              type="button"
              role="radio"
              aria-checked={!fertMode && !confirming}
              onClick={() => setMode(false)}
              className={`min-h-10 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                !fertMode && !confirming
                  ? 'bg-foreground text-background font-semibold'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {c.modeTrack}
            </button>
            <div className="inline-flex items-center pr-2">
              <button
                type="button"
                role="radio"
                aria-checked={fertMode || confirming}
                onClick={() => (fertMode ? undefined : setConfirming(true))}
                className={`min-h-10 px-4 rounded-full text-sm font-medium transition-colors cursor-pointer ${
                  fertMode || confirming
                    ? 'bg-foreground text-background font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {c.modeFert}
              </button>
              <InfoTooltip label={c.infoTitle} className="ml-0.5">
                {c.info.map((p, i) => <p key={i}>{p}</p>)}
              </InfoTooltip>
            </div>
          </div>
        )}
      </div>

      {hormonal && (
        <p className="text-sm text-durazno-ink bg-durazno-soft rounded-2xl px-4 py-3">{c.hormonal}</p>
      )}

      {!hormonal && confirming && (
        <div role="alertdialog" aria-label={c.modeConfirmTitle} className="flex flex-col gap-3 rounded-2xl bg-durazno-soft p-4 sm:p-5">
          <p className="text-sm font-semibold text-durazno-ink">{c.modeConfirmTitle}</p>
          <ul className="flex flex-col gap-1.5 text-sm text-foreground list-disc pl-5">
            {c.modeWarn.map((w) => <li key={w}>{w}</li>)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setMode(true)}
              className="px-5 min-h-10 rounded-full bg-primary text-primary-foreground text-sm font-semibold cursor-pointer"
            >
              {c.modeConfirm}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="px-5 min-h-10 rounded-full text-sm font-semibold text-foreground hover:bg-card cursor-pointer"
            >
              {c.modeCancel}
            </button>
          </div>
        </div>
      )}

      {/* 5 Compact Sign Tiles */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
        {tileConfigs.map(({ key, icon }) => {
          const isOpen = activeTile === key;
          const isLogged = done[key];
          const text = summary[key] ?? c.tiles[key].empty;
          return (
            <button
              key={key}
              type="button"
              aria-expanded={isOpen}
              onClick={() => setActiveTile(isOpen ? null : key)}
              className={`min-h-[96px] rounded-2xl p-4 text-left flex flex-col items-start justify-between gap-2 border-[1.5px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                isOpen
                  ? 'bg-rosa-soft border-rosa'
                  : isLogged
                    ? 'bg-card border-rosa/60 hover:border-rosa'
                    : 'bg-muted border-transparent hover:bg-segmented'
              }`}
            >
              <span
                className={`material-symbols-outlined text-[20px] leading-none ${
                  isOpen || isLogged ? 'text-rosa' : 'text-foreground/80'
                }`}
                aria-hidden="true"
              >
                {icon}
              </span>
              <span className="flex flex-col gap-0.5 min-w-0 w-full">
                <span className={`text-sm font-semibold truncate ${isOpen ? 'text-vino' : 'text-foreground'}`}>
                  {c.tiles[key].label}
                </span>
                <span className={`text-xs truncate ${isLogged ? 'text-vino font-medium' : 'text-text-tertiary'}`}>
                  {text}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Inline Fertility Reference Banner when mode is active */}
      {useMode && (
        <div className="flex items-start gap-3 rounded-2xl bg-muted px-4 py-3" role="status">
          <span
            className={`material-symbols-outlined text-[20px] mt-0.5 ${
              reference === 'lower' ? 'text-verde' : reference === 'higher' ? 'text-rosa' : 'text-text-tertiary'
            }`}
            aria-hidden="true"
          >
            {reference === 'lower' ? 'verified' : reference === 'higher' ? 'water_drop' : 'hourglass_empty'}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {(reference === 'lower' ? c.refLower : reference === 'higher' ? c.refHigher : c.refUnknown)[0]}
            </p>
            <p className="text-xs text-muted-foreground">
              {(reference === 'lower' ? c.refLower : reference === 'higher' ? c.refHigher : c.refUnknown)[1]}
            </p>
          </div>
        </div>
      )}

      {/* Inline Editor Drawer */}
      {activeTile && (
        <div className="rounded-2xl bg-muted border border-border p-4 sm:p-5 flex flex-col gap-4">
          {activeTile === 'flow' && (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-foreground">{c.flowSectionTitle}</h3>
                  <p className="text-xs text-muted-foreground mt-0.5">{c.flowSectionHelp}</p>
                </div>
                <Switch on={flowOn} onChange={setBleeding} label={date === todayIso ? c.bleedToday : c.bleedThatDay} />
              </div>
              {flowOn && (
                <>
                  <FlowFields lang={lang} value={draft} onChange={update} />
                  <div className="flex flex-col gap-2 border-t border-border-separator pt-3">
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-1">
                      {c.spottingTitle}
                      <Tip label={c.spottingTitle} paras={tips[lang].spotting} />
                    </h4>
                    <label className="flex items-center gap-3 min-h-10 text-sm font-medium text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={draft.spotting}
                        onChange={(e) => update({ spotting: e.target.checked })}
                      />
                      {c.spottingToggle}
                    </label>
                  </div>
                </>
              )}
            </>
          )}

          {activeTile === 'bbt' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-base font-semibold text-foreground">{c.bbtTitle}</h3>
                  <Tip label={c.bbtTitle} paras={tips[lang].bbt} />
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide((v) => !v)}
                  aria-expanded={showGuide}
                  className="min-h-10 px-3 rounded-full text-sm font-medium text-vino hover:bg-rosa-soft flex items-center gap-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">help</span>
                  {showGuide ? c.guideClose : c.guideBtn}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">{c.bbtHelp}</p>
              <div className="flex flex-wrap items-center gap-3">
                <span className="flex items-center gap-1.5">
                  <input
                    className={`${inputClass} tabular-nums w-24 min-h-10 text-center`}
                    inputMode="decimal"
                    placeholder="36,__"
                    aria-label={c.bbtTitle}
                    value={tempText}
                    onChange={(e) => {
                      const next = e.target.value;
                      const validNext = next.trim() === '' || parseTemperature(next) != null;
                      setTempText(next);
                      setDirty(true);
                      setStatus(validNext ? 'saving' : 'idle');
                    }}
                    aria-invalid={tempInvalid}
                  />
                  <span className="text-sm font-semibold text-muted-foreground">°C</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={c.tempMinus}
                    onClick={() => stepTemp(-0.05)}
                    className="size-10 rounded-full border border-border-separator bg-card hover:bg-segmented flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">remove</span>
                  </button>
                  <button
                    type="button"
                    aria-label={c.tempPlus}
                    onClick={() => stepTemp(0.05)}
                    className="size-10 rounded-full border border-border-separator bg-card hover:bg-segmented flex items-center justify-center cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                  </button>
                </div>
                {lastTemp != null && (
                  <p className="text-xs text-muted-foreground tabular-nums">{c.tempLast}: {fmtTemp(lastTemp)} °C</p>
                )}
              </div>
              <label className="flex items-center gap-2.5 min-h-10 text-sm text-muted-foreground cursor-pointer">
                <input
                  type="checkbox"
                  className="size-4 accent-primary shrink-0"
                  checked={draft.bbtDisturbed}
                  onChange={(e) => update({ bbtDisturbed: e.target.checked })}
                />
                <span>{c.bbtDisturbed}</span>
                <Tip label={c.bbtDisturbed} paras={tips[lang].disturbed} />
              </label>
              {tempInvalid && <p className="text-sm font-semibold text-destructive">{c.bbtInvalid}</p>}

              <div className="rounded-2xl bg-card border border-border p-4 flex flex-col gap-3">
                <p className="text-sm font-semibold text-foreground">{c.chartTitle}</p>
                <BBTChart
                  readings={readings}
                  signs={signs}
                  cycleStart={cycleStart}
                  shift={shift}
                  label={c.chartTitle}
                  copy={chartCopy}
                  ghost={readings.length < 2}
                />
                {validCount < BBT_NEEDED && (
                  <p className="text-xs font-medium text-muted-foreground tabular-nums">
                    {c.readingsCount(validCount, BBT_NEEDED)}
                  </p>
                )}
                {shift && (
                  <p className="text-xs text-foreground tabular-nums">{c.coverline}: {shift.coverline.toFixed(2)} °C</p>
                )}
                {!hormonal && readings.length >= 2 && (
                  <p className={`text-xs ${pattern === 'monophasic' ? 'text-durazno-ink' : 'text-muted-foreground'}`}>
                    {pattern === 'shift' && shift ? c.pattern.shift(fmt(shift.ovulationDate)) : pattern === 'shift' ? '' : c.pattern[pattern]}
                  </p>
                )}
                <p className="text-xs text-text-tertiary">{c.chartNote}</p>
              </div>

              {showGuide && (
                <div className="rounded-2xl bg-card border border-border p-4 flex flex-col gap-3">
                  <div>
                    <h4 className="text-sm font-semibold text-foreground mb-1">{c.guideHow}</h4>
                    <ul className="list-disc pl-5 text-xs text-muted-foreground flex flex-col gap-1">
                      {c.guideHowItems.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-foreground mb-1">{c.guidePattern}</h4>
                    <BBTChart readings={[]} signs={[]} cycleStart={null} label={c.guidePattern} copy={chartCopy} ghost compact />
                    <p className="text-xs text-muted-foreground">{c.guidePatternText}</p>
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-foreground mb-1">{c.guideAlters}</h4>
                    <ul className="list-disc pl-5 text-xs text-muted-foreground flex flex-col gap-1">
                      {c.guideAltersItems.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                  </div>
                </div>
              )}
            </>
          )}

          {activeTile === 'mucus' && (
            <>
              <h3 className="text-base font-semibold text-foreground">{c.mucusTitle}</h3>
              <div className="flex flex-wrap gap-2">
                {MUCUS_ORDER.map((m, i) => {
                  const active = draft.cervicalMucus === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      className={`${pill(active)} inline-flex items-center gap-1.5`}
                      onClick={() => update({ cervicalMucus: active ? null : m })}
                    >
                      <span className="flex" aria-hidden="true">
                        {Array.from({ length: i + 1 }, (_, k) => (
                          <span key={k} className="material-symbols-outlined text-[14px] -mx-px">water_drop</span>
                        ))}
                      </span>
                      {c.mucus[m]}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-text-tertiary">{c.mucusScale}</p>
              {isFertileMucus(draft.cervicalMucus) && (
                <p className="text-sm font-medium text-vino">{c.mucusFertile}</p>
              )}
            </>
          )}

          {activeTile === 'tests' && (
            <>
              <h3 className="text-base font-semibold text-foreground">{c.testsTitle}</h3>
              <div className={`grid grid-cols-1 gap-5 ${hormonal ? '' : 'md:grid-cols-2'}`}>
                {!hormonal && (
                  <div className="flex flex-col gap-2">
                    <h4 className="text-sm font-semibold text-foreground flex items-center gap-1">
                      {c.lhTitle}
                      <Tip label={c.lhTitle} paras={tips[lang].lh} />
                    </h4>
                    <Tri
                      label={c.lhTitle}
                      value={draft.lhTest}
                      onChange={(v) => update({ lhTest: v })}
                      labels={{ none: c.notDone, ...c.lh }}
                    />
                  </div>
                )}
                <div className="flex flex-col gap-2">
                  <h4 className="text-sm font-semibold text-foreground flex items-center gap-1">
                    {c.pregTitle}
                    <Tip label={c.pregTitle} paras={tips[lang].preg} />
                  </h4>
                  <Tri
                    label={c.pregTitle}
                    value={draft.pregnancyTest}
                    onChange={(v) => update({ pregnancyTest: v })}
                    labels={{ none: c.notDone, ...c.preg }}
                  />
                </div>
              </div>
              {draft.pregnancyTest === 'positive' && (
                activePreg ? (
                  <p className="text-sm font-semibold text-durazno-ink">{c.pregActive}</p>
                ) : (
                  <div className="flex flex-col gap-3 rounded-2xl bg-card p-4 border border-border">
                    <p className="text-sm text-foreground">{c.pregOffer}</p>
                    <button
                      type="button"
                      className="self-start px-5 min-h-10 rounded-full bg-primary text-primary-foreground text-sm font-semibold cursor-pointer"
                      onClick={async () => {
                        setPregState((await startPregnancy(cycleStart ?? date, date)) ? 'idle' : 'error');
                      }}
                    >
                      {c.pregActivate}
                    </button>
                    {pregState === 'error' && <p role="alert" className="text-sm text-destructive">{c.pregError}</p>}
                  </div>
                )
              )}
            </>
          )}

          {activeTile === 'sex' && (
            <>
              <div>
                <h3 className="text-base font-semibold text-foreground">{c.sexTitle}</h3>
                <p className="text-xs text-muted-foreground mt-0.5">{c.sexPrivate}</p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{c.sexCount}</span>
                  <button
                    type="button"
                    aria-label={`${c.sexCount}: -1`}
                    className="size-10 rounded-full border border-border-separator bg-card hover:bg-segmented flex items-center justify-center cursor-pointer"
                    onClick={() => update({ sexCount: Math.max(0, draft.sexCount - 1) })}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">remove</span>
                  </button>
                  <span className="w-8 text-center text-base font-semibold text-foreground tabular-nums" aria-live="polite">
                    {draft.sexCount}
                  </span>
                  <button
                    type="button"
                    aria-label={`${c.sexCount}: +1`}
                    className="size-10 rounded-full border border-border-separator bg-card hover:bg-segmented flex items-center justify-center cursor-pointer"
                    onClick={() => update({ sexCount: Math.min(10, draft.sexCount + 1) })}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
                  </button>
                </div>
                {draft.sexCount > 0 && (
                  <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={c.protection}>
                    <span className="text-sm font-semibold text-foreground">{c.protection}</span>
                    {(['protected', 'unprotected'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        role="radio"
                        aria-checked={draft.sexProtection === p}
                        className={pill(draft.sexProtection === p)}
                        onClick={() => update({ sexProtection: draft.sexProtection === p ? null : p })}
                      >
                        {c[p]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Drawer footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-separator pt-3">
            {(status === 'error' || error) && status !== 'saved' ? (
              <p className="text-xs font-medium text-destructive" role="alert">{c.saveError}</p>
            ) : (
              <span className="text-xs text-text-tertiary">
                {status === 'saved'
                  ? c.saved
                  : status === 'offline'
                    ? c.savedOffline
                    : status === 'saving'
                      ? c.saving
                      : dirty
                        ? (es ? 'Cambios sin guardar' : 'Unsaved changes')
                        : ''}
              </span>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => setActiveTile(null)}
                className="min-h-10 px-4 rounded-full text-sm font-medium text-muted-foreground hover:bg-card cursor-pointer"
              >
                {c.close}
              </button>
              <button
                type="button"
                onClick={() => void onSave()}
                disabled={status === 'saving' || tempInvalid || !dirty}
                className="min-h-10 px-5 rounded-full bg-primary hover:bg-primary-hover text-primary-foreground text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {status === 'saving' ? c.saving : c.save}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default BodySignsPanel;
