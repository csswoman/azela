# Azela · Plan de producto para el ciclo y el SOMP

> Azela te ayuda a conocer tu cuerpo, entender tus cambios y cuidar de ti, sea cual sea tu ciclo.

Este plan desarrolla la [identidad y los principios de producto](../../PRODUCT.md). Las casillas representan trabajo por validar o entregar. Las capacidades que sirven de base ya aparecen en el código local. Comprobar su disponibilidad en el entorno de destino antes de anunciarlas.

## Orden de trabajo

| Fase | Prioridad | Resultado para la usuaria | Depende de |
| --- | --- | --- | --- |
| 1 | P0 | Entender qué sabe Azela y qué datos faltan | Revisión de las pantallas y fuentes actuales |
| 2 | P0 | Abrir la app y registrar solo lo relevante | 1 |
| 3 | P1 | Reconocer cambios y preparar una consulta | 1 y 2 |
| 4 | P1 | Entender el último ciclo y recordar qué alivió el dolor | 1 y 2, análisis compartido de 3 |
| 5 | P2 | Anticiparse y adaptar el día | 3 y 4 |
| 6 | P2 | Elegir apoyos, controlar datos y consultar al asistente | 1 a 3, contexto disponible de 5 |
| 7 | P3 | Ampliar situaciones de uso según la beta | Validación de las fases anteriores |

P0 protege la confianza y el primer registro. P1 devuelve valor a los datos guardados. P2 añade personalización y acompañamiento. P3 se decide con evidencia de uso. Las correcciones de privacidad o de información clínica engañosa se atienden en P0 aunque se descubran en una función posterior.

## Fase 1 · P0 · Datos fiables y lenguaje clínico

- [x] **Distinguir respuestas.** Separar síntoma presente, ausencia explícita, pregunta omitida y día sin registro. «Hoy me encuentro bien» expresa bienestar general. «No he tenido síntomas» cubre el alcance indicado. «Prefiero no responder» deja la pregunta sin evaluar. Conservar los ceros reales y los vacíos históricos.
- [x] **Unificar cálculos.** Revisar diario, calendario, resúmenes, seguimientos, gráficas, PDF e IA. Mostrar fechas, días observados, datos faltantes y denominador. Comparar periodos equivalentes. Si cambia la cobertura, explicarlo antes de concluir que algo cambió. (`weekly.ts`, `tracking/summary.ts`, `reportDocument.ts`, `verifiableFacts.ts`)
- [x] **Revisar ovulación y fases.** Sustituir la promesa de confirmación por temperatura basal en el [historial](../../src/features/cycle/PeriodHistory.tsx) por «Cambio de temperatura compatible con una posible ovulación». Auditar calendario, señales corporales, informes, recomendaciones y traducciones. Separar observación, estimación e incertidumbre.
- [x] **Revisar contenido y reglas.** Inventariar afirmaciones sobre hormonas, cortisol, insulina, nutrición y ejercicio por fases, suplementos, glucosa estimada, análisis y plazos de controles. Documentar fuente, fecha, población aplicable y límites. Diferenciar evidencia publicada, orientación general y observación individual. Identificar qué exige revisión profesional. Véase [inventario clínico](../../docs/clinical-content-inventory.md).
- [x] **Verificar privacidad desde el inicio.** Probar bloqueo con PIN, aislamiento al cambiar de cuenta, permisos de IA, exportación JSON y CSV, exclusiones del PDF, notificaciones discretas y revocación de permisos de pareja. Corregir fugas antes de ampliar el uso de datos. (14 suites / 124 tests de privacidad y aislamiento en verde; verificación alojada en producción pendiente).

**Cierre.** Validado con pruebas unitarias en `tracking/summary.test.ts`, `ai/verifiableFacts.test.ts`, `services/medicalReportService.test.ts` y `summary/weekly.test.ts` (7 días: 2 con dolor, 1 sin dolor y 4 sin evaluar -> «2 de 3 días evaluados»; periodo sin respuestas; aviso de cambio de cobertura; colas offline y sincronización verificadas en suites existentes). Ningún texto de UI, informe o artículo afirma que la temperatura basal por sí sola confirma ovulación.

## Fase 2 · P0 · Inicio y registro adaptativos

- [x] **Combinar preferencias editables.** Preguntar qué desea seguir. Separar diagnóstico de SOMP, búsqueda de respuestas, regularidad conocida o desconocida, anticoncepción hormonal, dolor recurrente y etapa vital. Permitir omitir, combinar o cambiar respuestas sin perder historial. Activar las experiencias especializadas conforme estén disponibles. (`onboarding.ts`, `onboardingText.ts`, `ArchetypeSelection.tsx`, `GoalSettings.tsx`)
- [x] **Adaptar el inicio.** Reutilizar [Dashboard](../../src/features/dashboard/Dashboard.tsx) y el registro rápido. Mostrar «Resumen de hoy» por defecto. Reservar «Resumen SOMP» para quien elija ese acompañamiento. Con ciclos previsibles, destacar el intervalo estimado y los síntomas habituales. Con ciclos variables, priorizar fechas observadas, energía y síntomas. Con SOMP, ofrecer tratamientos, evolución y controles. En estudio, destacar preguntas y registros útiles. (`Dashboard.tsx`, `PmosDailySummaryCard.tsx`)
- [x] **Acortar el diario.** Durante la regla priorizar sangrado y dolor. Tras un día difícil preguntar por evolución. Con tratamiento, ofrecer tomas y efectos secundarios. Con un objetivo, mostrar sus campos relevantes. Permitir terminar en cualquier paso, abrir el formulario completo y distinguir guardado local de sincronización. (`DailyLog.tsx`)
- [x] **Probar cinco destinos móviles.** Inicio para hoy, Calendario para fechas y patrones, Registrar para acciones rápidas, Mi salud para evolución, SOMP, controles y consultas, Descubrir para recetas, ejercicio, artículos, cuidado opcional y jardín. Conservar rutas, accesos directos y funciones existentes. Ofrecer IA contextual sin desplazar el registro. (`AppLayoutClient.tsx`)

**Cierre.** Validado con `onboarding.test.ts` (13 tests) y `todaySummary.test.ts` (16 tests): ciclo regular, SOMP con ciclo regular, ciclo irregular sin diagnóstico, búsqueda de respuestas, perfil sin datos y anticoncepción hormonal; elegir solo medicación o síntomas nunca activa la etiqueta SOMP. Pendiente en beta móvil: medir tiempo, pasos y abandonos reales del primer registro.

## Fase 3 · P1 · Descubrimientos y evolución con SOMP

- [x] **Lo que he descubierto.** Reunir patrones recurrentes, cambios recientes, coincidencias y temas para consulta. Comparar con el historial propio. Cada tarjeta incluye registros de origen, periodo, cobertura, limitaciones y acciones para guardar, descartar, corregir, añadir contexto, iniciar seguimiento o preparar una pregunta. (`discoveryActions.ts`, `PMOSOverviewCards.tsx`)
- [x] **Mi evolución con SOMP.** Integrar los últimos 90 días con un periodo comparable. Mostrar frecuencia de síntomas, energía, sueño, variabilidad, tomas registradas y marcadores elegidos. Vincular cambios de tratamiento sin atribuirles resultados. Evitar una puntuación global de gravedad. (`evolution90.ts`, `Evolution90Card.tsx`, `PMOSMemberTools.tsx`)
- [x] **Objetivos personales.** Ampliar las [plantillas actuales](../../src/lib/tracking/types.ts) con vello facial, caída del cabello, antojos, descanso, ánimo, salud metabólica y sangrados irregulares. Extender la de tratamiento a cambios de dosis o método. Permitir duración flexible, registro reducido, fotos opcionales cuando proceda y resumen al finalizar. (`types.ts`, `TrackingView.tsx`)
- [x] **Ciclos largos.** Ofrecer «Todavía no ha llegado», «Olvidé registrarla», «Registrar manchado», revisión de síntomas y pregunta para consulta. Guardar la confirmación con fecha sin crear una menstruación. Explicar cómo afecta una corrección al historial y conservar los avisos pertinentes. (`longCycleCheckIn.ts`, `PMOSOverviewCards.tsx`)
- [x] **Controles acordados.** Extender el [plan de controles](../../src/lib/pmos/screening.ts) con fecha, origen, revisión pendiente y examen externo realizado sin resultado disponible. Priorizar la fecha acordada con el profesional y conservar el historial de cambios. Conectar citas, preguntas, observaciones y PDF opcional. (`screening.ts`, `screeningOverrides.ts`, `PMOSOverviewCards.tsx`)
- [x] **Marcadores comprensibles.** Explicar qué mide cada uno, su evolución, contexto y preguntas para consulta. Identificar mediciones, cálculos y estimaciones. Separar unidades o métodos incompatibles y advertir de resultados incompletos. (`markerExplainer.ts`, `LabResultsSection.tsx`)

**Cierre.** Validado con `phase3.test.ts`, `screening.test.ts`, `cycleStatus.test.ts`, `insights.test.ts` y `tracking/summary.test.ts` (5 suites / 59 tests en verde): fechas acordadas y exámenes externos sin resultado, confirmaciones de ciclo largo sin crear menstruación, unidades incompatibles y rangos faltantes, cambios de dosis en ventana de 90 días con pocos registros y acciones de descubrimiento.

## Fase 4 · P1 · Cierre del ciclo y alivio del dolor

- [x] **Mi último ciclo.** Al registrar el siguiente inicio, resumir duración, días de sangrado, dolor, interferencia, ánimo, energía, sueño y síntomas frecuentes. Mostrar qué cambió respecto a ciclos comparables. Permitir guardar o descartar patrones y recalcular tras editar fechas. (`lastCycleSummary.ts`, `LastCycleSummaryCard.tsx`, `PeriodHistory.tsx`)
- [x] **Qué me ayuda.** Asociar a cada episodio la intensidad inicial, medidas elegidas, momento y alivio percibido posterior. Incluir calor, descanso, movimiento, estiramientos, medicación habitual y otra medida. El seguimiento posterior es opcional. (`painRelief.ts`, `PainReliefCard.tsx`, `DailyLog.tsx`)
- [x] **Biblioteca personal de alivio.** Mostrar ocasiones registradas, respuestas posteriores y alivio percibido. Señalar medidas combinadas. Incorporar el impacto en actividades a la preparación de consulta. (`PainReliefCard.tsx`, `PeriodHistory.tsx`, `DoctorQuestions.tsx`)

**Cierre.** Validado con `phase4.test.ts`, `cycleAnalysis.test.ts`, `bleeding.test.ts` y `cycleEngine.test.ts` (4 suites / 47 tests en verde) y `tsc --noEmit`: un episodio sin respuesta posterior queda pendiente de evaluación y fuera del denominador evaluado; un ciclo abierto nunca se presenta como completo; el recálculo tras editar fechas y ambos recorridos (con y sin SOMP) están cubiertos.

## Fase 5 · P2 · Anticipación y días difíciles

- [x] **Síntomas habituales.** Ampliar el [análisis premenstrual](../../src/lib/cycle/premenstrual.ts) a otros momentos del ciclo. Definir y probar mínimos de observación por síntoma. Mostrar frecuencia sobre ciclos evaluables, permitir «Esta vez no me ocurrió» y retirar anticipaciones sin respaldo. (`premenstrual.ts`, `PremenstrualPatternCard.tsx`)
- [x] **Preparación menstrual.** Ofrecer aviso discreto y configurable dentro de la PWA, con productos, síntomas anteriores, recursos de alivio y compromisos próximos. Omitir fechas precisas cuando el intervalo sea incierto. (`menstrualPrep.ts`, `MenstrualPrepCard.tsx`)
- [x] **Acontecimientos.** Anotar viajes, enfermedad, estrés, horarios, mudanzas, alimentación, medicación, ejercicio o descanso. Superponerlos opcionalmente en calendario y gráficas, sin inferir causas. (`lifeEvents.ts`, `LifeEventsCard.tsx`, `PeriodHistory.tsx`)
- [x] **Anticoncepción hormonal.** Ampliar medicación con método, inicio, fin, cambios, tomas, recordatorios, manchados, efectos y bienestar. Revisar en todas las vistas cuándo corresponde suspender estimaciones de fase. Conservar el historial para consulta. (`hormonal.ts`, `HormonalContraceptionCard.tsx`, `Medications.tsx`, `Dashboard.tsx`)
- [x] **Bienestar emocional e imagen corporal.** Ofrecer un diario voluntario de ánimo, irritabilidad, ansiedad, sensibilidad, concentración, interés, confianza e impacto social o laboral. Registrar evolución tras la regla y qué ayudó. Resumen privado para consulta por elección explícita. Excluir análisis facial y puntuaciones estéticas. (`emotionalWellbeing.ts`, `EmotionalWellbeingCard.tsx`, `PeriodHistory.tsx`)
- [x] **Modo de días difíciles.** Activación manual o sugerida ante malestar. Reducir contenido, ocultar objetivos, ofrecer registro mínimo, descanso o actividades suaves y mantener avisos esenciales. Permitir salir en cualquier momento. (`difficultDayMode.ts`, `DifficultDayBanner.tsx`, `Dashboard.tsx`)

**Cierre.** Validado con `phase5.test.ts`, `premenstrual.test.ts`, `phase4.test.ts`, `dailyPlan.test.ts` y `treatment.test.ts` (5 suites / 31 tests en verde) y `tsc --noEmit`: cambios de método hormonal a mitad del historial conservando registros previos, supresión de estimaciones de fase en fechas cubiertas, recordatorios/avisos desactivables, omisión de fechas exactas con intervalo incierto, retiro de anticipaciones sin respaldo, modo reducido manual/sugerido con salida inmediata y datos emocionales excluidos por defecto del resumen de consulta.

## Fase 6 · P2 · Hábitos, asistente y control de datos

- [x] **Nutrición.** Revisar la utilidad de la curva estimada y explicar los límites de la puntuación glucémica. Diferenciar lecturas reales y simuladas. Favorecer recetas preparadas, presupuesto, preferencias, alergias, sobras y cocina por lotes. Añadir saciedad, satisfacción y molestias digestivas opcionales. Respetar el modo sin números. (`GlucoseCurveChart.tsx`, `GlycemicScoreBadge.tsx`, `PostMealGlucoseTrends.tsx`, `mealFeedback.ts`, `MealAnalysisResult.tsx`)
- [x] **Movimiento.** Adaptar cada sesión a energía, dolor, descanso y tiempo. Ofrecer versiones completa, corta, suave o descanso. La fase estimada nunca debe imponerse a la experiencia del día. (`adaptiveMovement.ts`, `AdaptWorkoutModal.tsx`, `ActivityExperienceCard.tsx`)
- [x] **Asistente.** Aplicar el [diseño de respuestas verificables](asistente-hechos-verificables.md) a último ciclo, consulta, trimestre, cambios recientes, semana y análisis. Enlazar registros de origen y mantener resultados calculados disponibles si falla la IA. Añadir historial opcional con borrado individual, límites de conservación explícitos y permisos por categoría. (`VerifiedModePanel.tsx`, `chatHistory.ts`, `SmartAssistant.tsx`)
- [x] **Privacidad.** Añadir o completar ocultación rápida de contenido, vista previa fiel de lo que ve la pareja e historial de consentimientos y revocaciones. Revisar cobertura de PIN, avisos discretos y exportaciones al incorporar cada categoría nueva. (`consentHistory.ts`, `PrivacySettings.tsx`, `PartnerSharing.tsx`)

**Cierre.** Validado con `phase6.test.ts`, `glucoseCurve.test.ts`, `realLife.test.ts`, `chatHistory.test.ts`, `verifiableFacts.test.ts` y `privacyTrust.test.ts`, además de `tsc --noEmit`: feedback nutricional cualitativo sin números aislado por cuenta, diferenciación visual entre curva simulada y lecturas reales, recomendación de sesión basada únicamente en energía/dolor/descanso/tiempo (sin fase estimada), retención explícita de 90 días / 30 conversaciones en el asistente, ocultación rápida, vista previa exacta de pareja e historial de consentimientos y revocaciones.

## Fase 7 · P3 · Ampliaciones según evidencia de uso

- [x] **Productos menstruales.** Registrar compresas, tampones, copa, disco o ropa menstrual, cambios, saturación, fugas y comodidad. Admitir volumen medido cuando esté disponible. Evitar convertir automáticamente productos en mililitros. (`menstrualProducts.ts`, `MenstrualProductsCard.tsx`, `PeriodHistory.tsx`)
- [x] **Perimenopausia.** Diseñar con usuarias una vista de variabilidad, sofocos, sueño y bienestar emocional. Revisar el contenido con profesionales antes de publicar y permitir ocultar predicciones. (`perimenopause.ts`, `PerimenopauseCard.tsx`, `PeriodHistory.tsx`)
- [x] **Mi jardín.** Reconocer aprendizajes, consultas preparadas, autocuidado, descanso y registros en días difíciles. Mantenerlo opcional, sin penalizaciones ni comparaciones. (`recognitions.ts`, `GardenView.tsx`)

**Cierre.** Validado con `phase7.test.ts`, `growth.test.ts` y `state.test.ts` (3 suites / 14 tests en verde) y `tsc --noEmit`: cada ampliación cuenta con interruptor independiente por cuenta (`phase7/extensions.ts`) que conserva el historial y deja intacto el registro básico al desactivarse; los productos nunca se convierten automáticamente en mililitros; perimenopausia incluye aviso de revisión profesional pendiente y control para ocultar predicciones; los reconocimientos de Mi jardín son opcionales, sin penalizaciones ni comparaciones. Pendiente de validación con usuarias y revisión clínica en beta antes de publicación definitiva.

## Verificación y seguimiento de la beta

En cada entrega, actualizar el estado, enlazar pruebas y anotar qué queda pendiente en producción. Reutilizar el [plan técnico de SOMP](pmos-roadmap.md) para revisar dependencias y migraciones. Mantener los avisos dentro de la PWA en esta etapa.

| Pregunta | Cómo comprobarla |
| --- | --- |
| ¿Se puede empezar sin ayuda? | Observar primer registro, tiempo, errores y abandonos por perfil. |
| ¿Se entiende un descubrimiento? | Pedir que se explique con palabras propias qué se observó, qué falta y qué se puede hacer. |
| ¿Sirve para la consulta? | Comprobar que la usuaria elige una pregunta, revisa el informe y reconoce qué compartirá. |
| ¿Merece la pena volver? | Comparar retorno voluntario semanal y al siguiente ciclo, incluyendo a quienes pasan semanas sin menstruación. |
| ¿Se conserva el control? | Probar móvil, teclado, lectura asistida, textos ES/EN, desconexión, reconexión, dos dispositivos y dos cuentas con datos ficticios. |

Registrar una línea base antes de cambiar cada recorrido. Recoger comentarios y métricas agregadas con consentimiento, evitando enviar síntomas, fotos o textos libres a analítica.

Quedan fuera embarazo, diagnóstico automático, cambios de tratamiento sugeridos, puntuaciones hormonales sin validar, redes sociales, clasificaciones, métricas corporales obligatorias y nuevos sistemas de recompensas. El cuidado personal sigue siendo opcional.
