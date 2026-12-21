import type { Language } from './translations';

export interface OnboardingOption {
  label: string;
  description?: string;
}

export interface OnboardingText {
  archetype: {
    title: string;
    subtitle: string;
    privacy: string;
    questionOf: (n: number, total: number) => string;
    back: string;
    skip: string;
    next: string;
    finish: string;
    saving: string;
    chooseOne: string;
    chooseAny: string;
    questions: Record<string, { title: string; hint: string }>;
    options: Record<string, OnboardingOption>;
    notes: { hormonalContraception: string; irregular: string; suspect: string; noPeriodUnknown: string };
    pmosHideConfirm: {
      title: string;
      body: string;
      keep: string;
      hide: string;
      cancel: string;
    };
  };
  setup: {
    stepOf: (step: number, total: number, name: string) => string;
    stepNames: { cycle: string; preferences: string; profile: string };
    percentComplete: (n: number) => string;
    back: string;
    next: string;
    complete: string;
    saving: string;
    needLogin: string;
    saveError: string;
    whyWeAsk: string;
    why: { title: string; body: string }[];
    privacyTitle: string;
    privacyBody: string;
    cycle: {
      title: string;
      subtitle: string;
      calendarTitle: string;
      calendarHelp: string;
      daysMarked: (n: number) => string;
      avgTitle: string;
      avgHelp: string;
      avgFromHistory: (n: number, cycles: number) => string;
      unsureTitle: string;
      unsureHelp: string;
      unsureCheck: string;
      needData: string;
    };
    prefs: {
      title: string;
      subtitle: string;
      training: string;
      food: string;
      trainingOptions: Record<string, string>;
      foodOptions: Record<string, string>;
    /** One-line explanation under each diet, so terms like Paleo or Keto are clear. */
    foodHints: Record<string, string>;
    };
    profile: {
      title: string;
      subtitle: string;
      changePhoto: string;
      displayName: string;
      namePlaceholder: string;
      goal: string;
      goalPlaceholder: string;
    };
  };
}

const en: OnboardingText = {
  archetype: {
    title: "Welcome. Let's personalize your experience.",
    subtitle: 'A few quick questions so the app fits your goals and your body. You can change your answers any time.',
    privacy: 'Your answers are only used to tailor recommendations.',
    questionOf: (n, total) => `Question ${n} of ${total}`,
    back: 'Back',
    skip: 'Skip',
    next: 'Next',
    finish: 'Save and continue',
    saving: 'Saving...',
    chooseOne: 'Choose one',
    chooseAny: 'Choose all that apply',
    questions: {
      goal: { title: 'What do you want most from Azela?', hint: 'This sets your main profile.' },
      focusAreas: { title: 'What would you like to achieve with Azela?', hint: 'Choose what matters to you right now. We will tailor your dashboard, quick actions and visible modules. You can change this anytime.' },
      loggingMode: { title: 'How detailed would you like your daily log to be?', hint: 'Start light or show every section. You can switch anytime from the log or Settings.' },
      diagnosis: { title: 'Have you been diagnosed with PMOS?', hint: 'This decides which tools you see. You can change it anytime in Settings.' },
      regularity: { title: 'How would you describe your periods?', hint: 'An honest guess is fine. Your logged history will refine it.' },
      noPeriodReason: { title: 'Do you know why your period rarely comes?', hint: 'Many things can pause it. This keeps the app from assuming the wrong cause.' },
      contraception: { title: 'Do you use hormonal contraception?', hint: 'It changes how reliable cycle and ovulation estimates are.' },
      symptoms: { title: 'Which symptoms bother you the most?', hint: 'We will highlight tips for them.' },
      activity: { title: 'How active are you right now?', hint: 'Used to suggest workout intensity.' },
    },
    options: {
      goal_performance: { label: 'Train in sync with my cycle', description: 'Push harder when energy is high and recover when it is low.' },
      goal_pmos: { label: 'Manage my PCOS/PMOS', description: 'Hormonal balance, insulin sensitivity and symptom relief with low-impact consistency.' },
      goal_fertility: { label: 'Get pregnant', description: 'Track your fertile window and ovulation to time conception.' },
      goal_wellness: { label: 'Understand my cycle', description: 'Regular or irregular: learn your pattern, track symptoms and feel more in control.' },
      focus_cycle: { label: 'Understand my cycle better' },
      focus_pmos: { label: 'Track my PMOS' },
      focus_symptoms: { label: 'Log my symptoms' },
      focus_medications: { label: 'Organize my medication' },
      focus_appointments: { label: 'Prepare my medical visits' },
      focus_nutrition: { label: 'Improve my nutrition' },
      focus_activity: { label: 'Organize my physical activity' },
      focus_skin: { label: 'Track my skin' },
      focus_wellbeing: { label: 'Know my daily wellbeing better' },
      logmode_essential: { label: 'Essential log', description: 'Quick daily check-in with mood, energy, notes and key symptoms. You can expand everything with one tap.' },
      logmode_detailed: { label: 'Detailed log', description: 'Shows sleep, stress, full symptom grid and body signs by default.' },
      dx_yes: { label: 'Yes', description: 'A doctor confirmed it.' },
      dx_suspect: { label: 'I suspect it', description: 'I have signs but no diagnosis yet.' },
      dx_no: { label: 'No' },
      dx_private: { label: "I'd rather not say" },
      np_breastfeeding: { label: 'I am breastfeeding or recently gave birth' },
      np_contraception: { label: 'My contraception stops it' },
      np_stoppedPill: { label: 'I recently stopped hormonal contraception' },
      np_perimenopause: { label: 'Perimenopause or menopause' },
      np_unknown: { label: "I don't know" },
      reg_regular: { label: 'Regular', description: 'About the same length every month.' },
      reg_irregular: { label: 'Irregular', description: 'Length varies a lot or I skip months.' },
      reg_unsure: { label: "I'm not sure", description: "I haven't tracked them." },
      reg_none: { label: 'I rarely or never get a period' },
      con_none: { label: 'No' },
      con_pill: { label: 'Birth control pill' },
      con_iud: { label: 'Hormonal IUD' },
      con_other: { label: 'Implant, injection or patch' },
      con_nonhormonal: { label: 'Non-hormonal (copper IUD, condoms...)' },
      sym_cramps: { label: 'Cramps' },
      sym_fatigue: { label: 'Fatigue' },
      sym_mood: { label: 'Mood swings' },
      sym_bloating: { label: 'Bloating' },
      sym_acne: { label: 'Acne' },
      sym_headache: { label: 'Headaches' },
      sym_sleep: { label: 'Poor sleep' },
      sym_cravings: { label: 'Cravings' },
      sym_hair: { label: 'Hair changes' },
      act_low: { label: 'Mostly sedentary', description: '0 to 1 workouts a week.' },
      act_moderate: { label: 'Moderately active', description: '2 to 3 workouts a week.' },
      act_high: { label: 'Very active', description: '4 or more workouts a week.' },
    },
    notes: {
      hormonalContraception: 'With hormonal contraception there is usually no natural ovulation, so ovulation estimates will not apply to you.',
      irregular: 'With irregular cycles, estimates have a wider margin. The more history you add, the better they get.',
      suspect: 'Azela does not diagnose, but it will show you the PMOS tools and questions to take to your doctor.',
      noPeriodUnknown: 'Going 3 months or more without a period (when not pregnant or breastfeeding) is worth checking with a doctor.',
    },
    pmosHideConfirm: {
      title: 'Hide the PMOS kit from the menu?',
      body: 'With your new goal, the PMOS kit will no longer appear in the sidebar menu. Your historical lab results, measurements, medication and diagnosis stay saved, and you can show the kit again anytime in Settings → Your goal and profile.',
      keep: 'Keep PMOS kit visible',
      hide: 'Hide for now',
      cancel: 'Review answers',
    },
  },
  setup: {
    stepOf: (step, total, name) => `Step ${step} of ${total}: ${name}`,
    stepNames: { cycle: 'Your cycle', preferences: 'Preferences', profile: 'Profile' },
    percentComplete: (n) => `${n}% complete`,
    back: 'Back',
    next: 'Next step',
    complete: 'Complete setup',
    saving: 'Saving...',
    needLogin: 'Sign in to save your setup.',
    saveError: 'Could not save your setup. Please try again.',
    whyWeAsk: 'Why we ask',
    why: [
      { title: 'Learning your cycle', body: 'The more past periods you add, the better we can estimate your cycle length, next period and ovulation. A few months is enough to start.' },
      { title: 'Tailoring your plan', body: 'We match activities and food to your energy across the phases. Yoga during menstruation, intense training around ovulation.' },
      { title: 'Personalizing your space', body: 'This helps us address you correctly and makes the dashboard feel like your own.' },
    ],
    privacyTitle: 'Privacy first',
    privacyBody: 'Your health data is only visible to you and is never shared with third parties.',
    cycle: {
      title: "Let's learn your cycle",
      subtitle: 'Mark the days of your period for as many past months as you remember.',
      calendarTitle: 'When did your periods start and end?',
      calendarHelp: 'Tap the first day, then the last day to fill the range. Use the arrows to go back month by month.',
      daysMarked: (n) => (n === 0 ? 'No days marked yet.' : `${n} day${n === 1 ? '' : 's'} marked.`),
      avgTitle: 'Average cycle length',
      avgHelp: 'Days from the start of one period to the next',
      avgFromHistory: (n, cycles) => `Calculated from ${cycles} cycle${cycles === 1 ? '' : 's'} in your history: about ${n} days.`,
      unsureTitle: "I don't remember",
      unsureHelp: 'You can continue and add periods later in Period History.',
      unsureCheck: "I don't remember my last periods yet",
      needData: 'Mark at least one period, or check "I don\'t remember" to continue.',
    },
    prefs: {
      title: 'Customize your experience',
      subtitle: 'Tell us about your preferences so we can tailor recommendations.',
      training: 'Preferred training styles',
      food: 'Dietary focus',
      trainingOptions: { yoga: 'Yoga & Pilates', strength: 'Strength', hiit: 'HIIT', run: 'Running' },
      foodOptions: { balanced: 'Balanced', veg: 'Vegetarian', keto: 'Keto / Low carb', paleo: 'Paleo' },
      foodHints: {
        balanced: 'A bit of everything, in balanced portions',
        veg: 'No meat or fish',
        keto: 'Very few carbs, more fats and protein',
        paleo: 'Unprocessed food: meat, fish, eggs, vegetables, fruit and nuts. No grains, dairy or legumes',
      },
    },
    profile: {
      title: 'Finalize your profile',
      subtitle: "Let's make this space yours.",
      changePhoto: 'Tap to change photo',
      displayName: 'Display name',
      namePlaceholder: 'Enter your name',
      goal: 'Goal statement (optional)',
      goalPlaceholder: 'e.g. I want to feel more energetic during my luteal phase...',
    },
  },
};

const es: OnboardingText = {
  archetype: {
    title: 'Bienvenida. Personalicemos tu experiencia.',
    subtitle: 'Unas preguntas rápidas para que la app se ajuste a tus metas y a tu cuerpo. Puedes cambiar tus respuestas cuando quieras.',
    privacy: 'Tus respuestas solo se usan para personalizar las recomendaciones.',
    questionOf: (n, total) => `Pregunta ${n} de ${total}`,
    back: 'Atrás',
    skip: 'Omitir',
    next: 'Siguiente',
    finish: 'Guardar y continuar',
    saving: 'Guardando...',
    chooseOne: 'Elige una opción',
    chooseAny: 'Elige todas las que apliquen',
    questions: {
      goal: { title: '¿Qué quieres lograr con Azela?', hint: 'Esto define tu perfil principal.' },
      focusAreas: { title: '¿Qué te gustaría conseguir con Azela?', hint: 'Elige lo que te importa ahora. Adaptaremos tu inicio, tus accesos rápidos y los módulos visibles. Puedes cambiarlo cuando quieras.' },
      loggingMode: { title: '¿Cómo prefieres tu registro diario?', hint: 'Empieza con lo esencial o muestra todas las secciones. Puedes cambiarlo en cualquier momento.' },
      diagnosis: { title: '¿Te han diagnosticado SOMP?', hint: 'Esto decide qué herramientas ves. Puedes cambiarlo cuando quieras en Ajustes.' },
      regularity: { title: '¿Cómo describirías tus reglas?', hint: 'Una idea aproximada basta. Tu historial registrado la irá afinando.' },
      noPeriodReason: { title: '¿Sabes por qué casi no te llega?', hint: 'Muchas cosas pueden pausarla. Así la app no supone una causa equivocada.' },
      contraception: { title: '¿Usas anticoncepción hormonal?', hint: 'Cambia qué tan confiables son las estimaciones del ciclo y la ovulación.' },
      symptoms: { title: '¿Qué síntomas te molestan más?', hint: 'Destacaremos consejos para ellos.' },
      activity: { title: '¿Qué tan activa eres ahora?', hint: 'Sirve para sugerir la intensidad del entrenamiento.' },
    },
    options: {
      goal_performance: { label: 'Entrenar en sintonía con mi ciclo', description: 'Dar más cuando tengo energía y recuperarme cuando baja.' },
      goal_pmos: { label: 'Manejar mi SOP/SOMP', description: 'Equilibrio hormonal, sensibilidad a la insulina y alivio de síntomas con constancia de bajo impacto.' },
      goal_fertility: { label: 'Quedar embarazada', description: 'Seguir tu ventana fértil y tu ovulación para planear la concepción.' },
      goal_wellness: { label: 'Entender mi ciclo', description: 'Regular o irregular: conocer tu patrón, registrar síntomas y sentir más control.' },
      focus_cycle: { label: 'Entender mejor mi ciclo' },
      focus_pmos: { label: 'Llevar un seguimiento del SOMP' },
      focus_symptoms: { label: 'Registrar mis síntomas' },
      focus_medications: { label: 'Organizar mi medicación' },
      focus_appointments: { label: 'Preparar mis consultas médicas' },
      focus_nutrition: { label: 'Mejorar mi alimentación' },
      focus_activity: { label: 'Organizar mi actividad física' },
      focus_skin: { label: 'Llevar un seguimiento de mi piel' },
      focus_wellbeing: { label: 'Conocer mejor mi bienestar cotidiano' },
      logmode_essential: { label: 'Registro esencial', description: 'Check-in rápido con ánimo, energía, notas y síntomas clave. Puedes desplegar todo con un toque.' },
      logmode_detailed: { label: 'Registro detallado', description: 'Muestra sueño, estrés, lista completa de síntomas y señales corporales.' },
      dx_yes: { label: 'Sí', description: 'Me lo confirmó una médica o médico.' },
      dx_suspect: { label: 'Lo sospecho', description: 'Tengo señales pero aún no tengo diagnóstico.' },
      dx_no: { label: 'No' },
      dx_private: { label: 'Prefiero no decir' },
      np_breastfeeding: { label: 'Estoy amamantando o di a luz hace poco' },
      np_contraception: { label: 'Mi anticonceptivo la quita' },
      np_stoppedPill: { label: 'Dejé el anticonceptivo hormonal hace poco' },
      np_perimenopause: { label: 'Perimenopausia o menopausia' },
      np_unknown: { label: 'No lo sé' },
      reg_regular: { label: 'Regulares', description: 'Duran más o menos lo mismo cada mes.' },
      reg_irregular: { label: 'Irregulares', description: 'Varían mucho o a veces me salto meses.' },
      reg_unsure: { label: 'No estoy segura', description: 'No les he llevado registro.' },
      reg_none: { label: 'Casi nunca o nunca me llega' },
      con_none: { label: 'No' },
      con_pill: { label: 'Pastillas anticonceptivas' },
      con_iud: { label: 'DIU hormonal' },
      con_other: { label: 'Implante, inyección o parche' },
      con_nonhormonal: { label: 'No hormonal (DIU de cobre, condón...)' },
      sym_cramps: { label: 'Cólicos' },
      sym_fatigue: { label: 'Cansancio' },
      sym_mood: { label: 'Cambios de humor' },
      sym_bloating: { label: 'Hinchazón' },
      sym_acne: { label: 'Acné' },
      sym_headache: { label: 'Dolores de cabeza' },
      sym_sleep: { label: 'Mal sueño' },
      sym_cravings: { label: 'Antojos' },
      sym_hair: { label: 'Cambios en el cabello' },
      act_low: { label: 'Sedentaria casi siempre', description: '0 a 1 entrenamientos por semana.' },
      act_moderate: { label: 'Moderadamente activa', description: '2 a 3 entrenamientos por semana.' },
      act_high: { label: 'Muy activa', description: '4 o más entrenamientos por semana.' },
    },
    notes: {
      hormonalContraception: 'Con anticoncepción hormonal normalmente no hay ovulación natural, así que las estimaciones de ovulación no aplican en tu caso.',
      irregular: 'Con ciclos irregulares las estimaciones tienen un margen mayor. Mientras más historial agregues, mejores serán.',
      suspect: 'Azela no diagnostica, pero te mostrará las herramientas de SOMP y preguntas para llevar a tu consulta.',
      noPeriodUnknown: 'Pasar 3 meses o más sin regla (sin embarazo ni lactancia) es algo que vale la pena revisar con tu médica.',
    },
    pmosHideConfirm: {
      title: '¿Ocultar el Kit de SOMP del menú?',
      body: 'Con tu nuevo objetivo, el Kit de SOMP dejará de mostrarse en el menú lateral. Tus análisis de laboratorio, mediciones, medicación y diagnóstico siguen guardados, y puedes volver a mostrarlo cuando quieras en Ajustes → Tu objetivo y perfil.',
      keep: 'Mantener Kit de SOMP visible',
      hide: 'Ocultar por ahora',
      cancel: 'Revisar respuestas',
    },
  },
  setup: {
    stepOf: (step, total, name) => `Paso ${step} de ${total}: ${name}`,
    stepNames: { cycle: 'Tu ciclo', preferences: 'Preferencias', profile: 'Perfil' },
    percentComplete: (n) => `${n}% completado`,
    back: 'Atrás',
    next: 'Siguiente paso',
    complete: 'Finalizar configuración',
    saving: 'Guardando...',
    needLogin: 'Inicia sesión para guardar tu configuración.',
    saveError: 'No se pudo guardar tu configuración. Inténtalo de nuevo.',
    whyWeAsk: 'Por qué lo preguntamos',
    why: [
      { title: 'Aprender tu ciclo', body: 'Mientras más reglas pasadas agregues, mejor estimamos la duración de tu ciclo, tu próxima regla y tu ovulación. Con unos pocos meses basta para empezar.' },
      { title: 'Ajustar tu plan', body: 'Combinamos actividades y comidas con tu energía en cada fase. Yoga durante la menstruación y entrenamiento intenso cerca de la ovulación.' },
      { title: 'Personalizar tu espacio', body: 'Nos ayuda a dirigirnos a ti correctamente y hace que el panel se sienta tuyo.' },
    ],
    privacyTitle: 'Tu privacidad primero',
    privacyBody: 'Tus datos de salud solo los ves tú y nunca se comparten con terceros.',
    cycle: {
      title: 'Conozcamos tu ciclo',
      subtitle: 'Marca los días de tu regla de todos los meses pasados que recuerdes.',
      calendarTitle: '¿Cuándo empezaron y terminaron tus reglas?',
      calendarHelp: 'Toca el primer día y luego el último para marcar el rango. Usa las flechas para retroceder mes a mes.',
      daysMarked: (n) => (n === 0 ? 'Aún no has marcado días.' : `${n} ${n === 1 ? 'día marcado' : 'días marcados'}.`),
      avgTitle: 'Duración promedio del ciclo',
      avgHelp: 'Días desde el inicio de una regla hasta el inicio de la siguiente',
      avgFromHistory: (n, cycles) => `Calculado con ${cycles} ${cycles === 1 ? 'ciclo' : 'ciclos'} de tu historial: unos ${n} días.`,
      unsureTitle: 'No lo recuerdo',
      unsureHelp: 'Puedes continuar y agregar tus reglas después en Historial de períodos.',
      unsureCheck: 'Todavía no recuerdo mis últimas reglas',
      needData: 'Marca al menos una regla o activa "No lo recuerdo" para continuar.',
    },
    prefs: {
      title: 'Personaliza tu experiencia',
      subtitle: 'Cuéntanos tus preferencias para ajustar las recomendaciones.',
      training: 'Estilos de entrenamiento preferidos',
      food: 'Enfoque de alimentación',
      trainingOptions: { yoga: 'Yoga y Pilates', strength: 'Fuerza', hiit: 'HIIT', run: 'Correr' },
      foodOptions: { balanced: 'Balanceada', veg: 'Vegetariana', keto: 'Keto / Baja en carbohidratos', paleo: 'Paleo' },
      foodHints: {
        balanced: 'Un poco de todo, en porciones equilibradas',
        veg: 'Sin carne ni pescado',
        keto: 'Muy pocos carbohidratos, más grasas y proteína',
        paleo: 'Comida sin procesar: carne, pescado, huevo, verduras, frutas y frutos secos. Sin granos, lácteos ni legumbres',
      },
    },
    profile: {
      title: 'Termina tu perfil',
      subtitle: 'Hagamos este espacio tuyo.',
      changePhoto: 'Toca para cambiar la foto',
      displayName: 'Nombre para mostrar',
      namePlaceholder: 'Escribe tu nombre',
      goal: 'Tu meta (opcional)',
      goalPlaceholder: 'Ej. Quiero sentirme con más energía en mi fase lútea...',
    },
  },
};

export const onboardingText: Record<Language, OnboardingText> = { en, es };
