# Planes de seguridad y privacidad de CycleSync

Preparados con la habilidad improve el 2026-11-22 en D:/proyectos/cycle-sync, commit 9a461d7 más cambios locales de autenticación preexistentes. Solo se han escrito planes; ninguna corrección está implementada.

## Orden y estado

| Plan | Resultado | Prioridad | Esfuerzo | Dependencia | Estado |
|---|---|---|---|---|---|
| [001](001-private-cache.md) | Caché pública y purga de copias privadas | P1 | M | — | IN PROGRESS (navegador 20/20 PASS con Supabase falso; build bloqueado por test ajeno, ver 001-validation.md) |
| [002](002-account-storage.md) | Almacenamiento separado y guardados vinculados a su dueña | P1 | M | 001 | DONE (501 pruebas, build, navegador 48/48 ×2 y control contra c8e6ca1; evidencia en 002-validation.md y 002-evidence/. Abiertos aparte: RLS desplegado sin verificar y conflicto offline reproducido, propuesta en 005) |
| [003](003-ai-minimization.md) | Contexto clínico de IA solo por selección explícita | P1 | L | — | DONE (523 pruebas, build, navegador 17/17 ×2; evidencia en 003-validation.md y 003-evidence/. Sin verificar: cambio de cuenta en navegador) |
| [004](004-photo-deletion.md) | Borrado real, reintentos y paginación de archivos | P2 | M | 001 | DONE (falta verificación en navegador) |
| [005](005-offline-conflicts.md) | Conservar ediciones sin conexión y mostrar conflictos | P2 | M | 002 | IN PROGRESS (decisiones aprobadas: mezcla automática sin choque, trigger probado primero en local, sobres sin sincronizar se descartan tras la confirmación al salir. Hecho en código, con 575 pruebas y tsc limpio: gustos de comida, modo sin números, perfil corporal/comidas/objetivos y cuestionario (como un solo valor, con aviso de conflicto) con copia local, reintento, mezcla de tres vías, escritura condicional por `updated_at` y aviso en pantalla; migración 20261130000000 probada solo en Postgres local, NO aplicada al proyecto alojado. Navegador con Supabase falso: 60/60 PASS dos veces (S1–S6 de 002 sin regresión, S7 obligatorio y S8 conflicto con las dos opciones, solo gustos de comida; evidencia en 005-evidence/). `next build` OK. Sin prueba en navegador: modo sin números, perfil corporal y cuestionario (solo hooks y motor). Falta: aplicar la migración al alojado) |

Estados: TODO, IN PROGRESS, DONE, BLOCKED (con motivo), REJECTED (con motivo), PROPUESTA (diseño sin plan ejecutable). Solo marcar DONE cuando los gates y pruebas de navegador/entorno indicados estén completos; adjuntar resultados reales.

## Dependencias y decisiones

Ejecutar 001 → 002 → 003 → 004 como orden recomendado. 002 comparte signOut con 001: integrar secuencialmente. 004 depende de 001 para no dejar copias locales aunque Storage ya haya borrado la foto. 003 es independiente técnicamente; su alcance es mayor porque exige no consultar ni transmitir categorías excluidas y controlar el historial previo.

Cada plan contiene contexto, alcance cerrado, extractos, pasos, comandos, pruebas y condiciones de parada. Antes de modificar código leer AGENTS.md y guías locales de la versión instalada de Next. No sobrescribir cambios previos de autenticación.

## Evidencia y límites

- Auditoría estática: reglas SW generales, limpieza incompleta, preferencias globales, carga amplia de contexto IA y errores ignorados al borrar fotos.
- 5 archivos de pruebas / 59 pruebas existentes aprobadas en la auditoría anterior; tipos comprobados con npx tsc --noEmit --incremental false al preparar estos planes.
- Suite completa, build de producción, navegador A/B, RLS desplegado y configuración de proveedores no verificados. Ningún plan equivale a certificación de seguridad.
- npm audit --omit=dev devolvió 17 alertas sobre el lockfile (1 crítica, 10 altas, 6 moderadas). Lockfile y node_modules difieren: no atribuir automáticamente la alerta crítica a la versión instalada o desplegada.

## Hallazgos considerados y no tratados como vulnerabilidad demostrada

- No se confirmó acceso abierto entre usuarias en las políticas SQL revisadas. Verificar despliegue y pruebas A/B; no declarar la base segura solo por revisar migraciones.
- Un PIN que oculta pantalla no implica cifrado de IndexedDB. Es una limitación declarada, no prueba de cifrado roto.
- La exportación completa para la propia usuaria puede incluir datos íntimos legítimamente; el problema observado es la promesa ambigua y el error de owner_id de recetas.

## Pendientes fuera de estos planes
- Verificar RLS desplegado entre cuentas (pasos en 002-validation.md, pendiente 1). No verificado.

- Avatares privados, eliminación de metadatos y versiones antiguas.
- Notificaciones discretas de medicación.
- Exportación completa frente a informe compartible y corrección del filtro de recetas.
- Reconciliar dependencias y verificar versiones desplegadas.
- Redacción local de identidad en documentos, configuración/contratos de IA, políticas desplegadas, accesos administrativos y respaldos.
- Cifrado/retención local y opción de no conservar datos en dispositivo.

No publicar issues, hacer push ni desplegar como parte de preparar o ejecutar estos documentos sin instrucción correspondiente.

