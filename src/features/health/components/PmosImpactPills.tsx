import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { evaluatePmosImpactDetails, type PmosImpactInput } from '@/lib/nutrition/pmosImpact';

const copy = {
  glucose: {
    balanced: ['Carga relativa baja', 'Low relative load', 'Los carbohidratos tienen una proporción favorable frente a la fibra y los azúcares disponibles.', 'Carbohydrates are balanced relative to the available fiber and sugar data.'],
    moderate: ['Carga relativa moderada', 'Moderate relative load', 'La proporción de carbohidratos y fibra orienta esta lectura. Cuando faltan azúcares, la lectura es parcial.', 'The carbohydrate-to-fiber ratio guides this reading. Missing sugar data limits the assessment.'],
    attention: ['Carga relativa alta', 'High relative load', 'Destacan los carbohidratos frente a la fibra o los azúcares frente a los carbohidratos. Puedes añadir verduras o legumbres si te apetece.', 'Carbohydrates are high relative to fiber or sugars make up a large share of carbohydrates. You can pair the meal with vegetables or legumes if you like.'],
    unknown: ['Datos insuficientes', 'Insufficient data', 'Hacen falta datos de carbohidratos y fibra para orientar esta lectura.', 'Carbohydrate and fiber data are needed for this assessment.'],
  },
  inflammation: {
    sources: ['Omega-3 o antioxidantes', 'Omega-3 or antioxidants', 'Se detectaron ingredientes que aportan omega-3, grasas saludables o compuestos vegetales antioxidantes.', 'Some listed ingredients provide omega-3, healthy fats, or antioxidant plant compounds.'],
    review: ['Revisa los ingredientes', 'Review ingredients', 'Se detectó carne procesada o un aceite refinado o hidrogenado. La respuesta inflamatoria depende del patrón de alimentación y del contexto individual.', 'Processed meat or a refined or hydrogenated oil was identified. Inflammatory response depends on dietary patterns and individual context.'],
    unknown: ['Sin señales claras', 'No clear signals', 'La lista disponible no permite valorar este eje con confianza.', 'The available ingredient list is insufficient for a confident assessment.'],
  },
  hormones: {
    both: ['Crucíferas y minerales', 'Cruciferous & minerals', 'Combina vegetales crucíferos con fuentes de magnesio, zinc o grasas vegetales de apoyo metabólico.', 'Combines cruciferous vegetables with sources of magnesium, zinc, or plant fats supporting metabolic balance.'],
    cruciferous: ['Incluye crucíferas', 'Includes cruciferous vegetables', 'Las crucíferas aportan fibra y compuestos vegetales como los glucosinolatos.', 'Cruciferous vegetables provide fiber and plant compounds such as glucosinolates.'],
    minerals: ['Aporta fuentes de minerales', 'Includes mineral sources', 'Algunos ingredientes aportan magnesio, zinc o grasas saludables que participan en funciones metabólicas y hormonales normales.', 'Some ingredients provide magnesium, zinc, or healthy fats involved in normal metabolic and hormonal function.'],
    unknown: ['Sin señales claras', 'No clear signals', 'Los ingredientes disponibles no permiten inferir un aporte específico para este eje.', 'The available ingredients do not indicate a specific contribution in this area.'],
  },
} as const;

const tone = (state: string) =>
  state === 'balanced' || state === 'sources' || state === 'both' || state === 'cruciferous' || state === 'minerals'
    ? 'text-leaf'
    : state === 'attention' || state === 'review' ? 'text-sun-ink' : state === 'moderate' ? 'text-foreground' : 'text-muted-foreground';

/**
 * PMOS reading of a plate on three axes. `cards` shows each status with its explanation in view
 * (meal analysis detail); the default keeps the compact form with the explanation in a tooltip.
 */
export function PmosImpactPills({ isEs, variant = 'compact', ...input }: PmosImpactInput & { isEs: boolean; variant?: 'compact' | 'cards' }) {
  const { impact, matches } = evaluatePmosImpactDetails(input, isEs);
  const formatMatched = (items: string[]) =>
    items.length > 0 ? `${isEs ? 'Detectado' : 'Detected'}: ${items.slice(0, 4).join(', ')}` : null;

  const areas = [
    { icon: 'bloodtype', title: isEs ? 'Glucosa e insulina' : 'Glucose and insulin', state: impact.glucose, copy: copy.glucose[impact.glucose], detected: null as string | null },
    { icon: 'spa', title: isEs ? 'Inflamación' : 'Inflammation', state: impact.inflammation, copy: copy.inflammation[impact.inflammation], detected: formatMatched(matches.inflammation) },
    { icon: 'vital_signs', title: isEs ? 'Hormonas' : 'Hormones', state: impact.hormones, copy: copy.hormones[impact.hormones], detected: formatMatched(matches.hormones) },
  ];
  const note = isEs ? 'Lectura educativa según los ingredientes disponibles. Las respuestas individuales pueden variar.' : 'Educational assessment based on available ingredients. Individual responses may vary.';

  if (variant === 'cards') {
    return (
      <section className="flex flex-col gap-3">
        <h4 className="flex items-center gap-1.5 text-base font-semibold text-foreground">
          {isEs ? 'Perfil nutricional SOMP' : 'PMOS nutrition profile'}
          <InfoTooltip label={isEs ? 'Qué es el perfil SOMP' : 'What the PMOS profile is'}><p>{note}</p></InfoTooltip>
        </h4>
        <ul className="grid gap-3 sm:grid-cols-3">
          {areas.map(({ icon, title, state, copy: [es, en, whyEs, whyEn], detected }) => (
            <li key={icon} className="rounded-2xl bg-secondary p-4 flex flex-col gap-1.5">
              <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span aria-hidden="true" className="material-symbols-outlined text-lg">{icon}</span>
                {title}
              </span>
              <span className={`text-base font-medium text-balance ${tone(state)}`}>{isEs ? es : en}</span>
              <p className="text-sm text-muted-foreground text-pretty">{isEs ? whyEs : whyEn}</p>
              {detected && <p className="text-xs text-muted-foreground">{detected}</p>}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <h4 className="font-semibold">{isEs ? 'Perfil nutricional SOMP' : 'PMOS nutrition profile'}</h4>
      <ul className="grid gap-2 sm:grid-cols-3">
        {areas.map(({ icon, title, copy: [es, en, whyEs, whyEn], detected }) => (
          <li key={icon} className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <span aria-hidden="true" className="material-symbols-outlined text-primary text-lg">{icon}</span>
              {title}
              <InfoTooltip label={isEs ? 'Por qué · ' + title : 'Why · ' + title}><p>{isEs ? whyEs : whyEn}</p></InfoTooltip>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{isEs ? es : en}</p>
            {detected && <p className="mt-1 text-xs text-muted-foreground">{detected}</p>}
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{note}</p>
    </section>
  );
}
