# Mis seguimientos — Diseño

Fecha: 2026-12-21  
Estado: Propuesto (pendiente de aprobación)

## Propósito y por qué
Ofrecer una función transversal llamada **Mis seguimientos** para que la usuaria observe algo concreto durante una ventana temporal configurable (días, semanas o ciclos) y reciba, al finalizar (o al revisar en curso), un resumen estructurado basado únicamente en sus propios datos registrados.

Aprovecha los registros que Azela ya guarda, da una razón concreta para volver a la aplicación y prepara mejor la próxima consulta médica.

## Alcance
**Sí incluye (MVP):**
- Nueva ruta `/tracking` (**Mis seguimientos**) en `src/app/(app)/tracking/page.tsx` con acceso desde el menú lateral (`Sidebar.tsx`, en la sección secundaria junto a Mi consulta / Mi progreso).
- Plantillas iniciales configurables:
  1. **Evolución del acné** — 8 semanas (síntomas, fotografías y rutina de piel)
  2. **Cansancio frecuente** — 14 días (energía, sueño y actividad)
  3. **Hinchazón** — 21 días (síntomas y comidas registradas)
  4. **Nuevo tratamiento** — 30 días (tomas y efectos secundarios)
  5. **Dolor menstrual** — 3 ciclos (dolor, sangrado e interferencia diaria)
- Duración configurable en cada seguimiento (ej. días, semanas o ciclos; fecha de inicio editable).
- Seguimiento personalizado opcional (elegir título, síntomas/categorías de datos y duración).
- Posibilidad de tener uno o varios seguimientos activos, pausar/finalizar antes de tiempo, archivar o eliminar.
- Motor de resumen **determinista y offline-first** (`src/lib/tracking/summary.ts`) que calcula:
  - **Evolución:** primera mitad vs. segunda mitad de la ventana (o por ciclo cuando la unidad es `cycles`), solo cuando hay registros suficientes (`n >= 3` por lado).
  - **Frecuencia e intensidad:** días/mediciones con registro, porcentaje o conteo de días presentes e intensidad media (excluyendo siempre valores vacíos; un campo ausente nunca cuenta como `0`).
  - **Datos disponibles y ausentes:** desglose claro de cada fuente relacionada con el seguimiento (días registrados vs. días sin registro, si hubo fotos, comidas, entrenos, tomas o rutinas).
  - **Cambios coincidentes:** cambios de medicación, dosis o rutinas de piel que caigan dentro de la ventana (reutilizando `TreatmentAnchor`), cambios de fase cuando hay datos de ciclo, o coincidencias simples de días con comidas/actividad registradas. Redactados siempre como **coincidencia temporal**, nunca como causa.
  - **Preguntas para consulta:** generadas a partir de los hechos del resumen, con un botón para guardar cada pregunta en `doctor_questions` (la lista de `/visit`).
- Respeto estricto al **modo sin números** (`useDisplayPrefs`): cuando está activo, el resumen sustituye cifras numéricas por descripciones cualitativas ("frecuente", "poco frecuente", "leve/moderada/alta", "varios registros", etc.).
- Copy no diagnóstico en español (y claves EN mínimas siguiendo el patrón del repo), sin emojis ni glifos (solo `Material Symbols Outlined`), usando "SOMP" / "PMOS" y la paleta plana de `DESIGN.md`.

**No incluye (fuera de alcance para el MVP):**
- Generación narrativa con IA (Gemini) sobre el resumen.
- Nueva tabla o migración en Supabase: la configuración de seguimientos se guarda por cuenta en el dispositivo usando `readUserJson` / `writeUserJson` (`cs:u:<userId>:custom_trackings`), igual que `useSymptomFocus` y `useSymptomDetails`. Esto garantiza funcionamiento offline-first inmediato y borrado automático al cerrar sesión (`clearPersonalKeys`). *(Si más adelante se quiere sincronizar entre dispositivos, se puede añadir una tabla sin cambiar la lógica de resumen.)*
- Exponer URLs de fotos privadas: el resumen solo muestra **conteo y fechas** de fotos registradas en la ventana, con enlace a `/progress`.
- Cambios en el Home (`/`), en el tema dinámico (`--hue` / `.dark`), ni en el esquema de `daily_logs` / `pmos_symptom_entries`.

## Enfoques considerados
1. **Resumen determinista + almacenamiento por cuenta en dispositivo (elegido):** reutiliza todos los datos que Azela ya lee (`usePMOSSymptoms`, `useSymptomDetails`, `useCycleHistory`, `useWorkoutLogs`, `useMealAnalyses`, `useMedications`, `useTreatmentHistory`, `useTreatmentAnchors`, `useProgressPhotos`). Funciona sin conexión, nunca inventa datos, respeta el modo sin números, no requiere migración ni consentimiento de IA. Trade-off: la lista de seguimientos activos no se sincroniza todavía entre dispositivos.
2. **Resumen determinista + redacción opcional con Gemini:** añade texto narrativo más fluido, pero requiere conexión, consentimiento granular de IA, mayor latencia/costo y revisión extra para no sonar diagnóstico. Posponible para una segunda iteración.

## Modelo de datos local (`src/lib/tracking/types.ts`)
```ts
export type TrackingTemplateId =
  | 'acne'
  | 'fatigue'
  | 'bloating'
  | 'treatment'
  | 'menstrual_pain'
  | 'custom';

export type TrackingDurationUnit = 'days' | 'weeks' | 'cycles';

export type TrackingDataSource =
  | 'symptoms'
  | 'photos'
  | 'skincare'
  | 'energy'
  | 'sleep'
  | 'activity'
  | 'meals'
  | 'medications'
  | 'side_effects'
  | 'bleeding'
  | 'interference';

export type TrackingStatus = 'active' | 'completed' | 'archived';

export interface CustomTracking {
  id: string;
  templateId: TrackingTemplateId;
  title: string;
  symptomKeys: SymptomKey[];
  dataSources: TrackingDataSource[];
  durationValue: number;
  durationUnit: TrackingDurationUnit;
  startDate: string; // YYYY-MM-DD
  status: TrackingStatus;
  createdAt: string;
  completedAt?: string;
}
```

## Estructura de archivos propuesta
- `src/lib/tracking/types.ts` — tipos y las 5 plantillas predeterminadas (`TRACKING_TEMPLATES`) con duraciones configurables.
- `src/lib/tracking/window.ts` — cálculo de rango de fechas (`startDate`..`endDate`), progreso y estado para `days`, `weeks` y `cycles`.
- `src/lib/tracking/summary.ts` — motor determinista puro que genera: `evolution`, `frequencyAndIntensity`, `dataCoverage` (disponibles y ausentes), `coincidingChanges` y `questions`.
- `src/lib/tracking/summary.test.ts` — pruebas unitarias con Vitest cubriendo: valores vacíos vs. `0`, mínimo `n >= 3` para evolución, ventanas por ciclos, modo sin números, coincidencias sin causalidad y preguntas generadas.
- `src/hooks/useCustomTrackings.ts` — CRUD local por cuenta (`readUserJson` / `writeUserJson`), con guardas contra cierres de sesión o cambio de cuenta.
- `src/features/tracking/TrackingView.tsx` — vista principal de **Mis seguimientos** (lista de activos/finalizados, creación desde plantilla o personalizado, y acceso al resumen).
- `src/features/tracking/TrackingSummaryPanel.tsx` — panel de resumen con las 5 secciones y botón para guardar preguntas en `doctor_questions`.
- `src/app/(app)/tracking/page.tsx` — página Next.js App Router.
- `src/components/layout/Sidebar.tsx` — un enlace mínimo en `secondaryItems` hacia `/tracking`.

## Verificación prevista
- `npx vitest run src/lib/tracking/`
- `npx tsc --noEmit` (o el check de tipos/lint del repo)
- Revisión visual de modo claro/oscuro y modo sin números.
