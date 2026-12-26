# Fase 1, cerrar brechas: plan de implementación

**Goal:** Conclusión SOMP accionable en el dashboard, controles por urgencia en el kit, evolución de análisis en el PDF y puntajes en palabras en modo sin números.

**Architecture:** Módulos puros con pruebas (`pmosAttention`, `checkupText`, `labTrends`, palabras de puntaje en `wellbeing`) y cambios pequeños en los componentes existentes. El PDF gana un tipo de bloque, `trend`, que la vista previa comparte.

**Tech Stack:** Next.js, React, TypeScript, Tailwind, Vitest, jsPDF.

**Spec:** [diseño aprobado](../specs/2026-12-26-fase-1-cerrar-brechas-design.md)

## Global Constraints

- Español e inglés. Observaciones, nunca diagnósticos; manda el rango del laboratorio.
- Las cifras del ciclo siguen visibles. Nunca "todo está bien".
- Sin dependencias ni migraciones. Sin commits hasta que la titular los pida.
- Pruebas desde PowerShell en `D:\proyectos\cycle-sync`.

## Review Focus

- Toma programada para más tarde: no decir "nada pendiente por hoy", sino "por ahora".
- Falla la lectura de análisis, medidas o medicación: no concluir nada.
- Examen hecho sin resultado, o fecha acordada futura: no aparece como pendiente.
- Dos resultados del mismo análisis el mismo día: cuentan como una fecha, no como evolución.
- Fechas muy juntas en la gráfica del PDF: las etiquetas no se pisan.

## Tareas

- [x] **1. Palabras y filas (puro).** `src/features/health/pmos/checkupText.ts` (`CHECK`, `checkupStatusText`), `src/features/dashboard/pmosAttention.ts` (`pmosAttention`, `attentionHeadline`). Prueba: `pmosAttention.test.ts`.
- [x] **2. Dashboard.** `PmosAttention.tsx` dentro de `PmosTodayBar`; `useMedications` expone `loadError`; se retiran `GlucoseReminder` y `summarizePendingGlucoseControl`. `/pmos?tab=labs&marker=home` abre las medidas en casa.
- [x] **3. Kit.** `CheckupsCard` en lista por urgencia (`groupScreeningPlan`) con "Registrar" y "Acordar fecha".
- [x] **4. PDF.** `src/lib/reports/labTrends.ts` (`buildLabTrends`), `PMOSReportExtra.labTrends`, bloque `trend` y filtro por sección. Pruebas: `labTrends.test.ts`, `medicalReportService.test.ts`.
- [x] **5. Modo sin números.** `screenWord`, `fgWord`, `fgAreaWord` en `wellbeing.ts`, usadas en `WellbeingCheck` y `HirsutismTracker`. Pruebas de render sin cifras del kit y del dashboard en `noNumbers.test.ts`.
- [x] **6. Verificación.** Suite completa, tipos, build y revisión visual del PDF y de las pantallas que se puedan abrir.
