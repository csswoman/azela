'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { FeaturePreview, type Feature } from './FeaturePreview';
import { landingContent } from './landingContent';
import s from './ProductExplorer.module.css';

const features: Feature[] = ['pmos', 'cycle', 'nutrition', 'movement', 'care', 'habits', 'report', 'partner'];
const names = {es:['PMOS','Ciclo','Nutrición','Movimiento','Piel','Hábitos','Consulta','Pareja'],en:['PMOS','Cycle','Nutrition','Movement','Skin','Habits','Appointment','Partner']};
const editorialFeatures = new Set<Feature>(['pmos', 'cycle', 'care', 'habits', 'report', 'partner']);

export function ProductExplorer({language,onFeatureChange}:{language:'es'|'en';onFeatureChange?:(feature:Feature)=>void}) {
  const [active,setActive]=useState(0);
  const buttons=useRef<(HTMLButtonElement|null)[]>([]);
  const t=landingContent[language],es=language==='es',feature=features[active];
  const copy=feature==='pmos'?{title:t.tracking.title,body:t.tracking.body,points:t.pmos.points.map(p=>p.title),cta:t.tracking.cta}:t[feature];
  const photoAlt: Partial<Record<Feature, string>> = {pmos:t.editorial.restAlt,report:t.editorial.workAlt,partner:t.editorial.kitchenAlt};
  useEffect(()=>{
    const select=()=>{const key=location.hash.slice(1);const index=features.indexOf(key as Feature);if(index>=0){setActive(index);onFeatureChange?.(features[index]);}};
    select();window.addEventListener('hashchange',select);return()=>window.removeEventListener('hashchange',select);
  },[onFeatureChange]);
  const choose=(index:number,focus=false)=>{const next=(index+features.length)%features.length;setActive(next);onFeatureChange?.(features[next]);if(focus){buttons.current[next]?.focus();buttons.current[next]?.scrollIntoView({block:'nearest',inline:'nearest'});}};
  return <section id="dashboard-preview" className={s.explorer} aria-labelledby="explorer-title">
    <div className={s.heading}><h2 id="explorer-title">{es?'Todo tu bienestar, en un solo lugar.':'Your wellbeing, all in one place.'}</h2><p>{es?'Explora tus herramientas para el día a día. Con y sin PMOS.':'Explore your everyday tools. With or without PMOS.'}</p></div>
    <div className={s.tabs} role="tablist" aria-label={es?'Explorar funcionalidades':'Explore features'}>{features.map((f,i)=><button key={f} ref={el=>{buttons.current[i]=el;}} type="button" role="tab" id={`explorer-tab-${f}`} aria-selected={i===active} aria-controls="explorer-panel" tabIndex={i===active?0:-1} onClick={()=>choose(i)} onKeyDown={event=>{const next=event.key==='ArrowRight'?active+1:event.key==='ArrowLeft'?active-1:event.key==='Home'?0:event.key==='End'?features.length-1:null;if(next!==null){event.preventDefault();choose(next,true);}}}>{names[language][i]}</button>)}</div>
    <div id="explorer-panel" role="tabpanel" aria-labelledby={`explorer-tab-${feature}`} className={s.panel} data-feature={feature}>
      <div className={s.copy} key={`copy-${feature}`}><h3>{copy.title}</h3><p>{copy.body}</p><ul>{copy.points.map(point=><li key={point}><Icon name="check_circle" size={19}/>{point}</li>)}</ul><Link href={feature==='pmos'||feature==='care'?'/pmos':feature==='nutrition'?'/nutrition':feature==='movement'?'/routines':'/register'}>{copy.cta}<Icon name="arrow_forward" size={19}/></Link><p className={s.disclosure}>{es?'Prueba los controles: son ejemplos y no guardan datos.':'Try the controls: these examples do not save data.'}</p></div>
      <div className={s.stage} key={feature}>
        <div className={s.photo} style={{ background: 'var(--wash)' }} role={photoAlt[feature] ? 'img' : undefined} aria-label={photoAlt[feature]} aria-hidden={!photoAlt[feature] || undefined} />
        <div className={s.demo}><FeaturePreview feature={feature} language={language}/></div>
        <div className={s.stageFooter}>
          {editorialFeatures.has(feature) && <p className={s.photoDisclosure}>{t.editorial.photoNote}</p>}
          <div className={s.arrows}><button type="button" aria-label={es?'Función anterior':'Previous feature'} onClick={()=>choose(active-1)}><Icon name="chevron_left" size={22}/></button><span>{active+1} / {features.length}</span><button type="button" aria-label={es?'Siguiente función':'Next feature'} onClick={()=>choose(active+1)}><Icon name="chevron_right" size={22}/></button></div>
        </div>
      </div>
    </div>
  </section>;
}
