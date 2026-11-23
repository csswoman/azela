# Plan de Implementación: Expansión de la Funcionalidad de Parejas ("Espacio Juntos")

> **Estado:** Propuesta de implementación detallada  
> **Fecha:** 2026-11-22  
> **Especificación:** [docs/parejas.md](../parejas.md), [PRODUCT.md](../../PRODUCT.md), [DESIGN.md](../../DESIGN.md)

---

## 1. Resumen y Objetivos

Evolucionar la vinculación de parejas en CycleSync de una tarjeta estática de texto hacia un espacio interactivo de cuidado mutuo ("Juntos") que promueva:
1. **Acompañamiento empático según fase y PMOS:** La pareja comprende el momento biológico y recibe consejos de apoyo prácticos y cálidos.
2. **Actividades físicas y hábitos conjuntos:** Caminatas de 15 min post-comida para regular la glucosa (*Glucose Walk*), rutinas de movilidad o fuerza en pareja según la fase, y retos de hidratación.
3. **Apoyo en medicación y suplementos:** Recordatorios afectuosos y lista de reposición en farmacia (inositol, magnesio, vitaminas) sin fiscalización invasiva.
4. **Respuestas rápidas de 1 toque:** Interacción suave ante la tarjeta de 24h ("Cena lista", "Compro snacks/infusión", "Abrazo").
5. **Privacidad y control estricto:** La titular mantiene control total con interruptores independientes (opt-in explícito para cada dato).

---

## 2. Tareas de Implementación

### Tarea 1: Base de datos y Migración Supabase
- **Archivo:** `supabase/migrations/20261208000000_partner_expansion.sql`
- **Cambios:**
  - Columnas en `partner_connections`:
    - `share_phase boolean NOT NULL DEFAULT false`
    - `share_energy boolean NOT NULL DEFAULT false`
    - `share_advice boolean NOT NULL DEFAULT false`
    - `share_medications boolean NOT NULL DEFAULT false`
    - `share_appointments boolean NOT NULL DEFAULT false`
  - Tabla `partner_reactions`: reacciones efímeras de 24h a la tarjeta.
  - Tabla `partner_joint_activities`: actividades compartidas (caminatas de glucosa, cocinar cena de la fase, entrenamiento conjunto).
  - Funciones RPC con RLS: `read_partner_hub()`, `send_partner_reaction()`, `toggle_partner_activity()`.

### Tarea 2: Lógica de Consejos y Actividades (`src/lib/partner/`)
- **Archivos:**
  - `src/lib/partner/partnerAdvice.ts` & `src/lib/partner/partnerAdvice.test.ts`: Genera consejos según fase y nivel de energía/síntomas de PMOS.
  - `src/lib/partner/partnerActivities.ts` & `src/lib/partner/partnerActivities.test.ts`: Catálogo de actividades según la energía biológica (caminata post-comida, yoga de descanso, fuerza en pareja).

### Tarea 3: Capa de Servicios (`src/services/partnerService.ts`)
- **Archivos:** `src/services/partnerService.ts` & `src/services/partnerService.test.ts`
- Métodos para consultar el hub de pareja, actualizar permisos granulares, enviar reacciones y marcar actividades conjuntas como completadas.

### Tarea 4: Permisos Granulares en Ajustes
- **Archivo:** `src/features/setup/PartnerSharing.tsx`
- Panel de configuración con toggles accesibles y retrocompatibilidad con las invitaciones vigentes por correo y código.

### Tarea 5: Componente "Espacio Juntos" (Hub de Pareja)
- **Archivos:**
  - `src/features/partner/PartnerHub.tsx`
  - `src/features/partner/components/PartnerCardSection.tsx`
  - `src/features/partner/components/PartnerActivitiesSection.tsx`
  - `src/features/partner/components/PartnerMedsSection.tsx`
- Vista visual dedicada con diseño botánico de CycleSync para que la pareja consulte el estado del día y participe activamente en su cuidado.

### Tarea 6: Calendario Compartido Enriquecido
- **Archivo:** `src/features/setup/PartnerCalendar.tsx`
- Incorporar visualización de citas médicas compartidas y actividades conjuntas agendadas, respetando la vista mensual existente.

### Tarea 7: Actualización de Documentación
- **Archivo:** `docs/parejas.md`
- Documentar las nuevas capacidades, la política de privacidad, el modelo relacional y las nuevas migraciones.

### Tarea 8: Verificación y Calidad
- Ejecución completa de tests con Vitest (`npm run test`).
- Verificación estricta de TypeScript (`npx tsc --noEmit`).
- Comprobación de estilos y accesibilidad (contraste en modo jardín claro/oscuro y objetivos táctiles >= 40px).
