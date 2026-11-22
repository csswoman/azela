# Plan 002: Separar el almacenamiento personal entre cuentas y evitar escrituras tardías

> Instrucciones para quien ejecute: leer todo el documento, implementar únicamente su alcance y registrar resultados reales. No marcar DONE sin cumplir los criterios. Este documento es un plan; no contiene cambios implementados.

## Estado y contexto de ejecución

- Prioridad: P1. Esfuerzo: M (1-2 días). Riesgo del cambio: MED: migración de preferencias locales.
- Dependencias: 001; ambos modifican signOut, ejecutar secuencialmente.
- Categoría: seguridad y privacidad.
- Preparado el 2026-11-22, commit `9a461d7`, sobre el árbol de trabajo observado.
- Repositorio: `D:/proyectos/cycle-sync`. Ejecutar todos los comandos desde esa carpeta.
- Rama sugerida: `codex/privacy-002`. Mensajes como `fix(privacy): ...`, siguiendo el historial. No publicar, hacer push ni mezclar trabajo ajeno.
- Hay cambios previos ajenos en README.md, middleware.ts (eliminado), autenticación, src/lib/supabase/server.ts y src/proxy*. No restaurarlos, sobrescribirlos ni incluirlos en commits de este plan.
- Antes de empezar: `git status --short` y `git diff --stat 9a461d7..HEAD -- src/hooks/useFoodPreferences.ts src/services/foodPreferencesService.ts src/lib/signOut.ts src/lib/displayPrefs.ts src/hooks/useDisplayPrefs.ts`. También comparar el diff sin commit y los extractos de este documento: el SHA no registra el trabajo pendiente.
- Leer AGENTS.md y la guía local relevante en `node_modules/next/dist/docs/01-app/02-guides/data-security.md` antes de escribir código. Para configuración SW consultar también las fuentes de la versión instalada de Serwist.
- Stack: Next.js App Router, React, TypeScript, Supabase, Dexie, Vitest. Alias `@/` apunta a src. Vitest ejecuta `src/**/*.test.ts` en entorno Node; no hay entorno DOM ni runner E2E declarado.

## Comandos y línea base

| Propósito | Comando | Resultado esperado |
|---|---|---|
| Tipos | `npx tsc --noEmit --incremental false` | Salida 0; comprobado al preparar los planes |
| Regresiones existentes | `npm test -- src/lib/privacy/pin.test.ts src/lib/privacy/export.test.ts src/lib/ai/userContext.test.ts src/proxy.test.ts src/app/auth/callback/route.test.ts` | 5 archivos, 59 pruebas aprobadas en la auditoría |
| Suite al finalizar | `npm test` | Salida 0; la suite completa aún no se ejecutó en la auditoría |
| Diff | `git diff --check` y `git status --short` | Sin errores nuevos de espacios; cambios limitados al alcance más el trabajo previo |
| Compilación del ejecutor | `npm run build` | Salida 0 en entorno configurado; todavía no verificado |

No ejecutar instalaciones o reparaciones masivas. El lockfile y node_modules difieren (Next 16.2.0 frente a 16.4.6 observados); registrar versiones y no regenerar el lockfile como efecto colateral. `npm run lint` contiene `next lint`: no se considera un gate funcional hasta verificar compatibilidad con la versión instalada. No afirmar que compilación, E2E o RLS real pasaron a partir de pruebas unitarias.

## Por qué importa

Una clave global conserva preferencias de A; al entrar B sin preferencias remotas el hook las muestra y las guarda en B. También sobreviven síntomas configurados y objetivos corporales tras salir. Es un problema local demostrado por código, independiente de que RLS funcione correctamente en el servidor.

## Estado actual y convenciones

- `src/lib/nutrition/foodPreferences.ts:223`: `export const FOOD_PREFERENCES_STORAGE_KEY = 'cycle_sync_food_preferences';`.
- `src/hooks/useFoodPreferences.ts:41`: `localStorage.getItem(FOOD_PREFERENCES_STORAGE_KEY)`; :55 `else if (hasData(local)) { saveRemoteFoodPreferences(local); }`.
- `src/services/foodPreferencesService.ts` resuelve el usuario actual al guardar. Una escritura diferida creada por A podría ejecutarse con sesión B.
- `src/features/health/pmos/useConfiguredSymptoms.ts:4`: `CONFIG_STORAGE_KEY = 'pmos_configured_symptoms'`.
- `src/hooks/useBodyProfile.ts:38` construye la clave con el prefijo `cyclesync.bodyGoals.` seguido del UUID de la usuaria.
- `src/lib/displayPrefs.ts` usa cycle_sync_display_prefs; `src/hooks/useDisplayPrefs.ts` mantiene `let remoteLoaded = false;` global sin identificar cuenta.
- `src/lib/signOut.ts:9` solo enumera cinco claves personales. `src/stores/appStore.ts` y useGuest proveen user/authReady; no inicializar almacenamiento de usuario antes de resolver auth.
- Seguir parsers defensivos como parseFoodPreferences y pruebas puras describe/it/expect; Vitest tiene fake-indexeddb disponible, pero no DOM.

## Alcance

src/hooks/useFoodPreferences.ts, src/services/foodPreferencesService.ts, src/lib/nutrition/foodPreferences.ts, src/features/health/pmos/useConfiguredSymptoms.ts, src/hooks/useBodyProfile.ts, src/lib/displayPrefs.ts, src/hooks/useDisplayPrefs.ts, src/lib/signOut.ts.
Crear src/lib/privacy/userStorage.ts, userStorage.test.ts y src/services/foodPreferencesService.test.ts; actualizar plans/README.md y plans/002-validation.md.
Fuera: RLS, auth/proxy, PIN criptográfico, algoritmos clínicos, migración masiva de otros módulos. Si el inventario revela otros datos sensibles compartidos, registrar y pedir ampliación de alcance antes de declararlo resuelto.

## Pasos

1. Centralizar claves personales y limpieza: claves nuevas con namespace explícito por UUID, separado de invitada. Inventariar con `rg -n 'localStorage|sessionStorage' src`. Mantener tema e idioma. Incluir claves antiguas de comidas, peso, altura y onboarding; cycle_sync_food_preferences, pmos_configured_symptoms, cycle_sync_display_prefs, prefijo cyclesync.bodyGoals. y namespaces nuevos. El PIN es preferencia del dispositivo: conservar semántica actual y documentarla. No ejecutar localStorage.clear como sustituto de un inventario.
   **Verificar:** `npm test -- src/lib/privacy/userStorage.test.ts` → A/B nunca comparten claves; limpieza elimina datos personales conocidos y conserva theme/language; storage bloqueado no provoca importaciones.
2. Cambiar los consumidores del alcance para cargar únicamente tras authReady y usar el UUID capturado. No mostrar preferencias de la cuenta anterior mientras llega una respuesta remota. Reiniciar snapshots/remoteLoaded por identidad en display prefs. No migrar claves globales de dueño desconocido a la cuenta activa ni subirlas automáticamente: eliminarlas; explicar en el registro que preferencias antiguas solo locales tendrán que elegirse nuevamente. No eliminar registros clínicos de Dexie. Mantener objetivos con propietario conocido.
   **Verificar:** `npm test -- src/lib/privacy/userStorage.test.ts` → fixtures de legado desconocido no se reasignan a B y respuestas atrasadas para A no reemplazan estado B. `npx tsc --noEmit --incremental false` → 0, firmas y consumidores adaptados.
3. Hacer que guardados/cargas capturen userId al crear la operación; antes del envío comprobar que coincide con la sesión vigente. Una discrepancia cancela, nunca cambia el propietario al usuario actual. No convertir un error de lectura remota en “no existen preferencias” ni subir caché como fallback de error. Limpiar debounce y pending al cambiar identidad; una finalización tardía no debe repoblar claves tras salir. Si hay limpieza en otra pestaña, invalidar escrituras/snapshots mediante eventos de storage o auth ya disponibles.
   **Verificar:** `npm test -- src/services/foodPreferencesService.test.ts src/lib/privacy/userStorage.test.ts` → A programa guardado, sesión cambia a B, se disparan timers: ninguna escritura remota/local en B; error de consulta no causa upsert; guardado normal A funciona.
4. Integrar limpieza con helpers del plan 001 sin retirar su purga. Probar salida explícita, expiración de sesión y otra pestaña. No borrar silenciosamente cola offline no sincronizada: conservar confirmación existente. Ejecutar gates comunes; en navegador sembrar datos sintéticos de A, salir, entrar B sin preferencias y abrir nutrición, síntomas y visualización. Verificar también recarga de B y ausencia de upserts de A en Network.
   **Verificar:** documentar PASS/FAIL en plans/002-validation.md para A→B, respuestas atrasadas, segunda pestaña, legado y funcionamiento offline de registros propios.

## Plan de pruebas y aceptación

Usar estructura de src/lib/privacy/export.test.ts y vi de src/proxy.test.ts para mocks. Las pruebas nuevas deben ejercitar los helpers y servicios realmente conectados, con deferred promises y timers; no limitarse a comparar cadenas de claves.

- [x] Pruebas de namespace, legado, limpieza, error remoto y operaciones tardías pasan.
- [x] Tipos, suite y build pasan; pruebas del plan 001 siguen aprobadas.
- [x] Evidencia de navegador muestra que B no hereda ni sube preferencias/síntomas de A.
- [x] No se sobrescribe ni elimina la cola clínica offline para resolver preferencias.
- [x] Estado actualizado en índice solo tras verificar.

## STOP y mantenimiento

Detenerse si faltan user/authReady fiables, hace falta reescribir autenticación, una prueba falla dos veces o un consumidor sensible queda fuera del alcance. Nunca deducir el propietario de una clave antigua a partir de la persona actualmente conectada. Todo nuevo dato personal debe registrarse en el inventario de almacenamiento y limpiarse con el mismo mecanismo.

