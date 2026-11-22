# Validación plan 002
Estado: **DONE** (2026-11-22). Las pruebas de aislamiento entre cuentas están completas y la evidencia se adjunta en `plans/002-evidence/`. **No** se verificaron, y quedan como pendientes separados al final: RLS desplegado (pendiente 1) y conflicto de sincronización offline (pendiente 2, reproducido y con propuesta en `plans/005-offline-conflicts.md`, sin implementar).
## Entorno
Windows, Node v24.18.0, Next 16.4.6, Chrome estable 157 headless, playwright-core en %TEMP%\pw (no en el proyecto). Datos 100 % ficticios; Supabase falso local (`scripts/account-storage/servers.mjs`), cuentas A y B solo existen ahí.
## Gates
| Gate | Resultado |
|---|---|
| `npx tsc --noEmit --incremental false` | Salida 0 |
| `npm test` | 64 archivos, 501 pruebas aprobadas (incluye las del plan 001) |
| `next build` | Salida 0. Se construyó una copia de las mismas fuentes (comparadas con `diff -r src`, sin diferencias) en un directorio aparte, sin archivos `.env*` y con `NEXT_PUBLIC_SUPABASE_URL=https://fake.supabase.co`. Así ningún otro proceso podía reescribir el build durante la prueba y el bundle no podía contener la URL real (comprobado: 0 chunks con el id del proyecto real). El `.next/` del repositorio no se tocó en esta pasada |
| Navegador, `scripts/account-storage/run.mjs` (S1–S6 + S7 informativo) | **48/48 PASS en dos ejecuciones seguidas** (`browser-run-1.txt`, `browser-run-2.txt`) |
| Control: el mismo script contra `HEAD` = `c8e6ca1` (sin el código de 002) | 14 FAIL antes de abortar (`browser-control-HEAD-c8e6ca1.txt`). Entre ellos: B ve los gustos, el modo sin números, los favoritos y el borrador de A; B sube los gustos de A con su propio token (`POST user_food_preferences as B`); B hereda los valores globales antiguos. Esto muestra que el script detecta la mezcla |
## Cambios en el arnés del navegador en esta pasada
- Contexto con `serviceWorkers: 'block'`. Con el worker activo, algunas lecturas a Supabase fallaban al azar dentro del worker (`net::ERR_FAILED`): Chromium no aplica `ignoreHTTPSErrors` a las peticiones del worker contra el certificado autofirmado del falso. Las pruebas de 002 quedaban así a merced de lecturas que no llegaban. El worker lo cubre el plan 001.
- Todo `*.supabase.co` se resuelve hacia el falso local, y una comprobación final falla ante cualquier petición a otro host de Supabase, cualquier petición no-GET a terceros o cualquier URL con el id de A o B. Terceros contactados, solo GET públicos: fonts.googleapis.com, fonts.gstatic.com y raw.githubusercontent.com (GIF de ejercicios).
- La lista de recetas está ordenada y paginada, así que la comprobación busca por texto antes de afirmar que una receta propia no es visible.
- S2 cambió: la receta de A movida desde la clave antigua se poda cuando B entra, por la poda de claves ajenas de la tercera ampliación. Ahora se comprueba que no queda en el dispositivo mientras B está conectada.
- S6 arranca con el perfil remoto limpio. S1 dejaba activado en remoto el modo sin números de A, que oculta la calculadora.
- Corregido el sembrado de S6: la hora de la primera comida se guarda como JSON, igual que la escribe la app.

## Rutas de mezcla confirmadas y corregidas (alcance ampliado)
1. `recipesService`: favoritos/etiquetas (`cycle_sync_local_recipe_state`) se leían con una clave global también para usuarias con sesión, así que B veía los favoritos de A en recetas del catálogo sin estado remoto. Corregido: clave por cuenta.
2. `recipesService`: recetas propias guardadas localmente cuando falla el servidor (`cycle_sync_local_custom_recipes`, con `ownerId` de A) iban a una lista global que el catálogo mostraba a B, a invitada y a cualquiera en el camino de error. Corregido: lista por cuenta y por invitada. Las recetas con dueño conocido (`'guest'` o UUID) se mueven a su dueño; las sin dueño y el mapa de favoritos antiguo se eliminan (`migrateLegacyRecipes`).
3. `RoutineBuilder`: el borrador (nombre, ejercicios, objetivo) usaba una clave global y se mostraba a la siguiente cuenta. Corregido: clave por cuenta, se monta con `key` por identidad tras `authReady`, y `save` no inserta si la sesión ya no es la del formulario. El borrador global antiguo se elimina.
4. `useRecipes` conservaba la lista de A al cambiar de cuenta sin desmontar y aceptaba respuestas tardías. Corregido: recarga por identidad, descarte de respuestas de cargas anteriores, escrituras de cierres obsoletos ignoradas.
5. Cierres obsoletos (`setFood`, `setConfigured`, `save`) de A podían escribir el estado de B en la clave de A tras el cambio. Corregido con una referencia de "dueña en pantalla" en cada hook.
6. Regresión mía corregida durante la ampliación: al reescribir `useFoodPreferences` dejé de subir la copia local propia cuando no hay copia remota. Restaurado solo si la lectura remota tuvo éxito (nunca ante error) y subiendo como la dueña de la clave.
## Pruebas unitarias nuevas (Node, sin DOM)
`src/test/hookHarness.ts` es un sustituto mínimo de React (useState/useEffect/useRef/useMemo/useSyncExternalStore) para ejecutar los hooks reales en Vitest sin jsdom; no modela StrictMode ni render concurrente. `src/test/fakeSupabase.ts` registra cada escritura con la sesión vigente (`foreignWrites`). Se comprobó que las pruebas detectan regresiones: quitar el guard `cancelled` en `useFoodPreferences` y el guard `live` en `useBodyProfile.save` hace fallar una prueba cada uno; volver a una clave global de favoritos en `recipesService` hace fallar la de A/B.
- `src/hooks/accountScopedHooks.test.ts` (21): `useFoodPreferences`, `useDisplayPrefs`, `useBodyProfile`, `useConfiguredSymptoms`. Respuesta remota de A que llega tarde tras pasar a B, cambio de identidad sin desmontaje con guardado pendiente, cierre obsoleto, cierre de sesión desde otra pestaña (sesión nula + limpieza + evento `storage`), error de lectura sin subida, clave global antigua eliminada, guardado propio sin conexión que se sube, invitada separada y conservada.
- `src/hooks/useRecipes.test.ts` (5): cambio sin desmontaje, respuesta tardía de A, `toggleFavorite` obsoleto, cierre desde otra pestaña, espera a `authReady`.
- `src/services/recipesService.test.ts` (8), `src/services/foodPreferencesService.test.ts` (7), `src/lib/privacy/userStorage.test.ts`, `src/features/health/components/routineDraft.test.ts` (5), `src/lib/signOut.test.ts` (con fake-indexeddb: la limpieza por expiración/otra pestaña conserva filas sin sincronizar y claves de invitada).
## Navegador A→B, legado, otra pestaña y offline (S1–S5; incluidos en las ejecuciones finales de 48/48)
Se verifica lo mostrado (DOM), el almacenamiento local y cada petición REST registrada por el servidor falso (`db.log`, con la cuenta que firmó la petición).
| Escenario | Resultado |
|---|---|
| S1: A guarda gusto (Pollo), "modo sin números", favorito, síntomas, borrador; cierra sesión en la UI; entra B | PASS ×16. Las escrituras de A salen firmadas por A. Tras cerrar sesión no queda ninguna clave `cs:u:` (se conserva `language`). B no ve gustos, ajuste, favoritos, síntomas ni borrador de A, tampoco tras recargar; ningún valor local de B menciona a A; B no escribe en `user_food_preferences`, `cycle_config` ni `user_recipes`; sus lecturas son solo de su `user_id` |
| S2: claves globales antiguas (gustos, síntomas, ajuste, borrador, recetas con dueños `guest`/A/sin dueño, favoritos) y B entra | PASS ×10. B no ve nada, las claves antiguas desaparecen, la receta de invitada pasa a `cs:g:`; la de A no queda en el dispositivo mientras B está conectada; la sin dueña se descarta; B no sube nada. Tras salir, `cs:g:` sobrevive y la invitada encuentra su receta (búsqueda por texto) pero no la de A |
| S3: lectura de A retenida en el servidor, A sale, B entra y luego se libera la respuesta | PASS ×3. B no muestra datos de A, sin datos de A en su almacenamiento, sin escritura de B |
| S4: dos pestañas, A edita y la otra pestaña cierra sesión | PASS ×4. La pestaña 1 va a /login, no queda clave de A tras el temporizador, no hay escritura anónima ni de otra cuenta (la edición pendiente se descarta con la salida) |
| S5: offline | PASS ×4. Sin conexión la edición de A se ve y se guarda en local sin ninguna petición; al volver la red y recargar sigue visible y se sube como A. Con una entrada sin sincronizar en Dexie, cerrar sesión pregunta, y al cancelar se conservan la entrada y las claves de A |
Comando: `PW=<playwright-core/index.mjs> CERT_DIR=<dir key.pem+cert.pem> CHROME=<chrome.exe> UPSTREAM_PORT=3005 node scripts/account-storage/run.mjs` con el build y `next start -p 3005` descritos en el encabezado del script.
## Límites de lo verificado
- Control en navegador hecho contra `c8e6ca1` (ver Gates): falla donde se esperaba.
- El cambio de identidad sin desmontaje lo cubren las pruebas unitarias con el sustituto de React. En navegador solo lo cubre la parte "pestaña montada" de S6, en la que otra pestaña entra como B.
- Con un Supabase real, RLS y los proveedores de autenticación no se probaron. Otro navegador distinto de Chromium no se probó.
- La edición pendiente de A se descarta si otra pestaña cierra sesión antes de que venza el temporizador (es el comportamiento buscado).
- Las recetas propias guardadas solo en local no se muestran a una usuaria con sesión cuando la lectura remota funciona. Este comportamiento ya existía antes del plan.
- Solo se probó Chromium, con el service worker bloqueado en las pruebas de 002.
## Tercera ampliación: peso, altura, comidas, onboarding y consumidores pendientes
### Rutas de mezcla confirmadas por lectura de código y corregidas
| Dato | Antes | Ahora |
|---|---|---|
| Peso, altura, comidas por día, hora de la primera comida (`Nutrition.tsx`) | Claves globales `cycle_sync_*` leídas al montar por cualquier cuenta | `nutritionLocal.ts`: claves `cs:u:<id>:…`, la invitada no guarda nada (como antes). `Nutrition` espera `authReady` y se remonta por cuenta (refs de "ya prellenado" y temporizadores incluidos) |
| Respuestas del cuestionario (`onboarding.ts`, `profileStore`, `useOnboardingAnswers`, `/archetype`) | Clave global `cs_onboarding_answers`; el store se leía una sola vez y solo `SIGNED_OUT` lo reiniciaba, así que B heredaba las respuestas de A en memoria y en disco | Clave por cuenta o invitada; el store registra su dueña (`owner`) y se recarga cuando cambia la cuenta aunque no haya `SIGNED_OUT`; la respuesta remota tardía se descarta; los hooks devuelven `{}` mientras la dueña no coincide (ni un solo render con datos de A) |
| Recordatorios de medicación (`useMedicationReminders`) | Temporizadores creados para A seguían vivos tras cambiar de cuenta y podían mostrar la notificación con el nombre del medicamento de A a B | Efecto por cuenta tras `authReady`; al cambiar de cuenta o salir se cancelan; las marcas `med-notified:` se borran al salir y al entrar otra cuenta |
| Omisión del cuestionario SCOFF (`WellbeingCheck`) | Fecha global: B no veía su recordatorio si A lo había omitido; el componente no se reiniciaba | Clave por cuenta, componente remontado por cuenta (`AccountScope`), carga y guardado comprueban que la sesión sea la de la pantalla |
| Aviso "¿ha cambiado algo?" (`ProfileNudge`) | Posposición global compartida | Clave por cuenta, remontado por cuenta |
| Sesión de entrenamiento en curso (`ProgramsExplorer`, sessionStorage) | Clave global en la pestaña; un cambio de cuenta sin recargar mostraba el entrenamiento de A | Clave por cuenta y remontado por cuenta |
| Revisado sin cambio | `DashTabs` (última pestaña elegida: preferencia de interfaz, no dato personal), `theme`, `language`, PIN del dispositivo | Se mantienen como ajustes del dispositivo |
### Sesión terminada sin `SIGNED_OUT`
- `ensureProfileLoaded(userId)` es el punto común al resolverse la sesión (todas las pantallas autenticadas lo llaman vía `useOnboardingAnswers`/`useProfileLoaded`, y el layout en `SIGNED_IN`). Cuando hay una cuenta, borra las claves de cualquier otra cuenta (`pruneOtherAccountKeys`: `cs:u:` ajenas, `cyclesync.bodyGoals.` ajenas, `med-notified:`) y las claves globales antiguas.
- Si no hay sesión (arranque offline o token caducado) no se borra nada de la cuenta: así una edición propia sin enviar sobrevive a un arranque sin red. Esas claves siguen sin leerse porque toda lectura va por el namespace de la cuenta activa.
- Legado: las claves globales de peso, altura, comidas, cuestionario, aviso y SCOFF son de dueña desconocida. Se eliminan al cargar y al salir, nunca se asignan ni se suben. La usuaria verá los valores de su cuenta remota (altura, comidas y cuestionario están en `cycle_config`; el peso sale de su último registro) o los valores por defecto.
### Pruebas automatizadas nuevas
- `src/hooks/identityScopedStores.test.ts` (11): cuestionario sin `SIGNED_OUT` (comprueba que ningún render muestra las respuestas de A), respuesta remota tardía, legado eliminado, claves ajenas podadas, invitada conservada y sin subida, guardado como A, arranque sin sesión que no borra claves propias; recordatorios: control A, temporizador de A cancelado al entrar B (B recibe solo los suyos), ninguno tras salir.
- `src/features/health/nutritionLocal.test.ts` (3) y casos nuevos en `userStorage.test.ts` (poda por cuenta, legado de peso/altura/comidas/onboarding).
- Las pruebas de cambio de identidad sin desmontaje de la segunda ampliación se conservan (`accountScopedHooks.test.ts`, `useRecipes.test.ts`).
- Mutaciones comprobadas: quitar las dependencias `[authReady, userId]` de `useMedicationReminders` hace fallar 2 pruebas; ignorar el cambio de dueña en `ensureProfileLoaded` hace fallar 2; devolver las respuestas sin comprobar la dueña en `useOnboardingAnswers` hace fallar 1.
### Navegador: S6, sesión terminada sin `SIGNED_OUT` (ejecutado, PASS)
Siembra de A: peso 83, altura 171, 3 comidas, 07:30, cuestionario PMOS, aviso pospuesto, SCOFF omitido, objetivo corporal y marca de recordatorio, más las claves globales antiguas. Después se borran las cookies de sesión sin pasar por la salida, así que no hay `SIGNED_OUT`, y entra B. Resultados:
- Control: A ve sus valores (83, 171, 3 comidas, 07:30, "Enfoque: PMOS").
- Las claves de A siguen en disco cuando llega B: 10 claves.
- B ve los valores por defecto (65 kg, altura vacía, 4 comidas, 08:00, sin enfoque PMOS) y su cuestionario no parte de las respuestas de A.
- Al entrar B se borran las claves de A y las globales antiguas. La clave de invitada se conserva.
- Tras recargar, B sigue viendo los valores por defecto. B no sube nada con valores ni con el id de A.
- Pestaña de A montada mientras otra pestaña entra como B: el chip de A desaparece, el guardado pendiente de A no sale como B, y la pestaña abierta muestra los valores por defecto de B sin claves de A.
### Incidente de la pasada anterior
Un intento de inicio de sesión de la cuenta ficticia `a@test.local` llegó al proyecto alojado porque otro proceso regeneró `.next/` con `.env.local`. Respondió 400 y no se escribió nada. Esta pasada usó un build aislado sin `.env*` y bloqueó por DNS todo `*.supabase.co`. La comprobación final de hosts lo confirma en ambas ejecuciones.

## Pendiente separado 1: verificación de RLS desplegado
Estado: no verificado. Solo se leyeron migraciones: `user_food_preferences` y `cycle_config` tienen políticas `auth.uid() = user_id` (USING y WITH CHECK), `recipes` limita lectura a catálogo o `owner_id = auth.uid()`. No se comprobó que esas sean las políticas desplegadas, ni `user_recipes`, `wellbeing_checks`, `medications`, `medication_logs`.
Pasos de reproducción (solo en un proyecto de prueba o rama de Supabase, nunca en producción sin autorización expresa):
1. Crear dos usuarias de prueba A y B y obtener sus tokens.
2. Con el token de A, insertar una fila en cada tabla anterior. Con el token de B: `select` filtrando por `user_id = A` (esperado: 0 filas), `upsert` con `user_id = A` (esperado: error de política), `update`/`delete` por id de la fila de A (esperado: 0 filas afectadas).
3. Repetir sin token (rol `anon`): esperado 0 filas y escrituras rechazadas.
4. Listar las políticas reales con `select * from pg_policies where schemaname = 'public'` y compararlas con las migraciones.
Criterio de resolución: todas las expectativas anteriores se cumplen en el entorno desplegado y `pg_policies` coincide con las migraciones; el resultado (fecha, proyecto, tablas) se registra aquí. Hasta entonces el aislamiento del plan 002 se considera solo del lado del navegador.

## Pendiente separado 2: conflicto de sincronización offline (reproducido, no resuelto)
Estado: **no verificado como resuelto**. La pérdida de datos se reprodujo en navegador (S7, informativo, no cuenta en 48/48). La propuesta está en `plans/005-offline-conflicts.md` y no está implementada.
Reproducción (Supabase falso, datos ficticios; el mismo resultado en las dos ejecuciones):
1. A, con red, marca "Pollo" como me gusta. Copia remota: `["pollo"]`.
2. Sin red (`ctx.setOffline(true)`), A marca "Res". Pantalla: 2 gustos. Local `cs:u:<A>:food_preferences`: `["pollo","res"]`. La subida diferida falla con `Failed to fetch` y no se reintenta.
3. Vuelve la red y A abre otra vez la página. Pantalla: 1 gusto. Local: `["pollo"]`. Remota: `["pollo"]`. "Res" se pierde sin aviso.
Lectura del código: el mismo patrón ("si hay copia remota, sustituye a la local") está en `useDisplayPrefs` y en `useBodyProfile` (altura, comidas, objetivos), y `persistOnboardingAnswers` no reintenta. Solo S7 se ejecutó; los otros tres casos no se reprodujeron en navegador.
Criterio de resolución: S7 pasa a ser una comprobación obligatoria con resultado "Pollo y Res conservados, subidos firmados por A". Además, una edición en conflicto real (otro dispositivo cambió el mismo dato) se muestra a la usuaria en lugar de descartarse. Todo ello sin subir nunca datos de otra cuenta y sin que las pruebas de 002 dejen de pasar.
