# Validación del plan 003

## Ejecutado (2026-11-22, árbol de trabajo con cambios ajenos)
- `npx tsc --noEmit --incremental false`: salida 0.
- `npm test`: 67 archivos, 523 pruebas aprobadas (nuevas: contextSelection.test.ts, route.test.ts, ampliación de userContext.test.ts).
- `npm run build`: salida 0.

## Cubierto por pruebas unitarias
- Selección ausente/vacía: solo se lee `cycle_config.display_prefs` (preferencia de presentación "sin números", no se envía como dato clínico). Cero tablas clínicas.
- Cada categoría lee solo sus tablas; sin `select('*')`; `cycle_signs` solo `date, flow, clots, pain`.
- Marcadores sintéticos (anticoncepción, medicación, ánimo, síntoma, sexo, modo embarazo, fase) ausentes si no se autorizan.
- Ruta: guardia 401/403 sin tocar registros ni Google, 400 por forma inválida o categoría desconocida, subconjunto restringido, error de proveedor genérico.

## Navegador (17/17 PASS, `plans/003-evidence/browser-run-1.txt`, dos ejecuciones seguidas)
Chrome estable headless, playwright-core en %TEMP%\pw, build con Supabase falso y Gemini falso (`scripts/ai-minimization/run.mjs`, reutiliza `scripts/account-storage/servers.mjs`; se añadió allí `user_metadata` mutable, `consume_ai_quota` y la redirección de Gemini en `fetch-patch.cjs`). Datos ficticios; no se contactó Supabase ni Google reales.
- B1 por defecto: body `contextCategories: []`, el servidor solo leyó `cycle_config` (display_prefs), la instrucción a Gemini dice "sin registros adjuntos".
- B2 con `labs`: body `["labs"]`, el servidor leyó `lab_results` y ninguna otra tabla clínica; el historial se reenvía.
- B3 quitar `labs`: aviso de confirmación, queda solo el saludo, el siguiente envío no reenvía mensajes anteriores.
- B4 retirada de consentimiento (se dispara el evento `cyclesync:ai-consent-revoked`, no el botón de Ajustes): selección e historial vacíos.
- B5 categoría desconocida: 400.

## No verificado
- Cambio de cuenta con el asistente montado (el reset usa `onAuthStateChange`; sin prueba de navegador ni unitaria).
- Retirada de consentimiento desde el botón real de Ajustes → Privacidad (solo se probó el evento que emite).
- Las columnas `cravings`, `motivation`, `ref_low`, `ref_high` ahora se piden explícitas: si la migración no está aplicada en producción, esa consulta falla suave y no aporta datos.
- Supabase y Gemini reales, y RLS.
