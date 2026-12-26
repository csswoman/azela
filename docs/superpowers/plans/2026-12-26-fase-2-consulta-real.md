# Fase 2, una consulta real: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Portada de una página en el informe, compartir el PDF desde el móvil, cierre después de la cita y glucosa desde el registro diario.

**Architecture:** La selección de la portada es un módulo puro sobre datos ya filtrados por `selectReportData`; `reportDocument` la redacta y `reportLayout` corta la página. Compartir prepara un `File` y lo comparte en un segundo toque. Las respuestas viven en `VisitContinuityState` (localStorage).

**Tech Stack:** Next.js, React, TypeScript, Tailwind, Vitest, jsPDF, Supabase.

**Spec:** [diseño de la fase 2](../specs/2026-12-26-fase-2-consulta-real-design.md)

## Global Constraints

- Español e inglés en todo texto. Observaciones, nunca diagnósticos ni eficacia; manda el rango del laboratorio.
- Sin dependencias ni migraciones nuevas.
- Las cifras del ciclo y las dosis siguen visibles en modo sin números; análisis y adherencia, no.
- Nada se envía solo.
- Partir de una rama que ya incluya la fase 1 (`src/lib/reports/labTrends.ts`, hoy en `fix/privacy-and-reliability`).
- Sin commits hasta que la titular los pida: cada tarea termina con sus pruebas en verde.
- Leer la guía pertinente de `node_modules/next/dist/docs/` antes de tocar páginas o rutas.
- Pruebas desde PowerShell en `D:\proyectos\cycle-sync`: `npx vitest run <archivo>`. Tipos: `npm run lint`.

## Review Focus

- Portada con todo al máximo y textos largos: sigue en una página (tarea 1).
- Sección de análisis o medicación desmarcada: nada suyo aparece en la portada (tarea 1).
- Cambia la selección con el PDF ya preparado: no se comparte la versión anterior (tarea 2).
- Cancela el menú de compartir: no se muestra como error (tarea 2).
- Estado guardado antes de esta versión, sin respuestas: se lee sin perder tareas ni preguntas (tarea 3).

---

### Task 1: Portada del informe

**Files:**
- Create: `src/lib/reports/reportCover.ts`, `src/lib/reports/reportCover.test.ts`
- Modify: `src/lib/reports/reportDocument.ts`, `src/lib/reports/reportLayout.ts`, `src/services/medicalReportService.ts`, `src/features/export/buildPMOSReport.ts`
- Test: `src/services/medicalReportService.test.ts`

**Interfaces:**
- Consumes: `LabTrend` (`labTrends.ts`), `ReportData` ya pasado por `selectReportData`.
- Produces:

```ts
export type CoverChange =
  | { kind: 'medication'; name: string; dose: string | null; date: string }
  | { kind: 'dose'; name: string; dose: string; date: string }
  | { kind: 'lab'; label: string; unit: string; before: number; after: number; date: string }
  | { kind: 'period'; date: string };
export interface ReportCover {
  changes: CoverChange[]; moreChanges: number;
  trends: LabTrend[];
  medications: { name: string; dose: string | null; schedule: string }[]; moreMedications: number;
  questions: string[]; moreQuestions: number;
}
export const COVER_MAX = { changes: 4, trends: 2, medications: 4, questions: 3, questionChars: 160 };
export function selectCover(data: ReportData, from: string): ReportCover | null;
```

`PMOSReportExtra.doseChanges?: { medication: string; dose: string; date: string }[]` y `ReportDocSection.pageBreakAfter?: boolean`.

- [ ] **Step 1: Pruebas de `selectCover`** en `reportCover.test.ts`, con `from = '2026-11-01'`:
  - `lists only what changed since the date`: tratamiento con `since: '2026-11-10'`, cambio de dosis del `2026-11-12`, análisis cuyo último punto es del `2026-11-15` (110 → 98) y regla del `2026-11-05` dan `changes.map(c => c.kind)` igual a `['medication', 'dose', 'lab', 'period']`, con `before: 110, after: 98`. Con fechas de octubre, `changes` es `[]`.
  - `puts out-of-range markers first`: tres tendencias, solo la más antigua con el último valor sobre `high`; es `trends[0]` y `trends.length` es 2.
  - `counts what does not fit`: 6 tratamientos y 5 preguntas dan `moreMedications: 2`, `moreQuestions: 2`.
  - `shortens long questions`: una pregunta de 400 caracteres queda en 160 como máximo y termina en `…`.
  - `returns null with nothing to show`: sin `pmos` ni `lastPeriodStart`.
- [ ] **Step 2:** Ejecutar `npx vitest run src/lib/reports/reportCover.test.ts`. Falla porque no existe el módulo.
- [ ] **Step 3: Implementar `selectCover`.** Orden de cambios: tratamientos, dosis, análisis, regla; dentro de cada tipo, lo más reciente primero. `period` usa `data.lastPeriodStart`. Un análisis solo cuenta como cambio con dos fechas. Tras los que están fuera de rango, las tendencias van por fecha reciente.
- [ ] **Step 4:** Repetir la prueba. Pasa.
- [ ] **Step 5: Pruebas del documento** en `medicalReportService.test.ts`:
  - `opens with a one-page cover`: con análisis, medicación y preguntas, `doc.sections[0].title` es `Resumen para la consulta`, `pageBreakAfter` es `true` y la segunda sección empieza en `pages[1]`.
  - `keeps the fullest cover on one page`: 4 cambios, 2 tendencias de 6 puntos, 4 tratamientos con nombres de 80 caracteres y 3 preguntas de 160; el título de la segunda sección está en `pages[1]`. Usar jsPDF real.
  - `never puts an unselected section on the cover`: sin `labs`, la portada no contiene `LAB_PRIVADO`; sin `medications`, no contiene `MEDICAMENTO_PRIVADO` ni sus cambios de dosis.
  - `leaves labs and adherence off the cover in no-numbers mode`: sin bloque `trend`, sin cambio `lab` y sin texto de tomas.
  - `skips the cover when there is a single section`: con solo `questions`, `PREGUNTA_ELEGIDA` aparece una vez.
- [ ] **Step 6:** Ejecutarlas. Fallan.
- [ ] **Step 7: Implementar.**
  - `reportDocument`: extraer el bloque `trend` a una función que usen la portada y la sección de evolución. Insertar la portada al inicio si hay dos o más secciones de detalle y `selectCover` no es `null`.
  - Textos: título `Resumen para la consulta` / `Visit summary`; apartados `Qué cambió` / `What changed`, `Evolución de análisis` / `Lab trends`, `Tratamiento actual` / `Current treatment`, `Preguntas para hoy` / `Questions for today`. Sin cambios detectados, se omite el apartado: la portada no puede afirmar que nada cambió. Los cambios de análisis dicen «Glucosa en ayunas: de 110 a 98 mg/dL», sin calificar.
  - `reportLayout`: con `pageBreakAfter` y más secciones detrás, `newPage()`.
  - `selectReportData`: `doseChanges` sigue a `s.medications`.
  - `buildPMOSReport`: leer `medication_dose_changes` (`medication_id,date,dose`) solo si se incluye medicación. Si la tabla no existe, lista vacía, como en `useTreatmentAnchors`; otro error interrumpe el informe.
- [ ] **Step 8:** Ejecutar `npx vitest run src/lib/reports src/services/medicalReportService.test.ts` y `npm run lint`. Todo pasa. Si la portada llena no cabe, bajar `COVER_MAX.medications` a 3 y ajustar la prueba.

### Task 2: Compartir el PDF

**Files:**
- Create: `src/lib/reports/shareReport.ts`, `src/lib/reports/shareReport.test.ts`
- Modify: `src/services/medicalReportService.ts`, `src/features/export/useMedicalReport.ts`, `src/features/health/visit/useReport.ts`, `src/features/health/visit/ReportSheet.tsx`

**Interfaces:**
- Produces:

```ts
export function canShareReport(nav?: Pick<Navigator, 'share' | 'canShare'>): boolean;
export function shareReport(file: File, nav?: Pick<Navigator, 'share' | 'canShare'>): Promise<'shared' | 'cancelled' | 'error'>;
// medicalReportService
export function buildMedicalReportFile(input: ReportData, jsPDFClass: JsPDFConstructor): File;
// useMedicalReport: prepare(sections, rangeDays, sinceLastVisit?): Promise<File | null>
// useReport: prepared: File | null; prepare(): Promise<void>; share(): Promise<void>; canShare: boolean
```

- [ ] **Step 1: Pruebas** en `shareReport.test.ts`:
  - `needs file sharing support`: `false` sin `canShare` o si `canShare` devuelve `false`; `true` si acepta un `File` con tipo `application/pdf`.
  - `treats closing the menu as cancelled`: `share` rechaza con `new DOMException('', 'AbortError')` y da `'cancelled'`; con otro error da `'error'`.
  - `shares only the file`: `share` recibe exactamente `{ files: [file] }`.
- [ ] **Step 2:** Ejecutar. Falla.
- [ ] **Step 3: Implementar.** `buildMedicalReportFile` usa `pdf.output('blob')` y `doc.fileName`. `share()` llama a `navigator.share` sin esperar nada antes: iOS exige que ocurra en el mismo toque, por eso se prepara primero.
- [ ] **Step 4: Interfaz en `ReportSheet`.** Botón secundario `Preparar para compartir` / `Prepare to share` bajo la descarga, solo si `canShare`. Al prepararse, un panel dentro de la hoja muestra `Vas a compartir` / `You are about to share`, los nombres de las partes incluidas, `Tu nombre y la fecha van siempre en el informe.` / `Your name and the date are always in the report.`, y los botones `Compartir` / `Share` y `Cancelar` / `Cancel`. El error reutiliza el aviso actual.
- [ ] **Step 5: Descartar lo preparado** en `useReport` cuando cambien partes, periodo, preguntas pendientes, observaciones incluidas o modo sin números. Un resultado que llega tras un cambio también se descarta. Extraer `reportFingerprint(input: { parts: string[]; range: string; lines: string[]; hideNumbers: boolean }): string` a `shareReport.ts` y probar `changes with every choice`: variar cada campo da una huella distinta.
- [ ] **Step 6:** Ejecutar la prueba y `npm run lint`. Pasan.

### Task 3: Cierre después de la cita

**Files:**
- Create: `src/lib/pmos/visitFeedback.ts`, `src/lib/pmos/visitFeedback.test.ts`, `src/features/health/visit/VisitFeedbackCard.tsx`
- Modify: `src/lib/pmos/visitContinuity.ts`, `src/features/health/visit/useVisit.ts`, `src/features/health/visit/AfterTab.tsx`, `src/features/dashboard/components/AppointmentBanner.tsx`
- Test: `src/lib/pmos/visitContinuity.test.ts`

**Interfaces:**
- Produces:

```ts
export interface VisitFeedback {
  brought: boolean | null;
  useful: 'yes' | 'somewhat' | 'not_seen' | null;
  dismissed?: boolean;
}
export const FEEDBACK_PROMPT_DAYS = 7;
export function feedbackDone(f: VisitFeedback | undefined): boolean;
export function showFeedbackPrompt(visitDate: string, today: string, f: VisitFeedback | undefined): boolean;
export function feedbackText(f: VisitFeedback, lang: 'es' | 'en'): string;
// VisitContinuityState: feedbackByVisit: Record<string, VisitFeedback>
// useVisit: feedback: VisitFeedback | undefined; setFeedback(patch: Partial<VisitFeedback>): void
```

- [ ] **Step 1: Pruebas:**
  - `is done when there is nothing left to ask`: `{ brought: false, useful: null }` y `{ brought: true, useful: 'yes' }` dan `true`; `{ brought: true, useful: null }` y `undefined`, `false`; con `dismissed: true`, `true`.
  - `asks from the day after the visit for a week`: visita `2026-12-10`; `false` el 10, `true` el 11 y el 17, `false` el 18, y `false` si está respondido.
  - `copies only the answers`: `feedbackText({ brought: true, useful: 'somewhat' }, 'es')` es `¿Llevaste el informe? Sí\n¿Le sirvió a tu médica? Lo miró un poco`.
  - En `visitContinuity.test.ts`, `reads state saved before feedback existed`: un JSON con tareas y sin `feedbackByVisit` conserva las tareas y da `{}`.
- [ ] **Step 2:** Ejecutar. Fallan.
- [ ] **Step 3: Implementar la lógica**, incluido `feedbackByVisit` en `emptyContinuityState` y `readContinuityState`. La clave es el id de `lastVisit`.
- [ ] **Step 4: Tarjeta en `AfterTab`**, encima del resumen, solo si `lastVisit` está dentro de `VISIT_NOTES_DAYS` y no se ha descartado. La segunda pregunta aparece si llevó el informe. Al terminar: `Anotar indicaciones` / `Write down indications` (desplaza a `#visit-observations`) y `Copiar mis respuestas` / `Copy my answers`, con la nota `Se guardan en este dispositivo. Solo salen si las copias y las envías.` / `Saved on this device. They only leave it if you copy and send them.` Incluir `Ahora no` / `Not now`, que descarta.
- [ ] **Step 5: Aviso en el inicio.** `AppointmentBanner` conserva la cita próxima como prioridad; si no toca mostrarla y `showFeedbackPrompt` es `true`, enlaza a `/visit#after` con `¿Cómo fue tu consulta?` / `How was your visit?`. Leer el estado con el id de la usuaria de `useAppStore`.
- [ ] **Step 6:** Ejecutar `npx vitest run src/lib/pmos src/lib/ai src/features/garden` y `npm run lint`. Pasan.

### Task 4: Glucosa desde el registro diario

**Files:**
- Create: `src/features/cycle/components/LogGlucoseCard.tsx`
- Modify: `src/lib/pmos/mealGlucoseEntry.ts`, `src/features/cycle/DailyLog.tsx`
- Test: `src/lib/pmos/mealGlucoseEntry.test.ts` (crear si no existe)

**Interfaces:**
- Consumes: `usePMOSMetrics().add`, `.mealColumns`, `.saving`; `usePmosToolsVisible()`; `useDisplayPrefs()`.
- Produces:

```ts
export const GLUCOSE_RANGE = { min: 20, max: 600 };
export function parseGlucose(text: string): number | null;
export function postMealEntry(input: { date: string; glucose: number; slot: MealSlot | null; label: string; interval: 1 | 2; mealColumns: boolean }): NewMetricEntry;
```

- [ ] **Step 1: Pruebas:**
  - `reads glucose with comma or point`: `'98,5'` y `'98.5'` dan `98.5`; `''`, `'abc'`, `'5.4'` y `'601'`, `null`; `'20'` y `'600'` se aceptan.
  - `keeps the meal without a name`: con `slot: 'lunch'`, `label: ''`, `interval: 2` da `glucose_context: 'post_meal'`, `meal_slot: 'lunch'`, `meal_label: null`, `minutes_after_meal: 120`.
  - `omits meal fields when the columns are missing`: con `mealColumns: false` no existe ninguna de las tres claves.
- [ ] **Step 2:** Ejecutar. Fallan.
- [ ] **Step 3: Implementar.** `postMealEntry` usa `buildMealColumns` con `{ kind: 'planner', slot, title: label }`: la variante `free` pierde la comida si no hay texto. Importar `NewMetricEntry` solo como tipo.
- [ ] **Step 4: Tarjeta.** En `DailyLog`, con `OpenerButton` (`id="log-card-glucose"`, `Glucosa después de comer` / `Post-meal glucose`) si las herramientas de SOMP son visibles y hay sesión. Usar `key={selectedDate}`, para que un valor a medias no se guarde en otro día. Campos: valor, comida, nombre opcional y 1 h / 2 h (2 h por defecto), con botón `Guardar lectura` / `Save reading`.
  - Valor no válido: `Escribe un valor entre 20 y 600 mg/dL.` / `Enter a value between 20 and 600 mg/dL.`
  - Sin conexión o si falla, conserva lo escrito: `No se guardó. Necesitas conexión para guardar glucosa.` / `Not saved. You need a connection to save glucose.`
  - Al guardar, vacía el valor y muestra `Lectura guardada` / `Reading saved`, sin repetir la cifra ni valorarla.
- [ ] **Step 5:** Ejecutar la prueba y `npm run lint`. Pasan.

### Task 5: Verificación y documentación

**Files:**
- Modify: `PRODUCT.md`

- [ ] **Step 1:** `npm test`, `npm run lint` y `npm run build`, sin fallos.
- [ ] **Step 2:** Generar con datos ficticios el PDF normal y el de modo sin números, en ambos idiomas, y revisar la portada a la vista.
- [ ] **Step 3:** Recorrer a 390 px: hoja del informe, preparar y compartir, tarjeta posterior, aviso del inicio y glucosa en el registro. Compartir en un iPhone y un Android reales lo comprueba la titular; indicarlo como pendiente hasta entonces.
- [ ] **Step 4:** Añadir las cuatro mejoras al inventario de `PRODUCT.md` como «Implementado en código», con lo que falte por verificar.
