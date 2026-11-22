# Plan 003: Compartir contexto clínico con la IA solo mediante selección explícita

> Instrucciones para quien ejecute: leer todo el documento, implementar únicamente su alcance y registrar resultados reales. No marcar DONE sin cumplir los criterios. Este documento es un plan; no contiene cambios implementados.

## Estado y contexto de ejecución

- Prioridad: P1. Esfuerzo: L (varios días). Riesgo del cambio: MED: cambia personalización e historial del chat.
- Dependencias: ninguna técnica; recomendado después de 002.
- Categoría: seguridad y privacidad.
- Preparado el 2026-11-22, commit `9a461d7`, sobre el árbol de trabajo observado.
- Repositorio: `D:/proyectos/cycle-sync`. Ejecutar todos los comandos desde esa carpeta.
- Rama sugerida: `codex/privacy-003`. Mensajes como `fix(privacy): ...`, siguiendo el historial. No publicar, hacer push ni mezclar trabajo ajeno.
- Hay cambios previos ajenos en README.md, middleware.ts (eliminado), autenticación, src/lib/supabase/server.ts y src/proxy*. No restaurarlos, sobrescribirlos ni incluirlos en commits de este plan.
- Antes de empezar: `git status --short` y `git diff --stat 9a461d7..HEAD -- src/app/api/ai/chat/route.ts src/lib/ai/userContext.server.ts src/lib/ai/consent.ts src/hooks/useGeminiAssistant.ts`. También comparar el diff sin commit y los extractos de este documento: el SHA no registra el trabajo pendiente.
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

El consentimiento general existe, pero cualquier pregunta del chat provoca lectura y envío de un resumen de muchas categorías clínicas. Se necesita una elección concreta por conversación/envío, con comportamiento seguro para clientes antiguos y para historial que ya contenga datos.

## Estado actual y convenciones

- `src/app/api/ai/chat/route.ts:28` llama siempre `loadUserContext(supabase, auth.user.id, { ... })`; :37 `chat(message, history, language, userContext)`.
- `src/lib/ai/userContext.server.ts:367` usa Promise.all para ciclo, síntomas, medicamentos, laboratorios, métricas, bienestar, onboarding, embarazo y más; ciclo incluye datos cruzados como embarazo y anticoncepción.
- `src/lib/ai/consentKey.ts`: `AI_CONSENT_KEY = 'ai_consent_at'`. El permiso se guarda por cuenta y requireAiUser lo verifica en servidor.
- `src/hooks/useGeminiAssistant.ts` transforma messages completos a history y envía fase/día mediante sendChatMessage; `src/services/geminiService.ts` usa aiFetch.
- `src/lib/ai/gemini.server.ts` concatena contexto al systemInstruction y reenvía history. Un permiso retirado no borra información ya incluida en mensajes anteriores.
- UI bilingüe con useLanguage, botones existentes y controles nativos accesibles; evitar rediseñar el asistente. Seguir pruebas de src/lib/ai/userContext.test.ts y mocks de rutas en src/app/auth/callback/route.test.ts.

## Alcance

src/app/api/ai/chat/route.ts y route.test.ts (nuevo); src/lib/ai/userContext.server.ts y userContext.test.ts; src/lib/ai/gemini.server.ts; src/services/geminiService.ts; src/hooks/useGeminiAssistant.ts; src/features/assistant/SmartAssistant.tsx; src/features/assistant/components/ChatTab.tsx; src/components/layout/AiConsentDialog.tsx; src/app/privacy/page.tsx.
Crear src/lib/ai/contextSelection.ts y contextSelection.test.ts. Actualizar plans/README.md y plans/003-validation.md.
Fuera: proveedor/modelos/facturación, RLS, otros endpoints IA, OCR local y redacción de PDF, persistencia de chats, recopilación de datos adicional. No sustituir el consentimiento general ni ampliar los datos enviados.

## Decisiones de producto de este plan

- Por defecto ninguna categoría clínica; mostrar “Sin registros de salud adjuntos”.
- Selección explícita de categorías para el chat actual, sin persistir una autorización global nueva. Mantener requisito de consentimiento general de IA, también para chat sin contexto.
- Categorías permitidas: cycle (fechas/sangrado), symptoms (síntomas físicos), wellbeing (ánimo/cuestionarios), medications (tratamientos/adherencia), labs (resultados), metrics (peso/glucosa/presión), pregnancy (embarazo), nutrition (preferencias/despensa/plan), profile (diagnóstico/objetivo/anticoncepción).
- Actividad sexual, fotos, notas libres, identidad y tokens nunca se adjuntan automáticamente. La usuaria puede escribir datos en su mensaje: no prometer que se filtra su texto o archivos.
- Reducir categorías, retirar consentimiento o cambiar cuenta reinicia el historial que se reenvía. Mostrar aviso antes del reinicio cuando había conversación; la cancelación conserva la selección anterior. No prometer eliminación retroactiva en Google.
- Sin permiso pregnancy no inferir fertilidad, ovulación ni seguridad de tratamientos desde información incompleta. Aplicar instrucción genérica de prudencia sin consultar embarazos ocultamente.

## Pasos

1. Crear contrato puro: parser de array de categorías, lista permitida, por defecto vacío. Ausencia de campo en clientes antiguos significa sin contexto; rechazar formas inválidas con 400 y desconocidas con 400. Deduplicar y limitar a la lista definida. No permitir userId ni nombres de tablas del cliente.
   **Verificar:** `npm test -- src/lib/ai/contextSelection.test.ts` → omitido/vacío, combinación válida, duplicados, tipo erróneo y nombres desconocidos cubiertos.
2. Convertir loadUserContext en lectura por selección. Con selección vacía no crear consultas de registros; para cada categoría leer columnas y tablas mínimas explícitas y aplicar propietario auth.user.id. Evitar select('*'). Componer derivados sin que cycle filtre embarazo, ni symptoms incluya cuestionarios, ni profile aparezca implícitamente. No cargar todo y luego filtrar. Conservar no-numbers sin revelar cantidades; si exige leer display_prefs, documentar esta única preferencia de presentación y no transmitirla como dato clínico.
   **Verificar:** `npm test -- src/lib/ai/userContext.test.ts` → espías de consultas prueban cero lecturas clínicas en vacío y ausencia de tablas/columnas excluidas en cada categoría; marcadores sintéticos únicos de embarazo, anticoncepción, medicación, bienestar y sexo no aparecen cuando no están autorizados. Conservar pruebas existentes de no-numbers adaptadas al contrato.
3. Validar selección en route.ts después de requireAiUser; responder sin contexto si faltó selección. Enviar a Gemini solo los grupos autorizados; no loguear payloads, prompts ni datos de laboratorio. Mantener 401/403, límite de uso y errores genéricos. Añadir instrucción conservadora al chat cuando faltan datos relevantes; no inventar estado reproductivo.
   **Verificar:** `npm test -- src/app/api/ai/chat/route.test.ts src/lib/ai/userContext.test.ts` → 401/403 sin llamar Google, selección ausente no consulta registros, inválida 400, subconjunto restringido, fallo de carga no amplía permisos y respuesta no expone errores.
4. Añadir controles de categorías y resumen visible antes del envío en ChatTab/SmartAssistant. Capturar selección y userId por solicitud; bloquear cambios mientras un envío está en vuelo o descartar de forma segura respuestas de identidad antigua. Al reducir permisos iniciar conversación nueva con greeting, nunca reenviar mensajes clínicos previos bajo etiqueta “sin contexto”. Retirada de consentimiento y cambio de cuenta vacían selección e historial. Mantener es/en y controles etiquetados navegables con teclado.
   **Verificar:** `npx tsc --noEmit --incremental false` → 0; prueba de navegador con Network verifica body y conversación antes/después de reducir permisos y retirar consentimiento. Anotar PASS/FAIL en plans/003-validation.md; no guardar prompts reales.
5. Ajustar aviso y política: distinguir mensaje/archivo elegido de contexto adjunto; explicar por defecto vacío, selección, historial y límite de revocación. No afirmar que nombres en un PDF quedan ocultos. Ejecutar gates comunes y pruebas específicas.
   **Verificar:** `npm test -- src/lib/ai/contextSelection.test.ts src/lib/ai/userContext.test.ts src/app/api/ai/chat/route.test.ts` → todo aprobado; `git diff --check` → sin errores.

## Criterios de aceptación

- [ ] Chat sin selección no adjunta ni consulta registros clínicos.
- [ ] Permisos por categoría se comprueban en consultas y payload final.
- [ ] Ninguna ruta de selección vuelve a cargar todo por fallback.
- [ ] Reducir permisos, retirar consentimiento y cambiar cuenta impiden reenviar el historial anterior.
- [ ] Tipos, suite y build pasan; revisión de navegador de selección y retiro registrada.
- [ ] Índice actualizado; no se afirma haber cambiado contratos o configuración de Google.

## STOP y mantenimiento

Detenerse si las categorías requieren cambios en modelos clínicos, si no se puede separar embarazo de las predicciones de forma segura, si falta evento fiable de cuenta/consentimiento o si una prueba falla dos veces. Consultar las guías Next locales antes de mover datos entre servidor y cliente. OCR/redacción local y revisión de tratamiento de proveedor quedan como trabajo posterior, sin afirmar anonimización ni ausencia de retención.

