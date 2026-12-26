'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAppStore } from '@/stores/appStore';
import { useLanguage } from '@/i18n/LanguageContext';
import { Icon } from '@/components/ui/Icon';
import { usePMOSOverview } from '@/hooks/usePMOSOverview';
import { usePMOSSymptoms } from '@/hooks/usePMOSSymptoms';
import { scoresFromEntry } from '@/lib/pmos/symptomCatalog';
import BodyMetricsSection from './BodyMetricsSection';
import LabResultsSection from './LabResultsSection';
import { CheckupsCard } from './CheckupsCard';
import type { LabsTarget } from './checkupText';
import { CycleCard } from './CycleCard';
import { DiscoveriesCard, type TodaySymptoms } from './DiscoveriesCard';
import { MealGlucoseCard } from './MealGlucoseCard';
import Evolution90Card from './Evolution90Card';
import WellbeingCheck from './WellbeingCheck';
import HirsutismTracker from './HirsutismTracker';
import DiagnosisCard from './DiagnosisCard';
import SymptomSignals from './SymptomSignals';
import TreatmentComparison from './TreatmentComparison';
import PMOSHeader from './PMOSHeader';
import PMOSArticles from './PMOSArticles';
import { useConfiguredSymptoms } from './useConfiguredSymptoms';
import { PMOS_SYMPTOM_CONFIGS } from './symptomFaqData';
import { LAB_MARKERS, type LabMarker } from '@/lib/pmos/metrics';
import { InductionCycleCard, PregnancyGlucoseCard, PregnancyMedicationCard, PreconceptionCard } from '@/features/pregnancy/PregnancyCards';
import { activePregnancy, predictionsPaused } from '@/lib/cycle/pregnancy';
import type { Lang } from './ui';

type Tab = 'summary' | 'labs' | 'skin' | 'wellbeing';
const TABS: { id: Tab; icon: string; es: string; en: string; shortEs: string; shortEn: string; subEs: string; subEn: string }[] = [
  { id: 'summary', icon: 'analytics', es: 'Resumen', en: 'Summary', shortEs: 'Resumen', shortEn: 'Summary',
    subEs: 'Tu diagnóstico, ciclos, controles y lecturas en un lugar', subEn: 'Your diagnosis, cycles, check-ups and reading in one place' },
  { id: 'labs', icon: 'science', es: 'Análisis y medidas', en: 'Labs & measurements', shortEs: 'Análisis', shortEn: 'Labs',
    subEs: 'Resultados de laboratorio y medidas en casa', subEn: 'Lab results and home measurements' },
  { id: 'skin', icon: 'person_simple', es: 'Vello y señales', en: 'Hair & signs', shortEs: 'Vello', shortEn: 'Hair',
    subEs: 'Escala de vello, señales de tu registro y cambios de tratamiento', subEn: 'Hair scale, signs from your log and treatment changes' },
  { id: 'wellbeing', icon: 'favorite', es: 'Bienestar', en: 'Wellbeing', shortEs: 'Bienestar', shortEn: 'Wellbeing',
    subEs: 'Un chequeo corto cada mes para tu ánimo, ansiedad y sueño', subEn: 'A short monthly check-in for your mood, anxiety and sleep' },
];

/** Today's symptom load from the configured symptoms (0-3 each). */
function useTodaySymptoms(lang: Lang) {
  const { todayEntry, alerts } = usePMOSSymptoms(30);
  const [configured] = useConfiguredSymptoms();
  const scores = scoresFromEntry(todayEntry ?? {});
  const rated = configured.flatMap((key) => { const s = scores[key as keyof typeof scores]; return s == null ? [] : [s]; });
  const es = lang === 'es';
  let today: TodaySymptoms = { label: null, tone: 'ok' };
  if (rated.length) {
    const total = rated.reduce<number>((a, b) => a + b, 0);
    const max = rated.length * 3;
    const pct = (total / max) * 100;
    today = {
      label: pct === 0 ? (es ? 'Sin síntomas' : 'No symptoms') : pct <= 33 ? (es ? 'Carga leve' : 'Mild load') : pct <= 66 ? (es ? 'Carga moderada' : 'Moderate load') : (es ? 'Carga elevada' : 'High load'),
      tone: pct <= 33 ? 'ok' : pct <= 66 ? 'mid' : 'high',
      points: es ? `${total} de ${max} puntos` : `${total} of ${max} points`,
    };
  }
  return { today, alerts };
}

/** Skin symptoms are logged daily and routines live in their own view: ways to get there. */
const SkinLinks: React.FC<{ lang: Lang }> = ({ lang }) => {
  const es = lang === 'es';
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {([
        ['/log?tab=symptoms', 'edit_note', 'bg-rosa-soft', 'text-vino', es ? 'Registro diario' : 'Daily log', es ? 'Tus síntomas de piel de cada día' : 'Your daily skin symptoms'],
        ['/skincare', 'spa', 'bg-lila-soft', 'text-lila-ink', es ? 'Hábitos y piel' : 'Habits & skin', es ? 'Rutinas, productos y fotos privadas' : 'Routines, products and private photos'],
      ] as const).map(([href, icon, soft, ink, title, note]) => (
        <Link key={href} href={href} className={`flex items-center gap-3 rounded-3xl p-3 text-[15px] font-semibold leading-tight text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${soft}`}>
          <span aria-hidden="true" className={`grid size-11 shrink-0 place-items-center rounded-full bg-card ${ink}`}><Icon name={icon} size={22} /></span>
          <span>{title}<span className="mt-0.5 block text-[13px] font-normal text-muted-foreground">{note}</span></span>
        </Link>
      ))}
    </div>
  );
};

const MemberContent: React.FC<{ lang: Lang }> = ({ lang }) => {
  const es = lang === 'es';
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('summary');
  const [labsFocus, setLabsFocus] = useState<{ marker: LabMarker } | null>(null);
  const [homeForm, setHomeForm] = useState<object | null>(null);
  const { data, loading } = usePMOSOverview();
  const { today, alerts } = useTodaySymptoms(lang);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('tab');
    // The visit has its own screen; old links to the kit's tab still arrive here.
    if (requested === 'visit') { router.replace(`/visit${window.location.hash}`); return; }
    if (TABS.some((t) => t.id === requested)) setTab(requested as Tab);
    const requestedMarker = params.get('marker');
    if (requestedMarker === 'home') setHomeForm({});
    else if (requestedMarker && LAB_MARKERS.some((m) => m.key === requestedMarker)) {
      setLabsFocus({ marker: requestedMarker as LabMarker });
    }
  }, [router]);

  const go = (next: Tab, scroll = false) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url);
    if (scroll) document.getElementById('pmos-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const openLabs = (target?: LabsTarget) => {
    // The home measures open in a window; a marker scrolls its own panel into view on phones.
    if (target === 'home') setHomeForm({});
    else if (target) setLabsFocus({ marker: target });
    go('labs', target !== 'home');
  };

  const onTabKey = (e: React.KeyboardEvent) => {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const i = TABS.findIndex((t) => t.id === tab);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1
      : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    go(TABS[next].id);
    document.getElementById(`pmos-tab-${TABS[next].id}`)?.focus({ preventScroll: true });
  };

  const current = TABS.find((t) => t.id === tab)!;
  const pregnancy = data ? activePregnancy(data.pregnancies, data.today) : null;
  const paused = data ? predictionsPaused(data.periodStarts.at(-1) ?? null, data.pregnancies, data.today) : false;

  return (
    <div className="flex flex-col gap-4">
      <div id="pmos-top" className="scroll-mt-6">
        <PMOSHeader lang={lang} subtitle={es ? current.subEs : current.subEn} showLogCta />
      </div>
      <div role="tablist" aria-label={es ? 'Secciones de SOMP' : 'PMOS sections'} onKeyDown={onTabKey}
        className="grid w-full grid-cols-4 gap-0.5 rounded-[26px] bg-segmented p-1 lg:flex lg:w-fit lg:rounded-full">
        {TABS.map((t) => (
          <button key={t.id} id={`pmos-tab-${t.id}`} role="tab" type="button" aria-selected={tab === t.id} aria-label={t[lang]}
            aria-controls={`pmos-panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => go(t.id)}
            className={`flex min-w-0 flex-col items-center justify-center gap-0.5 min-h-[54px] rounded-[22px] text-[13px] transition-colors cursor-pointer lg:min-h-12 lg:flex-row lg:gap-2 lg:rounded-full lg:px-4 lg:text-sm lg:whitespace-nowrap xl:px-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${tab === t.id ? 'bg-foreground text-background font-semibold' : 'font-medium text-foreground hover:bg-card/60'}`}>
            <Icon name={t.icon} size={20} />
            <span className="lg:hidden">{es ? t.shortEs : t.shortEn}</span><span className="hidden lg:inline">{t[lang]}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`pmos-panel-${tab}`} aria-labelledby={`pmos-tab-${tab}`} className="flex flex-col gap-4">
        {tab === 'summary' && (
          loading || !data ? <p className="text-sm text-muted-foreground">{es ? 'Cargando…' : 'Loading…'}</p> : (
            <>
              {alerts.length > 0 && (
                <div role="status" className="flex items-start gap-3 rounded-card bg-destructive/10 p-5">
                  <Icon name="warning" size={24} className="text-destructive shrink-0" />
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-foreground">{es ? 'Síntomas elevados en los últimos 7 días' : 'Elevated symptoms in the past 7 days'}</h2>
                    <p className="mt-1 text-sm text-foreground text-pretty">
                      {es ? 'Tus niveles de ' : 'Your '}
                      <strong className="font-semibold">{alerts.map((a) => PMOS_SYMPTOM_CONFIGS[a]?.name[lang] ?? a).join(', ')}</strong>
                      {es
                        ? ' han estado altos de forma constante durante la última semana. Considera comentarlo con tu especialista.'
                        : ` ${alerts.length === 1 ? 'has' : 'have'} been consistently high over the past 7 days. Consider reviewing this with your healthcare provider.`}
                    </p>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                <CycleCard lang={lang} data={data} paused={paused} className={`min-w-0 ${paused ? 'xl:col-span-12' : 'xl:col-span-8'}`} />
                <CheckupsCard lang={lang} data={data} onOpenLabs={openLabs} wide={paused} className={`min-w-0 ${paused ? 'xl:col-span-12' : 'xl:col-span-4'}`} />
                <Evolution90Card lang={lang} data={data} className="min-w-0 xl:col-span-8" />
                <DiscoveriesCard lang={lang} data={data} today={today} onAddGlucose={() => openLabs('home')} className="min-w-0 xl:col-span-4" />
              </div>
              <div className="grid grid-cols-1 items-start gap-4 empty:hidden lg:grid-cols-2 lg:[&>*:last-child:nth-child(odd)]:col-span-2">
                {pregnancy && <PregnancyMedicationCard lang={lang} />}
                {pregnancy && <PregnancyGlucoseCard lang={lang} data={data} pregnancy={pregnancy} />}
                {!paused && <PreconceptionCard lang={lang} data={data} />}
                <InductionCycleCard lang={lang} data={data} />
                <MealGlucoseCard lang={lang} data={data} />
              </div>
              <DiagnosisCard lang={lang} data={data} onOpenLabs={openLabs} />
              <PMOSArticles lang={lang} />
            </>
          )
        )}
        {tab === 'labs' && (
          <LabResultsSection lang={lang} focus={labsFocus}>
            <BodyMetricsSection lang={lang} openForm={homeForm} />
          </LabResultsSection>
        )}
        {tab === 'skin' && (
          <>
            <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
              <HirsutismTracker lang={lang} className="min-w-0 xl:col-span-7" />
              <div className="flex min-w-0 flex-col gap-4 xl:col-span-5">
                <SymptomSignals lang={lang} />
                <SkinLinks lang={lang} />
              </div>
            </div>
            <TreatmentComparison lang={lang} />
          </>
        )}
        {tab === 'wellbeing' && <WellbeingCheck lang={lang} />}
      </div>
    </div>
  );
};

/** Signed-out view: what the kit does, with a sign-up prompt. */
const GuestContent: React.FC<{ lang: Lang }> = ({ lang }) => {
  const setSignupPromptOpen = useAppStore((s) => s.setSignupPromptOpen);
  const es = lang === 'es';
  return (
    <div className="flex flex-col gap-6">
      <PMOSHeader lang={lang} subtitle={TABS[0][es ? 'subEs' : 'subEn']} showLogCta={false} />
      <section className="bg-card rounded-card p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex flex-col gap-2">
          <h2 className="text-foreground text-xl font-semibold tracking-tight text-balance">{es ? 'Sigue tu glucosa, análisis y ciclo' : 'Track glucose, labs and your cycle range'}</h2>
          <p className="text-muted-foreground text-sm sm:text-base text-pretty max-w-[60ch]">
            {es
              ? 'Crea una cuenta gratis para registrar glucosa, insulina, presión, medidas y análisis, ver si tu tratamiento funciona y recibir una predicción basada en tus propios ciclos.'
              : 'Create a free account to log glucose, insulin, blood pressure, measurements and lab results, see whether your treatment is working and get a prediction based on your own cycles.'}
          </p>
          <p className="text-sm text-muted-foreground pt-2">{es ? 'Vista de ejemplo, no son datos reales.' : 'Preview only, not real data.'}</p>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {([
              ['water_drop', es ? 'Estado del ciclo' : 'Cycle status', es ? 'Día 14, fase ovulatoria' : 'Day 14, ovulatory phase'],
              ['event_upcoming', es ? 'Próxima regla' : 'Next period', es ? 'En 12 días' : 'In 12 days'],
              ['restaurant', es ? 'Glucosa tras comidas' : 'Glucose after meals', '112 mg/dL'],
            ] as const).map(([icon, l, v]) => (
              <li key={l} className="flex items-center gap-3 rounded-2xl bg-secondary px-3 py-2.5">
                <Icon name={icon} size={20} className="text-primary shrink-0" />
                <span className="flex flex-col min-w-0">
                  <span className="text-sm text-muted-foreground">{l}</span>
                  <span className="text-sm font-semibold text-muted-foreground">{v}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <button type="button" onClick={() => setSignupPromptOpen(true)} className="shrink-0 min-h-12 bg-primary hover:bg-primary-hover text-primary-foreground text-base font-semibold px-6 rounded-full">
          {es ? 'Crear cuenta' : 'Create account'}
        </button>
      </section>
      <PMOSArticles lang={lang} />
    </div>
  );
};

/** The PMOS kit. Tracking tools store personal health data, so they only render for signed-in users. */
const PMOSMemberTools: React.FC = () => {
  const user = useAppStore((s) => s.user);
  const authReady = useAppStore((s) => s.authReady);
  const { language } = useLanguage();
  const lang: Lang = language === 'es' ? 'es' : 'en';
  if (!authReady) return null;
  return user ? <MemberContent lang={lang} /> : <GuestContent lang={lang} />;
};

export default PMOSMemberTools;
