'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { supabase } from '@/lib/supabase';
import { toLocalISO } from '@/lib/medications/schedule';
import {
  isCheckDue, isScoffDue, scoreScoff, scoreWellbeing, SCOFF_CUTOFF, SCOFF_QUESTIONS, SCREEN_CUTOFF,
  type ScoffAnswers, type ScoffKey, type WellbeingAnswers,
} from '@/lib/pmos/wellbeing';
import { useDisplayPrefs } from '@/hooks/useDisplayPrefs';
import { useAppStore } from '@/stores/appStore';
import { AccountScope } from '@/components/AccountScope';
import { readUserJson, writeUserJson } from '@/lib/privacy/userStorage';
import { capitalize, fmtShort, lastMonths, monthName, primaryBtn, type Lang } from './ui';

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
    mood: 'Ánimo', anxiety: 'Ansiedad', of6: 'de 6', threshold: `${SCREEN_CUTOFF} · conviene hablarlo`, firstCheck: 'Tu primer chequeo aparecerá aquí.',
    food: 'Tu relación con la comida', foodMeta: 'Opcional · cada 3 meses · 5 preguntas',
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
    privacy: 'Tu bienestar no se incluye en el PDF para tu médica salvo que tú lo actives en Mi consulta.',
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
    mood: 'Mood', anxiety: 'Anxiety', of6: 'of 6', threshold: `${SCREEN_CUTOFF} · worth talking about`, firstCheck: 'Your first check-in will show here.',
    food: 'Your relationship with food', foodMeta: 'Optional · every 3 months · 5 questions',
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
    privacy: 'Your wellbeing is not included in the PDF for your doctor unless you turn it on in My visit.',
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
const OPT_STYLE = ['bg-border-empty', 'bg-rosa-light', 'bg-primary', 'bg-vino'];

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

  const sectionProgress = (s: number) => {
    const steps = SECTION_OF.map((sec, i) => (sec === s ? i : -1)).filter((i) => i >= 0);
    return steps.filter((i) => answered.has(i)).length / steps.length;
  };

  const months = lastMonths(today, 4);
  const byMonth = months.map((m) => {
    const r = rows.find((x) => x.date.startsWith(m));
    return { m, s: r ? scoreWellbeing(r) : null };
  });
  const lastMonthLabel = last ? monthName(last.date, lang, 'short') : '';
  const lastScore = result;
  const skippedTotal = result ? result.skipped.mood + result.skipped.anxiety + result.skipped.sleep : 0;
  const show = (n: number | null) => (n == null ? '—' : n);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,28rem)] gap-6 items-start">
      <section aria-labelledby="wb-title" className="bg-card rounded-card overflow-hidden flex flex-col">
        <div className="bg-rosa-soft/60 px-5 sm:px-8 pt-6 pb-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="wb-title" className="text-foreground text-2xl font-semibold tracking-tight">{t.check(monthName(today, lang))}</h2>
              <p className="text-sm text-muted-foreground">{t.sub}</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ${due ? 'bg-card text-vino' : 'bg-verde-soft text-verde-ink'}`}>
              <Icon name={due ? 'calendar_today' : 'check_circle'} size={16} />
              {due ? t.pending : t.done(fmtShort(last!.date, lang, false))}
            </span>
          </div>
          {showForm && (
            <ol className="grid grid-cols-3 gap-2">
              {t.sections.map((name, s) => (
                <li key={name} className="flex flex-col gap-2">
                  <span className={`inline-flex items-center gap-1.5 text-sm ${SECTION_OF[step] === s ? 'font-semibold text-vino' : 'text-muted-foreground'}`} aria-current={SECTION_OF[step] === s ? 'step' : undefined}>
                    <Icon name={SECTION_ICONS[s]} size={18} /> {name}
                  </span>
                  <span className="h-1.5 rounded-full bg-rosa-soft overflow-hidden" aria-hidden="true">
                    <span className="block h-full rounded-full bg-primary transition-all" style={{ width: `${sectionProgress(s) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="px-5 sm:px-8 py-6 flex flex-col gap-5 min-h-80">
          {showForm ? (
            step < 4 ? (
              <fieldset className="flex flex-col gap-5" key={step}>
                <legend className="flex flex-col gap-2 mb-5">
                  <span className="text-sm text-muted-foreground">{t.lead}</span>
                  <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground text-balance">{t.q[Q_KEYS[step]]}</span>
                </legend>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {t.opts.map((label, v) => {
                    const on = answers[Q_KEYS[step]] === v;
                    return (
                      <button key={v} type="button" aria-pressed={on} onClick={() => choose(Q_KEYS[step], v)}
                        className={`flex flex-col justify-between gap-6 min-h-32 rounded-2xl p-4 text-left border-2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${on ? 'bg-rosa-soft border-primary' : 'bg-secondary border-transparent hover:border-primary/30'}`}>
                        <span className="flex gap-1" aria-hidden="true">
                          {[0, 1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= v ? OPT_STYLE[v] : 'bg-card'}`} />)}
                        </span>
                        <span className="text-base font-semibold text-foreground leading-snug">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <fieldset className="flex flex-col gap-3">
                <legend className="text-2xl font-semibold tracking-tight text-foreground mb-4 text-balance">{t.sleepLead}</legend>
                {SLEEP_KEYS.map((k) => (
                  <div key={k} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-secondary p-4">
                    <span className="text-base text-foreground">{t[k]}</span>
                    <div className="flex gap-2 shrink-0" role="group" aria-label={t[k]}>
                      {[true, false].map((v) => (
                        <button key={String(v)} type="button" aria-pressed={answers[k] === v}
                          onClick={() => { setAnswers({ ...answers, [k]: v }); mark(4); }}
                          className={`min-h-10 px-5 rounded-full text-sm font-semibold transition-colors ${answers[k] === v ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground hover:bg-rosa-soft'}`}>
                          {v ? t.yes : t.no}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" onClick={() => save()} disabled={saving} className={`${primaryBtn} self-start mt-2`}>{saving ? t.saving : t.save}</button>
              </fieldset>
            )
          ) : result && last && (
            <div className="flex flex-col gap-3">
              {!result.moodFlag && !result.anxietyFlag && !result.sleepFlag && !scoffPositive && (
                <p className="text-base text-foreground bg-verde-soft rounded-2xl p-4">{t.okMood}</p>
              )}
              {result.moodFlag && <p className="text-base text-foreground bg-durazno-soft rounded-2xl p-4">{t.moodFlag}</p>}
              {result.anxietyFlag && <p className="text-base text-foreground bg-durazno-soft rounded-2xl p-4">{t.anxFlag}</p>}
              {result.sleepFlag && <p className="text-base text-foreground bg-lila-soft rounded-2xl p-4">{t.sleepFlag}</p>}
              {skippedTotal > 0 && <p className="text-sm text-muted-foreground">{t.partial(skippedTotal)}</p>}
              <button type="button" onClick={() => { setEditing(true); setStep(0); setAnswered(new Set()); }} className="self-start inline-flex items-center min-h-10 text-sm font-semibold text-vino hover:underline">{t.again}</button>
            </div>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{t.error}</p>}
          <div className="mt-auto flex flex-col gap-4">
            {showForm && (
              <div className="flex items-center justify-between gap-3">
                <button type="button" onClick={skip} className="min-h-10 px-2 text-sm font-semibold text-muted-foreground hover:text-foreground">{t.skip}</button>
                {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="inline-flex items-center gap-1 min-h-10 px-2 text-sm font-semibold text-muted-foreground hover:text-foreground"><Icon name="arrow_left" size={16} /> {t.back}</button>}
              </div>
            )}
            <p className="text-sm text-muted-foreground flex items-start gap-2 border-t border-border pt-4">
              <Icon name="info" size={16} className="mt-0.5 shrink-0" /> {t.crisis}
            </p>
          </div>
        </div>
      </section>

      <div className="flex flex-col gap-6">
        <section aria-labelledby="wb-history" className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 id="wb-history" className="text-foreground text-xl font-semibold tracking-tight">{t.history}</h2>
            <InfoTooltip label={t.history}>{t.historyHelp}</InfoTooltip>
          </div>
          {!lastScore ? <p className="text-sm text-muted-foreground">{t.firstCheck}</p> : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-rosa-soft p-4">
                  <p className="text-sm text-vino">{t.mood} · {lastMonthLabel}</p>
                  <p className="text-vino"><span className="text-4xl font-semibold tabular-nums">{show(lastScore.phq2)}</span> <span className="text-sm">{t.of6}</span></p>
                  {lastScore.skipped.mood > 0 && <p className="text-xs text-vino">{t.unanswered(lastScore.skipped.mood)}</p>}
                </div>
                <div className="rounded-2xl bg-lila-soft p-4">
                  <p className="text-sm text-lila-ink">{t.anxiety} · {lastMonthLabel}</p>
                  <p className="text-lila-ink"><span className="text-4xl font-semibold tabular-nums">{show(lastScore.gad2)}</span> <span className="text-sm">{t.of6}</span></p>
                  {lastScore.skipped.anxiety > 0 && <p className="text-xs text-lila-ink">{t.unanswered(lastScore.skipped.anxiety)}</p>}
                </div>
              </div>
              <div className="relative h-40 mt-2" role="img" aria-label={byMonth.map((b) => `${monthName(b.m, lang)}: ${b.s ? `${t.mood} ${show(b.s.phq2)}, ${t.anxiety} ${show(b.s.gad2)}` : '—'}`).join('; ')}>
                <div className="absolute inset-x-0 border-t border-border" style={{ top: 0 }} />
                <span className="absolute left-0 -top-2.5 text-xs text-muted-foreground bg-card pr-1">6</span>
                <div className="absolute inset-x-0 border-t border-dashed border-primary/60" style={{ top: `${(1 - SCREEN_CUTOFF / 6) * 100}%` }} />
                <span className="absolute right-0 text-xs font-semibold text-vino bg-card pl-1" style={{ top: `calc(${(1 - SCREEN_CUTOFF / 6) * 100}% - 1.25rem)` }}>{t.threshold}</span>
                <div className="absolute inset-0 grid grid-cols-4 items-end border-b border-border">
                  {byMonth.map((b) => (
                    <div key={b.m} className="flex items-end justify-center gap-1.5 h-full">
                      {(['phq2', 'gad2'] as const).map((k) => (
                        <span key={k} className={`w-5 rounded-t-md ${b.s && b.s[k] != null ? (k === 'phq2' ? 'bg-primary' : 'bg-lila') : 'bg-secondary'}`}
                          style={{ height: b.s && b.s[k] != null ? `${Math.max(4, (b.s[k]! / 6) * 100)}%` : '4px' }} />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-4 text-center text-sm text-muted-foreground -mt-2">
                {byMonth.map((b) => <span key={b.m}>{capitalize(monthName(b.m, lang, 'short'))}</span>)}
              </div>
              <ul className="flex gap-4 text-sm text-muted-foreground">
                <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-primary" aria-hidden="true" />{t.mood}</li>
                <li className="flex items-center gap-1.5"><span className="size-3 rounded bg-lila" aria-hidden="true" />{t.anxiety}</li>
              </ul>
            </>
          )}
        </section>

        {(scoffPositive || (scoffDue && skippedOn !== today) || scoffMode !== 'ask') && (
          <section aria-labelledby="wb-food" className="bg-card rounded-card p-5 sm:p-7 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="size-12 shrink-0 rounded-2xl bg-verde-soft text-verde-ink flex items-center justify-center" aria-hidden="true"><Icon name="restaurant" size={22} /></span>
              <div>
                <h2 id="wb-food" className="text-foreground text-xl font-semibold tracking-tight">{t.food}</h2>
                <p className="text-sm text-muted-foreground">{t.foodMeta}</p>
              </div>
            </div>
            {scoffPositive && scoffMode !== 'answering' && (
              <div className="text-sm text-foreground bg-secondary rounded-2xl p-4 flex flex-col gap-2">
                <p>{t.scoffFlag}</p>
                {hideNumbers
                  ? <p className="text-muted-foreground">{t.scoffHidden}</p>
                  : <button type="button" onClick={() => void updateDisplayPrefs({ hideNumbers: true })} className="self-start inline-flex items-center min-h-10 font-semibold text-vino hover:underline">{t.scoffHide}</button>}
              </div>
            )}
            {scoffMode === 'saved' && <p role="status" className="text-sm text-verde-ink">{t.foodSaved}</p>}
            {scoffMode === 'pending' && <p role="status" className="text-sm text-muted-foreground">{t.foodPending}</p>}
            {scoffMode === 'answering' ? (
              <div className="flex flex-col gap-2">
                {SCOFF_QUESTIONS.map((k) => (
                  <label key={k} className="flex items-start gap-3 min-h-10 py-1 text-sm text-foreground cursor-pointer">
                    <input type="checkbox" className="size-5 mt-0.5 shrink-0 accent-primary" checked={scoffAnswers[k] === true} onChange={(e) => setScoffAnswers({ ...scoffAnswers, [k]: e.target.checked })} />
                    {t.scoffQ[k]}
                  </label>
                ))}
                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={saveScoff} className={primaryBtn}>{t.foodSave}</button>
                  <button type="button" onClick={() => setScoffMode('ask')} className="min-h-11 px-4 rounded-full text-sm font-semibold text-muted-foreground hover:text-foreground">{t.notNow}</button>
                </div>
              </div>
            ) : scoffMode === 'ask' && scoffDue && skippedOn !== today && (
              <>
                <p className="text-base text-foreground text-pretty">{t.foodIntro}</p>
                <div className="flex gap-3">
                  <button type="button" onClick={() => setScoffMode('answering')} className="inline-flex items-center min-h-12 px-6 rounded-full bg-secondary text-foreground text-base font-semibold hover:bg-rosa-soft">{t.answer}</button>
                  <button type="button" onClick={skipScoff} className="inline-flex items-center min-h-12 px-4 rounded-full text-base font-semibold text-muted-foreground hover:text-foreground">{t.notNow}</button>
                </div>
              </>
            )}
          </section>
        )}

        <p className="flex items-start gap-3 rounded-card bg-verde-soft p-5 text-sm text-foreground">
          <Icon name="lock" size={20} className="mt-0.5 shrink-0 text-verde-ink" /> {t.privacy}
        </p>
      </div>
    </div>
  );
};

/** State, saved checks and the screening reminder belong to one account. */
export const WellbeingCheck: React.FC<{ lang: Lang }> = ({ lang }) => (
  <AccountScope>{(userId) => <WellbeingInner lang={lang} userId={userId} />}</AccountScope>
);
export default WellbeingCheck;
