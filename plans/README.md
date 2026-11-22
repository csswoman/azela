# Planes de seguridad y privacidad de CycleSync

Preparados con la habilidad improve el 2026-11-22 en D:/proyectos/cycle-sync, commit 9a461d7 más cambios locales de autenticación preexistentes. Solo se han escrito planes; ninguna corrección está implementada.

## Orden y estado

| Plan | Resultado | Prioridad | Esfuerzo | Dependencia | Estado |
|---|---|---|---|---|---|
| [001](001-private-cache.md) | Caché pública y purga de copias privadas | P1 | M | — | IN PROGRESS (navegador 20/20 PASS con Supabase falso; build bloqueado por test ajeno, ver 001-validation.md) |
| [002](002-account-storage.md) | Almacenamiento separado y guardados vinculados a su dueña | P1 | M | 001 | TODO |
| [003](003-ai-minimization.md) | Contexto clínico de IA solo por selección explícita | P1 | L | — | TODO |
| [004](004-photo-deletion.md) | Borrado real, reintentos y paginación de archivos | P2 | M | 001 | TODO |

Estados: TODO, IN PROGRESS, DONE, BLOCKED (con motivo), REJECTED (con motivo). Solo marcar DONE cuando los gates y pruebas de navegador/entorno indicados estén completos; adjuntar resultados reales.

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

## Pendientes fuera de estos cuatro planes

- Avatares privados, eliminación de metadatos y versiones antiguas.
- Notificaciones discretas de medicación.
- Exportación completa frente a informe compartible y corrección del filtro de recetas.
- Reconciliar dependencias y verificar versiones desplegadas.
- Redacción local de identidad en documentos, configuración/contratos de IA, políticas desplegadas, accesos administrativos y respaldos.
- Cifrado/retención local y opción de no conservar datos en dispositivo.

No publicar issues, hacer push ni desplegar como parte de preparar o ejecutar estos documentos sin instrucción correspondiente.

