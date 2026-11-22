# Plan 004: Hacer verificable y reintentable el borrado de fotos privadas

> Instrucciones para quien ejecute: leer todo el documento, implementar únicamente su alcance y registrar resultados reales. No marcar DONE sin cumplir los criterios. Este documento es un plan; no contiene cambios implementados.

## Estado y contexto de ejecución

- Prioridad: P2. Esfuerzo: M (1 día). Riesgo del cambio: LOW/MED: dos sistemas no comparten transacción.
- Dependencias: 001 para que no sobrevivan copias en CacheStorage.
- Categoría: seguridad y privacidad.
- Preparado el 2026-11-22, commit `9a461d7`, sobre el árbol de trabajo observado.
- Repositorio: `D:/proyectos/cycle-sync`. Ejecutar todos los comandos desde esa carpeta.
- Rama sugerida: `codex/privacy-004`. Mensajes como `fix(privacy): ...`, siguiendo el historial. No publicar, hacer push ni mezclar trabajo ajeno.
- Hay cambios previos ajenos en README.md, middleware.ts (eliminado), autenticación, src/lib/supabase/server.ts y src/proxy*. No restaurarlos, sobrescribirlos ni incluirlos en commits de este plan.
- Antes de empezar: `git status --short` y `git diff --stat 9a461d7..HEAD -- src/features/health/pmos/ProgressPhotos.tsx src/app/api/account/delete/route.ts`. También comparar el diff sin commit y los extractos de este documento: el SHA no registra el trabajo pendiente.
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

La UI elimina una foto de pantalla aunque falle Storage o SQL. Puede quedar una foto íntima sin registro visible para la usuaria. Además, el borrado de cuenta enumera solo 100 avatares, y los cambios de avatar acumulan versiones. El objetivo cubre borrado individual fiable y enumeración completa al eliminar cuenta; no convierte los avatares en privados.

## Estado actual y convenciones

- `src/features/health/pmos/ProgressPhotos.tsx:89`:
  ```ts
  const remove = async (p: Photo) => {
    if (!window.confirm(t.confirmDel)) return;
    await supabase.storage.from(BUCKET).remove([p.path]);
    await supabase.from('progress_photos').delete().eq('id', p.id);
    setPhotos((prev) => prev.filter((x) => x.id !== p.id));
  };
  ```
- El componente tiene confirmación, textos es/en y URLs firmadas por 30 minutos.
- `supabase/migrations/20261116010000_pmos_care_expansion.sql:104` protege progress_photos por user_id; :112-116 protege Storage por primer segmento de carpeta igual a auth.uid().
- `src/app/api/account/delete/route.ts:33` usa `list('', { limit: 100, search: userId })` una sola vez para avatares. removeFolder de fotos de progreso sí pagina antes de borrar.
- La ruta ya comprueba requireUser, borra archivos primero y auth.users al final.
- Supabase normalmente devuelve { error }, no basta try/catch. Seguir tipos explícitos y errores genéricos de las rutas existentes; pruebas de servicio en entorno Node y mocks siguiendo src/app/auth/callback/route.test.ts.

## Alcance

src/features/health/pmos/ProgressPhotos.tsx, src/app/api/account/delete/route.ts.
Crear src/services/progressPhotosService.ts y progressPhotosService.test.ts; src/lib/privacy/deleteAccountFiles.ts y deleteAccountFiles.test.ts; src/app/api/account/delete/route.test.ts.
Actualizar plans/README.md y plans/004-validation.md.
Fuera: SQL/RLS, nuevos buckets, privacidad/reprocesamiento de avatares, eliminación de respaldos/CDN, recuperación de huérfanos preexistentes y arquitectura de autenticación. Leer migraciones como evidencia, no modificarlas.

## Pasos

1. Extraer servicio de borrado de foto con userId capturado e id de fila; obtener registro propio y validar ruta de carpeta antes de operar. No aceptar una ruta arbitraria como autoridad. Usar cliente normal sujeto a RLS, nunca service_role en navegador. Primero borrar objeto y comprobar error; solo después borrar fila con id+user_id y comprobar resultado. Si el objeto ya falta, permitir reintentar eliminación de metadata cuando la respuesta de Storage indique ausencia de forma documentada en la versión instalada. Una denegación/no red no equivale a ausencia. Si SQL falla después de Storage, conservar fila y resultado reintentable; no fingir rollback.
   **Verificar:** `npm test -- src/services/progressPhotosService.test.ts` → éxito, error Storage sin delete SQL, error SQL tras Storage, retry de objeto ausente, error autorización, fila/ruta de otra usuaria y sesión cambiada. Los errores esperados devuelven resultado discriminado, sin datos sensibles.
2. Conectar UI: estado de borrado por id, deshabilitar repetición, mensaje específico de borrado fallido en es/en; mantener la foto/entrada en estado hasta confirmar ambos pasos. Si archivo borrado pero metadata pendiente, ocultar imagen rota y permitir reintento desde la fila. No usar mensaje “no se pudo subir” para borrado. No mostrar éxito antes de la respuesta.
   **Verificar:** `npx tsc --noEmit --incremental false` → 0; navegador con respuestas de fallo controladas mantiene entrada y reintento; registrar resultado en plans/004-validation.md.
3. Extraer helpers de archivos de cuenta. Enumerar todas las páginas de avatar que coincidan exactamente con userId antes de borrar, después borrar por lotes; no borrar mientras se pagina con offset, pues desplaza resultados. Tratar search solo como filtro preliminar y exigir startsWith(userId + '-'). Preservar recorrida de subcarpetas de progreso y propagación de errores. No llamar admin.deleteUser si quedó error de enumeración/borrado.
   **Verificar:** `npm test -- src/lib/privacy/deleteAccountFiles.test.ts src/app/api/account/delete/route.test.ts` → fixtures 0, 100, 101 y 205 avatares; nombres parecidos ajenos preservados; errores en página 2 y lote 2 impiden eliminar auth.users; subcarpetas de fotos procesadas.
4. Ejecutar gates comunes y prueba con dos cuentas sintéticas en Supabase de pruebas: A borra su imagen, B no puede borrar A, fallo de Storage conserva fila, reintento completa. Para cuenta sintética con >100 avatares verificar cero objetos restantes del usuario antes de eliminar auth.users. Confirmar que cachés privadas se purgan mediante plan 001. No usar ni borrar datos de producción para probar.
   **Verificar:** registrar conteos antes/después, resultados y entorno en plans/004-validation.md sin UUID/token/rutas privadas reales. Si no existe entorno de pruebas disponible, mantener verificación pendiente.

## Criterios de aceptación

- [ ] Ningún error de Storage/SQL se interpreta como éxito de borrado.
- [ ] Reintento tras fallo parcial termina sin perder la fila recuperable.
- [ ] Cuenta no se elimina mientras fallen archivos; paginación >100 cubierta.
- [ ] A/B y fallos parciales comprobados en entorno de prueba, además de mocks.
- [ ] Tipos, suite y build pasan, alcance respetado e índice actualizado.
- [ ] No prometer revocación instantánea de enlaces firmados o limpieza de respaldos/CDN no verificada.

## STOP y mantenimiento

Detenerse si Storage no distingue ausencia de denegación de forma segura, si la política permite rutas ajenas, si se necesita transacción distribuida o si una prueba falla dos veces. No ampliar permisos para lograr un test verde. Incorporar pruebas de archivos a todo futuro flujo de foto; una fila SQL y un objeto Storage requieren seguimiento explícito de fallos parciales.

