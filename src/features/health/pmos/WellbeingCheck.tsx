'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { supabase } from '@/lib/supabase';
import { toLocalISO } from '@/lib/medications/schedule';
import {
  isCheckDue, isScoffDue, scoreScoff, scoreWellbeing, screenWord, SCOFF_CUTOFF, SCOFF_QUESTIONS, SCREEN_CUTOFF,
  type ScoffAnswers, type ScoffKey, type WellbeingAnswers,
} from '@/lib/pmos/wellbeing';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useAppStore } from '@/stores/appStore';
import { AccountScope } from '@/components/AccountScope';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { card, linkBtn, primaryBtn, softBtn } from '@/components/ui/classes';
import { CardHead, capitalize, fmtShort, lastMonths, monthName, type Lang } from './ui';
import { PointChart, TONES } from './visuals';

interface Row extends WellbeingAnswers { id: string; date: string; scoff?: number | null }
const SCOFF_SKIP_NAME = 'scoff_skipped';

const T = {
  es: {
    check: (m: string) => `Chequeo de ${m}`, sub: 'Unos 2 minutos. Puedes saltar lo que no quieras responder.',
    pending: 'Pendiente este mes', done: (d: string) => `Hecho el ${d}`,
    sections: ['Ánimo', 'Ansiedad', 'Sueño'],
    lead: 'En las últimas 2 semanas, ¿con qué frecuencia te ha molestado…',
    q: {
      phq_interest: 'Poco interés o placer en hacer cosas',
      phq_mood: 'Sentirte decaída, deprimida o sin esperanza',
      gad_nervous: 'Sentirte nerviosa, ansiosa o con los nervios de punta',
      gad_worry: 'No poder dejar de preocuparte',
    } as Record<string, string>,
    opts: ['Nunca', 'Varios días', 'Más de la mitad de los días', 'Casi todos los días'],
    sleepLead: 'Sobre tu sueño, ¿te pasa alguna de estas cosas?', yes: 'Sí', no: 'No',
    snoring: 'Ronco fuerte (me lo han dicho o me despierto por ello)', daytime_tiredness: 'Me siento cansada o con sueño durante el día aunque duerma', observed_apnea: 'Alguien me ha visto dejar de respirar mientras duermo',
    skip: 'Prefiero no responder', back: 'Atrás',
    partial: (n: number) => `Dejaste ${n} ${n === 1 ? 'pregunta' : 'preguntas'} sin responder, así que el resultado es orientativo. No se cuentan como “nunca”.`,
    unanswered: (n: number) => `${n} sin responder`, save: 'Guardar chequeo', saving: 'Guardando…', again: 'Hacerlo de nuevo',
    okMood: 'Tus respuestas no muestran señales de alerta este mes. Sigue cuidándote.',
    moodFlag: 'Tus respuestas sobre el ánimo sugieren que vale la pena hablarlo con una profesional. No es un diagnóstico, pero mereces apoyo.',
    anxFlag: 'Tus respuestas sobre ansiedad sugieren que vale la pena hablarlo con una profesional. La terapia y otros tratamientos funcionan.',
    sleepFlag: 'Tienes varias señales de apnea del sueño. Coméntalo con tu médica: puede pedir un estudio del sueño. Tratarla mejora la energía y la glucosa.',
    crisis: 'Si tienes pensamientos de hacerte daño, busca ayuda ahora: en México, Línea de la Vida 800 911 2000 (24 h, gratis) o el 911.',
    error: 'No se pudo guardar. Revisa tu conexión.',
    history: 'Tus últimos meses', historyHelp: `Ánimo (PHQ-2) y ansiedad (GAD-2) van de 0 a 6. Con ${SCREEN_CUTOFF} o más conviene hablarlo con una profesional. No es un diagnóstico.`,
    historyHelpPlain: 'Resume tus respuestas sobre ánimo y ansiedad. No es un diagnóstico.', someUnanswered: 'Con preguntas sin responder',
    partialPlain: 'Dejaste preguntas sin responder, así que el resultado es aproximado.',
    mood: 'Ánimo', anxiety: 'Ansiedad', of6: 'de 6', threshold: 'conviene hablarlo', firstCheck: 'Tu primer chequeo aparecerá aquí.',
    food: 'Tu relación con la comida', foodMeta: 'Opcional, cada 3 meses, 5 preguntas',
    foodIntro: 'Comer de forma desordenada es más común con SOMP y vale la pena mirarlo con calma.',
    answer: 'Responder', notNow: 'Ahora no', foodSave: 'Guardar respuestas', foodPending: 'Se guardará junto con tu chequeo de este mes.', foodSaved: 'Respuestas guardadas.',
    scoffQ: {
      sick: '¿Te provocas el vómito porque te sientes mal por haber comido de más?',
      control: '¿Sientes que has perdido el control sobre cuánto comes?',
      weight: '¿Has perdido más de 6 kg en 3 meses?',
      fat: '¿Te ves gorda aunque otras personas digan que estás delgada?',
      food: '¿Dirías que la comida domina tu vida?',
    } as Record<ScoffKey, string>,
    scoffFlag: 'Algunas respuestas sugieren que puede ayudarte hablar de tu alimentación con una profesional. No es un diagnóstico y no hay prisa. Si quieres, puedes ocultar calorías, peso y medidas en la app.',
    scoffHide: 'Activar modo sin números', scoffHidden: 'Modo sin números activado.',
    privacy: 'Tu bienestar no se incluye en el PDF para tu médica salvo que tú lo actives en Consulta.',
  },
  en: {
    check: (m: string) => `${m} check-in`, sub: 'About 2 minutes. You can skip anything you prefer not to answer.',
    pending: 'Due this month', done: (d: string) => `Done on ${d}`,
    sections: ['Mood', 'Anxiety', 'Sleep'],
    lead: 'Over the last 2 weeks, how often have you been bothered by…',
    q: {
      phq_interest: 'Little interest or pleasure in doing things',
      phq_mood: 'Feeling down, depressed or hopeless',
      gad_nervous: 'Feeling nervous, anxious or on edge',
      gad_worry: 'Not being able to stop worrying',
    } as Record<string, string>,
    opts: ['Not at all', 'Several days', 'More than half the days', 'Nearly every day'],
    sleepLead: 'About your sleep, does any of this happen to you?', yes: 'Yes', no: 'No',
    snoring: 'I snore loudly (I have been told or it wakes me)', daytime_tiredness: 'I feel tired or sleepy during the day even after sleeping', observed_apnea: 'Someone has seen me stop breathing while asleep',
    skip: 'I prefer not to answer', back: 'Back',
    partial: (n: number) => `You left ${n} ${n === 1 ? 'question' : 'questions'} unanswered, so the result is approximate. They are not counted as “not at all”.`,
    unanswered: (n: number) => `${n} unanswered`, save: 'Save check-in', saving: 'Saving…', again: 'Do it again',
    okMood: 'Your answers show no warning signs this month. Keep looking after yourself.',
    moodFlag: 'Your mood answers suggest it is worth talking to a professional. It is not a diagnosis, but you deserve support.',
    anxFlag: 'Your anxiety answers suggest it is worth talking to a professional. Therapy and other treatments work.',
    sleepFlag: 'You have several signs of sleep apnea. Tell your doctor: they can order a sleep study. Treating it improves energy and glucose.',
    crisis: 'If you have thoughts of harming yourself, get help now: call your local emergency number or a crisis line.',
    error: 'Could not save. Check your connection.',
    history: 'Your last months', historyHelp: `Mood (PHQ-2) and anxiety (GAD-2) range from 0 to 6. ${SCREEN_CUTOFF} or more is worth talking about with a professional. It is not a diagnosis.`,
    historyHelpPlain: 'Sums up your answers about mood and anxiety. It is not a diagnosis.', someUnanswered: 'Some questions unanswered',
    partialPlain: 'You left some questions unanswered, so the result is approximate.',
    mood: 'Mood', anxiety: 'Anxiety', of6: 'of 6', threshold: 'worth talking about', firstCheck: 'Your first check-in will show here.',
    food: 'Your relationship with food', foodMeta: 'Optional, every 3 months, 5 questions',
    foodIntro: 'Disordered eating is more common with PMOS and is worth looking at calmly.',
    answer: 'Answer', notNow: 'Not now', foodSave: 'Save answers', foodPending: "It will be saved with this month's check-in.", foodSaved: 'Answers saved.',
    scoffQ: {
      sick: 'Do you make yourself sick because you feel uncomfortably full?',
      control: 'Do you worry you have lost control over how much you eat?',
      weight: 'Have you recently lost more than 6 kg (14 lb) in a 3-month period?',
      fat: 'Do you believe yourself to be fat when others say you are too thin?',
      food: 'Would you say that food dominates your life?',
    } as Record<ScoffKey, string>,
    scoffFlag: 'Some answers suggest it may help to talk about your eating with a professional. This is not a diagnosis and there is no rush. If you like, you can hide calories, weight and measurements in the app.',
    scoffHide: 'Turn on no-numbers mode', scoffHidden: 'No-numbers mode is on.',
    privacy: 'Your wellbeing is not included in the PDF for your doctor unless you turn it on in Visit.',
  },
};

/** Unanswered until the user picks an option; "I prefer not to answer" keeps it null. */
const EMPTY: WellbeingAnswers = { phq_interest: null, phq_mood: null, gad_nervous: null, gad_worry: null, snoring: null, daytime_tiredness: null, observed_apnea: null };
const EMPTY_LEGACY: Record<keyof WellbeingAnswers, number | boolean> = { phq_interest: 0, phq_mood: 0, gad_nervous: 0, gad_worry: 0, snoring: false, daytime_tiredness: false, observed_apnea: false };
const Q_KEYS = ['phq_interest', 'phq_mood', 'gad_nervous', 'gad_worry'] as const;
const SLEEP_KEYS = ['snoring', 'daytime_tiredness', 'observed_apnea'] as const;
/** Step index → section (0 mood, 1 anxiety, 2 sleep). */
const SECTION_OF = [0, 0, 1, 1, 2];
const SECTION_ICONS = ['mood', 'self_improvement', 'bedtime'];
/** Days of the fortnight filled on each answer. */
const FORTNIGHT = [0, 4, 9, 13];

const WellbeingInner: React.FC<{ lang: Lang; userId: string | null }> = ({ lang, userId }) => {
  const t = T[lang];
  const today = toLocalISO(new Date());
  const [rows, setRows] = useState<Row[]>([]);
  const [answers, setAnswers] = useState<WellbeingAnswers>(EMPTY);
  const [step, setStep] = useState(0);
  const [answered, setAnswered] = useState<Set<number>>(new Set());
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const { hideNumbers, update: updateDisplayPrefs } = useDisplayPrefs();
  const [scoffMode, setScoffMode] = useState<'ask' | 'answering' | 'pending' | 'saved'>('ask');
  const [scoffAnswers, setScoffAnswers] = useState<Partial<ScoffAnswers>>({});
  const [skippedOn, setSkippedOn] = useState<string | null>(null);
  useEffect(() => { const v = readUserJson(userId, SCOFF_SKIP_NAME); setSkippedOn(typeof v === 'string' ? v : null); }, [userId]);

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!userId || session?.user?.id !== userId) return;
    const { data, error: err } = await supabase.from('wellbeing_checks').select('*').eq('user_id', userId).order('date', { ascending: false }).limit(12);
    if (!err && useAppStore.getState().user?.id === userId) setRows(((data as Row[]) ?? []).map((r) => ({ ...r, date: String(r.date).slice(0, 10) })));
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  const last = rows[0] ?? null;
  const due = isCheckDue(last?.date ?? null, today);
  const showForm = editing || due;
  const result = last ? scoreWellbeing(last) : null;
  const lastScoffRow = rows.find((x) => x.scoff != null) ?? null;
  const lastScoffSeen = [lastScoffRow?.date ?? null, skippedOn].filter((d): d is string => !!d).sort().at(-1) ?? null;
  const scoffDue = isScoffDue(lastScoffSeen, today);
  const scoffPositive = lastScoffRow != null && (lastScoffRow.scoff as number) >= SCOFF_CUTOFF;

  const mark = (i: number) => setAnswered((prev) => new Set(prev).add(i));
  const choose = (k: (typeof Q_KEYS)[number], v: number) => {
    setAnswers({ ...answers, [k]: v }); mark(step); setStep(step + 1);
  };
  const skip = () => {
    mark(step);
    if (step < 4) { setAnswers({ ...answers, [Q_KEYS[step]]: null }); setStep(step + 1); return; }
    const cleared = { ...answers, snoring: null, daytime_tiredness: null, observed_apnea: null };
    setAnswers(cleared);
    void save(cleared);
  };

  const save = async (values: WellbeingAnswers = answers) => {
    setSaving(true); setError(false);
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user || session.user.id !== userId) { setSaving(false); return; }
    const row = {
      user_id: session.user.id, date: today,
      ...(scoffMode === 'pending' ? { scoff: scoreScoff(scoffAnswers).score } : {}),
    };
    let { error: err } = await supabase.from('wellbeing_checks').insert({ ...values, ...row });
    // Before the "skippable answers" migration the columns are NOT NULL (23502): store the old way.
    if (err?.code === '23502') {
      const legacy = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v ?? (typeof EMPTY_LEGACY[k as keyof WellbeingAnswers] === 'boolean' ? false : 0)]));
      ({ error: err } = await supabase.from('wellbeing_checks').insert({ ...legacy, ...row }));
    }
    setSaving(false);
    if (err) { setError(true); return; }
    setEditing(false); setAnswers(EMPTY); setStep(0); setAnswered(new Set());
    if (scoffMode === 'pending') { setScoffAnswers({}); setScoffMode('saved'); }
    await load();
  };

  const skipScoff = () => { writeUserJson(userId, SCOFF_SKIP_NAME, today); setSkippedOn(today); };
  const saveScoff = async () => {
    // The 5 questions live on a check-in row: attach them to the latest one, or to the next.
    if (!last) { setScoffMode('pending'); return; }
    const { error: err } = await supabase.from('wellbeing_checks').update({ scoff: scoreScoff(scoffAnswers).score }).eq('id', last.id);
    if (err) { setError(true); return; }
    setScoffAnswers({}); setScoffMode('saved');
    await load();
  };

  const months = lastMonths(today, 4);
  const byMonth = months.map((m) => {
    const r = rows.find((x) => x.date.startsWith(m));
    return { m, s: r ? scoreWellbeing(r) : null };
  });
  const lastMonthLabel = last ? monthName(last.date, lang, 'short') : '';
  const skippedTotal = result ? result.skipped.mood + result.skipped.anxiety + result.skipped.sleep : 0;
  const withScore = byMonth.map((b, i) => ({ ...b, x: 0.05 + (i / (byMonth.length - 1)) * 0.9 }));
  const line = (key: 'phq2' | 'gad2', name: string) => withScore.flatMap((b) => {
    const v = b.s?.[key];
    return v == null ? [] : [{ x: b.x, y: v, text: hideNumbers ? '' : String(v), label: `${name}, ${monthName(b.m, lang)}: ${hideNumbers ? screenWord(v, lang) : `${v} ${t.of6}`}` }];
  });
  const foodOpen = scoffPositive || (scoffDue && skippedOn !== today) || scoffMode !== 'ask';
  const latestScores = result && [
    { id: 'mood', name: t.mood, value: result.phq2, skipped: result.skipped.mood, tone: TONES.rosa },
    { id: 'anxiety', name: t.anxiety, value: result.gad2, skipped: result.skipped.anxiety, tone: TONES.lila },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <section aria-labelledby="wb-title" className="flex min-w-0 flex-col gap-5 rounded-card bg-rosa-soft p-5 sm:p-6 xl:col-span-7">
        <CardHead id="wb-title" title={t.check(monthName(today, lang))} note={showForm ? t.sub : undefined} action={(
          <span className={`inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[13px] font-semibold ${due ? 'text-vino' : 'text-verde-ink'}`}>
            <Icon name={due ? 'calendar_today' : 'check_circle'} size={16} />{due ? t.pending : t.done(fmtShort(last!.date, lang, false))}
          </span>
        )} />
        {showForm ? (
          <>
            <ol className="grid grid-cols-3 gap-2">
              {t.sections.map((name, s) => (
                <li key={name} aria-current={SECTION_OF[step] === s ? 'step' : undefined} className={`flex flex-col gap-2 text-sm ${SECTION_OF[step] === s ? 'font-semibold text-vino' : 'text-muted-foreground'}`}>
                  <span className="flex items-center gap-1.5"><Icon name={SECTION_ICONS[s]} size={18} />{name}</span>
                  <span aria-hidden="true" className="flex gap-1.5">
                    {SECTION_OF.flatMap((sec, i) => (sec === s ? [<i key={i} className={`size-3.5 rounded-full border-rosa ${step === i ? 'border-4' : 'border-2'} ${answered.has(i) && step !== i ? 'bg-rosa' : ''}`} />] : []))}
                  </span>
                </li>
              ))}
            </ol>
            {step < 4 ? (
              <fieldset key={step} className="min-w-0">
                <legend>
                  <span className="block text-sm text-muted-foreground">{t.lead}</span>
                  <span className="mt-1 block text-2xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-[34px]">{t.q[Q_KEYS[step]]}</span>
                </legend>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {t.opts.map((label, v) => {
                    const on = answers[Q_KEYS[step]] === v;
                    return (
                      <button key={v} type="button" aria-pressed={on} onClick={() => choose(Q_KEYS[step], v)}
                        className={`flex min-h-[132px] flex-col justify-between gap-4 rounded-3xl border-2 bg-card p-3.5 text-left transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? 'border-primary' : 'border-transparent hover:border-rosa-light'}`}>
                        <span aria-hidden="true" className="grid w-full max-w-[150px] grid-cols-7 gap-1">
                          {Array.from({ length: 14 }, (_, i) => <i key={i} className={`aspect-square rounded-full ${i < FORTNIGHT[v] ? 'bg-rosa' : 'border-[1.5px] border-rosa-light'}`} />)}
                        </span>
                        <span className="text-[15px] font-semibold leading-snug text-foreground">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-4 text-2xl font-semibold leading-tight tracking-tight text-foreground text-balance sm:text-[30px]">{t.sleepLead}</legend>
                {SLEEP_KEYS.map((k) => (
                  <div key={k} className="flex items-center justify-between gap-3 rounded-3xl bg-card p-3 pl-4">
                    <span className="text-[15px] leading-snug text-foreground">{t[k]}</span>
                    <div className="flex shrink-0 gap-1.5" role="group" aria-label={t[k]}>
                      {[true, false].map((v) => (
                        <button key={String(v)} type="button" aria-pressed={answers[k] === v} onClick={() => { setAnswers({ ...answers, [k]: v }); mark(4); }}
                          className={`size-12 rounded-full text-sm font-semibold transition-colors cursor-pointer ${answers[k] === v ? 'bg-foreground text-background' : 'bg-secondary text-foreground hover:bg-segmented'}`}>{v ? t.yes : t.no}</button>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" onClick={() => void save()} disabled={saving} className={`${primaryBtn} mt-2 sm:self-start`}>{saving ? t.saving : t.save}</button>
              </fieldset>
            )}
            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={skip} className={linkBtn}>{t.skip}</button>
              {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className={linkBtn}><Icon name="arrow_left" size={16} />{t.back}</button>}
            </div>
          </>
        ) : result && last && (
          <div className="flex flex-col items-start gap-2.5">
            {[
              !result.moodFlag && !result.anxietyFlag && !result.sleepFlag && !scoffPositive && ['check_circle', 'text-verde-ink', t.okMood],
              result.moodFlag && ['mood', 'text-vino', t.moodFlag],
              result.anxietyFlag && ['self_improvement', 'text-lila-ink', t.anxFlag],
              result.sleepFlag && ['bedtime', 'text-agua-ink', t.sleepFlag],
            ].flatMap((x) => (x ? [x as [string, string, string]] : [])).map(([icon, ink, text]) => (
              <p key={icon} className="flex w-full items-start gap-3 rounded-3xl bg-card p-4 text-[15px] leading-snug text-foreground text-pretty"><Icon name={icon} size={24} className={`shrink-0 ${ink}`} />{text}</p>
            ))}
            {skippedTotal > 0 && <p className="text-sm text-muted-foreground">{hideNumbers ? t.partialPlain : t.partial(skippedTotal)}</p>}
            <button type="button" onClick={() => { setEditing(true); setStep(0); setAnswered(new Set()); }} className={linkBtn}>{t.again}</button>
          </div>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
        <p className="mt-auto flex items-start gap-2.5 text-sm text-foreground text-pretty"><Icon name="favorite" size={20} className="shrink-0 text-vino" />{t.crisis}</p>
      </section>

      <section aria-labelledby="wb-history" className={`${card} flex min-w-0 flex-col gap-4 xl:col-span-5`}>
        <CardHead id="wb-history" title={<>{t.history}<InfoTooltip label={t.history}>{hideNumbers ? t.historyHelpPlain : t.historyHelp}</InfoTooltip></>} />
        {!latestScores ? <p className="text-sm text-muted-foreground">{t.firstCheck}</p> : (
          <>
            <div className="grid grid-cols-2 gap-2">
              {latestScores.map((r) => (
                <div key={r.id} className={`rounded-3xl px-4 py-3 text-sm ${r.tone.soft} ${r.tone.ink}`}>
                  {r.name}, {lastMonthLabel}
                  {hideNumbers
                    ? <p className="text-lg font-semibold leading-tight">{screenWord(r.value, lang)}</p>
                    : <p><b className="text-4xl font-semibold tracking-tight tabular-nums">{r.value ?? '–'}</b> {t.of6}</p>}
                  {r.skipped > 0 && <p className="text-[13px]">{hideNumbers ? t.someUnanswered : t.unanswered(r.skipped)}</p>}
                </div>
              ))}
            </div>
            <PointChart label={t.history} min={0} max={6} height={150} ticks={hideNumbers ? [] : [0, 6]} threshold={{ at: SCREEN_CUTOFF, text: t.threshold }}
              series={[{ id: 'anxiety', tone: 'lila', dashed: true, points: line('gad2', t.anxiety) }, { id: 'mood', tone: 'rosa', points: line('phq2', t.mood) }]}
              xLabels={withScore.map((b) => ({ x: b.x, text: capitalize(monthName(b.m, lang, 'short')) }))} />
            <ul className="flex gap-5 text-sm font-semibold text-foreground">
              <li className="flex items-center gap-2"><i aria-hidden="true" className="w-6 border-t-[3px] border-rosa" />{t.mood}</li>
              <li className="flex items-center gap-2"><i aria-hidden="true" className="w-6 border-t-[3px] border-dashed border-lila" />{t.anxiety}</li>
            </ul>
          </>
        )}
      </section>

      {foodOpen && (
        <section aria-labelledby="wb-food" className="flex min-w-0 flex-col gap-4 rounded-card bg-verde-soft p-5 sm:p-6 xl:col-span-7">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-card text-verde-ink"><Icon name="restaurant" size={22} /></span>
            <CardHead id="wb-food" title={t.food} note={t.foodMeta} />
          </div>
          {scoffPositive && scoffMode !== 'answering' && (
            <div className="rounded-3xl bg-card p-4 text-sm text-foreground">
              <p className="text-pretty">{t.scoffFlag}</p>
              {hideNumbers ? <p className="mt-2 text-muted-foreground">{t.scoffHidden}</p>
                : <button type="button" onClick={() => void updateDisplayPrefs({ hideNumbers: true })} className={linkBtn}>{t.scoffHide}</button>}
            </div>
          )}
          {scoffMode === 'saved' && <p role="status" className="text-sm text-verde-ink">{t.foodSaved}</p>}
          {scoffMode === 'pending' && <p role="status" className="text-sm text-foreground">{t.foodPending}</p>}
          {scoffMode === 'answering' ? (
            <div className="flex flex-col gap-1.5">
              {SCOFF_QUESTIONS.map((k) => (
                <label key={k} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl bg-card px-4 py-2 text-sm text-foreground">
                  <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={scoffAnswers[k] === true} onChange={(e) => setScoffAnswers({ ...scoffAnswers, [k]: e.target.checked })} />{t.scoffQ[k]}
                </label>
              ))}
              <div className="mt-2 flex gap-2"><button type="button" onClick={saveScoff} className={primaryBtn}>{t.foodSave}</button><button type="button" onClick={() => setScoffMode('ask')} className={`${softBtn} !bg-transparent`}>{t.notNow}</button></div>
            </div>
          ) : scoffMode === 'ask' && scoffDue && skippedOn !== today && (
            <>
              <p className="text-[15px] text-foreground text-pretty">{t.foodIntro}</p>
              <div className="flex gap-2"><button type="button" onClick={() => setScoffMode('answering')} className={primaryBtn}>{t.answer}</button><button type="button" onClick={skipScoff} className={`${softBtn} !bg-transparent`}>{t.notNow}</button></div>
            </>
          )}
        </section>
      )}
      <p className={`flex items-center gap-3 rounded-card p-5 text-sm text-foreground text-pretty sm:p-6 bg-verde-soft ${foodOpen ? 'xl:col-span-5' : 'xl:col-span-12'}`}>
        <Icon name="lock" size={22} className="shrink-0 text-verde-ink" />{t.privacy}
      </p>
    </div>
  );
};

/** State, saved checks and the screening reminder belong to one account. */
export const WellbeingCheck: React.FC<{ lang: Lang }> = ({ lang }) => (
  <AccountScope>{(userId) => <WellbeingInner lang={lang} userId={userId} />}</AccountScope>
);
export default WellbeingCheck;
