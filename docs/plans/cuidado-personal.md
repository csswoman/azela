# Azela · Plan de cuidado personal

**Estado** — Propuesta de implementación por bloques. Las casillas representan trabajo pendiente. La revisión cubre el código local y las migraciones del repositorio. Queda por verificar el esquema instalado y la experiencia en navegador.

**Objetivo** — Que cada persona pueda elegir qué cuidar, registrar lo habitual en uno o dos toques, cocinar con lo que tiene y entender su progreso. Mantener el ciclo como eje de [Azela](../../PRODUCT.md), con cuidado personal opcional para personas con o sin PMOS.

## Orden de entrega

| Entrega | Bloques | Qué podrá hacer la usuaria |
| --- | --- | --- |
| 1 · Cocinar hoy | 00 → 01 → 02 → 03 | Abrir Recetas sin pasar por IA, reconocer su refri y encontrar una cena con tomate y lechuga. |
| 2 · Comprar y registrar | 03 → 04 → 05 | Comprar solo lo necesario, reponer la cocina y registrar una comida sin duplicarla. |
| 3 · Mi día | 06 → 07 → 08 | Elegir módulos y horarios, ver lo pendiente y registrar desde Inicio. El 06 puede comenzar tras 00. |
| 4 · Rutinas y progreso | 09 y 10 tras 08, después 11 | Registrar ejercicio y piel, ver el efecto en Hoy y comparar periodos. |
| 5 · Personalización avanzada | 12 y 13 → 14 | Ver patrones personales, importar compras si se desea y validar el recorrido completo. |

Cada bloque se entrega con sus pruebas, cambios de datos y traducciones ES/EN. Los números son referencias estables, no estimaciones de tiempo. El primer corte útil es **01**. El recorrido de cocina queda completo en **05**. La captura por IA puede publicarse aparte.

## Qué existe y dónde intervenir

Rutas relativas a la raíz. Comprobar qué componentes monta cada página antes de extenderlos.

| Área | Base comprobada | Decisión |
| --- | --- | --- |
| Inicio | [Dashboard](../../src/features/dashboard/Dashboard.tsx) monta [TodayNumbers](../../src/features/dashboard/components/TodayNumbers.tsx), con agua, atención plena, deshacer y edición de sueño. Hay otra composición en [TodayRhythm](../../src/features/dashboard/components/TodayRhythm.tsx) y DashboardGroups que no aparece montada en Dashboard. | Trabajar sobre el inicio activo. Extraer las acciones útiles de TodayPlanCard y TodayChecklist sin montar dos resúmenes. |
| Nutrición | [Nutrition](../../src/features/health/Nutrition.tsx) reúne Hoy, calculadora, gustos, recetas y análisis. [RecipesTab](../../src/features/health/components/RecipesTab.tsx) ya ordena por despensa, ofrece poca energía y comidas habituales. | Mantener enlaces y accesos. Separar la lectura de datos del generador y ampliar filtros en el catálogo actual. |
| Plan, cocina y compras | [WeeklyPlanner](../../src/features/planner/WeeklyPlanner.tsx), [RealLifePlannerTools](../../src/features/planner/RealLifePlannerTools.tsx) y [plannerService](../../src/services/plannerService.ts) ya manejan despensa, fechas, porciones, sobras, plantillas, precios, marcas semanales y ajustes del hogar. | Extraer vistas compartidas. Plan semanal conserva los mismos datos y acciones que Alimentación. |
| Registro de comida | [PlateBuilder](../../src/features/health/components/PlateBuilder.tsx) guarda en [useMealAnalyses](../../src/hooks/useMealAnalyses.ts). Nutrition calcula la ingesta con los análisis del día por fecha de creación. Guardar una habitual en el plan usa logFrequentMealToPlan. | Distinguir analizar, planificar, preparar y comer. Solo una ingesta confirmada alimentará el nuevo cálculo. |
| Hábitos | [useHabits](../../src/hooks/useHabits.ts) crea hábitos básicos, registra en local y lee una ventana semanal. [Skincare](../../src/features/skincare/Skincare.tsx) ya ofrece hábitos personalizados y botones de cantidad. | Compartir controles y reglas. Preservar los identificadores y el historial. |
| Movimiento | [Routines](../../src/features/health/Routines.tsx), [RoutinePlayer](../../src/features/health/components/RoutinePlayer.tsx), LogWorkoutModal y [trainingStats](../../src/lib/exercise/trainingStats.ts) ya cubren series anteriores, registro rápido, sensaciones y agrupación de sesiones. | Mejorar accesos y continuidad entre plan y sesión. Conservar un único diario. |
| Piel | [useSkincare](../../src/features/skincare/useSkincare.ts), [reglas de piel](../../src/lib/skincare/skincare.ts) y Skincare ya gestionan productos, zonas, pausas, orden AM/PM, notas, hábito de rutina y fotos. | Añadir detalle por paso y reposición al tocador existente. |
| Progreso | [Progress](../../src/features/progress/Progress.tsx) muestra cuerpo y fotos. [useWeeklySummary](../../src/hooks/useWeeklySummary.ts) y [Trends](../../src/features/cycle/Trends.tsx) ya resumen registros. | Ampliar /progress con cuidado personal y enlazar las tendencias existentes. Mantener el acceso a cuerpo y fotos. |

## 00 · Acordar fuentes de datos y medir el punto de partida

- [ ] Recorrer en móvil y escritorio una cuenta nueva, una con historial y una invitada. Registrar toques, tiempo hasta la primera acción útil, peticiones, estados de carga y resultado tras recargar. Usar datos sintéticos.
- [ ] Revisar el esquema efectivo frente a las migraciones de [planificador](../../supabase/migrations/20260425000000_create_weekly_planner.sql), [nutrición](../../supabase/migrations/20261228000000_real_life_nutrition.sql), [entrenamiento](../../supabase/migrations/20261127000000_workout_journal.sql) y [piel](../../supabase/migrations/20261216000000_skincare_products.sql). Conservar las lecturas compatibles de plannerService. Añadir migraciones incrementales solo para datos ausentes.
- [ ] Fijar fecha local, inicio de semana, cambio de día con la app abierta y zona horaria. Compartir [week](../../src/lib/planner/week.ts), [readRecords](../../src/lib/sync/readRecords.ts), useRecordsRevision y los eventos existentes. Invalidar solo los datos afectados.

| Acción | Fuente principal | Lo que se deriva |
| --- | --- | --- |
| Beber agua o registrar atención plena | habits + habit_logs, vía useHabits | Hoy, Nutrición, Hábitos y progreso leen el mismo valor. |
| Registrar sueño | Registro diario y resolución actual de sueño manual/importado en TodayNumbers | Un hábito vinculado lee las horas resueltas. Nunca sumar dos orígenes del mismo descanso. |
| Entrenar | workout_logs agrupado por sesión | Plan realizado, minutos y hábito vinculado. Marcar el plan sin duración solo acredita cumplimiento. |
| Completar rutina de piel | Un habit_log por hábito y fecha, con detalle opcional de pasos | Hoy, semana y constancia leen el mismo resultado. |
| Comer | meal_analyses ampliado con confirmación y fecha de consumo en 05 | Una ingesta puede vincularse a una entrada del plan. Una foto analizada por sí sola no acredita consumo nuevo. |
| Comprar o cocinar | pantry_items y operaciones confirmadas en 04 | Disponibilidad, faltantes y sugerencias. Guardar el menú nunca modifica existencias. |
| Registrar medicación | useMedications y sus dosis existentes | Si se muestra en Hoy, delegar a su control actual. Nunca generar un hábito que registre una toma. |

**Cierre** — Crear casos de prueba para registrar, editar, deshacer, recargar y cambiar de cuenta por cada fuente. Antes de introducir tablas nuevas, identificar qué dato no cabe en las actuales.

### Hallazgos del bloque 00 (revisión local)

- **Pruebas base añadidas:** `src/lib/sync/readRecords.test.ts` (7 pruebas) cubre sueño manual frente a importado, overlay local sin sincronizar, edición/deshacer, fallback sin red y aislamiento por `user_id` en `daily_logs`, `habit_logs` y `workout_logs`. Línea base total ejecutada: 16 archivos, 151 pruebas aprobadas.
- **Migraciones frente a necesidades futuras (sin crear migraciones en 00):**
  - `pantry_items` (`20260425000000`, `20261228000000`): tiene `name`, `expires_at`, `quantity` (texto) y `UNIQUE(user_id, name)`. En **02** faltan ubicación, estado de stock, unidad, cantidad numérica opcional, mínimo y referencia al catálogo.
  - `grocery_checks` (`20260425000000`): solo guarda `(user_id, week_start, item_key)`. En **04** faltan líneas manuales, ledger de movimientos de inventario y clave idempotente de confirmación de compra.
  - `meal_analyses` (`20261129000000`): solo guarda `created_at`, `thumbnail`, `result`, `raw` (exige `result` o `raw`). En **05** faltan estado preliminar/confirmado, fecha/hora local de consumo, origen, porción, vínculo opcional al plan, clave de operación y título libre sin IA.
  - `habits` / `habit_logs` (`20260318230000`): en **07** faltan modalidad de medición, días/franja, fecha de vigencia de meta, pausa/archivo, vínculo estable a actividad origen y detalle opcional por pasos.
  - `self_care_entries` (`20261202000000`, `20261216000000`): en **10** faltan campos separados (marca, apertura, caducidad declarada, frecuencia, cantidad restante, valoración) y vínculo persistente hábito↔rutina por ID.
- **Fechas locales, semana e invalidación:**
  - `week.ts` ya usa `toISODate` / `parseLocalDate` locales y lunes como inicio de semana (`weekStartOf`).
  - `useHabits` y `useWeekEnergy` calculan `today` al renderizar/cargar sin disparador compartido al cruzar medianoche con la app abierta.
  - `useRecordsRevision` agrupa `RECORDS_REFRESH_EVENT`, `CYCLE_CHANGED_EVENT`, `cyclesync:today-changed` y `health:refresh` en un único contador global; `useMealAnalyses` aún no escucha estos eventos y consulta `LIMIT = 50` por `created_at`.
  - Pendiente para **01**: en `Nutrition.tsx`, `listPantry` y `listFrequentMeals` están acoplados a las líneas 196–202.
- **Pendiente fuera de entorno local:** recorrido en navegador (móvil/escritorio) con cuenta nueva, con historial e invitada, y verificación del esquema efectivo instalado en Supabase.

## 01 · Corregir el acceso a la despensa y las comidas habituales

**Dependencia** — 00. Se puede entregar sin migración.

- [x] En Nutrition, separar listPantry y listFrequentMeals del efecto condicionado por showGenerator. Cargar al entrar en Recetas, Cocina o cualquier vista que realmente las use. Compartir una lectura por usuario y actualizar tras guardar, borrar o volver del planificador.
- [x] Conservar el enlace antiguo /nutrition?tab=pantry y su intención de generar. Añadir una entrada directa al catálogo filtrado desde el planificador. Abrir el generador solo por acción explícita. Mantener gustos, favoritos, alergias y filtros al volver.
- [x] Diferenciar cargando, sin alimentos, sin coincidencias, error con reintento e invitada. Permitir explorar el catálogo sin cuenta. Evitar mostrar un refri vacío antes de resolver la carga.
- [x] Invalidar respuestas de la cuenta previa y recalcular la fecha al cruzar medianoche. Evitar guardar una segunda lista de nombres que pueda quedar desactualizada.

**Cierre** — Con dos ingredientes y una comida habitual guardados, abrir directamente Recetas tras recarga. Los dos accesos funcionan sin abrir el generador ni hacer llamadas a IA. Al cerrar sesión desaparecen los datos.

### Resultado del bloque 01 (implementación local)

- **Fecha local reactiva:** `src/hooks/useLocalToday.ts` recalcula `todayLocal()` al cruzar medianoche y al recuperar foco/visibilidad. Usado en `Nutrition.tsx` y pasado a `RecipesTab.tsx`.
- **Lectura compartida e invalidación:** `src/lib/sync/recordEvents.ts` añade `PANTRY_CHANGED_EVENT`, emitido por `plannerService.ts` tras mutaciones de despensa y comidas habituales. `src/hooks/usePantryData.ts` comparte caché por usuario, evita duplicar lecturas, limpia caché y datos al cerrar sesión o cambiar de cuenta, ignora respuestas tardías y escucha `PANTRY_CHANGED_EVENT` y `RECORDS_REFRESH_EVENT`.
- **Acceso directo y estados claros:** `Nutrition.tsx` carga despensa y habituales al entrar en Recetas o al abrir el generador (sin duplicar la lista de nombres). `WeeklyPlanner.tsx` enlaza ahora directo a `/nutrition?tab=recipes&filter=pantry` sin abrir IA y conserva `/nutrition?tab=pantry` como enlace legado para generar con IA. `RecipesTab.tsx` diferencia cargando, error con reintento, despensa vacía, sin coincidencias e invitada; además limpia también `lowEnergyMode` y `pantryOnlyMode` al limpiar filtros.
- **Verificación local:** `src/hooks/usePantryData.test.ts` (7 pruebas) + suite relacionada (`46/46` pruebas en verde) y `tsc --noEmit` sin errores. Pendiente comprobación manual en navegador.

## 02 · Mi cocina visual

**Dependencia** — 01. Entrada desde Alimentación y desde Plan semanal.

- [x] Extraer de WeeklyPlanner y RealLifePlannerTools un editor y una vista comunes. Exponer Hoy, Mi cocina, Recetas, Plan semanal y Compras como destinos. Conservar accesibles Analizar plato, Calculadora y Mis gustos, incluidos sus enlaces anteriores. En móvil priorizar la acción actual sin dos barras de pestañas superpuestas.
- [x] Mostrar buscador, Todos / Refri / Congelador / Despensa, Usar pronto y categorías. Cada tarjeta lleva imagen, nombre, estado legible y cantidad opcional. Usar [foodImageFor](../../src/lib/planner/foodImage.ts), FOOD_DATABASE y recursos existentes. Si falta imagen, mostrar icono de categoría con nombre. Cargar imágenes bajo demanda.
- [x] Permitir alta múltiple desde selección visual, frecuentes, sugerencias o texto separado por comas. Revisar duplicados antes de guardar. Reutilizar la captura de códigos de Nutrition y [barcodeFood](../../src/lib/nutrition/barcodeFood.ts) para identificar un producto, sin contabilizar una comida. Ofrecer entrada manual ante fallo.
- [x] Ficha rápida con Tengo / Queda poco / Se acabó, botones de cantidad, mover, añadir a compras y ver recetas. La ubicación puede quedar sin clasificar. Cambiar el estado requiere un toque y ofrece deshacer.
- [x] Extender PantryItem, sus lecturas, altas y ediciones con ubicación, estado, unidad, cantidad numérica opcional, mínimo y referencia al catálogo cuando exista. Conservar quantity de texto y expires_at. Convertir solo valores inequívocos. Una cantidad desconocida no equivale a cero.
- [x] Respetar UNIQUE(user_id, name). En la primera entrega usar una ficha por alimento y una ubicación editable. Si se requieren lotes simultáneos, crear detalle por lote bajo la misma ficha y sumar únicamente unidades compatibles. Evitar que un alta repetida borre caducidad o cantidad.
- [x] Revisar [userContext.server](../../src/lib/ai/userContext.server.ts), el generador y el planificador para excluir agotados y separar fechas pasadas. El asistente actualmente lee nombres directamente. Mantener su consentimiento y alcance por categoría.

**Cierre** — Añadir lechuga, tomates, huevos y arroz juntos. Cambiar tomates a cuatro unidades, mover arroz a despensa y agotar lechuga. Tras recarga, Cocina y Plan muestran los mismos estados. Un nombre personalizado sin imagen sigue siendo utilizable.

### Resultado del bloque 02 (implementación local)

- **Migración incremental:** `supabase/migrations/20261229010000_kitchen_pantry_fields.sql` añade `location`, `stock_status`, `numeric_qty`, `unit`, `min_qty`, `catalog_food_id`, `category` y `updated_at` a `pantry_items`, conservando `UNIQUE(user_id, name)`, `expires_at` y `quantity`.
- **Lógica de dominio:** `src/lib/planner/pantry.ts` incluye conversión segura de cantidades inequívocas (nunca convierte desconocidas en 0), separación estricta entre vencido (`< hoy`) y "Usar pronto" (`hoy..hoy+3`), filtrado de agotados/vencidos, parseo de altas múltiples por comas, detección de duplicados y enlace al catálogo `FOOD_DATABASE`.
- **Servicio y contexto IA:** `src/services/plannerService.ts` extiende `PantryItem`, añade `addPantryItemsBulk`, mantiene fallback compatible para esquemas anteriores y evita que un alta repetida sobrescriba caducidad o cantidad. `src/lib/ai/userContext.server.ts` excluye agotados y vencidos del contexto del asistente (con fallback si las columnas nuevas aún no existen).
- **Vista compartida `KitchenPanel`:** `src/features/planner/KitchenPanel.tsx` unifica la experiencia visual en `Nutrition.tsx` (nueva pestaña `Mi cocina` y accesos a `Plan semanal` y `Compras` sin doble barra de pestañas en móvil) y en `WeeklyPlanner.tsx` (modo compacto). Incluye buscador, filtros por ubicación/estado/categoría, alta múltiple con revisión de duplicados, escaneo de código de barras sin registrar comida (`/api/food/barcode` + `BarcodeScannerModal`), ficha rápida con Tengo / Queda poco / Se acabó y deshacer. `RealLifePlannerTools.tsx` separa vencidos de "Caduca pronto".
- **Verificación local:** `src/lib/planner/pantry.test.ts` (8 pruebas) + suite de planificador/nutrición/despensa (`40/40` en verde) y `tsc --noEmit` sin errores. Pendiente aplicar la migración `20261229010000_kitchen_pantry_fields.sql` en Supabase y comprobación manual en navegador.

## 03 · Recetas con mis ingredientes

**Dependencia** — 02. Resolver en local sobre el catálogo y recetas personales.

- [x] Unificar [scorePantryMatch](../../src/lib/nutrition/realLife.ts) y [buildGroceryListScaled](../../src/lib/planner/grocery.ts) sobre una función común de disponibilidad. Hoy ambos usan coincidencias parciales y normalizan de forma distinta. Reutilizar groceryLabel, groceryKey, singularización y equivalencias verificadas. Los alias para mostrar una imagen no acreditan equivalencia de ingredientes.
- [x] Clasificar cada ingrediente en disponible, falta, cantidad insuficiente o por confirmar. Normalizar g/kg y ml/l, mantener unidades separadas y respetar porciones base. Revisar ingredientes omitidos por isSkippedIngredient. Mostrar los básicos asumidos y permitir cambiarlos. No declarar completa una receta sin ingredientes evaluables.
- [x] Separar fechas pasadas de próximas. isExpiringSoon incluye el pasado. Reservar “Usar pronto” para hoy y los tres días siguientes. Los pasados quedan para revisar y se excluyen de las recomendaciones automáticas.
- [x] Aplicar preferencias y exclusiones también en destacados, sustituciones y enlaces desde Cocina. Reutilizar useRecipes, [foodPreferences](../../src/lib/nutrition/foodPreferences.ts), poca energía, favoritos, tiempos y [recipeBudget](../../src/lib/nutrition/recipeBudget.ts). Un precio ausente no equivale a cero.

| Filtro | Regla verificable |
| --- | --- |
| Puedo preparar ahora | Todos los requisitos cubiertos. Con cantidades desconocidas ofrecer aparte “Tengo los ingredientes · revisar cantidades”. |
| Me falta uno | Exactamente una clave pendiente de compra y ninguna duda adicional. Mostrar el déficit cuando se conoce. |
| Con estos ingredientes | Por defecto incluir todos los seleccionados. Ofrecer “cualquiera” explícitamente. |
| Usar pronto | Al menos una coincidencia dentro del intervalo. Priorizar las recetas con menos faltantes. |
| Rápidas, poca energía, favoritas y económicas | Combinar con los anteriores. Explicar el criterio de cada filtro y permitir quitarlo por separado. |

- [x] Mostrar cobertura, faltantes y acciones en lista y RecipeDetailModal. “Ver recetas” desde selección múltiple conserva filtros al regresar. “Añadir faltantes” reutiliza 04. Si no hay resultados, indicar qué filtro limita la búsqueda sin relajar alergias.

**Cierre** — Probar tomate/tomates, palta/aguacate, leche/leche de coco, sal/salmón, pollo/caldo de pollo, 300 g disponibles frente a 500 g necesarios y fecha pasada. Una coincidencia entre seis nunca aparecerá como receta completa. Verificar que el catálogo y Compras coinciden para la misma receta y porciones.

### Resultado del bloque 03 (implementación local)

- **Motor común de disponibilidad:** `src/lib/planner/availability.ts` clasifica cada ingrediente en `available`, `insufficient`, `to_confirm` o `missing`, normaliza `kg -> g` y `l -> ml`, separa unidades incompatibles, escala por `desiredServings / baseServings`, separa básicos omitidos (`isSkippedIngredient`) para que puedan comprobarse y nunca marca completa una receta sin ingredientes evaluables.
- **Unificación sin coincidencias parciales:** `src/lib/planner/grocery.ts` exporta `canonicalIngredientKey` (reutilizando `groceryLabel`, `groceryKey` y solo equivalencias verificadas como `palta`/`aguacate`, sin alias de imagen) y `parseGroceryQuantity`. Tanto `buildGroceryListScaled` como `scorePantryMatch` (`src/lib/nutrition/realLife.ts`) usan coincidencia exacta por clave canónica y deducción de cantidades compatibles cuando la despensa las tiene.
- **Fechas estrictas:** `isExpiringSoon` en `src/lib/nutrition/realLife.ts` delega en `isExpiringInWindow` (solo `hoy..hoy+3`), excluyendo fechas pasadas de "Usar pronto" y de disponibilidad.
- **Filtros y detalle:** `src/features/health/components/RecipesTab.tsx` incorpora *Puedo preparar ahora*, *Tengo los ingredientes · revisar cantidades*, *Me falta uno*, *Usar pronto* y *Con estos ingredientes* (modo `todos` por defecto / `cualquiera` explícito), chips independientes, explicación por filtro y mensajes de vacío que señalan el filtro limitante sin relajar alergias. `RecipeCard.tsx` muestra el estado de cobertura y `RecipeDetailModal.tsx` muestra clasificación por ingrediente, déficit exacto, básicos asumidos editables y botón *Añadir faltantes* (copia hasta conectar la lista unificada de 04). `KitchenPanel.tsx` y `Nutrition.tsx` enlazan directo con `?ingredients=...&match=all`.
- **Verificación local:** `src/lib/planner/availability.test.ts` (8 pruebas de cierre) + `src/lib/planner/planner.test.ts`, `src/lib/planner/pantry.test.ts`, `src/lib/nutrition/realLife.test.ts` y `src/hooks/usePantryData.test.ts` (`48/48` en verde). Pendiente comprobación manual en navegador y conexión directa de "Añadir faltantes" al implementar 04.

## 04 · Compras y reposición

**Dependencia** — 03. Mantener una sola lista semanal aunque se acceda desde distintas pantallas.

- [x] En grocery.ts consolidar primero todas las necesidades del plan, escalar porciones y excluir sobras como hoy. Después descontar las existencias una sola vez. Actualmente se omite el ingrediente completo por coincidencia de nombre. Si la unidad es incompatible, pedir revisión.
- [x] Combinar faltantes del plan, faltantes añadidos desde una receta, mínimos de casa, productos escasos y líneas manuales. Registrar origen por clave. Para el mismo destino evitar sumar dos veces una receta ya planificada. Proponer el mayor entre déficit del menú y reposición al mínimo. Una compra extra explícita sí se suma.
- [x] Conservar grocery_checks para marcar por semana, groceryDepartments, precios, presupuesto, copiar y WhatsApp. Persistir aparte solo lo que falta, como líneas manuales y confirmaciones de compra. Permitir lista sin plan, pasillos propios, pendientes primero, botones grandes, comprados plegables, historial y repetir una compra.
- [x] Distinguir marcar en tienda de “Guardar lo comprado en mi cocina”. Revisar unidades y destino. Persistir confirmación y movimiento de inventario en una operación atómica con identificador estable. Un reintento devuelve el resultado previo. Conservar el comprobante aunque la línea desaparezca al recalcular.
- [x] “Preparé esta receta” abre ingredientes y cantidades editables. Confirmar solo lo utilizado, sin negativos ni descuento automático de cantidades desconocidas. Revertir mediante el movimiento correspondiente, sin borrar compras posteriores. Mantener separado “Comí una porción”.
- [x] Compartir únicamente los productos seleccionados y cantidades. Previsualizar antes de abrir el canal elegido. Excluir notas de salud, productos privados, historial y datos del ciclo. No ampliar los permisos de pareja.
- [x] Admitir consulta, marcado y cambios de compras sin conexión. Extender [offlineDb](../../src/lib/offlineDb.ts) y [useOfflineSync](../../src/hooks/useOfflineSync.ts) con operaciones por cuenta y reintentos. Resolver cantidades en conflicto antes de sobrescribir. Indicar pendiente, guardado o error.

**Cierre** — Dos recetas requieren tres tomates cada una, hay cuatro y el mínimo es tres. Comprar dos, confirmar dos veces y comprobar seis en casa. Preparar una receta deja tres. Sincronizar dos dispositivos, deshacer y verificar que no reaparecen faltantes ya resueltos. Repetir con una línea manual sin plan.

### Resultado del bloque 04 (implementación local)

- **Migración incremental:** `supabase/migrations/20261230000000_shopping_and_inventory_ledger.sql` añade `shopping_list_items`, `inventory_movements` (con `UNIQUE(user_id, operation_id)`) y el RPC atómico e idempotente `apply_inventory_operation`. Mantiene `grocery_checks` y `pantry_items` intactos. Exportación actualizada en `src/lib/privacy/export.ts`.
- **Lógica de dominio:** `src/lib/planner/shopping.ts` consolida plan (escalado y sin sobras), mínimos/stock bajo (`max(déficit, reposición)`), faltantes de receta (sin duplicar recetas ya planificadas) y líneas manuales (extras sí se suman). Incluye detección de unidades incompatibles, `buildShareableShoppingText` (excluye privados), `prepareCookUsage` (sin negativos ni descuento automático de desconocidos), `buildUndoEntries`, `detectQuantityConflicts` y `applyMovementEntriesLocally`.
- **Offline y servicio:** `src/lib/offlineDb.ts` (v5), `src/lib/offlineHelpers.ts` y `src/hooks/useOfflineSync.ts` añaden colas por cuenta (`shoppingChecks`, `shoppingItems`, `inventoryOps`) con reintentos. `src/services/shoppingService.ts` coordina marcas, líneas manuales/recetas, operaciones atómicas idempotentes, reversión por movimiento e historial.
- **UI conectada:** `src/features/planner/ShoppingListPanel.tsx` unifica la lista semanal con estados de sincronización, alta manual sin plan, pasillos, pendientes primero, comprados plegables, historial/repetir/deshacer, confirmación «Guardar lo comprado en mi cocina» y vista previa para compartir sin productos privados. `src/features/planner/CookRecipeModal.tsx` implementa «Preparé esta receta». Conectado en `WeeklyPlanner.tsx` y `onAddMissingToShopping` en `Nutrition.tsx`.
- **Verificación local:** `src/lib/planner/shopping.test.ts` (9 pruebas) + suite de planificador/despensa/disponibilidad (`57/57` aprobadas) y `tsc --noEmit` sin errores. Pendiente aplicar la migración `20261230000000_shopping_and_inventory_ledger.sql` en Supabase y comprobación manual en navegador y con dos dispositivos.

## 05 · Registrar lo que comí

**Dependencia** — 01 para habituales y 04 para conectar consumo de ingredientes.

- [x] En Hoy de Nutrition mostrar comidas por horario usando mealsPerDay y firstMealTime existentes. Ofrecer Lo de ayer, Habituales, Mi plan, Crear plato, Foto y Texto. Permitir ajustar porción, hora, fecha, sensación y notas. Conservar el constructor y el análisis actuales.
- [x] Separar “Añadir al plan” de “Ya lo comí”. logFrequentMealToPlan escribe en el plan y puede ocupar la franja. Nunca reemplazar un menú para registrar una comida distinta. Admitir varias ingestas en la misma franja.
- [x] Ampliar meal_analyses para distinguir análisis preliminar e ingesta confirmada, fecha local, hora, origen, porción, referencia opcional al plan y clave de operación. Soportar título sin nutrientes ni IA. Al confirmar un análisis, actualizar esa misma fila. Al repetir ayer, crear una nueva ingesta sin copiar la foto ni descontar stock.
- [x] Mantener el histórico anterior como legado identificado, conservando sus totales y permitiendo corregirlos. No marcar retroactivamente planes como comidos. Unificar dayIntake, resumen, receta y progreso en una lectura por rango de consumo. useMealAnalyses limita la lista reciente, insuficiente para calcular un mes. Evitar traer miniaturas en consultas agregadas.
- [x] Ofrecer modo sencillo, porciones y detalle nutricional. Respetar hideNumbers, alergias y preferencias. Los nutrientes desconocidos se muestran sin estimación. Editar o deshacer actualiza los totales y el vínculo con el plan, sin revertir automáticamente una preparación compartida.

**Cierre** — Una habitual se registra en dos toques como máximo. Analizar una foto, confirmar y abrir Hoy produce una ingesta. Repetir ayer no cambia el día anterior. Probar doble toque, varias porciones, medianoche, análisis eliminado y menú sustituido.

### Resultado del bloque 05 (implementación local)

- **Migración incremental:** `supabase/migrations/20261231000000_meal_intake_log.sql` amplía `meal_analyses` con `status` (`legacy` / `preliminary` / `confirmed`), `consumed_date`, `consumed_time`, `slot`, `source`, `title`, `servings`, `plan_entry_id` (`ON DELETE SET NULL`), `operation_key` (índice único parcial por usuario contra dobles toques), `feeling` y `notes`, permitiendo filas manuales sin nutrientes ni IA y conservando los registros anteriores como `legacy`.
- **Lógica de dominio y agregación unificada:** `src/lib/nutrition/mealIntake.ts` centraliza fecha/hora local efectiva, filtrado de preliminares (`isCountedAsIntake`), escalado por porciones sin estimar nutrientes desconocidos (`null`), `aggregateIntakeRange`, `buildRepeatMealDraft` (sin copiar `thumbnail` ni descontar stock) y mapeo de horarios (`mealsPerDay` / `firstMealTime`).
- **Hook y lectura por rango sin miniaturas:** `src/hooks/useMealAnalyses.ts` añade compatibilidad hacia atrás cuando la migración aún no está aplicada, escucha `MEAL_INTAKE_CHANGED_EVENT` y `RECORDS_REFRESH_EVENT`, previene duplicados por `operation_key`, añade `confirm` (actualiza la misma fila en lugar de duplicar) y `update`, y exporta `readMealIntakeRange` sin `thumbnail` para evitar el límite de 50 filas.
- **Separación de plan vs consumo:** `src/services/plannerService.ts` añade `markFrequentMealUsed` para registrar habituales directamente como ingesta sin sobrescribir la franja del plan.
- **Panel de Hoy:** `src/features/health/components/TodayMealsPanel.tsx` integrado en `src/features/health/Nutrition.tsx` agrupa comidas por horario, ofrece *Lo de ayer*, *Habituales* (máximo 2 toques), *Mi plan*, *Anotar rápido*, *Crear plato*, *Foto* y *Texto*, modos *Sencillo* / *Porciones* / *Detalle* (respetando `hideNumbers`), edición en línea, deshacer y confirmación de análisis preliminares. `dayIntake` y `todayIntake` comparten `aggregateIntakeRange`.
- **Verificación local:** `src/lib/nutrition/mealIntake.test.ts` (5 pruebas) + suite de nutrición y planificador (`62/62` en verde) y `tsc --noEmit` sin errores. Pendiente aplicar la migración `20261231000000_meal_intake_log.sql` en Supabase y comprobación manual en navegador.

## 06 · Azela a mi manera

**Dependencia** — 00. Se puede adelantar mientras se trabaja en cocina.

- [x] Añadir “Personalizar” desde Inicio y ajustes. Permitir activar, ocultar y ordenar alimentación, movimiento, piel y hábitos. Elegir accesos rápidos, indicadores de progreso, horarios y si se desean sugerencias según el ciclo. Mostrar una vista previa y restaurar la disposición inicial sin borrar datos.
- [x] Reutilizar [useDisplayPrefs](../../src/hooks/useDisplayPrefs.ts) para hideNumbers y hidePredictions. La configuración actual solo interpreta esos dos campos. Guardar las nuevas preferencias de cuidado por cuenta con [createConfigSync](../../src/lib/sync/configSync.ts), versión y valores por defecto compatibles. Evitar que clientes anteriores sobrescriban claves nuevas. Probar cambios simultáneos en dos dispositivos.
- [x] Mantener gustos y alergias en useFoodPreferences, porciones en ajustes del hogar, horarios de comida en el perfil y objetivos de cada hábito en habits. La pantalla reúne enlaces y editores de esos datos. No guardar una segunda copia en preferencias.
- [x] Admitir días, franjas, pausas y recordatorios voluntarios. Pedir permisos solo al activarlos. Respetar [notificaciones discretas](../../src/lib/privacy/notificationPrefs.ts), zona horaria y estado de entrega disponible. Mantener la programación de medicación independiente. Al ocultar un módulo, ofrecer pausar sus avisos.
- [x] Las sugerencias por fase requieren preferencia activa y una fase fiable según las reglas del Dashboard. Si se ocultan predicciones, hay pausa o faltan datos, ofrecer opciones por energía, horario o elección manual.

**Cierre** — Elegir solo alimentación y piel, cambiar el orden y entrar desde otro dispositivo. Las demás actividades no aparecen pendientes. Reactivar ejercicio recupera el historial. Sin configurar nada se conserva la experiencia actual.

### Resultado del bloque 06 (implementación local)

- **Migración incremental:** `supabase/migrations/20261231010000_care_prefs.sql` añade `care_prefs jsonb NOT NULL DEFAULT '{}'::jsonb` a `public.cycle_config`, separada de `display_prefs` para que clientes anteriores nunca sobrescriban estas claves y sin alterar las consultas existentes del asistente IA.
- **Modelo y sincronización:** `src/lib/carePrefs.ts` define `CarePrefs` v1 con campos planos y `moduleOrder` serializado para que `createConfigSync`/`mergeFlat` mezcle cambios simultáneos en dos dispositivos sin perder el orden y detecte conflictos reales. `src/hooks/useCarePrefs.ts` gestiona lectura inmediata local, caché por cuenta, sincronización y fallback local si la columna aún no existe. `src/components/ui/SyncNotice.tsx` añade etiquetas de conflicto en ES/EN.
- **Panel Personalizar:** `src/features/setup/CustomizeSettings.tsx` se integra como pestaña `/settings#customize` en `Settings.tsx`. Permite activar, ocultar y reordenar alimentación, movimiento, piel y hábitos; configurar días, franja, pausa hasta fecha y recordatorios voluntarios (solo pide permisos al activar, respeta modo discreto y mantiene medicación independiente; al ocultar ofrece pausar avisos); elegir accesos rápidos, indicadores de progreso, sugerencias por fase con alternativa (`energy` / `schedule` / `manual`) y zona horaria. Reúne enlaces y editor directo de horarios de comida sobre `useBodyProfile` sin duplicar copias. Incluye vista previa en vivo y «Restaurar disposición inicial» sin borrar datos.
- **Inicio y notificaciones:** `src/features/dashboard/Dashboard.tsx` añade acceso «Personalizar» hacia `/settings#customize`, respeta módulos ocultos/pausados y su orden en `PhaseRecommendations.tsx` (que añade modo `schedule` y `manual`), y aplica `resolveSuggestionMode` según `cycleSuggestions`, `hidePredictions`, pausa y fiabilidad de fase. `src/lib/privacy/notificationPrefs.ts` añade `getNotificationDeliveryStatus` y `buildCareModuleNotificationCopy`.
- **Verificación local:** `src/lib/carePrefs.test.ts` (8 pruebas) + suite de `configSync`, `userStorage`, `userContext` y `chat` (`68/68` aprobadas) y `tsc --noEmit` sin errores. Pendiente aplicar la migración `20261231010000_care_prefs.sql` en Supabase y comprobación manual en navegador y con dos dispositivos.

## 07 · Hábitos y vínculos con actividades reales

**Dependencia** — 06. Los vínculos de comidas requieren 05.

- [x] Extraer TodayStrip y [AddHabitDialog](../../src/features/skincare/AddHabitDialog.tsx) a componentes comunes. Mantener acceso desde piel e Inicio. Permitir crear, editar, pausar, reanudar y archivar. Añadir icono, color, unidad, días, franja y fecha de vigencia.
- [x] Separar la forma de medir del tipo interno de hábito. Conservar water, sleep, mindfulness y custom. Añadir metadatos compatibles con los registros actuales. Revisar restricciones SQL antes de admitir valores fraccionarios o escalas.

| Modalidad | Interacción | Regla |
| --- | --- | --- |
| Sí o no | Marcar y deshacer | Una marca por día previsto. |
| Cantidad o duración | Botones más/menos, edición directa y unidad | Mostrar el avance acumulado. Permitir corregir sin bajar de cero. |
| Frecuencia semanal | Elegir días o una meta flexible | Tres días por semana se miden por días distintos. No crear siete pendientes. |
| Escala | Elegir nivel con texto | Sin objetivo implícito de maximizar el valor. |
| Evitar algo | Confirmación explícita | La ausencia de registro nunca equivale a éxito. |
| Rutina | Completar todos o abrir pasos | Contar una rutina, aunque tenga varios pasos. |

- [x] Ampliar useHabits, su caché de definiciones y readHabitLogs para rangos. Hoy la recuperación sin red usa builtin-habits y logHabit escribe en la fecha actual. Permitir corregir una fecha pasada explícita. No recrear hábitos predeterminados si la persona los archivó todos.
- [x] Vincular por identificador estable y tipo de actividad, nunca por coincidencia libre del título. Ejemplo: “Caminar 20 minutos” suma minutos de caminata de ese día. El registro manual y el derivado deben tener una regla visible. Por defecto, una actividad vinculada se corrige en su origen y no genera otra fila de cumplimiento.
- [x] Derivar las métricas desde la fuente de 00. Al eliminar una sesión o modificar el sueño, volver a evaluar el hábito. Guardar cambios de objetivo con fecha efectiva para mantener las semanas anteriores. Separar pendiente, parcial, hecho, omitido, descanso y sin registro.

**Cierre** — Dos caminatas de 10 minutos completan un objetivo de 20. Borrar una lo deja parcial. Un vaso añadido en Nutrición aparece una vez en Hoy. Reintentar sincronización no crea otro registro. Renombrar el hábito conserva el vínculo.

### Resultado del bloque 07 (implementación local)

- **Migración incremental:** `supabase/migrations/20270101000000_habits_modalities_and_links.sql` amplía `habits` (`tracking_mode`, `icon`, `color`, `days_of_week`, `time_of_day`, `weekly_target`, `scale_labels`, `effective_from`, `goal_history`, `paused_until`, `archived_at`, `linked_activity_type`, `linked_activity_id`, `linked_activity_rule`, `updated_at`) y `habit_logs` (`status`, `step_details`, `note`, `source`, `updated_at`). `goal` y `value` ya son `numeric` en `20260318230000_phase2_schema.sql`, admitiendo fraccionarios y escalas sin cambios destructivos.
- **Lógica de dominio:** `src/lib/habits/habits.ts` separa `tracking_mode` (`boolean`, `quantity`, `weekly`, `scale`, `avoid`, `routine`) de `habit.type`, evalúa estados (`pending`, `partial`, `done`, `skipped`, `rest`, `unlogged`), calcula metas semanales flexibles por días distintos, conserva el historial de objetivos por fecha efectiva (`appendGoalHistory` / `resolveGoalForDate`), impide negativos y deriva valores desde actividades reales mediante identificador estable (`workout` y `sleep`).
- **Tipos, offline y `useHabits`:** `src/types/index.ts`, `src/lib/offlineDb.ts`, `src/lib/offlineHelpers.ts`, `src/lib/sync/readRecords.ts` y `src/hooks/useOfflineSync.ts` soportan los nuevos campos con fallback compatible si la migración aún no está aplicada. `src/hooks/useHabits.ts` usa `useLocalToday`, cachea todas las definiciones en `habits-definitions` (sin recrear predeterminados cuando se archivan todos), permite corregir fechas pasadas explícitas, añade `loadHabitLogsRange`, `addHabit`, `updateHabit` (con `goal_history`), `pauseHabit`, `resumeHabit` y `archiveHabit`.
- **Componentes comunes:** `src/components/habits/HabitDialog.tsx` (crear, editar, pausar 7 días, reanudar, archivar, modalidad, franja, días, icono, vínculo y fecha de vigencia) y `src/components/habits/TodayHabitsStrip.tsx` (muestra las 6 modalidades, estados diferenciados, `hideNumbers` y etiqueta `auto` para hábitos vinculados). `src/features/skincare/AddHabitDialog.tsx` reexporta `HabitDialog` y `src/features/skincare/Skincare.tsx` usa ambos componentes comunes.
- **Verificación local:** `src/lib/habits/habits.test.ts` (7 pruebas) + `src/lib/sync/readRecords.test.ts` (7 pruebas) → `14/14` aprobadas y `tsc --noEmit` sin errores. Pendiente aplicar la migración `20270101000000_habits_modalities_and_links.sql` en Supabase y comprobación manual en navegador.

## 08 · Hoy y Mi semana con registro rápido

**Dependencia** — 05 y 07. Integrar después los detalles de 09 y 10 con las mismas acciones.

- [x] Situar un resumen opcional en Dashboard. Ofrecer Hoy, Mi semana, Mi progreso y Personalizar como accesos a las vistas existentes. Usar la navegación de la app y mantener el foco, la posición y la fecha al regresar.
- [x] Agrupar mañana, tarde y noche. Priorizar la franja actual, plegar lo terminado y mostrar lo siguiente. Incluir “Añadir actividad”. Si no hay horario, agrupar en “Cuando quieras”. En modo día difícil respetar la vista reducida y permitir descansar.
- [x] Construir una lista derivada con clave de origen, fecha y referencia. Si una rutina está vinculada a un hábito, mostrar una sola fila y contarla una vez. Evitar repetir agua y atención plena si TodayNumbers ya presenta sus controles.
- [x] Reutilizar loadDay, setDone, useTodayCheckin, useHabits y useMedications según corresponda. Extraer controles de [TodayPlanCard](../../src/features/dashboard/components/TodayPlanCard.tsx) y [TodayChecklist](../../src/features/dashboard/components/TodayChecklist.tsx) solo cuando aporten una acción que falte. Mantener los enlaces al detalle y al planificador.
- [x] Mostrar resultado inmediato con deshacer, estado pendiente de sincronización y recuperación de errores. Para acciones que aún requieren conexión, comunicarlo antes de confirmar. Impedir dobles envíos sin perder pulsaciones intencionadas de cantidad.
- [x] Mi semana abre WeeklyPlanner con la semana seleccionada y una capa opcional de rutinas y hábitos. Leer sus horarios sin copiarlos como comidas o entrenamientos. Permitir mover una ocurrencia sin alterar la recurrencia completa.

**Cierre** — Registrar un vaso o una rutina completa con un toque, o una comida habitual en dos. Deshacer desde Inicio se refleja en el módulo respectivo. Sin datos, mostrar una acción inicial. No cargar el catálogo completo, vídeos, fotos o estadísticas anuales al abrir el panel.

### Resultado del bloque 08 (implementación local)

- **Lógica de dominio:** `src/lib/today/todayAgenda.ts` deriva una agenda única deduplicada por `${source}:${date}:${refId}`, fusiona entrenamientos planificados con hábitos vinculados por `linked_activity_type === 'workout'` (una sola fila y conteo), omite `water` y `mindfulness` cuando `TodayNumbers` ya los muestra, respeta `carePrefs` y `difficultDay`, agrupa por `morning` / `afternoon` / `evening` / `anytime` priorizando la franja actual y separa pendientes de completadas. Incluye `buildWeekHabitOccurrences` y overrides por cuenta (`readWeekHabitOverrides` / `saveWeekHabitOverride`) para mover una ocurrencia sin alterar la recurrencia.
- **Panel ligero en Inicio:** `src/features/dashboard/components/TodayAgendaCard.tsx` montado en `src/features/dashboard/Dashboard.tsx` (sin cargar catálogo completo, fotos, vídeos ni estadísticas anuales). Incluye accesos a `Mi semana` (`/planner?week=<weekStart>&layers=habits`), `Mi progreso` (`/progress`) y `Personalizar` (`/settings#customize`), botón «Añadir actividad» reutilizando `HabitDialog`, tarjeta «Lo siguiente», plegado de completadas, feedback inmediato con «Deshacer», aviso previo cuando una acción de plan requiere conexión, protección contra dobles envíos y acumulación segura de pulsaciones rápidas en hábitos de cantidad.
- **Capa semanal en Planificador:** `src/features/planner/WeekHabitsLayer.tsx` conectado en `src/features/planner/WeeklyPlanner.tsx`. Lee `?week=YYYY-MM-DD` y `?layers=habits` de la URL, ofrece el botón «Rutinas y hábitos», muestra ocurrencias desde `useHabits` sin copiarlas como comidas ni entrenos y permite marcar o mover una única ocurrencia a otro día de la semana sin modificar su recurrencia.
- **Verificación local:** `src/lib/today/todayAgenda.test.ts` (5 pruebas) + suite relacionada (`habits`, `carePrefs`, `readRecords` → `27/27` aprobadas) y `tsc --noEmit` sin errores. Pendiente comprobación manual en navegador.

## 09 · Movimiento adaptado a mi día

**Dependencia** — 07 y 08.

- [x] En la vista Hoy de Routines mostrar avance semanal, próxima sesión, Comenzar, Cambiar y Tengo menos tiempo. Reutilizar RoutineBuilder, programas, favoritos, [routineDays](../../src/lib/exercise/routineDays.ts), [adaptiveMovement](../../src/lib/exercise/adaptiveMovement.ts) y AdaptWorkoutModal. Completar preferencias que falten sobre casa/gimnasio, equipamiento, duración, descansos y exclusiones.
- [x] Exponer accesos a caminata, bici, yoga y fuerza usando LogWorkoutModal y recientes. Mantener fecha, duración, notas y sensación. Añadir distancia opcional solo para actividades compatibles. Si falta el dato, no estimarlo.
- [x] Conservar getLastSets y lastSetsFor. Mostrar “Anterior” junto a “Hoy” y permitir ajustar carga, repeticiones y descanso. Priorizar identificador del ejercicio cuando exista, con compatibilidad para el historial por nombre al cambiar ES/EN.
- [x] Revisar [useWorkoutLogs](../../src/hooks/useWorkoutLogs.ts), RoutinePlayer, WorkoutPlayer, DailyGuide y syncWorkoutLogs. Conservar sessionId en todas las filas relacionadas. Vincular a la entrada planificada correspondiente, sin completar otro entrenamiento del día por error. Unificar la pregunta de sensación con PostWorkoutFeelModal.
- [x] Usar groupHistory, dayTotals, [weeklyActivity](../../src/lib/exercise/weeklyActivity.ts) y estadísticas actuales para sesiones, minutos, distancia conocida, fuerza y récords. Distinguir “marqué el plan” de “registré una sesión”. Al eliminar la última sesión vinculada, revisar el cumplimiento sin borrar una confirmación manual independiente.

**Cierre** — Una rutina de cuatro ejercicios cuenta como una sesión y una duración. Los valores previos aparecen sin marcar las series como hechas. Probar sesión abreviada, descanso, registro manual, edición, borrado, cambio de idioma y reconexión.

### Resultado del bloque 09 (implementación local)

- **Preferencias de movimiento y distancia opcional:** `src/lib/exercise/movementPrefs.ts` añade preferencias locales por cuenta (casa/gimnasio/ambos, equipamiento, duración habitual, días de descanso y exclusiones). `src/lib/exercise/adaptiveMovement.ts` añade `isDistanceCompatibleActivity`, `parseDistanceFromNotes` y `formatNotesWithDistance` (solo para actividades compatibles; sin estimar datos ausentes).
- **Historial, distancia e emparejamiento seguro:** `src/lib/exercise/trainingStats.ts` añade `parseExerciseIdTag`/`formatNotesWithExerciseId`, extiende `lastSetsFor` para priorizar `exerciseId` entre cambios de idioma ES/EN con fallback por nombre, agrega `distanceKm` a `HistoryItem`/`DayTotal`, `matchPlannedWorkoutForLog` (evita marcar días de descanso o entrenamientos ajenos) y `hasRemainingLinkedSession`. `src/lib/exercise/weeklyActivity.ts` añade `knownDistanceKm`.
- **Reproductor y modales:** `WorkoutPlayer.tsx` muestra la columna **Anterior** junto a **Hoy** (sin marcar series como hechas) y controles para ajustar el descanso (`±15 s`). `RoutinePlayer.tsx` guarda `[exId: ...]` sin pisar `refId` de rutinas y unifica la sensación post-sesión usando `PostWorkoutFeelModal` (modo `onSubmitFeel` sin duplicar filas). `LogWorkoutModal.tsx` añade distancia opcional en km y `initialActivity`.
- **Vista Hoy y sincronización:** `Routines.tsx` añade *Tengo menos tiempo*, *Cambiar* (`AdaptWorkoutModal`), accesos directos a Caminata/Bici/Yoga/Fuerza con botón *Con detalle*, distancia semanal conocida cuando existe y panel plegable de preferencias de movimiento. `useOfflineSync.ts` usa `matchPlannedWorkoutForLog` en `syncWorkoutLogs`. `DailyGuide.tsx` evita registrar movimiento cuando el modo es `rest`.
- **Verificación local:** `src/lib/exercise/*.test.ts` (`6` archivos, `53/53` pruebas aprobadas) y `tsc --noEmit` sin errores. Pendiente comprobación manual en navegador y reconexión entre dispositivos.

## 10 · Mi tocador y rutinas de piel

**Dependencia** — 07 y 08. La reposición usa 04.

- [x] Ampliar [ProductsPanel](../../src/features/skincare/ProductsPanel.tsx) con tarjetas por categoría, icono o foto opcional, marca, apertura, caducidad declarada, frecuencia, cantidad restante, valoración y notas. Reutilizar self_care_entries, fechas de uso, concentración, zonas, pausa y orden. Distinguir apertura de inicio de uso.
- [x] Sustituir la identificación por nombre de routineHabitTime por un vínculo persistente entre hábito y mañana/noche. Migrar solo coincidencias inequívocas. Si existen dos candidatas, permitir elegir conservando ambas historias. Evitar crear rutinas por cambiar de idioma.
- [x] Usar routineSteps para calcular los productos activos y programados. Ofrecer “Completar rutina” y marcado individual. Guardar detalle por fecha, franja y producto bajo la misma rutina. Conservar el conjunto de pasos de ese día para que reordenar, pausar o terminar un producto no reescriba el pasado.
- [x] Registrar el resumen y sus pasos como una sola operación recuperable. Una rutina parcial muestra el avance. No convertir registros antiguos de rutina completa en afirmaciones de uso de cada producto. Mantener disponibles las rutinas sin productos detallados.
- [x] Conectar “Volver a comprar” con una línea de cuidado personal en Compras. Excluirla de ingredientes, recetas, contexto nutricional y exportación compartida por defecto. Al reponer, pedir confirmación antes de actualizar el producto.
- [x] Integrar cronología de productos, [SkinNotesCard](../../src/features/skincare/SkinNotesCard.tsx) y [SkinPhotos](../../src/features/skincare/SkinPhotos.tsx). Conservar la comparación de la misma zona y las [reglas de fotos privadas](../fotos-privadas.md). No enviar imágenes de piel a reconocimiento de alimentos.

**Cierre** — Marcar dos de cuatro pasos, completar desde Hoy y deshacer. Verificar que queda el parcial anterior. Cambiar un producto mañana conserva el historial de hoy. Probar producto pausado, rutina renombrada y compra privada.

### Resultado del bloque 10 (implementación local)

- **Migración incremental:** `supabase/migrations/20270102000000_skincare_vanity_and_steps.sql` añade `brand`, `opened_at`, `expires_at`, `frequency`, `remaining_amount`, `rating` y `custom_icon` a `self_care_entries`, distinguiendo `opened_at` (apertura del envase) de `entry_date` (inicio de uso).
- **Lógica de dominio:** `src/lib/skincare/skincare.ts` extiende `SkinProduct`/`parseProduct` y añade `resolveRoutineHabit` (vínculo persistente por `linked_activity_type === 'skincare'` + `linked_activity_id`, migración automática solo para coincidencias inequívocas y selección manual cuando hay 2+ candidatas), `buildRoutineStepSnapshot` / `toggleRoutineStepSnapshot` / `completeAllRoutineStepsSnapshot` (snapshots diarios inmutables en `HabitLog.step_details`), `summarizeRoutineLog` (no convierte registros antiguos `completed: true` en uso por producto), `productExpiryState` y `buildRestockShoppingInput` (`department: 'Cuidado personal'`, `isPrivate: true`, `source: 'restock'`).
- **Hook y tocador:** `src/features/skincare/useSkincare.ts` lee, guarda y edita los nuevos campos con fallback compatible si la migración aún no está aplicada. `src/features/skincare/ProductsPanel.tsx` añade filtro por categoría, selector de icono, marca, frecuencia, valoración, cantidad restante, apertura frente a inicio de uso, caducidad declarada, vista previa de notas y botón «Volver a comprar» conectado a `addManualShoppingItem`.
- **Rutina semanal, cronología y privacidad en Compras/Hoy:** `src/features/skincare/Skincare.tsx` integra `resolveRoutineHabit`, selector de candidatas ambiguas, progreso parcial en calendario/lista, marcado individual por paso, «Completar rutina» con «Deshacer» y tarjeta `ProductTimeline` junto a `SkinNotesCard` y `SkinPhotos`. `src/features/dashboard/components/TodayAgendaCard.tsx` conserva `prevStatus`, `prevStepDetails` y `prevNote` al deshacer desde Hoy. `src/features/planner/ShoppingListPanel.tsx` excluye por defecto artículos privados / de `Cuidado personal` al reponer la despensa.
- **Verificación local:** `src/lib/skincare/skincare.test.ts` (`16` pruebas) + `habits`, `today` y `shopping` (`48/48` aprobadas) y `tsc --noEmit` sin errores. Pendiente aplicar la migración `20270102000000_skincare_vanity_and_steps.sql` en Supabase y comprobación manual en navegador.

## 11 · Progreso fácil de interpretar

**Dependencia** — 05, 07, 09 y 10.

- [x] Añadir una vista de cuidado personal en /progress junto a cuerpo y fotos. Filtros de semana, mes, tres meses y año. Comparar intervalos equivalentes, usando solo días transcurridos si el periodo actual está abierto. Mostrar fechas y acceso del indicador al registro que lo explica.
- [x] Reutilizar [weekly](../../src/lib/summary/weekly.ts), useWeeklySummary, readRecords y las reglas de cada dominio. Consultar el rango completo, incluyendo pendientes locales y evitando duplicar filas remotas. Para intervalos largos cargar agregados antes que detalles. No extrapolar la semana de useHabits ni la lista reciente de análisis.

| Indicador | Cálculo y límites |
| --- | --- |
| Movimiento | Sesiones agrupadas, minutos registrados, distancia conocida y evolución por ejercicio. Separar sesiones de días activos. |
| Alimentación | Franjas planificadas cumplidas sobre las previstas hasta la fecha. Contar aparte ingestas libres y preparaciones confirmadas con ingredientes propios. |
| Piel | Rutinas completas sobre programadas por franja. Mostrar parciales aparte. Mantener cronología privada. |
| Hábitos | Cumplimientos sobre oportunidades previstas según la meta vigente. Metas semanales flexibles se evalúan por semana. Escalas muestran tendencia. |

- [x] Mostrar calendario por hábito con símbolos, texto accesible y leyenda. Diferenciar hecho, parcial, pendiente, sin registro, omitido y descanso. Excluir descansos, pausas y fechas futuras. Las omisiones explícitas se muestran aparte. Indicar cuántas oportunidades carecen de datos. Sin denominador, usar “Sin actividades previstas”.
- [x] Evitar una nota global arbitraria. En Hoy contar tareas únicas, y en Progreso mostrar cada área por separado. Respetar hideNumbers con alternativas cualitativas, incluida la lectura por tecnologías de asistencia. Mantener las rutas actuales de fotos y medidas.

**Cierre** — Verificar a mano una semana con descanso, un hábito creado a mitad de semana, un cambio de objetivo, una comida fuera del plan y una rutina parcial. El detalle explica cada total. Probar fin de mes, año bisiesto, datos insuficientes y sincronización pendiente.

### Resultado del bloque 11 (implementación local)

- **Lógica pura de dominio:** `src/lib/summary/careProgress.ts` calcula rangos equivalentes para `week`, `month`, `3m` y `year` (`resolveCareProgressRange`), comparando solo días transcurridos cuando el periodo actual está abierto y acotando fin de mes (ej. 31 mar vs feb) y año bisiesto (29 feb). Reutiliza `groupHistory`/`personalRecords`, `effectiveDate`/`isCountedAsIntake`, `resolveRoutineHabit`/`summarizeRoutineLog` y `evaluateHabitOnDate`/`resolveGoalForDate` para Movimiento (sesiones vs días activos, distancia conocida sin estimar y evolución por ejercicio), Alimentación (plan vs ingestas libres, preparaciones propias `cook` y exclusión de preliminares), Piel (completas vs parciales por franja AM/PM, cronología privada) y Hábitos (6 estados, descanso/pausa/futuro excluidos, omisiones aparte, metas semanales flexibles por semana, escalas con tendencia y «Sin actividades previstas» sin denominador).
- **Hook de rango completo:** `src/hooks/useCareProgress.ts` consulta rangos completos con `readHabitLogs`, `readWorkoutLogsRange` (fusiona pendientes de `db.workoutLogs` sin duplicar filas remotas), `readMealIntakeRange` (sin miniaturas ni tope de 50 filas), `meal_plan_entries`, `inventory_movements` (`kind = 'cook'`) y `readDailyLogs`. Informa `hasPendingSync` y `partial`, y escucha `useRecordsRevision()` y `MEAL_INTAKE_CHANGED_EVENT`.
- **UI en `/progress`:** `src/features/progress/CareProgressPanel.tsx` integrado junto a **Cuerpo y fotos** en `src/features/progress/Progress.tsx`. Incluye selector de periodo, navegación de fechas, aviso de sincronización pendiente, tarjetas independientes por área (sin nota global arbitraria), enlaces directos a cada dominio (`/routines`, `/nutrition`, `/skincare`), calendario por hábito con símbolos, leyenda y `aria-label` accesibles (carga agregados en `3m`/`year` con detalle desplegable) y soporte completo para `hideNumbers` con alternativas cualitativas.
- **Verificación local:** `src/lib/summary/careProgress.test.ts` (`10` pruebas) + `weekly.test.ts`, `habits.test.ts` y `skincare.test.ts` (`48/48` pruebas aprobadas) y `tsc --noEmit` sin errores. Pendiente comprobación manual en navegador y con datos pendientes de sincronización.

## 12 · Observaciones personales y atajos

**Dependencia** — 11.

- [x] Reutilizar Trends, resumen semanal y las reglas de fiabilidad de fase. Empezar con cálculos locales reproducibles, por ejemplo receta más repetida, constancia AM/PM o minutos registrados frente al periodo anterior. Mostrar periodo, cobertura y enlace a los datos.
- [x] Para cruces de energía, actividad, síntomas, piel y ciclo, usar días coincidentes y la fase histórica de cada fecha. Definir y probar un mínimo de observaciones por comparación antes de habilitarla. Suprimir comparaciones insuficientes, inferencias causales, diagnósticos y recomendaciones de tratamiento.
- [x] Permitir fijar, descartar o desactivar sugerencias. Priorizar acciones frecuentes sin cambiar por sorpresa el orden elegido. Respetar día difícil, preferencias de predicción y módulos ocultos.

**Cierre** — Un cambio o borrado modifica la observación. Con dos días aislados no aparece un patrón de ciclo. Una persona que oculta predicciones sigue viendo su constancia sin referencias a fases.

### Resultado del bloque 12 (implementación local)

- **Lógica pura y reproducible:** `src/lib/summary/personalInsights.ts` calcula observaciones locales con periodo, cobertura y enlace directo a los datos (`top_meal` por comida confirmada más repetida, `skincare_consistency` AM/PM, `movement_minutes` frente al periodo anterior equivalente, `energy_activity_overlap` y `cycle_phase_energy`). Reutiliza `phaseLocator` y `MIN_DAYS_PER_PHASE` de `src/lib/cycle/patterns.ts` con la fase histórica de cada fecha, exige `MIN_COINCIDENT_DAYS = 5` (y `MIN_DAYS_PER_GROUP = 2`) para cruces energía/actividad y al menos dos fases con `>= MIN_DAYS_PER_PHASE` días para observaciones de ciclo. Suprime comparaciones insuficientes, inferencias causales, diagnósticos y recomendaciones médicas.
- **Preferencias y atajos sin sorpresas:** Incluye persistencia por cuenta en `userStorage` para activar/desactivar observaciones, fijar (`togglePinInsight`), descartar (`dismissInsight`) y restaurar (`restoreDismissedInsights`), además de `resolveOrderedShortcuts` / `recordShortcutUse` para priorizar solo atajos fijados y sugerir el más frecuente aparte sin reordenar por sorpresa.
- **UI integrada en `/progress`:** `src/features/progress/PersonalInsightsSection.tsx` conectado dentro de `src/features/progress/CareProgressPanel.tsx`, reutilizando los datos del rango ya cargados por `src/hooks/useCareProgress.ts` (que expone `mealIntakes`, `dailyLogs`, `workoutDates`, `periodStarts`, `cycleLength` y `predictionsDisabled`). Respeta `carePrefs` (módulos ocultos y `cycleSuggestions`), `hidePredictions`, `hideNumbers` y `difficultDay`.
- **Verificación local:** `src/lib/summary/personalInsights.test.ts` (`8` pruebas) + `careProgress.test.ts` y `tsc --noEmit`. Pendiente comprobación manual en navegador.

## 13 · Importar recibos o fotos del refri

**Dependencia** — 02 y 04. Mejora opcional posterior al recorrido manual.

- [x] Diferenciar recibo de compra, foto de cocina y análisis de plato. Reutilizar captura, compresión y flujo de consentimiento disponible en Nutrición. Revisar aiFetch, requireAiUser, cuotas y el alcance informado antes de enviar nuevas clases de imágenes.
- [x] Dar opción a recortar datos personales del recibo. Procesar solo lo necesario. No conservar la imagen por defecto. Devolver candidatos editables con nombre, unidad y cantidad cuando sean legibles. Nunca inventar existencias, fechas ni productos que no se ven.
- [x] Conciliar candidatos con la lista marcada y el inventario. Un recibo propone sumar una compra. Una foto propone revisar lo visible, sin borrar lo que quedó fuera de la foto. Confirmar por lote a través de 04 y mantener alternativa manual ante rechazo, falta de red o error.

**Cierre** — Probar recibo repetido, alimentos tapados, detección dudosa, producto de higiene, permiso denegado y respuesta incompleta. Antes de confirmar no hay escrituras de inventario ni ingestas.

### Resultado del bloque 13 (implementación local)

- **Alcance de IA y endpoint diferenciado:** `src/lib/ai/consentKey.ts` actualiza la descripción del permiso `food` (ES/EN) para informar que cubre recibos de compra y fotos del refri/cocina sin guardarlas por defecto. `src/app/api/ai/analyze/route.ts` añade `purpose: 'receipt' | 'kitchen'` (exige `kind === 'image'`, `requireAiUser('food')`, cuotas y prompts estrictos en servidor que impiden inventar cantidades, fechas o productos no visibles y marcan dudosos e higiene). `src/services/geminiService.ts` expone `analyzeKitchenImage`.
- **Lógica pura de importación y conciliación:** `src/lib/planner/kitchenImport.ts` parsea respuestas JSON (incluso incompletas o con cercas markdown) sin inventar datos, normaliza tildes para detectar productos de higiene/no alimentarios (`isNonFood`), calcula huella determinista (`buildReceiptFingerprint` / `findDuplicateReceiptMovement`) para advertir de recibos repetidos, concilia con `pantryItems` y `checkedShoppingKeys` usando `canonicalIngredientKey`, nunca borra lo que no aparece en fotos de cocina y construye el lote para `applyInventoryOperation` (bloque 04) separando higiene en `privateRestockItems`.
- **Modal con recorte y sin persistencia de imagen:** `src/features/planner/KitchenImportModal.tsx` diferencia *Recibo de compra* y *Foto del refri / cocina* (enlazando aparte *Analizar plato*), reutiliza `makeThumbnail` para comprimir en memoria sin guardar la imagen, añade recorte ajustable por bordes (`top/bottom/left/right`) para ocultar datos personales antes de enviar, tabla editable de candidatos, aviso de recibo repetido, manejo de permiso denegado/offline/respuesta incompleta con acceso a alta manual y confirmación por lote a través de `applyInventoryOperation` + `addManualShoppingItem` privado (`Cuidado personal`). Integrado en `src/features/planner/KitchenPanel.tsx`, `src/features/planner/ShoppingListPanel.tsx` y `src/features/planner/WeeklyPlanner.tsx`.
- **Verificación local:** `src/lib/planner/kitchenImport.test.ts` (7 pruebas) + `src/app/api/ai/analyze/route.test.ts`, `consentKey.test.ts`, `consent.test.ts`, `shopping.test.ts` y `pantry.test.ts` (`36/36` aprobadas) y `tsc --noEmit` sin errores. Pendiente comprobación manual en navegador con recibo/foto reales.

## 14 · Validación y publicación gradual

Aplicar estos controles en cada bloque y repetirlos al integrar las entregas.

- [x] **Datos.** Probar instalación limpia y actualización con historial. Migraciones aditivas, políticas por propietario, referencias de la misma cuenta y validación de permisos en servidor. Revisar [exportación](../../src/lib/privacy/export.ts), eliminación, cierre de sesión y limpieza de caché. Probar A → salir → B en el mismo dispositivo y acceso cruzado denegado. *(Verificado en local sobre migraciones, RLS, `EXPORT_TABLES`, `clearPersonalKeys` y `pruneOtherAccountKeys`; pendiente aplicar las migraciones en Supabase y probar en entorno real.)*
- [x] **Sincronización.** Probar sin conexión, recarga, dos pestañas y dos dispositivos. Cada acción nueva debe declarar si admite cola local o requiere red. No perder cambios pendientes al refrescar. No mostrar guardado remoto si solo existe una copia local. Probar reintentos y conflictos de inventario. *(Corregido `clearSyncedLocalData` para no borrar `inventoryOps` pendientes o con error, y actualizado `recordSync.test.ts` al emparejamiento de bloque 09; pendiente comprobación manual con dos pestañas/dispositivos.)*
- [ ] **Interfaz.** Verificar a 360 y 390 px, tableta y escritorio, con texto ampliado, teclado, lector de pantalla, modo oscuro y ES/EN. Conservar paleta de Azela, foco visible, controles táctiles de al menos 44 px como objetivo de diseño y estados comprensibles sin depender del color.
- [ ] **Rendimiento.** Comparar con 00 la primera acción disponible y el tiempo de respuesta al registrar. Verificar que Inicio no descarga el catálogo completo ni realiza una consulta por tarjeta. Repetir con inventario grande y un año de registros.
- [x] **Regresión.** Mantener accesos antiguos, invitada, modo sin números, predicciones ocultas, día difícil, PMOS oculto, preferencias y fotos privadas. Usar datos de prueba. No enviar recibos, imágenes reales ni información sanitaria a servicios externos durante pruebas automatizadas. *(Verificado con suite completa y prueba de aceptación local `src/lib/careAcceptance.test.ts`.)*
- [ ] **Despliegue.** Publicar primero los cambios de esquema compatibles, después lectores, escritores y vistas. Activar cada entrega de forma reversible. Si falla, restaurar la versión anterior conservando los registros nuevos y revisar la sincronización antes de reactivar.

### Resultado del bloque 14 (validación local)

- **Aislamiento y limpieza de caché (`src/lib/privacy/userStorage.ts`):** se detectaron dos claves por cuenta fuera de `PERSONAL_PREFIXES` (`azela:movement-prefs:v1:` y `azela:visit-continuity:`). Se añadieron a `PERSONAL_PREFIXES` y a la lista `mine` de `pruneOtherAccountKeys`, evitando fugas al cerrar sesión o cambiar de cuenta (A → salir → B) en el mismo dispositivo. Ampliado `src/lib/privacy/userStorage.test.ts`.
- **Sincronización de cola offline (`src/lib/signOut.ts`):** `clearSyncedLocalData` borraba filas de `inventoryOps` con `status` `pending`/`error` al evaluar `row.synced !== false` (`undefined !== false`). Ahora preserva cualquier operación cuyo `status !== 'synced'`, en línea con `getPendingSyncCount`. Ampliado `src/lib/signOut.test.ts`.
- **Auditoría de migraciones y exportación (`src/lib/privacy/export.ts`):** las 6 migraciones incrementales de cuidado personal (`20261229010000` → `20270102000000`) son aditivas/idempotentes, con RLS por `auth.uid() = user_id` y `apply_inventory_operation` acotado a `v_uid` con `search_path = public`. `src/lib/privacy/export.test.ts` confirma la inclusión de todas las tablas de cuidado personal en `EXPORT_TABLES`.
- **Pruebas reparadas y recorrido de aceptación:**
  - `src/hooks/recordSync.test.ts`: actualizado el caso de vídeo planificado al emparejamiento `matchPlannedWorkoutForLog` introducido en el bloque 09.
  - `src/hooks/useGeminiAssistant.test.ts`: reemplazada la fecha fija `2026-01-02` (podada por la retención de 90 días) por un timestamp actual.
  - `src/lib/careAcceptance.test.ts`: nueva prueba de integración que recorre los 5 pasos de aceptación (cocina/faltante/compras sin privados/reposición, preparación con deshacer y repetir comida sin foto, rutina de piel PM única sin entrenos ocultos, y vínculo de caminatas 10+10 min resistente a borrado y renombrado).
- **Verificación local:** `npm test` → **135 archivos, 1054/1054 pruebas aprobadas**; `npm run lint` (`next typegen && tsc --noEmit`) sin errores.
- **Pendiente fuera de entorno local:** aplicar migraciones en Supabase, validación visual/accesibilidad en navegador (360/390 px, tableta, escritorio, teclado, lector de pantalla, modo oscuro, ES/EN), medición de rendimiento frente a 00 y despliegue gradual.

### Pruebas de partida

La revisión inicial ejecutó 13 archivos con 129 pruebas aprobadas. Cubren lógica existente. Las pruebas de interacción, migraciones, privacidad y sincronización descritas arriba forman parte del trabajo pendiente.

```powershell
node_modules/.bin/vitest.cmd run src/lib/planner src/lib/nutrition/realLife.test.ts src/lib/exercise src/lib/skincare src/lib/summary/weekly.test.ts src/features/dashboard/todaySummary.test.ts src/lib/sync/foodMerge.test.ts
```

Ampliar primero los archivos de prueba existentes de cada dominio. Añadir pruebas de integración para los recorridos entre vistas. Antes de publicar, ejecutar la suite completa con `npm test` y la comprobación de tipos con `npm run lint`.

### Recorrido final de aceptación

1. Una persona elige solo cocina y piel. Añade lechuga y tomate, encuentra una receta y envía el ingrediente que falta a Compras.
2. Marca el producto en el supermercado sin conexión, recupera la red y confirma la reposición una vez. La receta pasa a disponible.
3. Prepara dos porciones y registra una. El inventario refleja una preparación y el diario una ingesta. La segunda porción puede registrarse al día siguiente sin descontar ingredientes otra vez.
4. Por la noche completa su rutina desde Hoy. Al abrir Piel y Progreso ve una sola rutina. No aparecen entrenamientos pendientes.
5. Activa movimiento y vincula una caminata. Tras registrarla y corregir su duración, Hoy, Hábitos y Progreso muestran el mismo resultado en otro dispositivo.
