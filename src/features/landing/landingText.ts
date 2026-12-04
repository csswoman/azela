import type { Language } from '@/i18n/translations';

export type PhaseKey = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';

export interface LandingFeature {
  icon: string;
  title: string;
  desc: string;
  points: string[];
}

export interface LandingTips {
  /** Hero pill. */
  pmos: string;
  phases: Record<PhaseKey, string>;
  /** Feature bullets, keyed by `<feature index>-<point index>`. */
  points: Record<string, string>;
  /** PMOS block cards, by index. */
  pmosPoints: Record<number, string>;
  more: string;
}

export interface LandingText {
  tips: LandingTips;
  nav: { features: string; pmos: string; privacy: string; login: string; signUp: string; menu: string };
  toggleLanguage: string;
  toggleTheme: string;
  hero: {
    eyebrow: string;
    title: string;
    titleAccent: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
    note: string;
  };
  mock: {
    day: string;
    phase: string;
    nextPeriod: string;
    todayTitle: string;
    items: string[];
    suggestion: string;
  };
  phases: {
    title: string;
    subtitle: string;
    items: Record<
      PhaseKey,
      {
        name: string;
        season: string;
        desc: string;
        energy: string;
        food: string;
        workout: string;
      }
    >;
  };
  symptomChips: {
    label: string;
    title: string;
    subtitle: string;
    chips: string[];
  };
  features: {
    title: string;
    subtitle: string;
    interactiveTitle: string;
    interactiveSubtitle: string;
    tabs: {
      id: string;
      label: string;
      icon: string;
      headline: string;
      desc: string;
      bulletPoints: string[];
      preview: {
        badge: string;
        title: string;
        metrics: { label: string; value: string; icon: string }[];
        tip: string;
      };
    }[];
    items: LandingFeature[];
    more: string;
    less: string;
  };
  pmos: {
    title: string;
    body: string;
    points: { title: string; desc: string }[];
    cta: string;
  };
  steps: { title: string; items: { title: string; desc: string }[] };
  medicalReport: {
    tag: string;
    title: string;
    body: string;
    bulletPoints: string[];
    pdfPreview: {
      title: string;
      subtitle: string;
      sections: { name: string; status: string }[];
      footnote: string;
    };
    cta: string;
  };
  faq: {
    title: string;
    subtitle: string;
    items: { q: string; a: string }[];
  };
  privacy: { title: string; subtitle: string; items: { icon: string; title: string; desc: string }[] };
  finalCta: { title: string; body: string; primary: string; secondary: string };
  footer: { disclaimer: string; privacy: string; terms: string; rights: string };
}

const es: LandingText = {
  tips: {
    pmos: 'SOMP es el síndrome ovárico metabólico poliendocrino. Azela registra tus síntomas y datos y da sugerencias. No diagnostica.',
    phases: {
      menstrual: 'Empieza el primer día de sangrado y suele durar de 3 a 7 días.',
      follicular: 'Va del primer día del periodo hasta la ovulación. Suben los estrógenos y suele haber más energía.',
      ovulation: 'Se libera un óvulo hacia la mitad del ciclo y dura 1 o 2 días. Con SOMP puede ser irregular, así que la fecha es una estimación.',
      luteal: 'Va de la ovulación al siguiente periodo, unos 12 a 14 días. Sube la progesterona y pueden aparecer antojos y cansancio.',
    },
    points: {
      '2-2': 'El peso máximo que podrías levantar una sola vez en un ejercicio. La calculadora lo estima a partir de series con menos peso.',
      '5-1': 'Servicio de Android que reúne pasos, sueño y actividad de tu reloj o teléfono. Si no lo usas, los anotas a mano.',
    },
    pmosPoints: {
      0: 'La escala Ferriman-Gallwey puntúa el crecimiento de vello en nueve zonas del cuerpo. Sirve para llevar un registro y comentarlo con tu médico.',
      1: 'Compara cada valor de tus análisis con su rango de referencia. No interpreta ni diagnostica: llévalo a tu consulta.',
    },
    more: 'Más información',
  },
  nav: { features: 'Funciones', pmos: 'SOMP', privacy: 'Privacidad', login: 'Iniciar sesión', signUp: 'Crear cuenta', menu: 'Menú' },
  toggleLanguage: 'Switch to English',
  toggleTheme: 'Cambiar tema claro u oscuro',
  hero: {
    eyebrow: 'Acompañamiento diario para SOMP en español',
    title: 'Tu ciclo, tus síntomas y tus rutinas,',
    titleAccent: 'en sincronía.',
    subtitle:
      'Registra tu día en segundos, reconoce patrones reales y llega preparada a tu próxima consulta médica. Útil con ciclos regulares, irregulares o en búsqueda de diagnóstico.',
    primaryCta: 'Crear cuenta',
    secondaryCta: 'Probar sin cuenta',
    note: 'Funciona sin conexión. Tus datos se quedan contigo.',
  },
  mock: {
    day: 'Ejemplo · Día 9 de 29',
    phase: 'Fase folicular',
    nextPeriod: 'Próximo periodo en 20 días',
    todayTitle: 'Ritmo de hoy',
    items: ['Registro diario', 'Metformina 500 mg', 'Fuerza: tren inferior', 'Beber 2 L de agua'],
    suggestion: 'Tu energía suele subir en esta fase: buen momento para entrenar fuerza.',
  },
  phases: {
    title: 'Cada fase, como una estación de la flor',
    subtitle: 'Toca cada fase para ver cómo Azela ajusta tus hábitos, alimentos y entrenamientos.',
    items: {
      menstrual: {
        name: 'Menstrual',
        season: 'Capullo',
        desc: 'Prioriza descanso, calidez y restauración.',
        energy: 'Baja e introspectiva · Ritmo pausado',
        food: 'Alimentos calientes, ricos en hierro y magnesio',
        workout: 'Caminatas lentas, estiramientos y yoga restaurativo',
      },
      follicular: {
        name: 'Folicular',
        season: 'Brote',
        desc: 'Los estrógenos suben y la vitalidad renace.',
        energy: 'En aumento · Claridad y motivación',
        food: 'Proteína magra, vegetales crucíferos y semillas fermentadas',
        workout: 'Entrenamiento de fuerza progresivo y actividades creativas',
      },
      ovulation: {
        name: 'Ovulación',
        season: 'Flor abierta',
        desc: 'Pico hormonal de energía y expresión.',
        energy: 'Máxima · Comunicación y dinamismo',
        food: 'Antioxidantes, grasas saludables (aguacate, nueces) y fibra alta',
        workout: 'Sesiones de alta intensidad, fuerza pesada o entrenamientos grupales',
      },
      luteal: {
        name: 'Lútea',
        season: 'Fruto',
        desc: 'Progesterona alta: prepara el terreno para la estabilidad.',
        energy: 'Descendente · Enfoque en detalles y confort',
        food: 'Carbohidratos complejos (camote, avena) para estabilizar glucosa y antojos',
        workout: 'Pilates, fuerza moderada sin agotar y respiración diafragmática',
      },
    },
  },
  symptomChips: {
    label: 'SOMP en la vida real',
    title: 'Tu experiencia no se reduce a un calendario',
    subtitle: 'El síndrome ovárico metabólico poliendocrino afecta todo tu cuerpo. Azela acompaña lo que de verdad sientes:',
    chips: [
      'Resistencia a la insulina',
      'Fatiga crónica y caídas de energía',
      'Acné hormonal en mandíbula/espalda',
      'Ciclos largos o ausentes (amenorrea)',
      'Hirsutismo (escala Ferriman-Gallwey)',
      'Antojos intensos de dulce / carbohidratos',
      'Niebla mental matutina',
      'Inflamación abdominal / digestiva',
      'Caída difusa del cabello',
      'Cambios de humor premenstruales',
    ],
  },
  features: {
    title: 'Todo lo que registras, en un solo lugar',
    more: 'Ver más funciones',
    less: 'Ver menos',
    subtitle: 'Cada pantalla te ayuda a anotar rápido y a ver tu avance con el tiempo.',
    interactiveTitle: 'Explora cómo funciona en tu día a día',
    interactiveSubtitle: 'Selecciona un área para ver cómo se adapta a tus necesidades.',
    tabs: [
      {
        id: 'cycle',
        label: 'Ciclo & Check-in',
        icon: 'daily_log',
        headline: 'Registro diario en menos de 60 segundos',
        desc: 'Sin cuestionarios interminables. Registra cómo amaneciste, tu nivel de flujo y tu energía con un par de toques.',
        bulletPoints: [
          'Seguimiento visual del ciclo con estimación adaptativa de fases',
          'Historial de sangrado con escalas médicas de intensidad',
          'Compatible con ciclos irregulares: sin estimaciones falsas forzadas',
        ],
        preview: {
          badge: 'Check-in rápido',
          title: 'Registro de Hoy · 09:30 AM',
          metrics: [
            { label: 'Energía', value: '7 / 10', icon: 'bolt' },
            { label: 'Ánimo', value: 'Tranquila', icon: 'sentiment_satisfied' },
            { label: 'Flujo', value: 'Moderado', icon: 'water_drop' },
          ],
          tip: 'Fase folicular en curso: buen momento para tareas que requieran enfoque.',
        },
      },
      {
        id: 'pmos',
        label: 'SOMP & Síntomas',
        icon: 'pmos',
        headline: 'Manejo integral de raíz metabólica y hormonal',
        desc: 'Puntuación objetiva de 24 síntomas específicos para entender tu progreso y evaluar qué rutinas te generan alivio real.',
        bulletPoints: [
          'Escala de hirsutismo Ferriman-Gallwey por zonas corporales',
          'Seguimiento de glucosa, insulina en ayunas y medidas',
          'Registro de salud de la piel y cuidado personal sin sesgos',
        ],
        preview: {
          badge: 'Marcadores SOMP',
          title: 'Tendencia de Síntomas · Últimos 28 días',
          metrics: [
            { label: 'Antojos dulce', value: '-35%', icon: 'trending_down' },
            { label: 'Glucosa ayunas', value: '88 mg/dL', icon: 'health_and_safety' },
            { label: 'Acné activo', value: 'Bajo (Leve)', icon: 'spa' },
          ],
          tip: 'Tu estabilidad de glucosa ha mejorado tras incorporar proteína en el desayuno.',
        },
      },
      {
        id: 'nutrition',
        label: 'Nutrición Glucémica',
        icon: 'nutrition',
        headline: 'Comidas que cuidan tu curva de glucosa y saciedad',
        desc: 'Más de 160 recetas creadas para estabilizar picos de azúcar, reducir inflamación y adaptarse a tu disponibilidad de energía.',
        bulletPoints: [
          'Filtros por impacto glucémico y compatibilidad SOMP',
          'Planificador semanal automático con lista de compras',
          'Ideas prácticas con ingredientes locales y familiares',
        ],
        preview: {
          badge: 'Receta recomendada',
          title: 'Bowl de Salmón, Quinoa & Aguacate',
          metrics: [
            { label: 'Proteína', value: '32 g', icon: 'restaurant' },
            { label: 'Fibra', value: '9 g', icon: 'grain' },
            { label: 'Impacto', value: 'Bajo (Estable)', icon: 'check_circle' },
          ],
          tip: 'Rica en omega-3 y grasas antiinflamatorias, perfecta para la fase folicular.',
        },
      },
      {
        id: 'workouts',
        label: 'Entreno por Fase',
        icon: 'routines',
        headline: 'Muévete a favor de tus hormonas, no en su contra',
        desc: 'Evita el agotamiento adrenal o entrenar con alta intensidad cuando tu cuerpo necesita recuperación.',
        bulletPoints: [
          'Sugerencias basadas en tu nivel real de energía de hoy',
          'Biblioteca de rutinas para casa o gimnasio guiadas',
          'Calculadora 1RM para medir tu progreso de fuerza con seguridad',
        ],
        preview: {
          badge: 'Entrenamiento sugerido',
          title: 'Fuerza Tronco Inferior · Moderada',
          metrics: [
            { label: 'Duración', value: '35 min', icon: 'schedule' },
            { label: 'Intensidad', value: 'Moderada', icon: 'fitness_center' },
            { label: 'Descanso', value: '90s / serie', icon: 'timer' },
          ],
          tip: 'Prioriza sentadillas y peso muerto rumano con peso controlado.',
        },
      },
    ],
    items: [
      {
        icon: 'daily_log',
        title: 'Ciclo y registro diario',
        desc: 'Calendario con predicción de fases y un check-in diario en segundos.',
        points: ['Historial de periodos e intensidad del sangrado', 'Ánimo, energía, sueño, antojos y síntomas', 'Tendencias entre ciclos y hábitos'],
      },
      {
        icon: 'nutrition',
        title: 'Nutrición y planificador',
        desc: 'Recetas, plan semanal de comidas y entrenos, y lista de compras.',
        points: ['Biblioteca de recetas y tus favoritas', 'Plan semanal a partir de tus recetas', 'Lista de compras generada del plan'],
      },
      {
        icon: 'routines',
        title: 'Entrenamiento por fase',
        desc: 'Rutinas, programas y videos guiados según tu energía de cada día.',
        points: ['Diario de entrenamientos y estadísticas', 'Sugerencias según cómo te sientes hoy', 'Calculadora de repetición máxima (1RM)'],
      },
      {
        icon: 'assistant',
        title: 'Asistente con IA',
        desc: 'Pregunta lo que quieras con el contexto de tus propios registros.',
        points: ['Análisis de fotos de comidas', 'Revisión de videos de ejercicio', 'Solo usa tus datos si das permiso'],
      },
      {
        icon: 'medication',
        title: 'Medicación y citas',
        desc: 'Horarios, cambios de dosis, efectos secundarios y próximas consultas.',
        points: ['Recordatorios y calendario de tomas', 'Registro de efectos secundarios', 'Preguntas para llevar a tu médico'],
      },
      {
        icon: 'description',
        title: 'Reportes e integraciones',
        desc: 'Lleva un resumen claro a tu consulta y conecta tus datos de actividad.',
        points: ['Reporte de salud en PDF', 'Samsung Health Connect o registro manual', 'Exportación completa en JSON'],
      },
    ],
  },
  pmos: {
    title: 'Hecha desde SOMP, no adaptada a él.',
    body:
      'Azela parte de SOMP: síntomas, análisis, medicación y consejos por fase en un mismo lugar, para llevar un registro claro a tu consulta.',
    points: [
      { title: 'Síntomas con escala', desc: 'Puntuación de síntomas, incluido el exceso de vello (hirsutismo) con la escala Ferriman-Gallwey.' },
      { title: 'Análisis desde una foto', desc: 'Sube una foto o PDF de tus resultados y se leen con sus rangos de referencia.' },
      { title: 'Métricas que importan', desc: 'Glucosa, insulina, peso, cintura y presión arterial, con su evolución.' },
      { title: 'Fotos de progreso privadas', desc: 'Guardadas en almacenamiento privado y nunca enviadas a la IA.' },
    ],
    cta: 'Ver la sección SOMP',
  },
  steps: {
    title: 'Empieza en tres pasos',
    items: [
      { title: 'Cuéntanos de tu ciclo', desc: 'Duración, último periodo y si tienes SOMP. Toma un par de minutos.' },
      { title: 'Registra cada día', desc: 'Un check-in rápido de ánimo, energía, síntomas, comidas y rutinas.' },
      { title: 'Mira cómo florece', desc: 'Tendencias, patrones por fase y un reporte listo para tu consulta.' },
    ],
  },
  medicalReport: {
    tag: 'Diferencial clave para tu salud',
    title: 'Llega a tu consulta con datos claros, no solo recuerdos',
    body:
      'Explicar meses de síntomas en 15 minutos de consulta es difícil. Azela genera un informe clínico en PDF estructurado con tus medias reales de energía, severidad de síntomas, evolución de análisis y respuesta a tratamientos.',
    bulletPoints: [
      'Tú eliges qué secciones incluir y qué mantener en privado antes de exportar.',
      'Cálculo riguroso de promedios (excluye días sin registro y muestra muestras n reales).',
      'Listo para imprimir o compartir con tu ginecología o endocrinología.',
    ],
    pdfPreview: {
      title: 'Informe de Salud · Azela',
      subtitle: 'Resumen clínico de 30 días para revisión médica',
      sections: [
        { name: 'Historial de ciclo y sangrado', status: 'Incluido' },
        { name: 'Escala de síntomas y severidad (24 marcadores)', status: 'Incluido' },
        { name: 'Medicación y cambios de dosis observados', status: 'Incluido' },
        { name: 'Evolución de laboratorios (glucosa, insulina)', status: 'Incluido' },
      ],
      footnote: 'Documento objetivo para soporte en consulta. No emite diagnósticos automáticos.',
    },
    cta: 'Probar exportación en la app',
  },
  faq: {
    title: 'Preguntas frecuentes',
    subtitle: 'Respuestas directas sobre SOMP, privacidad y funcionamiento diario.',
    items: [
      {
        q: '¿Me sirve si mis ciclos son totalmente irregulares o anovulatorios?',
        a: 'Sí. A diferencia de las calculadoras tradicionales que asumen 28 días perfectos, Azela prioriza cómo te sientes hoy (energía, síntomas y medicación). Si no hay datos suficientes de ciclo, el sistema asume incertidumbre y no fuerza predicciones irreales.',
      },
      {
        q: '¿Qué es SOMP y por qué ya no le llaman SOP?',
        a: 'SOMP hace referencia al Síndrome Ovárico Metabólico Poliendocrino. La app está pensada considerando la raíz metabólica (resistencia a la insulina, fatiga, perfil hormonal) y no únicamente la fertilidad o el aspecto ovárico.',
      },
      {
        q: '¿Mis datos de salud están protegidos y seguros?',
        a: 'Totalmente. Azela está diseñada bajo el principio de privacidad: no vendemos datos a anunciantes ni a terceros. Además, funciona sin conexión (offline-first), por lo que tus registros se guardan en tu dispositivo y se sincronizan solo cuando tú decides.',
      },
      {
        q: '¿Puedo usar la app gratis sin crear una cuenta de inmediato?',
        a: 'Sí. Puedes acceder a las herramientas, recetas y explorador desde el modo de prueba. Cuando quieras persistir tu historial y sincronizar entre dispositivos, puedes registrarte en segundos.',
      },
    ],
  },
  privacy: {
    title: 'Privacidad por defecto',
    subtitle: 'Tu salud es información sensible. Así la cuidamos.',
    items: [
      { icon: 'wifi_off', title: 'Funciona sin conexión', desc: 'Instálala como app y registra aunque no tengas internet. Se sincroniza al volver.' },
      { icon: 'shield_lock', title: 'Solo tú ves tus datos', desc: 'Cada cuenta solo puede leer sus propios registros. No vendemos datos ni hay publicidad.' },
      { icon: 'lock', title: 'Bloqueo con PIN', desc: 'Añade un PIN opcional para abrir la app en tu dispositivo.' },
      { icon: 'download', title: 'Tú decides', desc: 'Descarga todos tus datos o elimina tu cuenta cuando quieras.' },
    ],
  },
  finalCta: {
    title: 'Empieza a conocer tu ciclo hoy',
    body: 'Explora el panel, las rutinas y las recetas sin cuenta. Crea una cuando quieras guardar tus registros.',
    primary: 'Crear cuenta',
    secondary: 'Probar sin cuenta',
  },
  footer: {
    disclaimer: 'Azela ofrece sugerencias y registros. No da diagnósticos ni sustituye la consulta médica.',
    privacy: 'Privacidad',
    terms: 'Términos',
    rights: 'Todos los derechos reservados.',
  },
};

const en: LandingText = {
  tips: {
    pmos: 'PMOS is polyendocrine metabolic ovarian syndrome. Azela records your symptoms and data and gives suggestions. It does not diagnose.',
    phases: {
      menstrual: 'Starts on the first day of bleeding and usually lasts 3 to 7 days.',
      follicular: 'Runs from the first day of your period to ovulation. Estrogen rises and energy is often higher.',
      ovulation: 'An egg is released around mid-cycle and lasts 1 or 2 days. With PMOS it can be irregular, so the date is an estimate.',
      luteal: 'Runs from ovulation to the next period, about 12 to 14 days. Progesterone rises and cravings and tiredness may show up.',
    },
    points: {
      '2-2': 'The most weight you could lift once for an exercise. The calculator estimates it from sets with lighter weight.',
      '5-1': 'An Android service that collects steps, sleep and activity from your watch or phone. If you do not use it, you enter them by hand.',
    },
    pmosPoints: {
      0: 'The Ferriman-Gallwey scale scores hair growth in nine body areas. It helps you keep a record to discuss with your doctor.',
      1: 'Compares each value in your results with its reference range. It does not interpret or diagnose: bring it to your appointment.',
    },
    more: 'More information',
  },
  nav: { features: 'Features', pmos: 'PMOS', privacy: 'Privacy', login: 'Log in', signUp: 'Sign up', menu: 'Menu' },
  toggleLanguage: 'Cambiar a español',
  toggleTheme: 'Toggle light or dark theme',
  hero: {
    eyebrow: 'Daily tracking built for PMOS in Spanish & English',
    title: 'Your cycle, your symptoms and your routines,',
    titleAccent: 'in sync.',
    subtitle:
      'Log your day in seconds, recognize real patterns, and arrive prepared for your next medical appointment. Helpful with regular, irregular, or undiagnosed cycles.',
    primaryCta: 'Create account',
    secondaryCta: 'Try it without an account',
    note: 'Works offline. Your data stays with you.',
  },
  mock: {
    day: 'Example · Day 9 of 29',
    phase: 'Follicular phase',
    nextPeriod: 'Next period in 20 days',
    todayTitle: "Today's rhythm",
    items: ['Daily check-in', 'Metformin 500 mg', 'Strength: lower body', 'Drink 2 L of water'],
    suggestion: 'Your energy tends to rise in this phase: a good time for strength training.',
  },
  phases: {
    title: 'Each phase, like a season of a flower',
    subtitle: 'Tap each phase to see how Azela adapts your habits, meals, and workouts.',
    items: {
      menstrual: {
        name: 'Menstrual',
        season: 'Bud',
        desc: 'Prioritize rest, warmth, and recovery.',
        energy: 'Low & reflective · Slower pace',
        food: 'Warm, iron-rich and magnesium-heavy meals',
        workout: 'Gentle walks, stretching, and restorative yoga',
      },
      follicular: {
        name: 'Follicular',
        season: 'Sprout',
        desc: 'Estrogen rises and natural vitality returns.',
        energy: 'Rising · Clarity and drive',
        food: 'Lean protein, cruciferous vegetables, and fermented foods',
        workout: 'Progressive strength training and creative projects',
      },
      ovulation: {
        name: 'Ovulation',
        season: 'Full bloom',
        desc: 'Hormonal peak of energy and social mood.',
        energy: 'Peak · High stamina and confidence',
        food: 'Antioxidants, healthy fats (avocado, nuts) and high fiber',
        workout: 'High intensity sessions, heavier lifts, or group training',
      },
      luteal: {
        name: 'Luteal',
        season: 'Fruit',
        desc: 'High progesterone: grounding routines and comfort.',
        energy: 'Winding down · Focus on stability',
        food: 'Complex carbs (sweet potatoes, oats) to stabilize glucose',
        workout: 'Pilates, moderate strength without burning out, breathwork',
      },
    },
  },
  symptomChips: {
    label: 'Real PMOS Experience',
    title: 'Your journey is more than just a calendar',
    subtitle: 'Polyendocrine metabolic ovarian syndrome affects your whole body. Azela supports what you actually feel:',
    chips: [
      'Insulin resistance',
      'Chronic fatigue & energy crashes',
      'Hormonal jawline/back acne',
      'Long or missing cycles (amenorrhea)',
      'Hirsutism (Ferriman-Gallwey scale)',
      'Intense sugar / carb cravings',
      'Morning brain fog',
      'Abdominal bloating & inflammation',
      'Diffuse hair shedding',
      'Premenstrual mood shifts',
    ],
  },
  features: {
    title: 'Everything you log, in one place',
    more: 'Show more features',
    less: 'Show less',
    subtitle: 'Every screen helps you record quickly and see your progress over time.',
    interactiveTitle: 'Explore how it works day-to-day',
    interactiveSubtitle: 'Select a pillar to see how it adapts to your needs.',
    tabs: [
      {
        id: 'cycle',
        label: 'Cycle & Check-in',
        icon: 'daily_log',
        headline: 'Daily logging in under 60 seconds',
        desc: 'No endless surveys. Record how you woke up, bleeding flow, and energy in just a few taps.',
        bulletPoints: [
          'Visual cycle tracking with adaptive phase estimation',
          'Period history with medical bleeding intensity scales',
          'Built for irregular cycles: no forced false predictions',
        ],
        preview: {
          badge: 'Quick check-in',
          title: "Today's Log · 09:30 AM",
          metrics: [
            { label: 'Energy', value: '7 / 10', icon: 'bolt' },
            { label: 'Mood', value: 'Calm', icon: 'sentiment_satisfied' },
            { label: 'Flow', value: 'Moderate', icon: 'water_drop' },
          ],
          tip: 'Follicular phase active: great timing for high-focus tasks.',
        },
      },
      {
        id: 'pmos',
        label: 'PMOS & Symptoms',
        icon: 'pmos',
        headline: 'Targeting metabolic and hormonal roots',
        desc: 'Objective scoring of 24 symptoms to track real progress and discover which habits provide genuine relief.',
        bulletPoints: [
          'Ferriman-Gallwey hirsutism scoring by body zone',
          'Fasting glucose, insulin, and body measurements',
          'Skin health tracking and personalized care without bias',
        ],
        preview: {
          badge: 'PMOS Markers',
          title: 'Symptom Trends · Last 28 Days',
          metrics: [
            { label: 'Sugar cravings', value: '-35%', icon: 'trending_down' },
            { label: 'Fasting glucose', value: '88 mg/dL', icon: 'health_and_safety' },
            { label: 'Active acne', value: 'Mild (Low)', icon: 'spa' },
          ],
          tip: 'Glucose stability improved after prioritizing breakfast protein.',
        },
      },
      {
        id: 'nutrition',
        label: 'Glycemic Nutrition',
        icon: 'nutrition',
        headline: 'Meals designed for steady glucose curves and satiety',
        desc: 'Over 160 recipes crafted to prevent glucose spikes, reduce inflammation, and match your daily energy level.',
        bulletPoints: [
          'Filters for glycemic impact and PMOS friendliness',
          'Automated weekly meal planner with smart grocery lists',
          'Easy, familiar meals using everyday ingredients',
        ],
        preview: {
          badge: 'Recommended Recipe',
          title: 'Salmon, Quinoa & Avocado Bowl',
          metrics: [
            { label: 'Protein', value: '32 g', icon: 'restaurant' },
            { label: 'Fiber', value: '9 g', icon: 'grain' },
            { label: 'Impact', value: 'Low (Steady)', icon: 'check_circle' },
          ],
          tip: 'Packed with omega-3s and anti-inflammatory fats, ideal for follicular energy.',
        },
      },
      {
        id: 'workouts',
        label: 'Phase Workouts',
        icon: 'routines',
        headline: 'Move with your hormones, not against them',
        desc: 'Avoid adrenal fatigue and overtraining when your body needs recovery and restoration.',
        bulletPoints: [
          'Recommendations tailored to your real energy score today',
          'Guided workout library for home or gym training',
          '1RM calculator to track strength progression safely',
        ],
        preview: {
          badge: 'Suggested Workout',
          title: 'Lower Body Strength · Moderate',
          metrics: [
            { label: 'Duration', value: '35 min', icon: 'schedule' },
            { label: 'Intensity', value: 'Moderate', icon: 'fitness_center' },
            { label: 'Rest', value: '90s / set', icon: 'timer' },
          ],
          tip: 'Focus on squats and Romanian deadlifts with controlled tempo.',
        },
      },
    ],
    items: [
      {
        icon: 'daily_log',
        title: 'Cycle and daily log',
        desc: 'A calendar with phase predictions and a daily check-in in seconds.',
        points: ['Period history and bleeding intensity', 'Mood, energy, sleep, cravings and symptoms', 'Trends across cycles and habit tracking'],
      },
      {
        icon: 'nutrition',
        title: 'Nutrition and planner',
        desc: 'Recipes, a weekly plan for meals and workouts, and a grocery list.',
        points: ['Recipe library and your favorites', 'Weekly plan built from your recipes', 'Grocery list generated from the plan'],
      },
      {
        icon: 'routines',
        title: 'Training by phase',
        desc: 'Routines, programs and guided videos matched to your energy each day.',
        points: ['Workout journal and training stats', 'Suggestions based on how you feel today', 'One-rep max (1RM) calculator'],
      },
      {
        icon: 'assistant',
        title: 'AI assistant',
        desc: 'Ask anything, with context from your own records.',
        points: ['Meal photo analysis', 'Exercise video review', 'Uses your data only with your consent'],
      },
      {
        icon: 'medication',
        title: 'Medication and appointments',
        desc: 'Schedules, dose changes, side effects and upcoming visits.',
        points: ['Reminders and a dose calendar', 'Side-effect log', 'Questions to bring to your doctor'],
      },
      {
        icon: 'description',
        title: 'Reports and integrations',
        desc: 'Bring a clear summary to your appointment and connect your activity data.',
        points: ['PDF health report', 'Samsung Health Connect or manual entry', 'Full JSON export'],
      },
    ],
  },
  pmos: {
    title: 'Built around PMOS, not adapted to it.',
    body:
      'Azela starts from PMOS: symptoms, lab results, medication and phase-aware advice in one place, so you can bring a clear record to your appointment.',
    points: [
      { title: 'Scored symptoms', desc: 'Symptom scoring, including excess hair growth (hirsutism) with the Ferriman-Gallwey scale.' },
      { title: 'Labs from a photo', desc: 'Upload a photo or PDF of your results and they are read with their reference ranges.' },
      { title: 'Metrics that matter', desc: 'Glucose, insulin, weight, waist and blood pressure, tracked over time.' },
      { title: 'Private progress photos', desc: 'Kept in private storage and never sent to the AI.' },
    ],
    cta: 'See the PMOS section',
  },
  steps: {
    title: 'Get started in three steps',
    items: [
      { title: 'Tell us about your cycle', desc: 'Cycle length, last period and whether you have PMOS. It takes a couple of minutes.' },
      { title: 'Log each day', desc: 'A quick check-in for mood, energy, symptoms, meals and routines.' },
      { title: 'Watch it bloom', desc: 'Trends, patterns by phase and a report ready for your appointment.' },
    ],
  },
  medicalReport: {
    tag: 'Key feature for your health',
    title: 'Bring clear data to your appointment, not just memories',
    body:
      'Explaining months of symptoms in a 15-minute appointment is hard. Azela generates a structured PDF clinical report with your real average energy, symptom severity, lab trends, and treatment responses.',
    bulletPoints: [
      'You choose which sections to include and what to keep private before exporting.',
      'Rigorous average calculations (excludes untracked days and shows verified sample sizes).',
      'Ready to print or share with your gynecologist or endocrinologist.',
    ],
    pdfPreview: {
      title: 'Health Report · Azela',
      subtitle: '30-day clinical overview for medical review',
      sections: [
        { name: 'Cycle and bleeding history', status: 'Included' },
        { name: 'Symptom severity scale (24 indicators)', status: 'Included' },
        { name: 'Medications and observed dosage changes', status: 'Included' },
        { name: 'Laboratory trends (glucose, insulin)', status: 'Included' },
      ],
      footnote: 'Objective document to support clinical visits. Does not provide automatic diagnosis.',
    },
    cta: 'Explore export in app',
  },
  faq: {
    title: 'Frequently Asked Questions',
    subtitle: 'Clear answers about PMOS, privacy, and daily tracking.',
    items: [
      {
        q: 'Does it work if my cycles are irregular or anovulatory?',
        a: 'Yes. Unlike traditional calendar apps that force a 28-day model, Azela prioritizes how you feel today (energy, symptoms, and medication). If cycle data is insufficient, it accounts for uncertainty rather than forcing false predictions.',
      },
      {
        q: 'What is PMOS and why is it not called PCOS?',
        a: 'PMOS stands for Polyendocrine Metabolic Ovarian Syndrome. The app addresses the metabolic foundation (insulin resistance, energy dips, hormonal balance) instead of focusing solely on fertility or ovarian symptoms.',
      },
      {
        q: 'Are my health records private and secure?',
        a: 'Completely. Azela is built with privacy-first standards: we never sell your data or display ads. Plus, it operates offline-first, meaning records stay on your device and sync only when you choose.',
      },
      {
        q: 'Can I try it without creating an account first?',
        a: 'Yes. You can explore the tools, recipes, and planner in demo mode. Whenever you are ready to save history across devices, create an account in seconds.',
      },
    ],
  },
  privacy: {
    title: 'Private by default',
    subtitle: 'Your health is sensitive information. This is how we protect it.',
    items: [
      { icon: 'wifi_off', title: 'Works offline', desc: 'Install it as an app and log without internet. It syncs when you are back online.' },
      { icon: 'shield_lock', title: 'Only you see your data', desc: 'Each account can only read its own records. No data selling, no ads.' },
      { icon: 'lock', title: 'PIN lock', desc: 'Add an optional PIN to open the app on your device.' },
      { icon: 'download', title: 'You are in control', desc: 'Download all your data or delete your account at any time.' },
    ],
  },
  finalCta: {
    title: 'Start getting to know your cycle today',
    body: 'Explore the dashboard, routines and recipes without an account. Create one when you want to save your logs.',
    primary: 'Create account',
    secondary: 'Try it without an account',
  },
  footer: {
    disclaimer: 'Azela offers suggestions and records. It does not diagnose or replace medical advice.',
    privacy: 'Privacy',
    terms: 'Terms',
    rights: 'All rights reserved.',
  },
};

export const landingText: Record<Language, LandingText> = { es, en };
