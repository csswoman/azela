'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { landingContent } from './landingContent';
import s from './FeaturePreview.module.css';

export type Feature = 'cycle' | 'pmos' | 'nutrition' | 'movement' | 'care' | 'habits' | 'partner' | 'report';
const photos = ['var(--peach)', 'var(--blush)', 'var(--leaf-soft)'];
const phases = {
  es: [
    { name: 'Menstrual', days: 'Días 1 a 5', phase: 'var(--bud)', soft: 'var(--blush)', food: 'Lentejas con espinaca y limón', low: 'Estiramientos suaves en casa', ok: 'Caminata tranquila de 20 minutos' },
    { name: 'Folicular', days: 'Días 6 a 13', phase: 'var(--leaf)', soft: 'var(--leaf-soft)', food: 'Panqueques de avena y plátano', low: 'Paseo corto al aire libre', ok: 'Fuerza a tu ritmo' },
    { name: 'Ovulatoria', days: 'Días 14 a 16', phase: 'var(--primary)', soft: 'var(--blossom-soft)', food: 'Salmón al horno con espárragos', low: 'Movilidad y respiración', ok: 'Fuerza o intervalos cortos' },
    { name: 'Lútea', days: 'Días 17 a 28', phase: 'var(--luteal)', soft: 'var(--peach)', food: 'Causa limeña con aguacate', low: 'Yoga suave o descanso activo', ok: 'Pilates o fuerza moderada' },
  ],
  en: [
    { name: 'Menstrual', days: 'Days 1 to 5', phase: 'var(--bud)', soft: 'var(--blush)', food: 'Lentils with spinach and lemon', low: 'Gentle stretching at home', ok: 'Easy 20-minute walk' },
    { name: 'Follicular', days: 'Days 6 to 13', phase: 'var(--leaf)', soft: 'var(--leaf-soft)', food: 'Oat and banana pancakes', low: 'Short walk outdoors', ok: 'Strength at your own pace' },
    { name: 'Ovulatory', days: 'Days 14 to 16', phase: 'var(--primary)', soft: 'var(--blossom-soft)', food: 'Baked salmon with asparagus', low: 'Mobility and breathing', ok: 'Strength or short intervals' },
    { name: 'Luteal', days: 'Days 17 to 28', phase: 'var(--luteal)', soft: 'var(--peach)', food: 'Peruvian causa with avocado', low: 'Gentle yoga or active rest', ok: 'Pilates or moderate strength' },
  ],
};

export function FeaturePreview({ feature, language }: { feature: Feature; language: 'es' | 'en' }) {
  const es = language === 'es';
  const t = landingContent[language];
  const [recipe, setRecipe] = useState(0);
  const [mealDay, setMealDay] = useState(0);
  const [weekPlan, setWeekPlan] = useState<Record<number, number>>({});
  const weekdays = es ? ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const [routine, setRoutine] = useState(0);
  const [evening, setEvening] = useState(false);
  const [checked, setChecked] = useState<number[]>([]);
  const [water, setWater] = useState(3);
  const [severity, setSeverity] = useState(1);
  const [report, setReport] = useState([true, true, false, false]);
  const [phase, setPhase] = useState(1);
  const [lowEnergy, setLowEnergy] = useState(false);
  const [shared, setShared] = useState([false, false, false]);
  const toggle = (index: number) => setChecked(old=>old.includes(index)?old.filter(i=>i!==index):[...old,index]);
  const title = {cycle:es?'Mi día según mi fase':'My day by phase',partner:es?'Compartir con mi pareja':'Sharing with my partner',pmos:es?'Mi registro de hoy':'My daily check-in', nutrition:es?'Mis comidas de la semana':'My meals for the week',movement:es?'Mi sesión de movimiento':'My movement session',care:es?'Mi rutina de piel':'My skin routine',habits:es?'Pequeños hábitos, cada día':'Small habits, every day',report:es?'Preparar mi informe':'Prepare my report'}[feature];
  const exercises = [es?['Sentadilla','Puente de glúteos','Remo con mancuernas']:['Squat','Glute bridge','Dumbbell row'],es?['Movilidad de hombros','Estiramiento de cadera','Respiración tranquila']:['Shoulder mobility','Hip stretch','Calm breathing'],es?['Preparar mi paseo','Caminar a mi ritmo','Registrar cómo me siento']:['Get ready to walk','Walk at my own pace','Log how I feel']][routine];
  const skinSteps = evening ? (es?['Limpieza de noche','Mi producto habitual','Hidratación']:['Evening cleanse','My usual product','Moisturizer']) : (es?['Limpieza suave','Hidratación','Protección solar']:['Gentle cleanse','Moisturizer','Sun protection']);
  const severityLabels = es ? ['Sin molestias', 'Leve', 'Moderada', 'Intensa'] : ['None', 'Mild', 'Moderate', 'Severe'];
  const assignedCount = Object.keys(weekPlan).length;
  const isCurrentAssigned = weekPlan[mealDay] === recipe;
  return <div className={s.preview} data-feature={feature}>
    <div className={s.previewHeader}><span>CycleSync</span><span>{es?'Demo interactiva':'Interactive demo'}</span></div>
    <h3>{title}</h3>
    {feature==='cycle' && (()=>{ const p=phases[language][phase]; return <>
      <div className={`${s.segment} ${s.segmentWrap}`} role="group" aria-label={es?'Elegir fase de ejemplo':'Choose an example phase'}>{phases[language].map((item,i)=><button type="button" key={item.name} aria-pressed={phase===i} onClick={()=>setPhase(i)}>{item.name}</button>)}</div>
      <div className={s.phaseCard} style={{background:p.soft}}><span style={{color:p.phase}}><Icon name="calendar_month" size={22}/></span><div><strong>{p.name}</strong><span>{p.days} · {es?'referencia orientativa':'indicative reference'}</span></div></div>
      <div className={s.segment} role="group" aria-label={es?'Mi energía de hoy':'My energy today'}>{[false,true].map(low=><button type="button" key={String(low)} aria-pressed={lowEnergy===low} onClick={()=>setLowEnergy(low)}><Icon name="bolt" size={17}/>{es?(low?'Poca energía':'Con energía'):(low?'Low energy':'Good energy')}</button>)}</div>
      <div className={s.recordRows} aria-live="polite"><div><Icon name="restaurant" size={20}/><span>{es?'Para comer':'To eat'}</span><strong>{p.food}</strong></div><div><Icon name="fitness_center" size={20}/><span>{es?'Para moverte':'To move'}</span><strong>{lowEnergy?p.low:p.ok}</strong></div></div>
      <p className={s.feedback}>{es?'Las fases son estimaciones. Si tu ciclo es irregular, guíate por cómo te sientes. Son ideas, no indicaciones médicas.':'Phases are estimates. If your cycle is irregular, follow how you feel. These are ideas, not medical advice.'}</p>
    </>; })()}
    {feature==='partner' && <>
      <div className={s.checklist} role="group" aria-label={es?'Lo que compartes':'What you share'}>{(es?['Tarjeta de bienestar (24 horas)','Periodos desde una fecha','Fechas íntimas elegidas']:['Wellbeing card (24 hours)','Periods from a date','Selected intimate dates']).map((name,i)=><label key={name}><input type="checkbox" checked={shared[i]} onChange={()=>setShared(old=>old.map((v,n)=>i===n?!v:v))}/><span>{name}</span><Icon name={shared[i]?'visibility':'visibility_off'} size={18}/></label>)}</div>
      <h4>{es?'Lo que ve tu pareja':'What your partner sees'}</h4>
      <div className={s.recordRows} aria-live="polite">{(es?[['Hoy necesito un día tranquilo.','Tarjeta'],['Periodo del 12 al 16, desde la fecha elegida.','Periodos'],['2 fechas, sin detalles ni número de encuentros.','Fechas']]:[['I need a quiet day today.','Card'],['Period from the 12th to the 16th, from the chosen date.','Periods'],['2 dates, no details or number of encounters.','Dates']]).map(([text,label],i)=><div key={label}><Icon name={shared[i]?'check_circle':'lock'} size={20}/><span>{shared[i]?text:(es?'Nada compartido':'Nothing shared')}</span><strong>{label}</strong></div>)}</div>
      <button type="button" className={s.demoAction} disabled={!shared.some(Boolean)} onClick={()=>setShared([false,false,false])}><Icon name="link_off" size={18}/>{es?'Desvincular y dejar de compartir':'Unlink and stop sharing'}</button>
      <p className={s.feedback}>{es?'Cada persona usa su propia cuenta. Tú decides qué compartes y puedes retirarlo en cualquier momento.':'Each person uses their own account. You decide what to share and can withdraw it at any time.'}</p>
    </>}
    {feature==='pmos' && <>
      <div className={s.week} aria-label={es?'Semana de ejemplo':'Example week'}>{(es?['L','M','X','J','V','S','D']:['M','T','W','T','F','S','S']).map((day,i)=><span key={i} data-today={i===3}>{day}<strong>{12+i}</strong>{i<4&&<Icon name="check" size={12}/>}</span>)}</div>
      <div className={s.energy}><Icon name="bolt" size={22}/><span>{t.hero.energy}</span><strong>7 / 10</strong></div>
      <label className={s.rangeLabel}>{es?'Acné · intensidad de ejemplo':'Acne · example severity'}<strong>{severityLabels[severity]}</strong><input type="range" min="0" max="3" value={severity} aria-valuetext={severityLabels[severity]} onChange={e=>setSeverity(Number(e.target.value))}/></label>
      <div className={s.recordRows}><div><Icon name="medication" size={20}/><span>{es?'Medicación de hoy':'Today’s medication'}</span><strong>{es?'Registrada':'Logged'}</strong></div><div><Icon name="sentiment_satisfied" size={20}/><span>{es?'Ánimo':'Mood'}</span><strong>{es?'Tranquila':'Calm'}</strong></div></div>
    </>}
    {feature==='nutrition' && <>
      <div key={recipe} role="img" aria-label={t.nutrition.recipes[recipe]} className={s.food} style={{ background: photos[recipe], minHeight: 170 }} />
      <div className={s.recipePicker} role="group" aria-label={es?'Elegir receta de ejemplo':'Choose an example recipe'}>{photos.map((photo,i)=><button type="button" key={photo} aria-label={t.nutrition.recipes[i]} aria-pressed={recipe===i} onClick={()=>setRecipe(i)}><span style={{ display: 'block', width: '100%', height: '100%', minHeight: 48, background: photo }} />{recipe===i&&<Icon name="check_circle" size={18}/>}</button>)}</div>
      <h4>{t.nutrition.recipes[recipe]}</h4>
      <div className={s.planner} role="group" aria-label={es?'Planificador semanal de ejemplo':'Example weekly planner'}>{weekdays.map((day,i)=><button type="button" key={i} aria-pressed={mealDay===i} onClick={()=>setMealDay(i)}>{day}{weekPlan[i]!==undefined&&<Icon name="check" size={12}/>}</button>)}</div>
      <p className={s.feedback} aria-live="polite">{weekdays[mealDay]} · {weekPlan[mealDay]===undefined?(es?'Sin receta asignada':'No recipe assigned'):t.nutrition.recipes[weekPlan[mealDay]]}</p>
      <button type="button" className={s.demoAction} onClick={()=>setWeekPlan(old=>{const next={...old};if(isCurrentAssigned){delete next[mealDay];}else{next[mealDay]=recipe;}return next;})}><Icon name={isCurrentAssigned?'check':'calendar_month'} size={18}/>{isCurrentAssigned?(es?'Quitar de este día':'Remove from this day'):(es?'Añadir a este día':'Add to this day')}</button>
      <p className={s.feedback} role="status">{es?`${assignedCount} días con receta en tu plan de ejemplo`:`${assignedCount} days planned in your example`}</p>
    </>}
    {feature==='movement' && <>
      <div className={s.workoutImage} style={{ background: 'var(--leaf-soft)', minHeight: 150 }}><span><Icon name={['fitness_center','self_improvement','directions_walk'][routine]} size={24}/>{(es?['Fuerza','Movilidad','Paseo']:['Strength','Mobility','Walk'])[routine]}</span></div>
      <div className={s.segment} role="group" aria-label={es?'Elegir movimiento':'Choose movement'}>{(es?['Fuerza','Movilidad','Paseo']:['Strength','Mobility','Walk']).map((label,i)=><button type="button" key={label} aria-pressed={routine===i} onClick={()=>{setRoutine(i);setChecked([]);}}>{label}</button>)}</div>
      <div className={s.checklist}>{exercises.map((name,i)=><label key={name}><input type="checkbox" checked={checked.includes(i)} onChange={()=>toggle(i)}/><span>{name}</span></label>)}</div><p className={s.feedback} role="status">{checked.length} / 3 {es?'pasos del ejemplo completados':'example steps completed'}</p>
    </>}
    {feature==='care' && <>
      <div className={s.skinVisual}><Icon name={evening?'bedtime':'light_mode'} size={48}/><div><strong>{es?(evening?'Un momento para cerrar el día':'Un momento para empezar el día'):(evening?'A moment to end the day':'A moment to start the day')}</strong><span>{es?'Tus pasos, tus productos, tu registro.':'Your steps, your products, your records.'}</span></div></div>
      <div className={s.segment} role="group" aria-label={es?'Rutina de cuidado':'Skin-care routine'}>{[false,true].map(night=><button type="button" key={String(night)} aria-pressed={evening===night} onClick={()=>{setEvening(night);setChecked([]);}}><Icon name={night?'bedtime':'light_mode'} size={17}/>{es?(night?'Noche':'Mañana'):(night?'Evening':'Morning')}</button>)}</div>
      <div className={s.checklist}>{skinSteps.map((name,i)=><label key={name}><input type="checkbox" checked={checked.includes(i)} onChange={()=>toggle(i)}/><span>{name}</span></label>)}</div><p className={s.feedback}>{es?'Ejemplo de organización de una rutina personal. No es una recomendación de productos.':'Example of organizing a personal routine. This is not a product recommendation.'}</p>
    </>}
    {feature==='habits' && <>
      <div className={s.water}><Icon name="water_drop" size={38}/><h4>{es?'Mi hidratación':'My hydration'}</h4><output aria-live="polite" aria-atomic="true" aria-label={es?"Vasos registrados en la demo":"Glasses logged in the demo"}>{water} / 8</output><div className={s.glasses} aria-hidden="true">{Array.from({length:8},(_,i)=><span key={i} data-filled={i<water}><Icon name="water_drop" size={23}/></span>)}</div><div className={s.counter}><button type="button" aria-label={es?'Quitar un vaso del ejemplo':'Remove an example glass'} disabled={water===0} onClick={()=>setWater(v=>v-1)}><Icon name="remove" size={18}/></button><span>{es?'vasos de ejemplo':'example glasses'}</span><button type="button" aria-label={es?'Añadir un vaso al ejemplo':'Add an example glass'} disabled={water===8} onClick={()=>setWater(v=>v+1)}><Icon name="add" size={18}/></button></div></div>
      <div className={s.checklist}>{(es?['Registrar mi descanso','Tomarme una pausa']:['Log my sleep','Take a mindful break']).map((name,i)=><label key={name}><input type="checkbox" checked={checked.includes(i)} onChange={()=>toggle(i)}/><span>{name}</span></label>)}</div><p className={s.feedback}>{es?'Meta ilustrativa: en la app puedes definir tus propios hábitos.':'Illustrative goal: in the app, you can define your own habits.'}</p>
    </>}
    {feature==='report' && <>
      <div className={s.paperHeading}><Icon name="description" size={38}/><div><strong>{es?'Mi resumen de salud':'My health summary'}</strong><span>PDF · {es?'Ejemplo de selección':'Example selection'}</span></div></div>
      <div className={s.checklist}>{(es?['Ciclo y síntomas','Medicación','Resultados de laboratorio','Historial médico']:['Cycle and symptoms','Medication','Laboratory results','Medical history']).map((name,i)=><label key={name}><input type="checkbox" checked={report[i]} onChange={()=>setReport(old=>old.map((v,n)=>i===n?!v:v))}/><span>{name}</span><Icon name={report[i]?'visibility':'visibility_off'} size={18}/></label>)}</div><div className={s.reportCount} role="status"><strong>{report.filter(Boolean).length}</strong><span>{es?'secciones seleccionadas en este ejemplo':'sections selected in this example'}</span></div><p className={s.feedback}>{t.report.note}</p>
    </>}
    <p className={s.demoNote}><Icon name="info" size={15}/>{es?'Datos ilustrativos. Los cambios de esta demo no se guardan.':'Illustrative data. Demo changes are not saved.'}</p>
  </div>;
}
