# Product

<!-- impeccable:product-schema 1 -->

## Identity

**Azela te ayuda a conocer tu cuerpo, entender tus cambios y cuidar de ti, sea cual sea tu ciclo.**

Azela es un diario de salud femenina en español especializado en el acompañamiento del SOMP. La experiencia debe ser igual de útil para quien quiere anticipar su próxima regla, quien lleva semanas sin menstruar y quien está preparando una consulta por síntomas persistentes.

## Platform

web

## Users
Mujeres hispanohablantes con SOMP (PMOS en inglés) como usuarias principales, con diagnóstico o mientras buscan respuestas con su profesional de salud. También mujeres sin SOMP que quieren registrar su ciclo, síntomas y rutinas.

La regularidad del ciclo, el diagnóstico y las prioridades personales son dimensiones independientes. Una usuaria puede tener SOMP y ciclos regulares. Elegir síntomas o medicación no implica un diagnóstico. El diseño debe permitir combinar y cambiar preferencias, incluyendo dolor recurrente, anticoncepción hormonal y, en una ampliación posterior, perimenopausia.

Escenas de uso prioritarias: registro breve desde el móvil, revisión de avances semanales y preparación de una consulta. El tiempo real de registro y la facilidad de uso deben medirse con usuarias; no se promete todavía un registro en un minuto.

## Product Purpose
Azela ayuda a registrar cómo te sientes, reconocer cambios en tus propios datos y llegar mejor preparada a tus consultas. Reúne ciclo, síntomas, medicación, laboratorios y rutinas en español. Nutrición, movimiento y cuidado personal opcional acompañan ese registro.

El ciclo aporta contexto cuando hay información suficiente. La utilidad no debe depender de tener ciclos regulares, conocer una fase ni buscar embarazo. Las sugerencias deben priorizar los síntomas, la energía y las preferencias registradas.

Éxito a validar: completar el primer registro sin ayuda, volver por iniciativa propia, entender un resumen y preparar una consulta útil. Medir retención y disposición a pagar con una beta; la cantidad de funciones no demuestra esos resultados.

## Positioning
Acompañamiento cotidiano de PMOS en español: registrar, revisar y preparar consultas desde una PWA con registros compatibles con uso sin conexión y sincronización a la nube.

Existen competidoras especializadas, como Josie y AskPMOS. No afirmar que ninguna otra app atiende PMOS ni presentar uso offline, IA, menús o rutinas como exclusivos. La diferenciación buscada combina español desde el inicio, experiencia sencilla, continuidad del registro y control de lo que se comparte.

La ficha de Josie en App Store consultada el 23 de noviembre de 2026 enumera inglés, francés y neerlandés, sin español. Es una ventaja actual frente a esa oferta, no una barrera permanente ni una afirmación sobre todo el mercado. Véase [comparación y prioridades](docs/comparativa-josie.md).

## Operating Context
PWA offline-first con sincronización a la nube cuando hay conexión. Registros diarios de ánimo, energía, síntomas, entrenamientos, recetas y planificador semanal. Compartir con la pareja (tarjeta de bienestar y fechas elegidas del calendario). Análisis de comidas por foto, texto o código de barras. Asistente de IA (Gemini). Datos opcionales de Android mediante el puente HC Webhook / Health Connect (no una integración móvil nativa) y exportación de informes PDF para consultas médicas. La interfaz y el copy están en español.

## Capabilities and Constraints
- Terminología: usar "SOMP" en español y "PMOS" en inglés, no "PCOS". El nombre PCOS ya no es el vigente. Aplica a UI, copy y documentación.
- La app no da diagnósticos. Solo ofrece sugerencias y registro. No prometer lógica que la app no tiene. Las observaciones no demuestran causas ni eficacia de un tratamiento.
- El informe PDF permite elegir secciones; historial médico y chequeo de salud mental están desactivados inicialmente. La selección se aplica en el generador, no solo en pantalla. El nombre y la fecha se incluyen siempre; no se envía automáticamente al profesional.
- Fotos personales de piel y cuerpo: fecha, zona, ángulo, comparación de dos registros y descarga voluntaria. Vista y descarga requieren sesión y propiedad; las previsualizaciones se crean en memoria al solicitarlas y se ocultan al perder el foco. No se generan enlaces públicos/firmados desde esta interfaz.
- Compartir con la pareja es direccional y explícito: la titular decide qué ve la otra cuenta (tarjeta de bienestar de 500 caracteres que dura 24 horas, periodos desde una fecha elegida y fechas íntimas marcadas una a una). Todos los permisos empiezan desactivados. No se comparten número de encuentros, protección, fotos ni síntomas. La invitación vence a los 7 días (correo) o 24 horas (código) y el correo no se envía automáticamente. Cualquiera de las dos puede desvincular. Véase [parejas](docs/parejas.md).
- Fotos de progreso y campos estructurados de actividad sexual quedan fuera del PDF. Revisar notas, preguntas y otros textos libres antes de compartir: pueden contener información sensible escrita por la usuaria.
- Los promedios de energía y sueño del PDF excluyen campos vacíos y muestran el número de mediciones. El informe cuenta con selector de periodo (30, 90 y 180 días) para varias secciones y vista previa antes de generar el PDF.
- Registro offline no implica que toda pantalla, informe o integración funcione sin red. Las migraciones y controles de privacidad requieren verificación en el entorno desplegado.
- No anunciar revisión clínica editorial, certificaciones, enlaces médicos seguros ni interpretación profesional de análisis sin disponer del servicio y su evidencia.
- Una versión móvil (app) vendrá más adelante. Por ahora el producto es la web/PWA. Las integraciones nativas con Apple Health y los datos de Android se incorporarán con la versión móvil; no forman parte del cierre de la PWA.

## Brand Commitments
Nombre: Azela. Sin emojis ni glifos como sustituto de iconos en la UI (se usa Material Symbols). Copy en español.

Voz cercana, clara y respetuosa. Explicar qué se observó, con cuántos registros y qué opciones tiene la usuaria. Evitar juicios sobre alimentos, peso, productividad o regularidad. En un día difícil, poder registrar poco y descansar también cuenta como cuidar de ti.

## Product Principles
- Registro diario primero: cada pantalla ayuda a registrar rápido y a ver avances.
- Síntomas y contexto personal antes que una fase estimada. Sin datos suficientes, mostrar incertidumbre.
- Compartir es una decisión explícita: explicar contenido, destino y límites antes de exportar o compartir con la pareja.
- Gamificación amable y opcional en [Mi jardín](docs/jardin-gamificacion-design.md). El diseño, el progreso y las reflexiones semanales se sincronizan por cuenta. El historial se reconstruye a partir de los registros disponibles. Sin rachas punitivas ni plantas que mueren.
- Español natural desde el inicio; adaptar alimentos y ejemplos a las usuarias objetivo con investigación local.
- Sugerir, no diagnosticar.
- PMOS es central, no una opción secundaria.
- Privacidad y uso offline por defecto.
- Útil también para quien no tiene PMOS.

## Accessibility & Inclusion
Accesibilidad estándar (buenas prácticas habituales), sin certificación formal. Reglas ya aplicadas en el proyecto: texto mínimo de 12px, controles de al menos 40px de alto, roles ARIA en tabs.

## Feature Priorities

### Dirección de producto

El [plan de ciclo y SOMP](docs/plans/azela-ciclo-y-somp.md) detalla las entregas, sus dependencias, criterios de cierre y pruebas de beta. Esta tabla describe la experiencia que queremos construir. El inventario posterior recoge lo que ya existe.

| Fase | Prioridad | Compromiso de producto |
| --- | --- | --- |
| 1 | P0 | Distinguir ausencia, omisión y falta de registro en todas las vistas. Revisar lenguaje clínico, estimaciones, privacidad y calidad de los datos. |
| 2 | P0 | Adaptar inicio y diario a preferencias combinables. Navegación en móvil y escritorio por Inicio, Ciclo, Registrar, Mi salud y Cuidarme. |
| 3 | P1 | Reunir descubrimientos, evolución con SOMP, objetivos, ciclos largos, marcadores comprensibles y controles acordados en consulta. |
| 4 | P1 | Cerrar cada ciclo con un resumen personal y recordar qué medidas coincidieron con alivio del dolor. |
| 5 | P2 | Anticipar síntomas y menstruación con respaldo suficiente. Incorporar acontecimientos, anticoncepción, bienestar emocional, imagen corporal y modo de días difíciles. |
| 6 | P2 | Adaptar comidas y movimiento a la vida cotidiana. Dar acceso a las fuentes de las respuestas de IA, controlar su historial y revisar permisos y vistas compartidas. |
| 7 | P3 | Validar el seguimiento de productos menstruales, el acompañamiento en perimenopausia y nuevos reconocimientos de Mi jardín. |

La beta medirá el primer registro sin ayuda, la comprensión de los patrones, el retorno voluntario y la utilidad en consulta. Incluir ciclos regulares e irregulares con y sin SOMP, usuarias sin diagnóstico y personas que prefieren ocultar cifras sensibles. Comparar cada recorrido con su punto de partida.

### Inventario de funcionalidades

Las prioridades de este inventario corresponden a entregas anteriores. El código local no acredita disponibilidad en producción.

| Prioridad | Mejora | Estado y resultado esperado |
| --- | --- | --- |
| P0 | Elegir secciones del PDF | Implementado en esta revisión. Excluir una sección la elimina del PDF; historial médico y chequeo de salud mental requieren activación. |
| P0 | Promedios verificables del informe | Implementado en esta revisión para energía y sueño: excluir vacíos, conservar ceros registrados y mostrar n. |
| P0 | Síntomas ampliados con severidad | Implementado en código: 24 síntomas en cuatro grupos. Un valor sin marcar no cuenta como 0; se conservan las seis escalas históricas. |
| P0 | Piel y cuidado personal | Implementado en código: acné, acantosis observada, irritación y otros cambios; zonas y notas diarias; historial; rutinas y productos existentes con inicio/fin. |
| P0 | Fotos privadas de piel y cuerpo | Implementado en código: zonas como abdomen, cintura, caderas, cuello y axilas; comparación por fecha/ángulo, descarga confirmada y recuperación de cargas interrumpidas. Requiere migración `20261212000000_private_body_photos.sql` y verificación alojada. |
| P0 | Antes y después de cambios | Implementado en código: inicio de medicación, cambio de dosis y rutina/producto; ventanas de 14/28/56 días; n por síntoma y al menos tres días por lado para una diferencia. No expresa eficacia ni causalidad. |
| P0 | Modo sin números | Implementado en código: el modo sin números se aplica de forma transversal al dashboard y al PDF. La configuración contempla calorías, macronutrientes, peso y cintura. Verificar la cobertura en cada nueva vista e informe. Diseñado para usuarias con ansiedad alimentaria o resultado positivo en SCOFF. |
| P0 | Gráfica de evolución por marcador de laboratorio | Implementado en código: gráfica de evolución temporal para marcadores como glucosa, andrógenos e índice HOMA-IR. Permite seleccionar el marcador y el rango de fechas, y está diseñada para llevar a consulta con especialistas. |
| P0 | Resumen SOMP diario en dashboard | Implementado en código: el dashboard muestra un resumen del estado del día (síntomas activos, medicación tomada, marcadores recientes) en un solo vistazo, sin necesidad de navegar a secciones separadas. |
| P1 | Compartir con la pareja | Implementado en código: invitación por correo o código, tarjeta de bienestar, calendario compartido con periodos e fechas íntimas elegidas, desvinculación. Requiere migraciones `20261203000000` a `20261207000000` y verificación alojada. |
| P1 | Nutrición con impacto en PMOS | Implementado en código: escáner de código de barras, curva de glucosa estimada, puntuación glucémica y etiquetas de impacto en PMOS. Son estimaciones, no mediciones. |
| P1 | Catálogo de recetas ampliado | Implementado en código: importación por lotes, miniaturas, país de origen y títulos en español/inglés. Requiere `20261213000000` y `20261214000000`. |
| P1 | Correlación síntomas × fase × medicación | Implementado en código: vista que cruza síntomas registrados con la fase del ciclo y la medicación activa en ese período. Permite identificar patrones para llevar a consulta; no infiere causalidad. |
| P1 | Lista de controles pendientes accionable | Implementado en código: el screening de controles se muestra como lista con elementos accionables (tipo de control, fecha sugerida, acción de registro). Reemplaza el número agregado anterior. |
| P1 | Tendencias de glucosa post-comida | Implementado en código: capa de agregación sobre los registros de glucosa vinculados a comidas. Muestra la tendencia por período sin reemplazar las entradas individuales. |
| P1 | Observaciones estructuradas post-consulta | Implementado en código: las observaciones de consulta tienen tipología (diagnóstico, ajuste de tratamiento, resultado de examen, próxima cita, otro). El texto libre se conserva. Las observaciones tipificadas forman el historial clínico entre visitas. |
| P1 | Portada del informe | Implementado en código: la primera página del PDF reúne cambios desde la última consulta, hasta dos gráficas, tratamiento actual y tres preguntas. Respeta las secciones elegidas y el modo sin números. |
| P1 | Compartir el informe desde el móvil | Implementado en código: prepara el PDF, muestra qué contiene y abre el menú del dispositivo. Pendiente de verificar en iPhone y Android reales. |
| P1 | Cierre después de la cita | Implementado en código: dos preguntas tras la consulta, guardadas solo en el dispositivo; la usuaria puede copiarlas y enviarlas. |
| P1 | Glucosa post-comida desde el registro diario | Implementado en código: valor, comida y tiempo sin salir del registro. Requiere conexión. |
| P2 | Persistencia de ventana en TreatmentComparison | Implementado en código: la ventana de comparación (14/28/56 días) se recuerda entre visitas a la pantalla. |
| P2 | Seguimiento de ferritina vinculado a sangrado | Implementado en código: el registro de ferritina muestra el contexto de sangrado del período cercano y alerta cuando la ferritina está baja junto con sangrado prolongado. No sustituye criterio clínico. |
| P2 | Feedback de guardado en registro diario | Implementado en código: indicador sutil de estado ("guardado" / "guardando…") al completar un registro diario, visible sin interrumpir el flujo. |
| P2 | Calendario de una semana en mobile para DailyLog | Implementado en código: en móvil, el selector de fecha del registro diario muestra una semana deslizable en lugar del selector de múltiples toques anterior. |
| P2 | Fase en calendario de tomas de medicación | Implementado en código: el calendario de medicación muestra la fase del ciclo estimada en cada día para contextualizar posibles efectos secundarios. |
| P3 | Toggle consentimiento granular para IA | Implementado. Permite a la usuaria elegir qué categorías de datos puede usar el asistente de IA, en lugar de un consentimiento binario. |
| P3 | Historial de respuestas del asistente IA | Pendiente. Permite recuperar respuestas anteriores del asistente sin volver a consultar. |
| P3 | Filtros tiempo de preparación y presupuesto en recetas | Implementado. Filtros por tiempo de preparación y presupuesto disponibles en recetas. |
| P3 | Restricciones duras (alergias) en generación IA de recetas | Implementado. Las alergias registradas se aplican como restricción obligatoria con filtrado y reintento al generar recetas con IA. |

La usuaria seleccionó estas mejoras. No se amplía el alcance hacia embarazo, diagnóstico automático, cambios de tratamiento ni venta de datos de salud. Cuidado personal sigue siendo opcional. La revisión de síntomas y piel requiere aplicar `20261211000000_extended_symptoms_skin.sql` en el entorno correspondiente. Las fotos requieren conexión y acceso restringido por cuenta, sin cifrado de extremo a extremo; las copias descargadas quedan fuera de la protección de la app. Véase [fotos privadas](docs/fotos-privadas.md). El registro de síntomas y piel conserva la cola offline; editar rutinas/productos requiere conexión. Los criterios de aceptación y dependencias están en [la comparación](docs/comparativa-josie.md).
