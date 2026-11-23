'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { addDays, parseLocalDate, toISODate } from '@/lib/cycle/cycleEngine';
import {
  BBT_HIGH_READINGS, BBT_LOW_READINGS, bbtPattern, detectTemperatureShift, fertilityReference, isEmptySign, isFertileMucus, MUCUS_ORDER, parseTemperature, readingsInCycle,
  type CervicalMucus, type CycleSign,
} from '@/lib/cycle/fertilitySigns';
import { useCycleSigns } from '@/hooks/useCycleSigns';
import { usePregnancies } from '@/hooks/usePregnancies';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { FlowFields } from './FlowFields';
import { BBTChart } from './BBTChart';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { Sprig } from '@/components/ui/Botanical';

type Lang = 'es' | 'en';

const copy = {
  es: {
    date: 'Día', today: 'Hoy',
    flowSectionTitle: 'Sangrado y dolor',
    flowSectionHelp: 'Para los días de regla. El sangrado muy abundante o con coágulos es útil comentarlo en consulta.',
    testsTitle: 'Pruebas',
    spottingTitle: 'Manchado (spotting)',
    spottingHelp: 'Sangrado leve fuera de la regla: unas gotas, rosado o marrón, sin necesitar compresa. No cuenta como regla ni cambia tus predicciones.',
    spottingToggle: 'Tuve manchado este día',
    bbtTitle: 'Temperatura basal',
    bbtHelp: 'Al despertar, antes de levantarte, a la misma hora y tras al menos 3 horas de sueño. Acepta °C o °F.',
    bbtDisturbed: 'Lectura alterada (dormí poco, enfermedad, alcohol, otra hora)',
    bbtInvalid: 'Escribe una temperatura entre 34 y 40 °C.',
    mucusTitle: 'Flujo cervical',
    mucus: { dry: 'Seco', sticky: 'Pegajoso', creamy: 'Cremoso', watery: 'Acuoso', eggwhite: 'Clara de huevo' } as Record<CervicalMucus, string>,
    mucusFertile: 'Flujo de tipo fértil: la ovulación suele estar cerca.',
    lhTitle: 'Prueba de ovulación (LH)',
    lhHelp: 'Si usas tiras de LH, anota el resultado. Con PMOS pueden dar positivos falsos porque la LH suele estar alta; la temperatura confirma si de verdad ovulaste.',
    lh: { negative: 'Negativa', positive: 'Positiva' },
    pregTitle: 'Prueba de embarazo',
    pregHelp: 'Anota el resultado si te hiciste una prueba. Con un positivo, confírmalo con tu médica.',
    preg: { negative: 'Negativa', positive: 'Positiva' },
    pregOffer: 'Puedes activar el modo embarazo: se pausan la predicción de regla, la ventana fértil y las alertas de retraso.',
    pregActivate: 'Activar modo embarazo', pregActive: 'Modo embarazo activado. Puedes salir desde el Inicio.', pregError: 'No se pudo activar. Inténtalo de nuevo.',
    sexTitle: 'Relaciones sexuales',
    sexCount: 'Veces', protection: 'Protección',
    protected: 'Con protección', unprotected: 'Sin protección',
    sexPrivate: 'Solo tú puedes ver este dato. No se incluye en informes ni en el asistente.',
    notes: 'Nota (opcional)',
    save: 'Guardar día', saving: 'Guardando…', saved: 'Día guardado',
    saveError: 'No pudimos guardar los datos de hoy. Comprueba tu conexión o intenta nuevamente en unos momentos.',
    chartTitle: 'Tu temperatura en este ciclo',
    chartEmpty: 'Registra tu temperatura varios días seguidos para ver la gráfica.',
    pattern: {
      notEnough: 'Hacen falta al menos 9 lecturas válidas para buscar el cambio de temperatura.',
      waiting: 'Todavía no se ve una subida sostenida. Sigue registrando a diario.',
      shift: (d: string) => `Subida sostenida detectada: la ovulación probablemente ocurrió alrededor del ${d}. Esto se confirma después de ovular, no la predice.`,
      monophasic: 'Tu temperatura no ha mostrado una subida sostenida en este ciclo. Con PMOS esto puede ocurrir en ciclos más largos o sin ovulación. Si se repite con frecuencia, coméntalo con tu médica.',
    },
    coverline: 'Línea base',
    hormonal: 'Con anticoncepción hormonal no hay ovulación natural, así que la temperatura basal y el flujo no reflejan tu fertilidad.',
    infoTitle: 'Sobre la temperatura basal y los métodos de fertilidad',
    info: [
      'Tras la ovulación, la progesterona sube tu temperatura en reposo unos 0,2–0,5 °C hasta la siguiente regla. Por eso la temperatura confirma la ovulación después de que ocurre; no sirve para anticiparla.',
      'La regla de "3 sobre 6" que usa la app: tres temperaturas seguidas por encima de las seis anteriores, la tercera al menos 0,2 °C más alta.',
      'Algunas personas usan métodos basados en la conciencia de la fertilidad para evitar embarazos. El método sintotérmico combina temperatura y flujo cervical: con uso perfecto y formación tiene alrededor de 0,4 embarazos por cada 100 mujeres al año, pero con uso típico la tasa sube a entre 2 y 23. La temperatura sola es menos fiable.',
      'Con PMOS estos métodos requieren más paciencia: la ovulación puede tardar más en llegar o no ocurrir, el flujo fértil puede aparecer en varias ocasiones y las tiras de LH pueden dar positivos engañosos.',
      'Esta información es solo de referencia. La app no es un método anticonceptivo. Para usar cualquier método para evitar o buscar un embarazo, hazlo con el acompañamiento de tu médica o de una instructora certificada.',
    ],
  },
  en: {
    date: 'Day', today: 'Today',
    flowSectionTitle: 'Bleeding and pain',
    flowSectionHelp: 'For period days. Very heavy bleeding or clots are worth mentioning at your appointment.',
    testsTitle: 'Tests',
    spottingTitle: 'Spotting',
    spottingHelp: 'Light bleeding outside your period: a few drops, pink or brown, no pad needed. It does not count as a period or change your predictions.',
    spottingToggle: 'I had spotting this day',
    bbtTitle: 'Basal body temperature',
    bbtHelp: 'On waking, before getting up, at the same time and after at least 3 hours of sleep. °C or °F.',
    bbtDisturbed: 'Disturbed reading (short sleep, illness, alcohol, different time)',
    bbtInvalid: 'Enter a temperature between 34 and 40 °C.',
    mucusTitle: 'Cervical mucus',
    mucus: { dry: 'Dry', sticky: 'Sticky', creamy: 'Creamy', watery: 'Watery', eggwhite: 'Egg white' } as Record<CervicalMucus, string>,
    mucusFertile: 'Fertile-type mucus: ovulation is usually close.',
    lhTitle: 'Ovulation test (LH)',
    lhHelp: 'If you use LH strips, log the result. With PMOS they can give false positives because LH is often high; temperature confirms whether you really ovulated.',
    lh: { negative: 'Negative', positive: 'Positive' },
    pregTitle: 'Pregnancy test',
    pregHelp: 'Log the result if you took a test. If it is positive, confirm it with your doctor.',
    preg: { negative: 'Negative', positive: 'Positive' },
    pregOffer: 'You can turn on pregnancy mode: period prediction, fertile window and late-period alerts are paused.',
    pregActivate: 'Turn on pregnancy mode', pregActive: 'Pregnancy mode is on. You can leave it from Home.', pregError: 'Could not turn it on. Try again.',
    sexTitle: 'Sexual activity',
    sexCount: 'Times', protection: 'Protection',
    protected: 'Protected', unprotected: 'Unprotected',
    sexPrivate: 'Only you can see this. It is not included in reports or the assistant.',
    notes: 'Note (optional)',
    save: 'Save day', saving: 'Saving…', saved: 'Day saved',
    saveError: 'Could not save today’s data. Please check your connection or try again in a few moments.',
    chartTitle: 'Your temperature this cycle',
    chartEmpty: 'Log your temperature several days in a row to see the chart.',
    pattern: {
      notEnough: 'At least 9 valid readings are needed to look for the temperature shift.',
      waiting: 'No sustained rise yet. Keep logging every day.',
      shift: (d: string) => `Sustained rise detected: ovulation probably happened around ${d}. This confirms ovulation afterwards, it does not predict it.`,
      monophasic: 'Your temperature has not shown a sustained rise this cycle. With PMOS this can happen in longer or anovulatory cycles. If it keeps happening, mention it to your doctor.',
    },
    coverline: 'Coverline',
    hormonal: 'With hormonal contraception there is no natural ovulation, so basal temperature and mucus do not reflect your fertility.',
    infoTitle: 'About basal temperature and fertility awareness',
    info: [
      'After ovulation, progesterone raises your resting temperature by about 0.2–0.5 °C until the next period. So temperature confirms ovulation after it happens; it cannot predict it.',
      'The "3 over 6" rule used here: three readings in a row above the previous six, the third at least 0.2 °C higher.',
      'Some people use fertility awareness methods to avoid pregnancy. The symptothermal method combines temperature and cervical mucus: with perfect use and training it has about 0.4 pregnancies per 100 women a year, but with typical use the rate is between 2 and 23. Temperature alone is less reliable.',
      'With PMOS these methods are harder: ovulation can be late or absent, fertile mucus can appear several times and LH strips give false positives.',
      'This is reference information only. The app is not a contraceptive method. To use any method to avoid or achieve pregnancy, do it with your doctor or a certified instructor.',
    ],
  },
};

// Longer explanations shown in "?" tooltips, so the form itself stays short.
const tips = {
  es: {
    spotting: ['Manchado es sangrado leve fuera de la regla: unas gotas, rosado o marrón, sin necesitar compresa. No cuenta como regla ni cambia tus predicciones.', 'Puede aparecer en la ovulación, antes de la regla o al empezar o cambiar un anticonceptivo. Si es frecuente o abundante, coméntalo en consulta.'],
    bbt: ['Tras ovular, la progesterona sube tu temperatura en reposo unos 0,2 a 0,5 °C hasta la siguiente regla.', 'Por eso la temperatura confirma la ovulación después de que ocurre; no la predice. Mide a la misma hora, antes de levantarte.'],
    disturbed: ['Marca la lectura si dormiste poco, estuviste enferma, tomaste alcohol o mediste a otra hora. En la gráfica se muestra con un círculo vacío.'],
    mucus: ['Obsérvalo al limpiarte, a lo largo del día. Seco o pegajoso suele ser menos fértil; cremoso, acuoso o clara de huevo se asocia a días más fértiles.', 'Con PMOS el moco fértil puede aparecer varias veces en un ciclo sin que haya ovulación.'],
    lh: ['Las tiras miden la hormona LH, que sube justo antes de ovular. Con PMOS la LH suele estar alta, así que pueden dar positivos falsos.', 'La temperatura confirma si de verdad ovulaste.'],
    preg: ['Anota el resultado si te hiciste una prueba. Con un positivo, confírmalo con tu médica o médico.'],
  },
  en: {
    spotting: ['Spotting is light bleeding outside your period: a few drops, pink or brown, no pad needed. It does not count as a period or change your predictions.', 'It can happen around ovulation, before a period, or when starting or changing contraception. If it is frequent or heavy, mention it to your doctor.'],
    bbt: ['After ovulation, progesterone raises your resting temperature by about 0.2 to 0.5 °C until the next period.', 'So temperature confirms ovulation after it happens; it does not predict it. Measure at the same time, before getting up.'],
    disturbed: ['Mark the reading if you slept little, were ill, had alcohol or measured at a different time. It shows as an empty circle on the chart.'],
    mucus: ['Check it when you wipe, through the day. Dry or sticky is usually less fertile; creamy, watery or egg-white is linked to more fertile days.', 'With PMOS fertile mucus can appear several times in a cycle without ovulation.'],
    lh: ['LH strips measure the hormone that rises just before ovulation. With PMOS LH is often high, so they can give false positives.', 'Temperature confirms whether you really ovulated.'],
    preg: ['Log the result if you took a test. If it is positive, confirm it with your doctor.'],
  },
};

// Newer strings; they override the same keys in `copy`.
const extra = {
  es: {
    protected: 'Preservativo', unprotected: 'Ninguna',
    notDone: 'No hecho',
    lh: { negative: 'Negativo', positive: 'Positivo' },
    preg: { negative: 'Negativo', positive: 'Positivo' },
    unlogged: 'Sin registrar',
    progress: (n: number, today: boolean) => `${n}/5 registrado ${today ? 'hoy' : 'este día'}`,
    bleedToday: 'Hoy tengo sangrado', bleedThatDay: 'Ese día tuve sangrado',
    spottingShort: 'Manchado', painShort: 'Dolor',
    weekPrev: 'Semana anterior', weekNext: 'Semana siguiente',
    weekdays: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
    tempMinus: 'Bajar 0,05 °C', tempPlus: 'Subir 0,05 °C', tempLast: 'Última lectura',
    mucusScale: 'De menos a más fértil',
    timesShort: (n: number) => `${n} ${n === 1 ? 'vez' : 'veces'}`,
    notesShort: 'Nota',
    modeTitle: 'Modo', modeTrack: 'Solo seguimiento', modeFert: 'Uso como método de fertilidad',
    modeConfirmTitle: 'Antes de activar este modo',
    modeWarn: [
      'La temperatura solo confirma la ovulación después de que ocurrió, así que sola no sirve para los días previos.',
      'La fiabilidad depende mucho de medir bien y todos los días.',
      'Enfermedad, alcohol, poco sueño o cambios de horario alteran la lectura.',
      'No sustituye la orientación de un profesional o de una instructora certificada en el método.',
    ],
    modeConfirm: 'Entiendo que es solo una referencia', modeCancel: 'Cancelar',
    refLower: ['Cambio de temperatura confirmado', 'Días con menor probabilidad de fertilidad (referencia). No es una garantía.'],
    refHigher: ['Flujo de tipo fértil', 'Días con mayor probabilidad de fertilidad.'],
    refUnknown: ['Aún sin cambio confirmado', 'Todavía no se identifican días de menor probabilidad de fertilidad.'],
    modeTrackHelp: 'Registra sin interpretar.', modeFertHelp: 'Muestra una ventana de referencia.',
    todayBtn: 'Hoy', tempShort: 'Temperatura', cycleDayCard: (d: number) => `Día ${d} del ciclo`, phaseCard: 'Fase estimada', toggleBleed: 'Sangrado',
    chartNote: 'Referencia orientativa. No la uses como único método anticonceptivo.',
    readingsCount: (n: number, total: number) => `${n} de ${total} lecturas`,
    chartExample: 'Ejemplo de referencia', chartDay: 'Día del ciclo', chartLh: 'LH positiva', chartBleeding: 'Sangrado', chartOv: 'Cambio confirmado', chartDisturbed: 'Alterada',
    guideBtn: 'Cómo leerlo', guideClose: 'Cerrar guía',
    guideHow: 'Cómo medir', guideHowItems: ['Siempre a la misma hora.', 'Antes de levantarte, sin moverte mucho.', 'Tras al menos 3 horas de sueño seguido.'],
    guidePattern: 'Cómo se ve un patrón con ovulación', guidePatternText: 'Muestra dos niveles: temperaturas más bajas antes de ovular y unas 0,2 a 0,5 °C más altas después. Con ciclos variables o PMOS, este cambio puede ocurrir más tarde.',
    guideAlters: 'Qué lo altera', guideAltersItems: ['Enfermedad o fiebre.', 'Alcohol.', 'Poco sueño o sueño interrumpido.', 'Cambios de horario o de lugar.'],
    guideMore: 'Más sobre los métodos',
  },
  en: {
    protected: 'Condom', unprotected: 'None',
    notDone: 'Not done',
    lh: { negative: 'Negative', positive: 'Positive' },
    preg: { negative: 'Negative', positive: 'Positive' },
    unlogged: 'Not logged',
    progress: (n: number, today: boolean) => `${n}/5 logged ${today ? 'today' : 'this day'}`,
    bleedToday: 'I have bleeding today', bleedThatDay: 'I had bleeding that day',
    spottingShort: 'Spotting', painShort: 'Pain',
    weekPrev: 'Previous week', weekNext: 'Next week',
    weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
    tempMinus: 'Lower by 0.05 °C', tempPlus: 'Raise by 0.05 °C', tempLast: 'Last reading',
    mucusScale: 'From less to more fertile',
    timesShort: (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`,
    notesShort: 'Note',
    modeTitle: 'Mode', modeTrack: 'Tracking only', modeFert: 'Use as a fertility method',
    modeConfirmTitle: 'Before turning this mode on',
    modeWarn: [
      'Temperature only confirms ovulation after it happened, so on its own it says nothing about the days before.',
      'Reliability depends a lot on measuring correctly every day.',
      'Illness, alcohol, little sleep or schedule changes alter the reading.',
      'It does not replace advice from a professional or a certified instructor in the method.',
    ],
    modeConfirm: 'I understand it is only a reference', modeCancel: 'Cancel',
    refLower: ['Temperature shift confirmed', 'Days with lower fertility probability (reference). It is not a guarantee.'],
    refHigher: ['Fertile-type mucus', 'Days with higher fertility probability.'],
    refUnknown: ['No confirmed shift yet', 'No days with lower fertility probability can be identified yet.'],
    modeTrackHelp: 'Logs without interpreting.', modeFertHelp: 'Shows a reference window.',
    todayBtn: 'Today', tempShort: 'Temperature', cycleDayCard: (d: number) => `Cycle day ${d}`, phaseCard: 'Estimated phase', toggleBleed: 'Bleeding',
    chartNote: 'Guiding reference. Do not use it as your only contraceptive method.',
    readingsCount: (n: number, total: number) => `${n} of ${total} readings`,
    chartExample: 'Reference example', chartDay: 'Cycle day', chartLh: 'LH positive', chartBleeding: 'Bleeding', chartOv: 'Confirmed shift', chartDisturbed: 'Disturbed',
    guideBtn: 'How to read it', guideClose: 'Close guide',
    guideHow: 'How to measure', guideHowItems: ['Always at the same time.', 'Before getting up, without moving much.', 'After at least 3 hours of continuous sleep.'],
    guidePattern: 'What an ovulatory pattern looks like', guidePatternText: 'Two levels: lower temperatures before ovulation and about 0.2 to 0.5 °C higher after. With variable cycles or PMOS, this shift can occur later.',
    guideAlters: 'What alters it', guideAltersItems: ['Illness or fever.', 'Alcohol.', 'Little or interrupted sleep.', 'Schedule or location changes.'],
    guideMore: 'More about the methods',
  },
};

const Tip: React.FC<{ label: string; paras: string[]; className?: string }> = ({ label, paras, className }) => (
  <InfoTooltip label={label} className={className}>{paras.map((p, i) => <p key={i}>{p}</p>)}</InfoTooltip>
);
const chip = (active: boolean) =>
  `min-h-11 sm:min-h-10 px-4 rounded-full text-sm font-semibold border transition-colors cursor-pointer ${
    active ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary/50 text-foreground border-transparent hover:bg-secondary'
  }`;

const inputClass =
  'w-full min-h-11 rounded-xl border border-border bg-background px-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40';

const FERT_MODE_KEY = 'fertility_mode';
const SECTIONS = ['flow', 'bbt', 'mucus', 'tests', 'sex'] as const;
type SectionKey = (typeof SECTIONS)[number];
const BBT_NEEDED = BBT_LOW_READINGS + BBT_HIGH_READINGS;

/** Collapsible switch used by the bleeding row. */
const Switch: React.FC<{ on: boolean; onChange: (v: boolean) => void; label: string }> = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
    className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${on ? 'bg-primary' : 'bg-muted-foreground/40'}`}>
    <span className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
  </button>
);

/** Section that shows a one-line summary while closed. Tip and chevron always take the same columns. */
const Collapsible: React.FC<{
  id: string; icon: string; title: string; summary: string | null; unlogged: string; open: boolean; onToggle: () => void;
  help?: string; tip?: React.ReactNode; trailing?: React.ReactNode; children: React.ReactNode;
}> = ({ id, icon, title, summary, unlogged, open, onToggle, help, tip, trailing, children }) => (
  <section>
    <div className="flex items-center gap-1 pr-2 sm:pr-3">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={`body-sec-${id}`}
        className="flex-1 min-w-0 flex items-center gap-3 p-4 sm:p-5 min-h-16 text-left cursor-pointer">
        <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">{icon}</span>
        <span className="flex-1 min-w-0 flex flex-col">
          <span className="text-foreground text-base font-semibold">{title}</span>
          <span className={`text-sm truncate ${summary ? 'text-foreground' : 'text-muted-foreground'}`}>{summary ?? unlogged}</span>
        </span>
      </button>
      {trailing}
      <span className="w-10 shrink-0 flex justify-center">{tip}</span>
      <button type="button" tabIndex={-1} aria-hidden="true" onClick={onToggle} className="w-10 h-10 shrink-0 flex items-center justify-center text-muted-foreground cursor-pointer">
        <span className="material-symbols-outlined">{open ? 'expand_less' : 'expand_more'}</span>
      </button>
    </div>
    {open && (
      <div id={`body-sec-${id}`} className="px-4 sm:px-5 pb-5 flex flex-col gap-4">
        {help && <p className="text-sm text-muted-foreground leading-relaxed max-w-[65ch]">{help}</p>}
        {children}
      </div>
    )}
  </section>
);

/** Not done / negative / positive as one control. `null` means not done. */
const Tri: React.FC<{ value: 'negative' | 'positive' | null | undefined; onChange: (v: 'negative' | 'positive' | null) => void; labels: { none: string; negative: string; positive: string }; label: string }> = ({ value, onChange, labels, label }) => (
  <div role="radiogroup" aria-label={label} className="inline-flex self-start rounded-full bg-secondary/50 p-1">
    {([[null, labels.none], ['negative', labels.negative], ['positive', labels.positive]] as const).map(([v, text]) => {
      const active = (value ?? null) === v;
      return (
        <button key={String(v)} type="button" role="radio" aria-checked={active} onClick={() => onChange(v)}
          className={`min-h-10 px-3 sm:px-4 rounded-full text-sm font-semibold transition-colors cursor-pointer ${active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-secondary'}`}>
          {text}
        </button>
      );
    })}
  </div>
);

interface Props {
  lang: Lang;
  /** First day of the current cycle (YYYY-MM-DD), used to scope the temperature chart. */
  cycleStart: string | null;
  hormonal: boolean;
  initialDate?: string;
  userId: string | null;
  cycleDay?: number | null;
  phaseName?: string | null;
}

const BodySignsPanel: React.FC<Props> = ({ lang, cycleStart, hormonal, initialDate, userId, cycleDay, phaseName }) => {
  const es = lang === 'es';
  const c = { ...copy[lang], ...extra[lang] };
  const todayIso = toISODate(new Date());
  const fromDate = useMemo(() => {
    const ninety = toISODate(addDays(new Date(), -90));
    return cycleStart && cycleStart < ninety ? cycleStart : ninety;
  }, [cycleStart]);
  const { signs, signFor, saveSign, error } = useCycleSigns(fromDate);

  const [date, setDate] = useState(initialDate && initialDate <= todayIso ? initialDate : todayIso);
  const [draft, setDraft] = useState<CycleSign>(() => signFor(date));
  const [tempText, setTempText] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [showGuide, setShowGuide] = useState(false);
  const [open, setOpen] = useState<Record<SectionKey, boolean>>({ flow: false, bbt: true, mucus: false, tests: false, sex: false });
  const [bleedOpen, setBleedOpen] = useState(false);
  const [fertMode, setFertMode] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { active: activePreg, start: startPregnancy } = usePregnancies();
  const [pregState, setPregState] = useState<'idle' | 'error'>('idle');

  useEffect(() => { setFertMode(readUserJson(userId, FERT_MODE_KEY) === true); }, [userId]);
  const setMode = (on: boolean) => { setFertMode(on); setConfirming(false); writeUserJson(userId, FERT_MODE_KEY, on); };

  // Reload the form when the day changes or the saved data arrives.
  useEffect(() => {
    const s = signFor(date);
    setDraft(s);
    setTempText(s.bbtCelsius != null ? String(s.bbtCelsius) : '');
    setStatus('idle');
  }, [date, signFor]);
  useEffect(() => { setBleedOpen(false); }, [date]);

  const update = (patch: Partial<CycleSign>) => { setDraft((d) => ({ ...d, ...patch })); setStatus('idle'); };
  const tempValue = parseTemperature(tempText);
  const tempInvalid = tempText.trim() !== '' && tempValue == null;
  const lastTemp = useMemo(() => [...signs].reverse().find((s) => s.bbtCelsius != null && s.date < date)?.bbtCelsius ?? null, [signs, date]);
  const fmtTemp = (n: number) => n.toFixed(2).replace('.', es ? ',' : '.');
  const stepTemp = (d: number) => {
    const next = Math.round(((tempValue ?? lastTemp ?? 36.5) + d) * 100) / 100;
    if (next < 34 || next > 40) return;
    setTempText(fmtTemp(next)); setStatus('idle');
  };

  const onSave = async () => {
    if (tempInvalid) return;
    setStatus('saving');
    const ok = await saveSign({ ...draft, bbtCelsius: tempValue, notes: draft.notes?.trim() || null });
    setStatus(ok ? 'saved' : 'error');
  };

  const readings = cycleStart ? readingsInCycle(signs, cycleStart) : [];
  const validCount = readings.filter((r) => !r.disturbed).length;
  const shift = detectTemperatureShift(readings);
  const pattern = bbtPattern(readings);
  const fmt = (iso: string) => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(parseLocalDate(iso));
  const useMode = fertMode && !hormonal;
  const reference = fertilityReference(date, draft.cervicalMucus, shift, cycleStart);

  // Week strip: Monday to Sunday around the selected day.
  const monday = addDays(parseLocalDate(date), -((parseLocalDate(date).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => toISODate(addDays(monday, i)));
  const signByDate = useMemo(() => new Map(signs.filter((s) => !isEmptySign(s)).map((s) => [s.date, s])), [signs]);
  const shiftWeek = (n: number) => {
    const next = toISODate(addDays(parseLocalDate(date), n * 7));
    setDate(next > todayIso ? todayIso : next < fromDate ? fromDate : next);
  };

  const flowLabel = { light: es ? 'Ligero' : 'Light', medium: es ? 'Medio' : 'Medium', heavy: es ? 'Abundante' : 'Heavy', very_heavy: es ? 'Muy abundante' : 'Very heavy' };
  const done: Record<SectionKey, boolean> = {
    flow: !!(draft.flow || draft.clots || draft.pain != null || draft.spotting),
    bbt: tempValue != null,
    mucus: !!draft.cervicalMucus,
    tests: !!(draft.lhTest || draft.pregnancyTest),
    sex: draft.sexCount > 0,
  };
  const doneCount = SECTIONS.filter((k) => done[k]).length;
  const join = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ') || null;
  const summary: Record<SectionKey, string | null> = {
    flow: join([draft.flow && flowLabel[draft.flow], draft.pain != null && `${c.painShort} ${draft.pain}`, draft.clots && (es ? 'Coágulos' : 'Clots'), draft.spotting && c.spottingShort]),
    bbt: tempValue != null ? join([fmtTemp(tempValue) , draft.bbtDisturbed && (es ? 'alterada' : 'disturbed')]) : null,
    mucus: draft.cervicalMucus ? c.mucus[draft.cervicalMucus] : null,
    tests: join([!hormonal && draft.lhTest && `LH ${c.lh[draft.lhTest].toLowerCase()}`, draft.pregnancyTest && `${es ? 'Embarazo' : 'Pregnancy'} ${c.preg[draft.pregnancyTest].toLowerCase()}`]),
    sex: draft.sexCount > 0 ? join([c.timesShort(draft.sexCount), draft.sexProtection && c[draft.sexProtection].toLowerCase()]) : null,
  };
  const flowOn = done.flow || bleedOpen;
  const setBleeding = (on: boolean) => {
    if (!on && done.flow) {
      const confirmMsg = es
        ? '¿Quieres desactivar el registro de sangrado y descartar los datos ingresados para este día?'
        : 'Do you want to turn off bleeding and discard the data entered for this day?';
      if (typeof window !== 'undefined' && !window.confirm(confirmMsg)) {
        return;
      }
    }
    setBleedOpen(on);
    setOpen((o) => ({ ...o, flow: on }));
    if (!on) update({ flow: null, clots: false, pain: null, spotting: false });
  };
  const toggle = (k: SectionKey) => (k === 'flow' && !flowOn ? setBleeding(true) : setOpen((o) => ({ ...o, [k]: !o[k] })));
  const sec = (k: SectionKey) => ({ id: k, open: open[k] && (k !== 'flow' || flowOn), onToggle: () => toggle(k), summary: summary[k], unlogged: c.unlogged });

  const chartCopy = { day: c.chartDay, temperature: c.tempShort, example: c.chartExample, lh: c.chartLh, bleeding: c.chartBleeding, coverline: c.coverline, ovulation: c.chartOv, disturbed: c.chartDisturbed };

  const saveBlock = (
    <>
      {(status === 'error' || error) && status !== 'saved' && <p className="text-sm font-semibold text-destructive" role="alert">{c.saveError}</p>}
      <button type="button" onClick={onSave} disabled={status === 'saving' || tempInvalid}
        className="w-full min-h-12 bg-primary hover:bg-primary-hover text-primary-foreground font-semibold px-6 rounded-full flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
        <span className="material-symbols-outlined" aria-hidden="true">{status === 'saved' ? 'check_circle' : 'save'}</span>
        {status === 'saving' ? c.saving : status === 'saved' ? c.saved : c.save}
      </button>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      {hormonal && <p className="text-sm text-sun-ink bg-sun/10 rounded-2xl px-4 py-3">{c.hormonal}</p>}
      {!hormonal && (
        <div className="flex flex-col gap-3">
          <div role="radiogroup" aria-label={c.modeTitle} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {([[false, c.modeTrack, c.modeTrackHelp], [true, c.modeFert, c.modeFertHelp]] as const).map(([on, text, help]) => {
              const active = on ? fertMode || confirming : !fertMode && !confirming;
              return (
                <button key={String(on)} type="button" role="radio" aria-checked={active}
                  onClick={() => (on ? (fertMode ? undefined : setConfirming(true)) : setMode(false))}
                  className={`min-h-14 px-4 py-2 rounded-2xl text-left border transition-colors cursor-pointer ${active ? 'bg-primary text-primary-foreground border-primary' : 'bg-card text-foreground border-border hover:bg-secondary'}`}>
                  <span className="block text-sm font-semibold">{text}</span>
                  <span className={`block text-xs ${active ? 'text-primary-foreground/85' : 'text-muted-foreground'}`}>{help}</span>
                </button>
              );
            })}
          </div>
          {confirming && (
            <div role="alertdialog" aria-label={c.modeConfirmTitle} className="flex flex-col gap-3 rounded-2xl bg-sun/10 p-4 sm:p-5">
              <p className="text-sm font-semibold text-sun-ink">{c.modeConfirmTitle}</p>
              <ul className="flex flex-col gap-2 text-sm text-foreground list-disc pl-5">{c.modeWarn.map((w) => <li key={w}>{w}</li>)}</ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setMode(true)} className="px-5 min-h-11 rounded-full bg-primary text-primary-foreground text-sm font-bold cursor-pointer">{c.modeConfirm}</button>
                <button type="button" onClick={() => setConfirming(false)} className="px-5 min-h-11 rounded-full text-sm font-semibold text-foreground hover:bg-secondary cursor-pointer">{c.modeCancel}</button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 order-1 flex flex-col gap-4">
          <div className="bg-card border border-border rounded-2xl sm:rounded-3xl shadow-[var(--shadow-low)] divide-y divide-border">
            <div className="p-4 sm:p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-foreground capitalize">{new Intl.DateTimeFormat(lang, { month: 'short', year: 'numeric' }).format(parseLocalDate(date)).replace('.', '')}</p>
                {date !== todayIso && (
                  <button type="button" onClick={() => setDate(todayIso)} className="min-h-9 px-3 rounded-full text-sm font-semibold text-primary hover:bg-primary/10 cursor-pointer">{c.todayBtn}</button>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button type="button" aria-label={c.weekPrev} disabled={week[0] <= fromDate} onClick={() => shiftWeek(-1)} className="size-10 shrink-0 rounded-full hover:bg-secondary flex items-center justify-center disabled:opacity-30 cursor-pointer">
                  <span className="material-symbols-outlined" aria-hidden="true">chevron_left</span>
                </button>
                <div className="flex-1 grid grid-cols-7 gap-1" role="group" aria-label={c.date}>
                  {week.map((d, i) => {
                    const s = signByDate.get(d);
                    const disabled = d > todayIso || d < fromDate;
                    const selected = d === date;
                    return (
                      <button key={d} type="button" disabled={disabled} aria-pressed={selected} aria-label={fmt(d)} onClick={() => setDate(d)}
                        className={`min-h-14 rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-default ${selected ? 'bg-primary text-primary-foreground' : 'hover:bg-secondary'}`}>
                        <span className={`text-xs font-semibold ${selected ? '' : 'text-muted-foreground'}`}>{c.weekdays[i]}</span>
                        <span className="font-semibold tabular-nums">{parseLocalDate(d).getDate()}</span>
                        <span className={`size-2 rounded-full ${s ? (selected ? 'bg-primary-foreground' : 'bg-primary') : 'bg-transparent'}`} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
                <button type="button" aria-label={c.weekNext} disabled={week[6] >= todayIso} onClick={() => shiftWeek(1)} className="size-10 shrink-0 rounded-full hover:bg-secondary flex items-center justify-center disabled:opacity-30 cursor-pointer">
                  <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
                </button>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  {SECTIONS.map((k) => <span key={k} className={`size-3.5 rounded-full border-2 ${done[k] ? 'bg-primary border-primary' : 'border-muted-foreground/50'}`} />)}
                </div>
                <p className="text-sm font-semibold text-foreground tabular-nums">{c.progress(doneCount, date === todayIso)}</p>
              </div>
            </div>

            <Collapsible {...sec('flow')} icon="monitoring" title={flowOn ? c.flowSectionTitle : date === todayIso ? c.bleedToday : c.bleedThatDay}
              unlogged={flowOn ? c.unlogged : c.flowSectionTitle} help={c.flowSectionHelp}
              trailing={<Switch on={flowOn} onChange={setBleeding} label={date === todayIso ? c.bleedToday : c.bleedThatDay} />}>
              <FlowFields lang={lang} value={draft} onChange={update} />
              <div className="flex flex-col gap-2 border-t border-border pt-4">
                <h3 className="text-sm font-semibold text-foreground flex items-center gap-1">{c.spottingTitle}<Tip label={c.spottingTitle} paras={tips[lang].spotting} /></h3>
                <label className="flex items-center gap-3 min-h-11 sm:min-h-10 text-sm font-semibold text-foreground cursor-pointer">
                  <input type="checkbox" className="size-5 accent-primary" checked={draft.spotting} onChange={(e) => update({ spotting: e.target.checked })} />
                  {c.spottingToggle}
                </label>
              </div>
            </Collapsible>

            <Collapsible {...sec('bbt')} icon="thermometer" title={c.bbtTitle} help={c.bbtHelp}
              trailing={(
                <span className="flex items-center gap-1 shrink-0">
                  <input className={`${inputClass} tabular-nums w-20 min-h-10 text-center`} inputMode="decimal" placeholder="36,__" aria-label={c.bbtTitle} value={tempText}
                    onChange={(e) => { setTempText(e.target.value); setStatus('idle'); }} aria-invalid={tempInvalid} />
                  <span className="text-sm font-semibold text-muted-foreground">°C</span>
                </span>
              )}
              tip={<Tip label={c.bbtTitle} paras={tips[lang].bbt} />}>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                <div className="flex items-center gap-2">
                  <button type="button" aria-label={c.tempMinus} onClick={() => stepTemp(-0.05)} className="size-11 rounded-full bg-secondary hover:bg-surface-hover flex items-center justify-center cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">remove</span>
                  </button>
                  <span className="w-24 text-center text-lg font-semibold text-foreground tabular-nums" aria-live="polite">{tempValue != null ? fmtTemp(tempValue) : '—'}</span>
                  <button type="button" aria-label={c.tempPlus} onClick={() => stepTemp(0.05)} className="size-11 rounded-full bg-secondary hover:bg-surface-hover flex items-center justify-center cursor-pointer">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
                  </button>
                  <span className="text-sm font-semibold text-muted-foreground">°C</span>
                </div>
                {lastTemp != null && <p className="text-sm text-muted-foreground tabular-nums">{c.tempLast}: {fmtTemp(lastTemp)} °C</p>}
              </div>
              <label className="flex items-center gap-3 min-h-11 sm:min-h-10 text-sm text-muted-foreground cursor-pointer">
                <input type="checkbox" className="size-5 accent-primary shrink-0" checked={draft.bbtDisturbed} onChange={(e) => update({ bbtDisturbed: e.target.checked })} />
                {c.bbtDisturbed}
                <Tip label={c.bbtDisturbed} paras={tips[lang].disturbed} className="-ml-1" />
              </label>
              {tempInvalid && <p className="text-sm font-semibold text-destructive">{c.bbtInvalid}</p>}
            </Collapsible>

            <Collapsible {...sec('mucus')} icon="opacity" title={c.mucusTitle} tip={<Tip label={c.mucusTitle} paras={tips[lang].mucus} />}>
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap gap-2">
                  {MUCUS_ORDER.map((m, i) => {
                    const active = draft.cervicalMucus === m;
                    return (
                      <button key={m} type="button" aria-pressed={active}
                        className={`${chip(active)} flex items-center gap-1.5`}
                        style={active ? undefined : { backgroundColor: `color-mix(in srgb, var(--primary) ${6 + i * 7}%, transparent)` }}
                        onClick={() => update({ cervicalMucus: active ? null : m })}>
                        <span className="flex" aria-hidden="true">
                          {Array.from({ length: i + 1 }, (_, k) => <span key={k} className="material-symbols-outlined text-[14px] -mx-px">water_drop</span>)}
                        </span>
                        {c.mucus[m]}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground flex items-center gap-2" aria-hidden="true">
                  <span className="h-1 w-16 rounded-full" style={{ background: 'linear-gradient(to right, color-mix(in srgb, var(--primary) 8%, transparent), var(--primary))' }} />
                  {c.mucusScale}
                </p>
              </div>
              {isFertileMucus(draft.cervicalMucus) && <p className="text-sm font-semibold text-sun-ink">{c.mucusFertile}</p>}
            </Collapsible>

            <Collapsible {...sec('tests')} icon="science" title={c.testsTitle}>
              <div className={`grid grid-cols-1 gap-6 ${hormonal ? '' : 'md:grid-cols-2'}`}>
                {!hormonal && (
                  <div className="flex flex-col gap-3">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-1">{c.lhTitle}<Tip label={c.lhTitle} paras={tips[lang].lh} /></h3>
                    <Tri label={c.lhTitle} value={draft.lhTest} onChange={(v) => update({ lhTest: v })} labels={{ none: c.notDone, ...c.lh }} />
                  </div>
                )}
                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-1">{c.pregTitle}<Tip label={c.pregTitle} paras={tips[lang].preg} /></h3>
                  <Tri label={c.pregTitle} value={draft.pregnancyTest} onChange={(v) => update({ pregnancyTest: v })} labels={{ none: c.notDone, ...c.preg }} />
                </div>
              </div>
              {draft.pregnancyTest === 'positive' && (
                activePreg ? (
                  <p className="text-sm font-semibold text-sun-ink">{c.pregActive}</p>
                ) : (
                  <div className="flex flex-col gap-3 rounded-2xl bg-secondary/40 p-4">
                    <p className="text-sm text-foreground">{c.pregOffer}</p>
                    <button type="button" className="self-start px-5 min-h-10 rounded-full bg-primary text-primary-foreground text-sm font-bold"
                      onClick={async () => { setPregState((await startPregnancy(cycleStart ?? date, date)) ? 'idle' : 'error'); }}>
                      {c.pregActivate}
                    </button>
                    {pregState === 'error' && <p role="alert" className="text-sm text-destructive">{c.pregError}</p>}
                  </div>
                )
              )}
            </Collapsible>

            <Collapsible {...sec('sex')} icon="favorite" title={c.sexTitle} help={c.sexPrivate}>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-foreground">{c.sexCount}</span>
                  <button type="button" aria-label={`${c.sexCount}: -1`} className="size-11 rounded-full bg-secondary hover:bg-surface-hover flex items-center justify-center" onClick={() => update({ sexCount: Math.max(0, draft.sexCount - 1) })}>
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">remove</span>
                  </button>
                  <span className="w-8 text-center text-lg font-semibold text-foreground tabular-nums" aria-live="polite">{draft.sexCount}</span>
                  <button type="button" aria-label={`${c.sexCount}: +1`} className="size-11 rounded-full bg-secondary hover:bg-surface-hover flex items-center justify-center" onClick={() => update({ sexCount: Math.min(10, draft.sexCount + 1) })}>
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
                  </button>
                </div>
                {draft.sexCount > 0 && (
                  <div className="flex items-center gap-2" role="radiogroup" aria-label={c.protection}>
                    <span className="text-sm font-semibold text-foreground">{c.protection}</span>
                    {(['protected', 'unprotected'] as const).map((p) => (
                      <button key={p} type="button" role="radio" aria-checked={draft.sexProtection === p} className={chip(draft.sexProtection === p)}
                        onClick={() => update({ sexProtection: draft.sexProtection === p ? null : p })}>
                        {c[p]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Collapsible>

            <div className="p-4 sm:p-5 flex flex-col gap-4">
              <label className="flex flex-col gap-2 text-sm font-semibold text-foreground">
                {c.notes}
                <input className={`${inputClass} font-normal`} maxLength={300} value={draft.notes ?? ''} onChange={(e) => update({ notes: e.target.value })} />
              </label>
            </div>
            <div className="sticky bottom-0 max-md:bottom-[4.5rem] z-10 p-4 sm:p-5 flex flex-col gap-3 bg-card/95 backdrop-blur rounded-b-2xl sm:rounded-b-3xl">
              {saveBlock}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 order-2 flex flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
          <div className="bg-card border border-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col gap-3 shadow-[var(--shadow-low)]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-foreground text-lg font-semibold flex items-center gap-1.5">
                <Sprig className="size-4 text-leaf" bud="var(--petal)" />
                {c.chartTitle}
              </h2>
              <button type="button" onClick={() => setShowGuide((v) => !v)} aria-expanded={showGuide}
                className="min-h-10 px-3 rounded-full text-sm font-semibold text-primary hover:bg-primary/10 flex items-center gap-1 cursor-pointer">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">help</span>{showGuide ? c.guideClose : c.guideBtn}
              </button>
            </div>
            {useMode && (
              <div className="flex items-start gap-3 rounded-xl bg-secondary/50 px-3 py-3" role="status">
                <span className={`mt-1.5 size-3 shrink-0 rounded-full ${reference === 'lower' ? 'bg-primary' : reference === 'higher' ? 'bg-sun' : 'bg-muted-foreground'}`} aria-hidden="true" />
                <div>
                  <p className="text-base font-semibold text-foreground">{(reference === 'lower' ? c.refLower : reference === 'higher' ? c.refHigher : c.refUnknown)[0]}</p>
                  <p className="text-sm text-foreground/80">{(reference === 'lower' ? c.refLower : reference === 'higher' ? c.refHigher : c.refUnknown)[1]}</p>
                </div>
              </div>
            )}
            <BBTChart readings={readings} signs={signs} cycleStart={cycleStart} shift={shift} label={c.chartTitle} copy={chartCopy} ghost={readings.length < 2} />
            {validCount < BBT_NEEDED && (
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5" aria-hidden="true">
                  {Array.from({ length: BBT_NEEDED }, (_, i) => <span key={i} className={`size-3.5 rounded-full ${i < validCount ? 'bg-primary' : 'bg-secondary border border-border'}`} />)}
                </div>
                <p className="text-sm font-semibold text-foreground tabular-nums">{c.readingsCount(validCount, BBT_NEEDED)}</p>
              </div>
            )}
            {shift && (
              <p className="flex items-center gap-2 text-sm text-foreground">
                <span className="w-6 border-t-2 border-dashed border-primary/60" aria-hidden="true" />
                <span className="tabular-nums">{c.coverline}: {shift.coverline.toFixed(2)} °C</span>
              </p>
            )}
            {!hormonal && readings.length >= 2 && (
              <p className={`text-sm ${pattern === 'monophasic' ? 'text-sun-ink' : 'text-foreground'}`}>
                {pattern === 'shift' && shift ? c.pattern.shift(fmt(shift.ovulationDate)) : pattern === 'shift' ? '' : c.pattern[pattern]}
              </p>
            )}
            <p className="flex items-start gap-2 rounded-xl bg-secondary/60 px-3 py-2.5 text-sm font-medium text-foreground">
              <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">info</span>
              {c.chartNote}
            </p>
          </div>

          {cycleDay != null && cycleStart && (
            <div className="bg-card border border-border rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-[var(--shadow-low)] flex items-center justify-between gap-4">
              <p className="text-lg font-semibold text-foreground tabular-nums">{c.cycleDayCard(cycleDay)}</p>
              {phaseName && <p className="text-sm text-muted-foreground text-right">{c.phaseCard}: <span className="font-semibold text-foreground">{phaseName}</span></p>}
            </div>
          )}

          {showGuide && (
            <div className="bg-card/70 border border-border rounded-2xl sm:rounded-3xl p-4 sm:p-6 flex flex-col gap-4">
              <div>
                <h3 className="text-sm font-semibold text-foreground mb-1">{c.guideHow}</h3>
                <ul className="list-disc pl-5 text-sm text-muted-foreground flex flex-col gap-1">{c.guideHowItems.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground mb-1">{c.guidePattern}</h3>
                <BBTChart readings={[]} signs={[]} cycleStart={null} label={c.guidePattern} copy={chartCopy} ghost compact />
                <p className="text-sm text-muted-foreground">{c.guidePatternText}</p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground mb-1">{c.guideAlters}</h3>
                <ul className="list-disc pl-5 text-sm text-muted-foreground flex flex-col gap-1">{c.guideAltersItems.map((t) => <li key={t}>{t}</li>)}</ul>
              </div>
              <details className="border-t border-border pt-3">
                <summary className="text-sm font-semibold text-foreground cursor-pointer min-h-10 flex items-center">{c.guideMore}</summary>
                <div className="flex flex-col gap-2 mt-2">
                  {c.info.map((p, i) => (
                    <p key={i} className={`text-sm leading-relaxed ${i === c.info.length - 1 ? 'text-foreground font-semibold' : 'text-muted-foreground'}`}>{p}</p>
                  ))}
                </div>
              </details>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default BodySignsPanel;
