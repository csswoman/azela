# Plan 001: Evitar copias de salud en la caché automática y purgar las existentes

> Instrucciones para quien ejecute: leer todo el documento, implementar únicamente su alcance y registrar resultados reales. No marcar DONE sin cumplir los criterios. Este documento es un plan; no contiene cambios implementados.

## Estado y contexto de ejecución

- Prioridad: P1. Esfuerzo: M (1-2 días). Riesgo del cambio: MED: puede afectar disponibilidad offline.
- Dependencias: ninguna.
- Categoría: seguridad y privacidad.
- Preparado el 2026-11-22, commit `9a461d7`, sobre el árbol de trabajo observado.
- Repositorio: `D:/proyectos/cycle-sync`. Ejecutar todos los comandos desde esa carpeta.
- Rama sugerida: `codex/privacy-001`. Mensajes como `fix(privacy): ...`, siguiendo el historial. No publicar, hacer push ni mezclar trabajo ajeno.
- Hay cambios previos ajenos en README.md, middleware.ts (eliminado), autenticación, src/lib/supabase/server.ts y src/proxy*. No restaurarlos, sobrescribirlos ni incluirlos en commits de este plan.
- Antes de empezar: `git status --short` y `git diff --stat 9a461d7..HEAD -- src/app/sw.ts src/lib/signOut.ts src/features/setup/PrivacySettings.tsx`. También comparar el diff sin commit y los extractos de este documento: el SHA no registra el trabajo pendiente.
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

El borrado de IndexedDB no borra CacheStorage. Una respuesta GET de salud puede sobrevivir al cierre de sesión y recuperarse cuando falla la red. La persistencia se confirma por lectura estática; el cruce A/B aún no se reprodujo en navegador. El objetivo es que solo recursos públicos entren en la caché automática, manteniendo los registros offline explícitos de Dexie.

## Estado actual y convenciones

- `src/app/sw.ts:21`: `runtimeCaching: defaultCache,`.
- `node_modules/@serwist/turbopack/src/index.worker.ts:192` define GET /api/* NetworkFirst, caché apis, hasta 24 h; cerca de :257 existe cross-origin NetworkFirst, hasta 1 h. En desarrollo esas reglas difieren: validar con build de producción.
- `node_modules/serwist/src/lib/strategies/plugins/cacheOkAndOpaquePlugin.ts:20` acepta respuestas 200/0 sin comprobar no-store.
- `src/lib/signOut.ts:27`:
  `await Promise.all(db.tables.map((t) => t.clear())).catch(() => undefined);`
  y después `clearPersonalStorage();`; no elimina CacheStorage.
- `src/features/setup/PrivacySettings.tsx:97` limpia localStorage, sessionStorage y Dexie al borrar cuenta, sin limpiar cachés.
- `src/app/api/health/summary/route.ts` responde con no-store, insuficiente contra el SW actual.
- Mantener helpers TypeScript pequeños y pruebas describe/it/expect como `src/lib/privacy/export.test.ts`; simular CacheStorage con vi.stubGlobal y restaurar globals, sin añadir librerías.

## Alcance

Modificar solo src/app/sw.ts, src/lib/signOut.ts, src/features/setup/PrivacySettings.tsx; crear src/lib/privacy/cache.ts, cache.test.ts, src/lib/privacy/runtimeCaching.ts y runtimeCaching.test.ts. Actualizar plans/README.md y registrar prueba de navegador en plans/001-validation.md.
Fuera: autenticación, SQL/RLS, sincronización de Dexie, datos reales, dependencias, deploy. Las nuevas reglas de caché pueden usar el helper runtimeCaching.ts sin importar módulos de navegador en el servidor.

## Pasos

1. Crear una política de SW explícita: GET /api/*, autenticación, todos los endpoints Supabase y storage privado deben usar NetworkOnly antes de cualquier regla general. Preferir sustituir defaultCache por una lista permitida de estáticos públicos; no dejar un catch-all cross-origin ni cachear imágenes HTTPS arbitrarias, HTML autenticado o RSC. Mantener fallback /~offline y recursos estáticos necesarios. El matcher debe clasificar URL, método y destino; no usar solo extensión .jpg, porque también hay fotos privadas. No confiar en no-store como único mecanismo.
   **Verificar:** `npm test -- src/lib/privacy/runtimeCaching.test.ts` → aprobar casos /api/health/summary con misma URL para A/B, /api/health/token, auth callback, Supabase REST y storage firmado, URL privada con .jpg, RSC/navegación y estáticos públicos; afirmar la estrategia efectiva, no solo un array de expresiones.
2. Crear purga idempotente de cachés privadas heredadas y de cualquier contenedor general que antes pudiera alojar datos: apis, cross-origin, others, páginas/RSC y caché de imágenes correspondiente a la versión instalada. Inventariar nombres reales; no inventar prefijos. No vaciar IndexedDB. En activación, esperar la purga con waitUntil y usar nombres versionados para las cachés públicas nuevas. Conservar precache público seguro y no reutilizar contenedores viejos. La política nueva también debe impedir que solicitudes en vuelo del worker anterior repueblen una caché que se consulte después.
   **Verificar:** `npm test -- src/lib/privacy/cache.test.ts src/lib/privacy/runtimeCaching.test.ts` → purga repetible, cachés heredadas desaparecen, recursos públicos nuevos siguen disponibles, errores de borrado se propagan.
3. Reutilizar la purga al salir, ante limpieza de sesión implícita mediante clearSyncedLocalData y tras borrar cuenta. Coordinar orden con auth.signOut y operaciones en vuelo; no borrar el cliente Supabase antes de terminar la salida. Si falla la limpieza, no presentar “dispositivo limpio”; mantener un resultado de error seguro y reintento. Preservar confirmación de registros pendientes y no confundir eliminación remota exitosa con fallo local: mensaje “cuenta eliminada, limpieza local pendiente” cuando corresponda.
   **Verificar:** `npm test -- src/lib/privacy/cache.test.ts` → caminos sin CacheStorage, fallo de delete, reintento y simulación de salida/borrado no informan limpieza exitosa cuando falla.
4. Ejecutar todos los gates comunes y prueba en navegador de producción con cuentas sintéticas A y B. `npm run build`, luego `npm start` en terminal separada. Abrir A, consultar salud y foto, salir, entrar B y simular fallo de red con la misma URL de summary; B nunca debe ver respuesta de A. Repetir borrar cuenta y activar actualización sobre cachés antiguas sembradas. En DevTools ejecutar `await caches.keys()` e inspeccionar entradas: cero API de salud, objetos privados y datos de A en caches reutilizables. Verificar shell público y Dexie por usuario offline.
   **Verificar:** guardar en plans/001-validation.md comandos, versiones, nombres de caché y resultados de las tres pruebas; sin identificadores ni capturas de datos reales. No afirmar E2E si solo se inspeccionaron matchers.

## Criterios de aceptación

- [ ] Tipos, pruebas específicas, suite completa y build pasan.
- [ ] Purga y política tienen regresiones que fallaban con el comportamiento anterior.
- [ ] Las pruebas reales A/B, borrado y actualización constan con PASS; si no hay navegador disponible, conservar estado pendiente.
- [ ] Sin modificaciones fuera del alcance y del trabajo previo.
- [ ] Índice actualizado con evidencia, sin marcar otros planes como completados.

## STOP y mantenimiento

Detenerse si las reglas/nombres de Serwist difieren de los descritos, si el shell depende de contenido privado precacheado, si hay dos fallos consecutivos sin resolver o si se necesita ampliar el alcance. No “arreglar” el problema deshabilitando la PWA completa. Revisar nuevos endpoints y hosts contra la lista permitida; no volver a adoptar defaultCache sin evaluar contenido privado.

