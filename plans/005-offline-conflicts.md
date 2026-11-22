# Propuesta 005: conservar ediciones sin conexión y mostrar los conflictos
> Estado: decisiones aprobadas e implementado para gustos de comida, modo sin números, perfil corporal y cuestionario (ver "Decisiones" al final y `plans/README.md`). El cambio de esquema (`20261130000000_server_set_updated_at.sql`) se probó solo en Postgres local; no se ha aplicado al proyecto alojado.
## Problema reproducido
Ver `plans/002-validation.md`, "Pendiente separado 2", y S7 en `plans/002-evidence/browser-run-*.txt`. Una edición hecha sin conexión se guarda en local, su subida falla y no se reintenta. En la siguiente carga, la copia remota (más antigua) sustituye a la local sin avisar. Pasó con los gustos de comida (`useFoodPreferences`). El código muestra el mismo patrón en:
| Dato | Dónde | Copia local | Remota |
|---|---|---|---|
| Gustos, evitados, sol, actividad | `useFoodPreferences`, `foodPreferencesService` | `cs:u:<id>:food_preferences` | `user_food_preferences` |
| Modo sin números | `useDisplayPrefs` | `cs:u:<id>:display_prefs` | `cycle_config.display_prefs` |
| Altura, peso inicial, comidas, objetivos | `useBodyProfile`, `nutritionLocal` | `cs:u:<id>:…`, `cyclesync.bodyGoals.<id>` | `cycle_config` |
| Cuestionario | `profileStore` | `cs:u:<id>:onboarding_answers` | `cycle_config.onboarding_answers` |
Fuera de alcance: los registros clínicos de Dexie (`dailyLogs`, `pcosEntries`…), que ya tienen cola `synced:false` y confirmación al salir.
## Propuesta
### 1. Copia local con estado de sincronización
Cada dato de la tabla se guarda en local como un sobre:
```
{ owner, value, base, baseAt, dirty, editedAt }
```
- `owner`: UUID de la cuenta. El sobre solo se lee, se envía o se borra para esa cuenta, igual que en 002.
- `base`: la última copia remota confirmada, y `baseAt` su `updated_at`.
- `dirty`: hay una edición local sin confirmar.
Al editar se escribe `dirty: true`. Cuando el servidor confirma, se guarda `base = value`, `baseAt` con el valor devuelto y `dirty: false`. Si la subida falla, el sobre se queda en `dirty` y la edición no se pierde.
### 2. Reintento ligado a la dueña
Se reintenta en el evento `online`, al volver la pestaña a primer plano y en cada carga. Antes de enviar se comprueba que la sesión sigue siendo `owner`, como hace 002. Si no lo es, no se envía nada y el sobre se conserva hasta que su dueña vuelva o hasta que se salga del dispositivo. La salida de sesión suma los sobres `dirty` al recuento de "registros sin sincronizar" y usa la confirmación que ya existe.
### 3. Regla al cargar
| Local | Remota | Acción |
|---|---|---|
| no `dirty` | cualquiera | Se acepta la remota (comportamiento actual) |
| `dirty` | `updated_at == baseAt` (nadie más la cambió) | Se sube la local, sin conflicto |
| `dirty` | `updated_at != baseAt` y la mezcla de tres vías no choca | Se mezcla automáticamente (ver 4) y se sube el resultado |
| `dirty` | cambiada y los dos lados tocan el mismo campo de forma distinta | **Conflicto visible** (ver 5); no se sube ni se descarta nada hasta que la usuaria elige |
| `dirty` | error de lectura | Se mantiene la local y se reintenta; nunca cuenta como "no hay copia remota" |
### 4. Mezcla de tres vías (base, local, remota)
- Listas (`likes`, `avoid`, `focusHabits`): se aplica el cambio de cada lado respecto de `base`, alimento por alimento. Solo hay conflicto si un mismo alimento quedó en estados distintos (por ejemplo, "me gusta" en un lado y "evito" en el otro).
- Valores simples (sol, actividad, modo sin números, altura, comidas, hora, objetivo de peso): hay conflicto si los dos lados lo cambiaron a valores distintos. Si solo cambió un lado, gana ese lado.
- Cuestionario: se trata como un único valor. Cualquier cambio en los dos lados es un conflicto, porque las respuestas dependen unas de otras.
### 5. Interfaz
- Mientras haya un sobre `dirty`, la sección muestra un indicador discreto "Sin sincronizar", y "Sincronizado" cuando se confirma. El texto sigue las reglas de copia de `PRODUCT.md`.
- Ante un conflicto aparece un aviso no bloqueante en la sección afectada (Mis gustos, Configuración, Mi progreso, cuestionario). Lista los campos en conflicto con los dos valores, "En este dispositivo" y "Guardado en tu cuenta", y ofrece dos acciones: "Mantener los de este dispositivo" y "Usar los guardados". Una fecha relativa acompaña cada lado.
- No se elige por la usuaria por tiempo de espera ni al cerrar el aviso. El conflicto sigue abierto hasta que lo resuelve.
### 6. Escritura condicional en el servidor
Para que dos dispositivos no se pisen entre la lectura y la escritura:
- Hay que actualizar con condición sobre `updated_at = baseAt` (PostgREST `update…eq('updated_at', baseAt)`, o una función RPC). Si afecta 0 filas, se relee y se vuelve a aplicar la regla 3.
- `updated_at` debe fijarlo el servidor (trigger `set updated_at = now()`), no el cliente, para que la comparación sea fiable. Requiere una migración en `user_food_preferences` y `cycle_config`, que se probaría en local o en una rama, nunca directamente en el proyecto alojado.
- RLS sigue siendo la protección real entre cuentas. Su verificación es el pendiente 1 de 002 y esta propuesta no la sustituye.
## Pruebas que la cerrarían
- S7 pasa de informativo a obligatorio: tras los pasos 1–3 quedan "Pollo" y "Res", subidos firmados por A, sin aviso de conflicto.
- S8, conflicto real: con la edición de A sin conexión pendiente, otro dispositivo de A guarda "Pollo = evito". Al volver la red aparece el aviso con los dos valores, no se sube nada hasta elegir, y cada opción produce el resultado esperado.
- Unitarias de la mezcla de tres vías (listas y valores simples) y de la regla 3, con el arnés de hooks de 002. También el caso de reintento tras cambio de cuenta: el sobre de A no se envía como B y sigue intacto.
- Todas las pruebas de 002 siguen pasando (48/48 en navegador y la suite).
## Decisiones
1. Mezcla automática cuando no hay choque; si los dos lados cambiaron el mismo campo, conflicto visible.
2. Migración del trigger `updated_at` aprobada, probada primero en Postgres local. Aplicarla al proyecto alojado necesita orden explícita y debe hacerse antes de publicar el cliente.
3. Al cerrar sesión, los sobres sin sincronizar suman al recuento de la confirmación actual y se descartan si se confirma, como en 002.
4. El cuestionario entra y se trata como un solo valor: cualquier cambio en los dos lados es un conflicto.

## Verificación
- 575 pruebas, `tsc` y `next build` sin errores.
- Navegador con Supabase falso: 60/60 PASS dos veces (`005-evidence/`). Cubre solo los gustos de comida (S7 y S8). Modo sin números, perfil corporal y cuestionario quedan cubiertos por pruebas de hooks y del motor, sin navegador.
