# Azela · Asistente con datos verificables

Propuesta de diseño para la tarea 9. Aún sin implementar. El servidor calcula y presenta los resultados. Gemini puede ayudar a organizar la explicación. La usuaria puede consultar el resultado aunque el proveedor falle.

## Experiencia

Ante «¿He tenido más fatiga este mes?», ofrecer **Frecuencia de síntomas**, con fatiga y el periodo visibles y editables. Usar accesos rápidos o selección explícita de la consulta en la primera versión. Si la pregunta es ambigua, pedir que elija la métrica antes de leer datos. Ningún clasificador puede ampliar permisos.

1. Mostrar las categorías necesarias y, por separado, la opción de comparar. Las dos ventanas deben quedar visibles antes de consultarlas. Ninguna categoría se activa sola.
2. **Revisar datos** muestra los registros candidatos agrupados por fecha, con exclusión por fila o día y opción de deshacer. Cada cambio recalcula la vista previa en el servidor. Desactivar el envío mientras haya cambios pendientes.
3. Separar **Lo que recibirá Gemini** (pregunta y hechos resumidos) de **Registros utilizados por Azela** (evidencia consultable por la titular). Ofrecer **Ver resumen sin IA** sin contactar a Google.
4. Presentar la respuesta con un enlace por afirmación. Ejemplo ficticio para dos ventanas de siete días con cobertura completa, «Registraste fatiga en 3 de 7 días evaluados. En el periodo anterior fueron 5 de 7». Al abrir cada cifra, mostrar también los días evaluados sin fatiga.
5. Si solo hay dos días evaluados, indicar la cobertura y evitar concluir que la fatiga mejoró. Permitir guardar una observación o preparar una pregunta tras revisar el texto.

## Límites de la implementación actual

- [userContext.server.ts](../../src/lib/ai/userContext.server.ts) selecciona categorías y limita las consultas recientes de diario y síntomas a cinco filas. No sirve como base de un periodo completo. Mantenerlo para el chat clásico sin concatenarlo al nuevo contexto.
- [route.ts](../../src/app/api/ai/chat/route.ts) admite historial y puede responder aunque falle la carga de contexto. En consultas verificables, omitir turnos anteriores y bloquear afirmaciones afectadas por errores de lectura.
- [summary.ts](../../src/lib/tracking/summary.ts) ya distingue cero de ausencia de evaluación. Extraer las funciones puras comunes y probar paridad con la vista de seguimientos.
- [visitContinuity.ts](../../src/lib/pmos/visitContinuity.ts) guarda tareas en el navegador. El servidor no conoce ese estado. [appointments.ts](../../src/lib/pmos/appointments.ts) identifica citas pasadas por fecha, sin acreditar asistencia.
- [chatHistory.ts](../../src/lib/ai/chatHistory.ts) ya conserva conversaciones por cuenta. Extenderlo junto a [useGeminiAssistant.ts](../../src/hooks/useGeminiAssistant.ts), evitando un segundo historial.

## Contrato y ejecución

**POST /api/ai/context-preview** acepta intención, parámetro de la métrica, categorías, fechas locales inclusivas, zona horaria, comparación, exclusiones e idioma. Usar POST para mantener la selección fuera de la URL. No requiere clave de Gemini. Autenticar la sesión, aplicar límites y permisos de lectura. Para el resumen sin IA, separar la autorización de lectura del consentimiento para enviar datos al proveedor.

El servidor devuelve la selección efectiva, candidatos con referencias opacas, hechos, fuentes, cobertura, avisos y un comprobante firmado de corta duración. Vincular el comprobante a cuenta, selección normalizada, permisos, preferencias, versión del cálculo y contenido relevante de los registros y hechos. No incluir datos de salud legibles en el comprobante. Recalcular con el mismo orden estable. Descartar respuestas a vistas previas antiguas en el cliente.

**POST /api/ai/chat** añade un modo explícito `verified` con la misma selección, comprobante y mensaje. Conservar el contrato del chat clásico. Revalidar cuenta, categorías y consentimiento de envío con `requireAiUser`. Releer y calcular una vez. Si cambia la evidencia, el periodo efectivo o la preferencia, devolver 409 y pedir revisión antes de llamar al proveedor. Si se revocó un permiso, denegar el envío. Usar el mismo resultado en memoria para la explicación y la respuesta. Nunca aceptar hechos calculados por el cliente.

Ambos endpoints usan `Cache-Control: private, no-store` y quedan fuera de la caché de la PWA. Evitar registrar cuerpos, respuestas o errores con datos personales. Rechazar entradas inválidas antes de consultar tablas. Usar sesión, filtros por titular y RLS. Aplicar una lista explícita de columnas por intención. Paginar con orden estable y limitar la ventana inicial a 90 días por periodo. Informar si una consulta excede los límites. Nunca presentar un corte parcial como periodo completo.

### Respuesta al cliente

| Campo | Responsabilidad |
| --- | --- |
| `text` | Texto final en español o inglés compuesto por Azela. |
| `facts` | Identificador, tipo, periodo, resultado, cobertura, estado y referencias a fuentes por hecho. |
| `sources` | Referencias por cuenta, tipo, fecha y función en el cálculo. Solo para la interfaz. |
| `missingData` | Separar ausencia de evaluación, exclusión, falta de permiso, datos locales pendientes y error de lectura. |
| `suggestedActions` | Acciones permitidas según el resultado y su destino, generadas por la aplicación. |
| `explanationStatus` | Distinguir resumen directo, explicación asistida y respuesta de respaldo. |

## Cálculos y privacidad

Separar `verifiableFacts.ts` (funciones puras sin acceso a red ni almacenamiento) de `verifiableFacts.server.ts` (consultas autorizadas y preparación de datos). Compartir la ruta de cálculo entre vista previa y chat. Filtrar antes de agrupar, buscar la última cita o calcular valores derivados.

| Consulta | Datos mínimos y reglas |
| --- | --- |
| Frecuencia | Con `symptoms`, leer fecha y puntuación del síntoma en `pcos_symptoms`. Un día evaluado por fecha, positivo si supera cero. Cero cuenta como evaluado. Un valor ausente queda fuera. Las menciones libres del diario no definen el denominador. |
| Energía | Con `symptoms`, leer fecha y `energy_level` de `daily_logs`. Promediar valores válidos por día. No imputar días vacíos ni convertir sueño importado en energía. |
| Desde mi consulta | Con `visits`, proponer una fecha pasada y pedir confirmación de asistencia o fecha manual. Incluir esa fecha y aclararlo. Si se excluye la cita de referencia, pedir otra fecha. Cada cambio requiere además su categoría de origen. |
| Preguntas pendientes | Con `visits`, contar preguntas abiertas creadas en el intervalo. Aclarar que el estado es el actual. Para verlas todas, ofrecer abrir Mi consulta. Mostrar textos solo a la titular bajo demanda. |
| Seguimiento | Con `visits`, usar definición y fechas del seguimiento elegido. Consultar únicamente métricas autorizadas y días esperados transcurridos. Si depende de datos locales, indicar qué parte no se pudo evaluar. |

- Añadir `visits` a [contextSelection.ts](../../src/lib/ai/contextSelection.ts) y a los selectores traducidos, desactivada inicialmente. Consultar solo las tablas necesarias entre `appointments`, `doctor_questions`, `visit_observations` y `custom_trackings`. Evitar nombres, notas, respuestas, textos libres y adjuntos en el proveedor. Mantener el consentimiento adicional de `wellbeing`. Con selección vacía u omitida, solo leer `cycle_config.display_prefs` y no inferir contexto del ciclo enviado por el cliente.
- Para comparar, usar los días naturales inmediatamente anteriores de igual duración. Un periodo en curso termina hoy. Excluir una fecha afecta todas las fuentes de ese día. Excluir una fila afecta solo esa fuente. Aplicar ambas reglas a las dos ventanas. No rellenar días excluidos con otros días. Mostrar cobertura por periodo y diferenciar días excluidos de días sin evaluar. En la primera versión, solo expresar dirección del cambio con cobertura completa en ambas ventanas. En los demás casos mostrar los valores disponibles por separado.
- Con `hideNumbers`, producir descripciones cualitativas antes de serializar hacia cliente o proveedor. Evitar cifras de registro en textos, metadatos visibles, etiquetas accesibles, acciones, historial y exportaciones. Permitir fechas para seleccionar el periodo. Si falla la lectura de la preferencia, usar la presentación cualitativa. El texto que escribe la usuaria se muestra para revisión antes del envío.
- El servidor solo conoce datos sincronizados. Si el cliente detecta cambios pendientes relevantes, ofrecer sincronizar y repetir la vista previa o continuar indicando la limitación. Sin conexión, no simular una respuesta actualizada.

## Qué puede hacer Gemini

Enviar únicamente el mensaje actual, idioma y hechos autorizados con identificadores efímeros, sin referencias a filas, historial, favoritos ni contexto clásico. Avisar de que las exclusiones no borran lo escrito en la pregunta. No enviar datos al proveedor si no hay evidencia útil.

Para la primera versión, pedir una selección ordenada de identificadores y claves de explicación permitidas. Validar que correspondan a hechos de este turno y que la respuesta cubra la consulta. Azela inserta cifras, comparaciones, avisos y enlaces mediante plantillas. Ante respuesta inválida, referencia inventada, demora o fallo, presentar el resumen directo sin reintento automático. No permitir texto clínico libre ni operaciones de escritura desde el modelo. Medir si la organización asistida mejora la comprensión frente al resumen directo antes de extender su uso.

## Historial y acciones

- Guardar historial de consultas verificables solo con activación explícita por cuenta y dispositivo. Mantener las conversaciones existentes sin borrarlas. Permitir favoritos independientes con guardado explícito, borrado individual y borrado total. Avisar que pueden contener datos sensibles. No persistir candidatos, comprobantes ni filas originales. Al reabrir, marcar la fecha del resumen y revalidar las fuentes antes de mostrarlas. Ocultar texto histórico incompatible con el modo sin números.
- Al cambiar de cuenta, invalidar solicitudes, selección y vista previa. Al cambiar exclusiones, categorías o periodo, empezar un turno sin reutilizar contenido anterior. No reenviar respuestas verificables desde el chat clásico.
- Mostrar un borrador editable, destino y alcance antes de guardar. **Guardar para consulta** crea una observación en `visit_observations` excluida inicialmente del informe. **Añadir pregunta** escribe en `doctor_questions`. **Crear tarea** usa `visitContinuity` y avisa que queda en este dispositivo. Verificar la cuenta al confirmar, impedir duplicados por doble toque y conservar el borrador ante errores. Cancelar no escribe nada.

## Entrega y validación

1. Frecuencia y energía, resumen directo, exclusiones, comparación, fuentes y modo sin números. Validar primero la utilidad sin proveedor.
2. Integrar el modo verificable del chat, probar respuestas inválidas y comprobar el contenido exacto enviado a Gemini con datos sintéticos.
3. Incorporar consultas, seguimientos, acciones confirmadas, historial opcional y favoritos.

Pruebas mínimas antes de publicar cada bloque aplicable

- Comparar cálculos con seguimientos para cero, nulo, duplicados, ventanas de más de cinco filas, cambio de mes y días locales con cambio horario. Excluir el único positivo y comprobar numerador, denominador y fuentes.
- Inspeccionar tablas y columnas consultadas por intención. Probar selección vacía, categoría desconocida, referencia ajena, permiso revocado y consulta que falla. Verificar que no se llama a Gemini cuando se bloquea el envío.
- Cambiar un registro entre vista previa y envío sin cambiar la media. Debe solicitarse otra revisión. Probar también dos vistas previas que llegan en orden inverso.
- Comprobar que una exclusión no reaparece por historial, comparación, resumen derivado o cambio de cuenta. Inspeccionar el cuerpo enviado al proveedor, la interfaz y la exportación con y sin cifras.
- En móvil, verificar que la usuaria puede explicar qué datos compartió, abrir los días que sustentan una afirmación, distinguir ausencia de exclusión y cancelar cada acción sin escrituras. Comparar comprensión, latencia y coste del resumen directo y el asistido.
