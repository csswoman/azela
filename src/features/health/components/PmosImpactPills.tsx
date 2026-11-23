import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { evaluatePmosImpact, type PmosImpactInput } from '@/lib/nutrition/pmosImpact';

const copy = {
  glucose: {
    balanced: ['Carga relativa baja', 'Low relative load', 'Los carbohidratos tienen una proporción favorable frente a la fibra y los azúcares disponibles.', 'Carbohydrates are balanced relative to the available fiber and sugar data.'],
    moderate: ['Carga relativa moderada', 'Moderate relative load', 'La proporción de carbohidratos y fibra orienta esta lectura. Cuando faltan azúcares, la lectura es parcial.', 'The carbohydrate-to-fiber ratio guides this reading. Missing sugar data limits the assessment.'],
    attention: ['Carga relativa alta', 'High relative load', 'Destacan los carbohidratos frente a la fibra o los azúcares frente a los carbohidratos. Puedes añadir verduras o legumbres si te apetece.', 'Carbohydrates are high relative to fiber or sugars make up a large share of carbohydrates. You can pair the meal with vegetables or legumes if you like.'],
    unknown: ['Datos insuficientes', 'Insufficient data', 'Hacen falta datos de carbohidratos y fibra para orientar esta lectura.', 'Carbohydrate and fiber data are needed for this assessment.'],
  },
  inflammation: {
    sources: ['Omega-3 o compuestos vegetales', 'Omega-3 or plant compounds', 'Se detectaron ingredientes que pueden aportar omega-3 o compuestos antioxidantes.', 'Some listed ingredients can provide omega-3 or antioxidant compounds.'],
    review: ['Revisa los ingredientes', 'Review ingredients', 'Se detectó carne procesada o un aceite refinado o hidrogenado. La respuesta inflamatoria depende del patrón de alimentación y del contexto individual.', 'Processed meat or a refined or hydrogenated oil was identified. Inflammatory response depends on dietary patterns and individual context.'],
    unknown: ['Sin señales claras', 'No clear signals', 'La lista disponible no permite valorar este eje con confianza.', 'The available ingredient list is insufficient for a confident assessment.'],
  },
  hormones: {
    cruciferous: ['Incluye crucíferas', 'Includes cruciferous vegetables', 'Las crucíferas aportan fibra y compuestos vegetales como los glucosinolatos.', 'Cruciferous vegetables provide fiber and plant compounds such as glucosinolates.'],
    minerals: ['Aporta fuentes de minerales', 'Includes mineral sources', 'Algunos ingredientes pueden aportar magnesio o zinc, nutrientes que participan en funciones metabólicas normales.', 'Some ingredients can provide magnesium or zinc, nutrients involved in normal metabolic function.'],
    unknown: ['Sin señales claras', 'No clear signals', 'Los ingredientes disponibles no permiten inferir un aporte específico para este eje.', 'The available ingredients do not indicate a specific contribution in this area.'],
  },
} as const;

export function PmosImpactPills({ isEs, ...input }: PmosImpactInput & { isEs: boolean }) {
  const impact = evaluatePmosImpact(input);
  const areas = [
    { icon: 'bloodtype', title: isEs ? 'Glucosa e insulina' : 'Glucose and insulin', copy: copy.glucose[impact.glucose] },
    { icon: 'spa', title: isEs ? 'Inflamación' : 'Inflammation', copy: copy.inflammation[impact.inflammation] },
    { icon: 'vital_signs', title: isEs ? 'Hormonas' : 'Hormones', copy: copy.hormones[impact.hormones] },
  ];

  return (
    <section className="flex flex-col gap-2">
      <h4 className="font-semibold">{isEs ? 'Perfil nutricional PMOS' : 'PMOS nutrition profile'}</h4>
      <ul className="grid gap-2 sm:grid-cols-3">
        {areas.map(({ icon, title, copy: [es, en, whyEs, whyEn] }) => (
          <li key={icon} className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-sm font-semibold">
              <span aria-hidden="true" className="material-symbols-outlined text-primary text-lg">{icon}</span>
              {title}
              <InfoTooltip label={isEs ? 'Por qué · ' + title : 'Why · ' + title}><p>{isEs ? whyEs : whyEn}</p></InfoTooltip>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{isEs ? es : en}</p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{isEs ? 'Lectura educativa según los ingredientes disponibles. Las respuestas individuales pueden variar.' : 'Educational assessment based on available ingredients. Individual responses may vary.'}</p>
    </section>
  );
}
