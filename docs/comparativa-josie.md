# Josie y CycleSync: comparación y decisiones de producto

Revisión del 23 de noviembre de 2026. Objetivo: aprender de problemas y soluciones públicas para mejorar CycleSync con implementación y contenido propios.

## Alcance de la evidencia

Josie: web oficial y ficha de App Store del desarrollador Health Surfers, identificador `6781270808`. No se instaló la app, no se contrató Plus y no se verificaron sus algoritmos, seguridad, cumplimiento legal ni resultados clínicos. Una función anunciada es una declaración del proveedor, no una prueba de calidad. Otras apps llamadas Josie, como la de música, no pertenecen a esta comparación.

CycleSync: lectura del código local, con cambios de otras tareas presentes. Esto permite distinguir implementación de intención, pero no acredita que todas las migraciones estén desplegadas ni que las funciones estén validadas con usuarias.

Fuentes primarias de Josie:

- [Ficha de App Store](https://apps.apple.com/nl/app/josie/id6781270808): idiomas, registro, funcionamiento offline, planificación, biblioteca, productos por código de barras y versiones.
- [Presentación](https://josie.care/): síntomas, patrones y acompañamiento.
- [Preparar consultas](https://josie.care/prepare-for-care): resumen y reporte para profesionales.
- [Preguntas frecuentes](https://josie.care/help): uso sin diagnóstico ni registro del ciclo y formas de compartir.
- [Enfoque y revisión editorial](https://josie.care/our-approach): límites del producto y proceso declarado de revisión del contenido.
- [Health Check](https://josie.care/health-check): oferta localizada en Bélgica; no equivale a una función universal de la app.

## Qué merece aprenderse de Josie

Su fortaleza comunicativa es una secuencia comprensible: registrar, revisar cambios y preparar una consulta. La cantidad de herramientas se subordina a ese recorrido. CycleSync ya tiene muchas piezas equivalentes; necesita conectarlas y explicarlas mejor antes de multiplicar módulos.

El español sí es una ventaja actual frente a la ficha consultada: Josie lista neerlandés, inglés y francés, sin español. No confundir que una tienda traduzca la descripción con que la app esté traducida. La ventaja puede desaparecer si el competidor añade español; debe acompañarse de una experiencia mejor y adaptación regional comprobada.

Offline, planificación de comidas, lista de compras, entrenamiento y privacidad declarada no son exclusivos de CycleSync. La ficha de Josie también anuncia esas capacidades. Por tanto, no usar su ausencia como argumento comercial.

## Comparación con evidencia local

| Necesidad | Josie declara | CycleSync tiene en código | Oportunidad real |
| --- | --- | --- | --- |
| Usar la app en español | Idiomas de App Store sin español | `src/i18n/`, textos ES/EN y español predeterminado | Ventaja de acceso actual; validar naturalidad, recetas y ejemplos para las usuarias objetivo. |
| Registrar síntomas sin depender del ciclo | Registro de síntomas y contexto con ciclos ausentes o irregulares | `DailyLog.tsx`, `SymptomCheckin.tsx`, `useConfiguredSymptoms.ts`; perfiles de regularidad y sospecha en `onboarding.ts` | Ya existe gran parte. Revisar que cada pantalla admita desconocimiento de la fase y no dependa de un ciclo de 28 días. |
| Síntomas personalizables | La web habla de más de 50; la ficha enumera 65 en ocho categorías | Diario general y seis escalas hormonales configurables en el check-in | No competir por cantidad ni tratar ambos catálogos como equivalentes. Investigar qué síntomas faltan y cómo mantener escalas comparables. |
| Ver cambios y patrones | Observaciones semanales y longitudinales | `Trends.tsx`, `WeeklySummaryCard.tsx`, `lib/summary/weekly.ts`, `lib/pmos/insights.ts` | Mejorar cobertura, muestras y explicaciones. No anunciar detección nueva donde ya existe lógica. |
| Preparar una consulta | Resumen y reporte adaptados al profesional | `DoctorQuestions.tsx`, `AppointmentSection.tsx`, `buildPMOSReport.ts` y PDF | Ya hay citas, especialidad, preguntas sugeridas, lista de qué llevar y notas posteriores. Falta resumen breve integrado y adaptación del informe. |
| Elegir qué compartir | Periodo y secciones antes de compartir PDF o enlace | Antes de esta revisión, PDF amplio con una opción para chequeo mental | Implementada selección por secciones. Selector general de fechas y vista previa detallada siguen pendientes. |
| Buscar respuestas sin diagnóstico | Recorrido específico para documentar la experiencia | `DiagnosisCard.tsx`, `doctor_questions`, `health_events`, perfil `suspect` | Conectar piezas existentes en un recorrido. No convertir la búsqueda en un diagnóstico calculado por la app. |
| Medicación y efectos | Recordatorios, registro y contexto de cambios | `Medications.tsx`, `SideEffectsLog.tsx`, cambios de dosis y adherencia | Paridad funcional parcial; comparar periodos con muestras suficientes es una mejora sobre registros ya existentes. |
| Laboratorios | Archivo de resultados; servicio médico separado en Bélgica | `LabResultsSection.tsx`, lectura de documentos con IA, índices derivados y rangos | Priorizar exactitud de unidades, fecha y rango del laboratorio. El escaneo no equivale a interpretación clínica. |
| Nutrición y movimiento | Plan semanal, compras, recetas y ejercicio | `WeeklyPlanner.tsx`, `Nutrition.tsx`, `Routines.tsx` y biblioteca | Profundizar la utilidad cotidiana y la adaptación regional, sin recrear módulos existentes. |
| Uso sin conexión | Registro offline y sincronización al recuperar conexión | IndexedDB, Dexie y `useOfflineSync.ts` | Probar recuperación y conflictos. No afirmar exclusividad ni que todos los informes funcionan offline. |
| Cuidado personal | Recursos de respiración, calma y diario | `SelfCareEntries.tsx`, hábitos y diario | Mantenerlo opcional. No copiar audios ni añadir una biblioteca sin contenido propio o licenciado. |
| Compartir con pareja | No se confirmó función equivalente en las fuentes revisadas | `PartnerSharing.tsx`, `PartnerCalendar.tsx`, permisos y fecha de inicio; `docs/parejas.md` | Capacidad propia aprovechable; ausencia en estas fuentes no demuestra ausencia en Josie. Verificar despliegue y comprensión de permisos. |
| Confianza editorial | Declara artículos con revisión clínica y referencias | Catálogo, artículos externos y contenido estático | Falta demostrar un proceso editorial equivalente. IA y NewsAPI no sustituyen revisión profesional. |

## Cambios implementados en esta revisión

### Elegir las secciones del informe

En `/export`, la usuaria puede activar o retirar ciclo, resumen diario, síntomas, hábitos, medicación y efectos, laboratorios y presión, hirsutismo, historial médico, preguntas y chequeo de salud mental.

- Historial médico y chequeo de salud mental empiezan desactivados.
- Ocultar las herramientas PMOS también impide exportar hirsutismo desde un control que la usuaria no puede ver.
- La exclusión se aplica en `medicalReportService.ts`, antes de dibujar el PDF. Desmarcar medicación retira también sus efectos secundarios.
- Los síntomas del diario no se filtran por la sección de energía y sueño cuando se desactiva la sección de síntomas.
- Nombre y fecha se incluyen siempre. La descarga no envía información al profesional.
- Fotos y campos estructurados de actividad sexual no se incluyen. Textos libres como preguntas y notas pueden contener información sensible: deben revisarse antes de compartir.
- Se informa de errores de generación y se evita descargar un documento sin secciones seleccionadas.

El PDF conserva las ventanas existentes: diario y adherencia de medicación de 30 días, hábitos de siete días y contexto histórico en otras secciones. La selección de secciones no introduce un rango general de fechas ni asegura generación offline.

### Promedios y frecuencias fieles a los registros

Los promedios de energía y sueño excluyen valores vacíos o no finitos, conservan el cero registrado y muestran el número de mediciones de cada variable. Un síntoma repetido dentro del mismo día cuenta una vez en su frecuencia diaria. Esto evita presentar ausencia de registro como peor bienestar.

## Alcance elegido para cerrar esta versión

La usuaria eligió ampliar síntomas y comparar cambios de medicación, incluyendo seguimiento de piel y cuidado personal. Descartó el resto de propuestas como requisitos de lanzamiento. Apple Health y Android quedan para la versión móvil. Las oportunidades de la tabla son evidencia comparativa, no una lista de compromisos futuros.

Implementación de esta iteración:

- Catálogo propio de 24 síntomas en cuatro grupos; escala subjetiva 0–3, con ausencia de registro separada de un cero explícito.
- Acné, oscurecimiento/engrosamiento observado (acantosis), grasa, resequedad, irritación, marcas y picazón. Zonas y notas diarias, con historial de los últimos 14 días registrados. No se diagnostica la causa ni se evalúa un tono de piel ideal.
- Las rutinas y productos reutilizan `self_care_entries`; se añade fecha de fin y se permite fechar rutinas, sin crear otra fuente de verdad. No se incorpora seguimiento de aplicaciones diarias ni recomendaciones automáticas de activos.
- Comparación por inicio de medicación, cambio de dosis y comienzo de producto/rutina: ventanas de 14/28/56 días, promedio por síntoma, n por lado y diferencia solo con al menos tres días registrados a cada lado. Es un mínimo descriptivo de interfaz, no significación estadística ni validación clínica.
- El periodo posterior se corta en la fecha de hoy, al fin de un producto o antes del siguiente cambio registrado de la misma medicación. Se muestran otros inicios/cambios registrados en la ventana; no se detectan todos los posibles factores de confusión ni interrupciones de medicación no registradas.
- Los valores sin marcar no inflan ni reducen promedios, incluidos los paneles existentes y el PDF. Las notas y zonas de piel no se incorporan automáticamente al PDF; la exportación completa JSON sí las incluye.
- Persistencia en las tablas existentes, con sus políticas de acceso y borrado. La migración `20261211000000_extended_symptoms_skin.sql` añade `symptom_scores`, `skin_areas`, `skin_notes` y `self_care_entries.end_date`. Se preservan columnas antiguas y registros pendientes.
- Sin la migración en el servidor, los datos ampliados permanecen en la cola local; no se reintenta eliminando los campos nuevos. Las rutinas y productos requieren conexión.

Fuentes clínicas consultadas para limitar el lenguaje del registro, sin copiar tratamientos ni prometer resultados:

- [AAD: signos de acantosis](https://www.aad.org/public/diseases/a-z/acanthosis-nigricans-symptoms).
- [AAD: descripción y posibles contextos de acantosis](https://www.aad.org/public/diseases/a-z/acanthosis-nigricans-overview).
- [AAD: seguimiento y tiempos de tratamiento del acné](https://www.aad.org/public/diseases/acne/derm-treat/treat). Las ventanas de comparación no son plazos esperados de respuesta.

## Validación de producto pendiente

Probar con una beta pequeña durante varias semanas: primer registro sin ayuda, regreso espontáneo, comprensión de resúmenes, utilidad del informe y disposición a pagar. Los resultados técnicos de esta revisión no prueban retención, eficacia clínica, ventaja comercial ni el cumplimiento del despliegue.

## Comprobaciones técnicas

Pruebas de regresión en `src/services/medicalReportService.test.ts`: exclusión real del texto enviado al PDF, independencia de síntomas y bienestar diario, opt-in sensible, hirsutismo oculto, compatibilidad con llamadas existentes y promedios con datos parciales. La comprobación visual utiliza el componente real con datos simulados; no valida Supabase alojado ni cuentas reales. El detalle de la ejecución se recoge en la respuesta de entrega.


Validación de síntomas/piel de esta iteración: 617 pruebas en 79 archivos, TypeScript y compilación de producción aprobados. La migración se ejecutó en PostgreSQL aislado (PGlite), comprobando preservación de datos anteriores, restricciones, aislamiento por propietario y borrado en cascada. El componente real, los hooks y IndexedDB se probaron en Chromium con Supabase simulado: catálogo de 24 síntomas, ausencia frente a cero, guardado y vaciado de notas/zonas/puntuaciones, creación de productos y actualización de la comparación, español/inglés y tamaños móvil/escritorio. La revisión independiente no encontró defectos bloqueantes. No se verificaron Safari, cuentas reales ni Supabase alojado; la migración no se aplicó allí. La serialización de sincronización es por instancia de la app; los conflictos entre dispositivos sobre el mismo registro no quedan resueltos por esta revisión.
