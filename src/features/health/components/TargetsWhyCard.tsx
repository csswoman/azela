'use client';

import React from 'react';
import type { NutritionTargets, ProteinMealPlan } from '@/lib/nutrition/targets';
import { Icon } from '@/components/ui/Icon';

interface TargetsWhyCardProps {
  targets: NutritionTargets;
  plan: ProteinMealPlan;
  weightKg: number;
  showPmos: boolean;
  language: 'es' | 'en';
}

const WhyStats: React.FC<{ items: { value: string; label: string }[] }> = ({ items }) => (
  <ul className="grid grid-cols-2 gap-2">
    {items.map((it) => (
      <li key={it.value} className="rounded-2xl bg-card p-3 flex flex-col gap-0.5">
        <span className="text-lg font-semibold text-vino tabular-nums leading-tight">{it.value}</span>
        <span className="text-sm text-muted-foreground text-pretty">{it.label}</span>
      </li>
    ))}
  </ul>
);

const WhyNote: React.FC<{ icon: string; title: string; children: React.ReactNode }> = ({ icon, title, children }) => (
  <div className="flex gap-3 rounded-2xl bg-card p-3">
    <Icon name={icon} size={18} weight="regular" className="text-leaf shrink-0 mt-0.5" />
    <div className="min-w-0 flex flex-col gap-0.5">
      <span className="text-sm font-semibold text-foreground">{title}</span>
      <span className="text-sm text-muted-foreground leading-relaxed text-pretty">{children}</span>
    </div>
  </div>
);

/** How each daily target is calculated, as four expandable answers. */
export const TargetsWhyCard: React.FC<TargetsWhyCardProps> = ({ targets, plan, weightKg, showPmos, language }) => {
  const isEs = language === 'es';
  const L = (es: string, en: string) => (isEs ? es : en);
  const fmt = (n: number) => n.toLocaleString(isEs ? 'es-ES' : 'en-US', { maximumFractionDigits: 1 });

  const items = [
    {
      icon: 'sparkle',
      title: L('Proteína: 1,6 a 2,2 g por kg', 'Protein: 1.6 to 2.2 g per kg'),
      answer: targets.usesAdjustedWeight
        ? L(
            `Para ${fmt(weightKg)} kg y ${targets.heightCm} cm son ${targets.proteinRange[0]} a ${targets.proteinRange[1]} g al día, calculados sobre ${fmt(targets.proteinReferenceKg)} kg.`,
            `For ${fmt(weightKg)} kg and ${targets.heightCm} cm, that is ${targets.proteinRange[0]} to ${targets.proteinRange[1]} g a day, calculated on ${fmt(targets.proteinReferenceKg)} kg.`
          )
        : L(
            `Para ${fmt(weightKg)} kg son ${targets.proteinRange[0]} a ${targets.proteinRange[1]} g al día.`,
            `For ${fmt(weightKg)} kg, that is ${targets.proteinRange[0]} to ${targets.proteinRange[1]} g a day.`
          ),
      body: (
        <>
          <p>
            {L('El músculo es el principal lugar donde tu cuerpo usa la glucosa, así que cuidarlo ayuda ', 'Muscle is where your body uses most of its glucose, so protecting it helps ')}
            {showPmos ? L('con la resistencia a la insulina del SOMP.', 'with PMOS insulin resistance.') : L('a mantener estable tu glucosa.', 'keep blood sugar steady.')}
          </p>
          <WhyStats items={[
            { value: L('1,8 – 2,2 g/kg', '1.8 – 2.2 g/kg'), label: L('Repara el músculo.', 'Repairs muscle.') },
            { value: '20 – 30%', label: L('de las calorías de la proteína se queman al digerirla.', 'of protein calories are burned during digestion.') },
          ]} />
          <WhyNote icon="warning" title={L('Si comes menos de lo que gastas', 'If you eat less than you burn')}>
            {L('Sin suficiente proteína, el cuerpo tiende a usar aminoácidos del músculo.', 'Without enough protein, your body tends to draw amino acids from muscle.')}
          </WhyNote>
          <WhyNote icon="info" title={L('Con más peso', 'At higher body weight')}>
            {L(
              'Multiplicar por cada kilo da metas difíciles y que tu cuerpo no necesita, porque el tejido graso usa muy poca proteína. Con tu estatura calculamos sobre el peso de un IMC de 25, sin bajar de unos 0,9 a 1 g por kilo de tu peso actual, que protege el músculo al bajar de peso.',
              'Multiplying by every kilo gives targets that are hard to reach and unnecessary, since fat tissue needs very little protein. With your height we calculate on the weight at a BMI of 25, never below about 0.9 to 1 g per kg of current weight, which protects muscle while losing weight.'
            )}
          </WhyNote>
        </>
      ),
    },
    {
      icon: 'drop',
      title: L('Agua: 35 a 40 ml por kg', 'Water: 35 to 40 ml per kg'),
      answer: targets.usesAdjustedWeight
        ? L(
            `Para ti son unos ${fmt(targets.waterLiters)} litros al día, calculados sobre ${fmt(targets.adjustedWeightKg)} kg.`,
            `For you, that is about ${fmt(targets.waterLiters)} liters a day, calculated on ${fmt(targets.adjustedWeightKg)} kg.`
          )
        : L(
            `Para ${fmt(weightKg)} kg son unos ${fmt(targets.waterLiters)} litros al día.`,
            `For ${fmt(weightKg)} kg, that is about ${fmt(targets.waterLiters)} liters a day.`
          ),
      body: (
        <>
          <WhyStats items={[
            { value: L('Más de 75%', 'Over 75%'), label: L('del músculo magro es agua.', 'of lean muscle is water.') },
            { value: L('Hasta −15%', 'Up to −15%'), label: L('de fuerza con solo 2% de deshidratación, y se frena la quema de grasa.', 'strength with just 2% dehydration, and fat burning slows.') },
          ]} />
          <WhyNote icon="info" title={L('Peso ajustado', 'Adjusted weight')}>
            {L('Un cuerpo más grande necesita más agua, pero el tejido graso tiene menos que el músculo. Con tu estatura usamos el peso de referencia más 40% de la diferencia.', 'A larger body needs more water, but fat tissue holds less than muscle. With your height we use the reference weight plus 40% of the difference.')}
          </WhyNote>
          <WhyNote icon="restaurant" title={L('Una quinta parte viene en la comida', 'One fifth comes with food')}>
            {L('Sopas, frutas y verduras también cuentan.', 'Soups, fruit and vegetables count too.')}
          </WhyNote>
        </>
      ),
    },
    {
      icon: 'flame',
      title: L('Comer lo suficiente', 'Eating enough'),
      answer: L('La energía de referencia es una estimación, no una regla estricta.', 'Reference energy is an estimate, not a strict rule.'),
      body: (
        <>
          <p>{L('Comer muy por debajo de lo que gastas puede alterar:', 'Eating well below what you burn can disrupt:')}</p>
          <ul className="grid grid-cols-3 gap-2">
            {[
              { icon: 'favorite', label: L('Ovulación', 'Ovulation') },
              { icon: 'bedtime', label: L('Sueño', 'Sleep') },
              { icon: 'flame', label: L('Tiroides', 'Thyroid') },
            ].map((x) => (
              <li key={x.label} className="rounded-2xl bg-card p-3 flex flex-col items-center gap-1 text-center">
                <Icon name={x.icon} size={20} weight="regular" className="text-leaf" />
                <span className="text-sm font-medium text-foreground">{x.label}</span>
              </li>
            ))}
          </ul>
          <p>{L('Reparte la proteína en tus comidas y deja que el hambre y la energía guíen las porciones.', 'Spread your protein across meals and let hunger and energy guide your portions.')}</p>
        </>
      ),
    },
    {
      icon: 'sparkle',
      title: L('Cómo repartirla en cada comida', 'How to split it per meal'),
      answer: L(
        `Para ${fmt(weightKg)} kg, unos ${plan.perMealRange[0]} a ${plan.perMealRange[1]} g en cada una de ${plan.mealsPerDay} comidas, cada ${plan.spacingHours} horas.`,
        `For ${fmt(weightKg)} kg, about ${plan.perMealRange[0]} to ${plan.perMealRange[1]} g in each of ${plan.mealsPerDay} meals, every ${plan.spacingHours} hours.`
      ),
      body: (
        <>
          <WhyStats items={[
            { value: L('0,4 – 0,55 g/kg', '0.4 – 0.55 g/kg'), label: L('por comida activan por completo la síntesis de músculo.', 'per meal fully trigger muscle protein synthesis.') },
            { value: L('3 o 4 comidas', '3 or 4 meals'), label: L('rinden más que juntarla en una.', 'work better than eating it all at once.') },
          ]} />
          <WhyNote icon="check_circle" title={L('Lo que sobra no se desperdicia', 'Nothing is wasted')}>
            {L('Se usa como energía o en otros tejidos.', 'It is used for energy or other tissues.')}
          </WhyNote>
          <WhyNote icon="restaurant" title={L('Qué elegir', 'What to choose')}>
            {L('Fuentes completas como pechuga, salmón, huevos, ternera magra o tofu, con carbohidratos complejos y fibra que te sacie.', 'Complete sources like chicken breast, salmon, eggs, lean beef or tofu, with complex carbs and satiating fiber.')}
          </WhyNote>
        </>
      ),
    },
  ];

  return (
    <section aria-labelledby="targets-why" className="bg-card rounded-3xl p-5 sm:p-8 flex flex-col gap-5">
      <div>
        <h2 id="targets-why" className="text-foreground text-lg sm:text-xl font-semibold tracking-tight text-balance">
          {L('Por qué estos objetivos', 'Why these targets')}
        </h2>
        <p className="text-sm text-muted-foreground mt-0.5">{L('Cómo calculamos cada número para ti', 'How we calculate each number for you')}</p>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-start">
        {items.map((item) => (
          <details key={item.title} className="group rounded-3xl bg-secondary px-4 sm:px-5">
            <summary className="flex items-center gap-4 min-h-20 py-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-2xl focus-visible:outline-2 focus-visible:outline-primary">
              <span className="size-12 shrink-0 rounded-full bg-card inline-flex items-center justify-center">
                <Icon name={item.icon} size={22} weight="regular" className="text-leaf" />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] sm:text-base font-semibold text-foreground text-balance leading-snug">{item.title}</span>
                <span className="block text-sm sm:text-base text-muted-foreground text-pretty">{item.answer}</span>
              </span>
              <Icon name="expand_more" size={20} weight="bold" className="text-muted-foreground shrink-0 transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t border-border pt-4 pb-5 flex flex-col gap-3 text-sm text-muted-foreground leading-relaxed text-pretty">{item.body}</div>
          </details>
        ))}
      </div>
      <p className="text-sm text-muted-foreground text-pretty">
        {L(
          'Basado en guías de la International Society of Sports Nutrition (ISSN) y McMaster University.',
          'Based on guidelines from the International Society of Sports Nutrition (ISSN) and McMaster University.'
        )}
      </p>
    </section>
  );
};
