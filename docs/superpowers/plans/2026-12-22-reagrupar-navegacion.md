# Reagrupar navegación: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Los pasos usan casillas para el seguimiento.

**Goal:** Cinco grupos iguales en móvil y escritorio, un nombre y un lugar por función, y pantallas menos cargadas.

**Architecture:** Un módulo puro (`src/lib/navigation.ts`) define grupos, secciones y nombres. Lo leen el menú lateral, la barra inferior y la barra de secciones móvil. Las rutas no cambian; las pantallas se reordenan con los componentes existentes.

**Tech Stack:** Next.js (App Router), React, TypeScript, Tailwind, Vitest.

**Spec:** [diseño aprobado](../specs/2026-12-22-reagrupar-navegacion-design.md)

## Global Constraints

- Sin cambios de base de datos y sin eliminar funciones.
- Las rutas, parámetros y anclas existentes siguen funcionando.
- Español e inglés; controles de al menos 40 px; texto de al menos 12 px; roles ARIA en pestañas.
- Pruebas desde PowerShell en `D:\proyectos\cycle-sync`.
- Sin commits hasta que la titular los pida.

## Review Focus

- Módulo no elegido en la personalización: sigue accesible en "Más herramientas".
- Página de un módulo oculto abierta por enlace: su grupo queda marcado y la sección aparece.
- `/export`, `/medications` y `/garden`: marcan Mi salud, Registrar e Inicio.
- Invitada: los grupos sin acceso abren el registro, sin redirigir a login.
- `/pmos?tab=visit`, `/planner?tab=shopping`, `/planner#grocery-title` y `/period-history#pain-relief` llegan a su nuevo sitio.

### Task 1: Modelo de navegación

**Files:** Create `src/lib/navigation.ts`; Test `src/lib/navigation.test.ts`

**Produces:** `buildNavGroups({ es, showPmos, isVisible }): NavGroup[]`, `activeNav(groups, pathname): { group?, section? }`, `mobileSections(group, pathname): NavSection[]`

- [x] Probar orden de grupos y secciones, SOMP condicional, módulos ocultos, alias de rutas y barra móvil.
- [x] Comprobar que falla, implementar y comprobar que pasa.

### Task 2: Menú lateral, barra inferior y barra de secciones

**Files:** Modify `src/components/layout/Sidebar.tsx`, `src/app/(app)/AppLayoutClient.tsx`; Create `src/hooks/useNavGroups.ts`, `src/components/layout/MobileTopBar.tsx`

- [x] Menú lateral con cinco grupos. Mi salud y Cuidarme se despliegan; el grupo activo se abre solo.
- [x] Barra inferior con los cinco grupos. Barra superior móvil con las secciones del grupo y un botón de cuenta que abre el menú completo y el asistente.

### Task 3: Nombres

- [x] Unificar títulos y enlaces: Ciclo, Movimiento, Patrones, Seguimientos, Medidas y fotos, Consulta, SOMP.

### Task 4: Inicio en tres bloques

**Files:** Modify `src/features/dashboard/Dashboard.tsx`

- [x] Hoy, Tu ciclo y Para ti con encabezados. Quitar la fila de accesos directos.

### Task 5: Ciclo en tres pestañas

**Files:** Modify `src/features/cycle/PeriodHistory.tsx`

- [x] Calendario (estimaciones y registro), Mis ciclos (historial y análisis), Alivio y preparación. `?tab=` y `#pain-relief` abren la pestaña correcta.

### Task 6: Duplicados

**Files:** Modify `PMOSMemberTools.tsx`, `visit/page.tsx`, `WeeklyPlanner.tsx`, `Nutrition.tsx`; Create `src/features/planner/ShoppingTab.tsx`

- [x] Quitar la pestaña de consulta del kit y redirigir `/pmos?tab=visit`.
- [x] Mover la compra a Alimentación, con selector de semana. El plan semanal enlaza a compra y cocina.

### Task 7: Verificación

- [x] `npm run lint`, `npm test`, `npm run build` y revisión visual en móvil y escritorio.
